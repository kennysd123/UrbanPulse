import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import {
  DDL_IDENTIDAD_DEMO,
  RepositorioIdentidadDemoSql,
} from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

function preparar(t: TestContext, vigenciaMs?: number) {
  const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false });
  t.after(() => db.close());
  db.exec(DDL_IDENTIDAD_DEMO);
  const repo = new RepositorioIdentidadDemoSql(db);
  db.exec(`
    INSERT INTO demo_usuarios VALUES ('propietario-a', 1), ('cuenta-deshabilitada', 0);
    INSERT INTO demo_usuarios_roles VALUES ('propietario-a', 'propietario'), ('propietario-a', 'cliente');
  `);
  const operador = Symbol("operador de prueba");
  let ahora = 1_000;
  const servicio = new ServicioIdentidadDemo(repo, operador, () => ahora, vigenciaMs);
  return { db, repo, servicio, operador, fijarAhora: (instante: number) => { ahora = instante; } };
}

function emitir(servicio: ServicioIdentidadDemo, operador: symbol) {
  const resultado = servicio.emitir(operador, "propietario-a");
  assert.equal(resultado.estado, "emitida");
  if (resultado.estado !== "emitida") throw new Error("Emisión de prueba no acreditada");
  return resultado;
}

test("I02: emite 32 bytes canónicos, persiste solo huella y vence en el límite de 60 minutos", (t) => {
  const { db, servicio, operador, fijarAhora } = preparar(t);
  const resultado = emitir(servicio, operador);
  const valor = Buffer.from(resultado.credencial, "base64url");
  assert.equal(valor.length, 32);
  assert.ok(valor.toString("base64url") === resultado.credencial, "Representación no canónica");
  const huella = createHash("sha256").update(valor).digest("hex");
  const fila = db.prepare("SELECT * FROM demo_usuarios_credenciales").get();
  assert.ok(fila && fila.huella === huella, "La huella persistida es incorrecta");
  assert.ok(!JSON.stringify(fila).includes(resultado.credencial), "Persistencia del valor original");
  assert.equal(fila.usuario_id, "propietario-a");
  assert.equal(fila.emitida_en, 1_000);
  assert.equal(fila.vence_en, 3_601_000);
  assert.equal(fila.revocada_en, null);
  assert.equal(resultado.venceEn, 3_601_000);

  fijarAhora(resultado.venceEn - 1);
  assert.equal(servicio.resolverPrincipal(resultado.credencial).estado, "autenticado");
  fijarAhora(resultado.venceEn);
  assert.equal(servicio.resolverPrincipal(resultado.credencial).estado, "credencial-invalida");
  fijarAhora(resultado.venceEn + 1);
  assert.equal(servicio.resolverPrincipal(resultado.credencial).estado, "credencial-invalida");
});

test("I02/I03: vigencia configurable, roles efectivos por solicitud y revocación", (t) => {
  const { db, servicio, operador, fijarAhora } = preparar(t, 2_000);
  const primera = emitir(servicio, operador);
  const segunda = emitir(servicio, operador);
  assert.equal(primera.venceEn, 3_000);
  const original = servicio.resolverPrincipal(primera.credencial);
  assert.equal(original.estado, "autenticado");
  if (original.estado !== "autenticado") throw new Error("Principal de prueba ausente");
  assert.deepEqual(original.principal.roles, ["cliente", "propietario"]);
  assert.ok(Object.isFrozen(original.principal) && Object.isFrozen(original.principal.roles));

  db.exec("DELETE FROM demo_usuarios_roles WHERE usuario_id = 'propietario-a' AND rol = 'propietario'");
  const cambiado = servicio.resolverPrincipal(primera.credencial);
  assert.equal(cambiado.estado, "autenticado");
  if (cambiado.estado !== "autenticado") throw new Error("Principal de prueba ausente");
  assert.deepEqual(cambiado.principal.roles, ["cliente"]);
  assert.equal(servicio.esPropietarioElegible("propietario-a"), false);
  assert.equal(servicio.revocar(Symbol("otro operador"), primera.credencialId), "denegada");
  fijarAhora(1_500);
  assert.equal(servicio.revocar(operador, primera.credencialId), "revocada");
  assert.equal(servicio.revocar(operador, primera.credencialId), "denegada");
  assert.equal(servicio.resolverPrincipal(primera.credencial).estado, "credencial-invalida");
  assert.equal(servicio.resolverPrincipal(segunda.credencial).estado, "autenticado");
  db.exec("UPDATE demo_usuarios SET habilitada = 0 WHERE usuario_id = 'propietario-a'");
  assert.equal(servicio.resolverPrincipal(segunda.credencial).estado, "credencial-invalida");
});

test("Emisión interna: deniega otra autoridad, cuenta inexistente y cuenta deshabilitada sin escritura", (t) => {
  const { db, servicio, operador } = preparar(t);
  assert.equal(servicio.emitir(Symbol("otro operador"), "propietario-a").estado, "denegada");
  assert.equal(servicio.emitir(operador, "cuenta-deshabilitada").estado, "denegada");
  assert.equal(servicio.emitir(operador, "cuenta-inexistente").estado, "denegada");
  assert.equal(db.prepare("SELECT count(*) AS total FROM demo_usuarios_credenciales").get()?.total, 0);
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.throws(() => db.exec("INSERT INTO demo_usuarios_roles VALUES ('sin-cuenta', 'cliente')"));
});

test("I01/I02: formato malformado se rechaza antes de leer, fallo de autoridad se distingue", (t) => {
  const { db, servicio, operador } = preparar(t);
  const emitida = emitir(servicio, operador);
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const ultimo = alfabeto.indexOf(emitida.credencial.slice(-1));
  assert.ok(ultimo >= 0 && ultimo % 4 === 0);
  const noCanonico = emitida.credencial.slice(0, -1) + alfabeto[ultimo + 1];
  db.exec("DROP TABLE demo_usuarios_credenciales");
  for (const entrada of [undefined, "", emitida.credencial + "=", noCanonico, "formato inválido"]) {
    assert.deepEqual(servicio.resolverPrincipal(entrada), { estado: "credencial-invalida" });
  }
  assert.deepEqual(servicio.resolverPrincipal(emitida.credencial), { estado: "fallo-tecnico" });
  assert.deepEqual(servicio.emitir(operador, "propietario-a"), { estado: "fallo-tecnico" });
  assert.equal(servicio.revocar(operador, emitida.credencialId), "fallo-tecnico");
});

test("La restricción de huella duplicada conserva el registro anterior y la emisión denegada omite el valor", (t) => {
  const { db, repo, servicio, operador } = preparar(t);
  const emitida = emitir(servicio, operador);
  const anterior = db.prepare("SELECT * FROM demo_usuarios_credenciales").get();
  assert.ok(anterior && typeof anterior.huella === "string", "Falta huella de prueba");
  const credencialId = randomUUID();
  assert.equal(repo.guardarCredencialSiCuentaHabilitada({
    credencialId, huella: anterior.huella,
    usuarioId: "propietario-a", emitidaEn: 1_001, venceEn: 2_000,
  }), false);
  const filas = db.prepare("SELECT * FROM demo_usuarios_credenciales").all();
  assert.equal(filas.length, 1);
  assert.equal(filas[0].credencial_id, anterior.credencial_id);
  assert.equal(filas[0].vence_en, anterior.vence_en);
  assert.ok(filas[0].huella === anterior.huella, "Cambió la huella existente");

  const conColision = new ServicioIdentidadDemo({
    guardarCredencialSiCuentaHabilitada: (registro) =>
      repo.guardarCredencialSiCuentaHabilitada({ ...registro, huella: String(anterior.huella) }),
    revocarCredencial: () => false,
    buscarCuentaPorCredencial: () => undefined,
    esPropietarioElegible: () => false,
  }, operador);
  const denegada = conColision.emitir(operador, "propietario-a");
  assert.equal(denegada.estado, "denegada");
  assert.equal(Object.hasOwn(denegada, "credencial"), false);
  assert.equal(db.prepare("SELECT count(*) AS total FROM demo_usuarios_credenciales").get()?.total, 1);
  assert.equal(servicio.resolverPrincipal(emitida.credencial).estado, "autenticado");
  assert.equal(servicio.resolverPrincipal(randomBytes(32).toString("base64url")).estado, "credencial-invalida");
});

test("La emisión solo entrega el valor tras una escritura confirmada", (t) => {
  const { db, servicio, operador } = preparar(t);
  db.exec("BEGIN");
  try {
    assert.deepEqual(servicio.emitir(operador, "propietario-a"), { estado: "fallo-tecnico" });
    assert.equal(db.prepare("SELECT count(*) AS total FROM demo_usuarios_credenciales").get()?.total, 0);
  } finally {
    db.exec("ROLLBACK");
  }
  emitir(servicio, operador);
});
