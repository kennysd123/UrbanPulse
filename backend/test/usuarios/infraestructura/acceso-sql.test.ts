import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { AutorizacionPropietario } from "../../../src/establecimientos/aplicacion/autorizacion-propietario.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { DDL_TITULARIDAD_DEMO, RepositorioTitularidadDemoSql }
  from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { AccesoUsuarios } from "../../../src/usuarios/aplicacion/acceso-usuarios.js";
import { LimitadorAcceso } from "../../../src/usuarios/aplicacion/limites-acceso.js";
import { validarDatosAcceso } from "../../../src/usuarios/dominio/datos-acceso.js";
import { abrirBaseUsuarios, RepositorioAccesoSql } from "../../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../../src/usuarios/infraestructura/secretos-acceso.js";

function preparar(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m01-sql-"));
  const ruta = join(dir, "usuarios.sqlite");
  const db = abrirBaseUsuarios(ruta);
  let ahora = 20_000;
  const secretos = new SecretosUsuarios();
  const crearAcceso = (base: DatabaseSync) =>
    new AccesoUsuarios(new RepositorioAccesoSql(base), secretos, randomUUID, () => ahora, 5000);
  t.after(() => {
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { db, dir, ruta, crearAcceso, acceso: crearAcceso(db), avanzar: (ms: number) => { ahora += ms; } };
}

const datos = { correo: "titular@example.test", contrasena: "credencial sin composición" };

test("SQLite preserva huellas, revocación y vencimiento absoluto entre conexiones y reinicios", async t => {
  const { db, acceso, ruta, crearAcceso, avanzar } = preparar(t);
  assert.equal(await acceso.aprovisionar(datos, "propietario", "operador-prueba"), true);
  assert.equal(await acceso.aprovisionar({ ...datos, contrasena: "credencial alternativa" },
    "administrador", "otro"), false);
  const primera = await acceso.iniciar(datos);
  const distinta = await acceso.iniciar(datos);
  assert.ok(primera && distinta);
  const reemplazo = await acceso.iniciar(datos, primera.token);
  assert.ok(reemplazo);
  assert.equal(acceso.resolverPrincipal(primera.token).estado, "credencial-invalida");
  assert.equal(acceso.resolverPrincipal(distinta.token).estado, "autenticado");
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 1);
  assert.equal(db.prepare("SELECT operador FROM usuarios_provision").get()?.operador, "operador-prueba");
  assert.equal(db.prepare("SELECT length(sal) AS n FROM usuarios_credencial").get()?.n, 16);
  db.close();
  const contenido = readFileSync(ruta);
  assert.equal(contenido.includes(datos.contrasena), false);
  assert.equal(contenido.includes(reemplazo.token), false);
  const reiniciada = abrirBaseUsuarios(ruta);
  try {
    const reanudado = crearAcceso(reiniciada);
    assert.equal(reanudado.resolverPrincipal(primera.token).estado, "credencial-invalida");
    assert.equal(reanudado.resolverPrincipal(reemplazo.token).estado, "autenticado");
    reanudado.cerrar(distinta.token);
    reanudado.cerrar(distinta.token);
    assert.equal(reanudado.resolverPrincipal(distinta.token).estado, "credencial-invalida");
    avanzar(4999);
    assert.equal(reanudado.resolverPrincipal(reemplazo.token).estado, "autenticado");
    avanzar(1);
    assert.equal(reanudado.resolverPrincipal(reemplazo.token).estado, "credencial-invalida");
  } finally {
    reiniciada.close();
  }
});

test("Fallos atómicos revierten alta y reemplazo de sesión", async t => {
  const { db, acceso } = preparar(t);
  db.exec(`CREATE TRIGGER credencial_falla BEFORE INSERT ON usuarios_credencial
    BEGIN SELECT RAISE(ABORT, 'fixture'); END;`);
  await assert.rejects(acceso.registrar(datos));
  for (const tabla of ["usuarios_cuenta", "usuarios_rol", "usuarios_credencial"]) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${tabla}`).get()?.n, 0);
  }
  db.exec("DROP TRIGGER credencial_falla");
  await acceso.registrar(datos);
  const sesion = await acceso.iniciar(datos);
  assert.ok(sesion);
  db.exec(`CREATE TRIGGER sesion_falla BEFORE INSERT ON usuarios_sesion
    BEGIN SELECT RAISE(ABORT, 'fixture'); END;`);
  await assert.rejects(acceso.iniciar(datos, sesion.token));
  assert.equal(acceso.resolverPrincipal(sesion.token).estado, "autenticado");
  assert.equal(db.isTransaction, false);
});

test("La base existente de otro perfil se rechaza sin modificaciones", t => {
  const { dir } = preparar(t);
  const ajena = join(dir, "demo.sqlite");
  const demo = new DatabaseSync(ajena);
  demo.exec("CREATE TABLE demo_usuarios(id TEXT); INSERT INTO demo_usuarios VALUES ('sintetica')");
  demo.close();
  const antes = readFileSync(ajena);
  assert.throws(() => abrirBaseUsuarios(ajena), /Base ajena/);
  assert.deepEqual(readFileSync(ajena), antes);
});

test("La misma guarda RF08 usa el principal del perfil nuevo y revalida titularidad con el efecto", async t => {
  const { db, acceso, ruta } = preparar(t);
  await acceso.aprovisionar(datos, "propietario", "operador-prueba");
  const sesion = await acceso.iniciar(datos);
  assert.ok(sesion);
  db.exec(DDL_ESTABLECIMIENTOS);
  db.exec(DDL_TITULARIDAD_DEMO);
  db.exec(`INSERT INTO demo_establecimientos
    (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
    VALUES ('propio', 'Propio', 'cancha', 'ayacucho', 'Prueba', 'borrador'),
           ('ajeno', 'Ajeno', 'cancha', 'ayacucho', 'Prueba', 'borrador'),
           ('legado', 'Legado', 'cancha', 'ayacucho', 'Prueba', 'publicado');
    CREATE TABLE efecto_fixture (id TEXT);`);
  const titularidad = new RepositorioTitularidadDemoSql(db, () => acceso);
  const operador = { autoridad: Symbol(), autor: "operador-prueba" };
  const guarda = new AutorizacionPropietario(acceso, titularidad, titularidad, operador, () => true);
  const titularId = sesion.principal.usuarioId;
  assert.equal(guarda.asignarInicial(operador.autoridad, "propio", titularId,
    { establecimientoId: "propio", titularId, origen: "prueba", referencia: "fixture" }), "asignada");
  db.exec("INSERT INTO demo_establecimientos_titularidad VALUES ('ajeno','otra','fixture','prueba','operador',1)");
  const autorizar = (id?: string, token: string | undefined = sesion.token) => guarda.autorizar({
    credencial: token, operacion: "escribir", leerIdentificador: () => id, validarContenido: () => true,
  });
  assert.equal(autorizar(undefined, "").estado, "sin-credencial");
  assert.equal(autorizar().estado, "entrada-invalida");
  for (const id of ["ajeno", "ausente", "legado"]) assert.deepEqual(autorizar(id), { estado: "no-encontrada" });
  const preliminar = autorizar("propio");
  assert.equal(preliminar.estado, "permitida");
  if (preliminar.estado !== "permitida") throw new Error("Falta autorización de prueba");
  const otra = abrirBaseUsuarios(ruta);
  try {
    otra.exec("UPDATE demo_establecimientos_titularidad SET titular_id = 'otra' WHERE establecimiento_id = 'propio'");
    const efecto = () => {
      assert.equal(db.isTransaction, true);
      db.exec("INSERT INTO efecto_fixture VALUES ('propio')");
      return undefined;
    };
    assert.equal(guarda.ejecutarEfectoAutorizado(preliminar, efecto), "no-encontrada");
    assert.equal(otra.prepare("SELECT count(*) AS n FROM efecto_fixture").get()?.n, 0);
    otra.prepare("UPDATE demo_establecimientos_titularidad SET titular_id = ? WHERE establecimiento_id = 'propio'")
      .run(titularId);
    assert.equal(guarda.ejecutarEfectoAutorizado(preliminar, efecto), "ejecutado");
    otra.prepare("DELETE FROM usuarios_rol WHERE cuenta_id = ?").run(titularId);
    assert.equal(acceso.esPropietarioElegible(titularId), false);
    assert.equal(autorizar().estado, "prohibida");
  } finally {
    otra.close();
  }
});

test("Límites configurables por correo, red, ventana, concurrencia y presupuesto global", () => {
  let ahora = 0;
  const crear = (porRed: number, porCorreo: number, global: number) =>
    new LimitadorAcceso({ porRed, porCorreo, global, simultaneas: 1, ventanaMs: 1000 }, () => ahora);
  const pruebas = [
    { limitador: crear(1, 2, 2), red: "red1", correo: "otro" },
    { limitador: crear(2, 1, 2), red: "red2", correo: "correo" },
    { limitador: crear(2, 2, 1), red: "red2", correo: "otro" },
  ];
  for (const { limitador, red, correo } of pruebas) {
    const cupo = limitador.admitir("red1", "correo");
    assert.ok("liberar" in cupo);
    assert.deepEqual(limitador.admitir("red3", "tercero"), { reintentarEn: 1 });
    cupo.liberar();
    assert.deepEqual(limitador.admitir(red, correo), { reintentarEn: 1 });
  }
  ahora = 1000;
  for (const { limitador, red, correo } of pruebas) {
    assert.ok("liberar" in limitador.admitir(red, correo));
  }
});

test("La política admite Unicode y al menos 64 caracteres, y rechaza exceso sin truncar", () => {
  assert.ok(validarDatosAcceso({ correo: " A@EXAMPLE.TEST ", contrasena: "😺".repeat(64) }));
  assert.ok(validarDatosAcceso({ ...datos, contrasena: "x".repeat(128) }));
  assert.equal(validarDatosAcceso({ ...datos, contrasena: "x".repeat(129) }), undefined);
  assert.ok(validarDatosAcceso({ ...datos, contrasena: "x".repeat(8) }));
  assert.equal(validarDatosAcceso({ ...datos, contrasena: "x".repeat(7) }), undefined);
});
