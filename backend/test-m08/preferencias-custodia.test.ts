import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { abrir, clavesCustodiaDesdeTexto, desafioS256, sellar } from "../src/pagos/infraestructura/seguridad-preferencias.js";
import { REDIRECT } from "./arnes-preferencias.js";
import { ABIERTAS, CLAVES, composicion, HIST, tokensOAuth, type Comp } from "./arnes-composicion.js";

const sha = (x: string) => createHash("sha256").update(x).digest("hex");
const fila = (c: Comp, sql: string, ...p: (string | number)[]) =>
  c.e.db.prepare(sql).get(...p) as Record<string, unknown> | undefined;
// Contenido físico de la base y su WAL: ningún secreto puede aparecer en claro.
function enDisco(c: Comp, ...secretos: string[]) {
  const bytes = Buffer.concat([c.e.ruta, c.e.ruta + "-wal", c.e.ruta + "-journal"]
    .filter(existsSync).map(r => readFileSync(r)));
  return secretos.filter(s => bytes.includes(Buffer.from(s, "utf8")));
}
function iniciar(c: Comp, comp = c.comp) {
  const u = new URL(comp.vinculos.iniciarPropio(HIST).url);
  return { u, estado: u.searchParams.get("state")! };
}

test("R2B-CUS-01 custodia durable: state por hash, verifier y credencial cifrados, reinicio y un solo uso", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  tokensOAuth(c.e);
  const { u, estado } = iniciar(c);
  const v = fila(c, "SELECT * FROM m08_mp_custodia WHERE clase='verificador'")!;
  assert.equal(v.estado_hash, sha(estado));
  assert.equal(v.receptor_id, "receptor-hist");
  assert.equal(v.consumido, null);
  const verificador = c.comp.custodia.leer(String(v.ref))!;
  assert.equal(u.searchParams.get("code_challenge"), desafioS256(verificador));
  c.e.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  assert.deepEqual(enDisco(c, verificador, estado), [], "ni state ni verifier en claro");

  // Reinicio: otra conexión y otra composición completan el mismo consentimiento.
  c.e.db.close();
  const db = c.e.abrirConexion();
  const reiniciado = c.sobre(db);
  assert.deepEqual(await reiniciado.vinculos.completar(HIST, { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "habilitado", version: 1 });
  const canje = c.e.mp.llamadas.filter(l => l.ruta === "/oauth/token");
  assert.equal(canje.length, 1);
  assert.equal(JSON.parse(canje[0]!.cuerpo!).code_verifier, verificador);
  const tras = db.prepare("SELECT consumido, descartado, cifrado FROM m08_mp_custodia WHERE ref=?").get(String(v.ref))!;
  assert.ok(tras.consumido !== null && tras.descartado !== null && tras.cifrado === null, "verifier consumido y borrado");
  const cred = db.prepare(`SELECT c.ref, c.cifrado FROM m08_mp_custodia c JOIN m08_mp_vinculos v ON v.secreto_ref=c.ref
    WHERE v.estado='activo'`).get()!;
  assert.ok(cred.cifrado instanceof Uint8Array);
  assert.equal(reiniciado.vinculos.estadoPropio(HIST).cuenta, "…1001");
  db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  const material = Buffer.concat([c.e.ruta, c.e.ruta + "-wal"].filter(existsSync).map(r => readFileSync(r)));
  for (const s of ["tok-1", "renov-1", "secreto-app-sintetico", verificador]) {
    assert.equal(material.includes(Buffer.from(s)), false, `${s} no aparece en claro`);
  }
  assert.deepEqual(await reiniciado.vinculos.completar(HIST, { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "rechazado", motivo: "estado_invalido" }, "repetir el callback no reutiliza la autorización");
  assert.equal(c.e.mp.llamadas.filter(l => l.ruta === "/oauth/token").length, 1);
});

test("R2B-CUS-02 consumo atómico entre conexiones concurrentes: un canje y un vínculo", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  tokensOAuth(c.e);
  const { estado } = iniciar(c);
  const otra = c.sobre(c.e.abrirConexion());
  const resultados = await Promise.all([
    c.comp.vinculos.completar(HIST, { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    otra.vinculos.completar(HIST, { estado, codigo: "TG-1", redirectUri: REDIRECT }),
  ]);
  assert.deepEqual(resultados.map(r => r.resultado).sort(), ["habilitado", "rechazado"]);
  assert.equal(c.e.mp.llamadas.filter(l => l.ruta === "/oauth/token").length, 1);
  assert.equal(Number(fila(c, "SELECT count(*) n FROM m08_mp_vinculos")?.n), 1);
  // Dentro de una misma escritura el segundo consumo tampoco obtiene nada.
  c.e.db.prepare("UPDATE m08_mp_vinculos SET estado='revocado'").run();
  const segundo = iniciar(c, otra);
  const h = sha(segundo.estado);
  const [x, y] = c.comp.ambito.enEscritura((s, ahora) => [c.comp.custodia.consumir(s, h, ahora),
    c.comp.custodia.consumir(s, h, ahora)]);
  assert.ok(x);
  assert.equal(y, null);
});

test("R2B-CUS-03 vencimiento, depuración tras reinicio, inmutabilidad y cifrado autenticado", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  tokensOAuth(c.e);
  const { estado } = iniciar(c);
  const huerfano = c.comp.custodia.guardar("v".repeat(64), "verificador");
  c.e.estado.ahora += 600_000;
  assert.deepEqual(await c.comp.vinculos.completar(HIST, { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "rechazado", motivo: "estado_invalido" });
  assert.equal(c.e.mp.llamadas.length, 0);

  const otro = iniciar(c);
  c.e.estado.ahora += 600_001;
  const reiniciado = c.sobre(c.e.abrirConexion());
  const r = await reiniciado.ciclo();
  assert.equal(r.custodia.verificadores, 2, "vencido sin consumir y huérfano sin autorización");
  assert.equal(Number(fila(c, "SELECT count(*) n FROM m08_mp_custodia WHERE cifrado IS NOT NULL")?.n), 0);
  assert.equal(c.comp.custodia.leer(huerfano), null);
  assert.deepEqual(await c.comp.vinculos.completar(HIST, { estado: otro.estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "rechazado", motivo: "estado_invalido" });

  const vivo = c.comp.custodia.guardar("secreto-vivo", "credencial");
  for (const [sql, error] of [
    ["UPDATE m08_mp_custodia SET cifrado=x'00112233445566778899aabbccddeeff00' WHERE ref=?", /inmutable/],
    ["UPDATE m08_mp_custodia SET clave_version=2 WHERE ref=?", /inmutable/],
    ["UPDATE m08_mp_custodia SET clase='verificador' WHERE ref=?", /inmutable/],
    ["DELETE FROM m08_mp_custodia WHERE ref=?", /inmutable/],
    ["UPDATE m08_mp_custodia SET cifrado=NULL WHERE ref=?", /CHECK/],
  ] as const) assert.throws(() => c.e.db.prepare(sql).run(vivo), error, sql);
  assert.throws(() => c.e.db.prepare(`UPDATE m08_mp_custodia SET consumido=1 WHERE estado_hash IS NOT NULL
    AND consumido IS NOT NULL`).run(), /inmutable/);
  assert.equal(c.comp.custodia.leer(vivo), "secreto-vivo");

  // AES-256-GCM: datos asociados atan el texto a su fila; la rotación conserva lectura histórica.
  const s = sellar(CLAVES, "m08_mp_custodia|a|credencial", "material");
  assert.equal(abrir(CLAVES, "m08_mp_custodia|a|credencial", s), "material");
  assert.throws(() => abrir(CLAVES, "m08_mp_custodia|b|credencial", s), { motivo: "custodia_ilegible" });
  const alterado = Buffer.from(s.cifrado); alterado[0] = alterado[0]! ^ 1;
  assert.throws(() => abrir(CLAVES, "m08_mp_custodia|a|credencial", { ...s, cifrado: alterado }), { motivo: "custodia_ilegible" });
  const rotadas = clavesCustodiaDesdeTexto(`1:${Buffer.alloc(32, 7).toString("base64")},2:${Buffer.alloc(32, 9).toString("base64url")}`, 2);
  assert.equal(abrir(rotadas, "m08_mp_custodia|a|credencial", s), "material");
  assert.equal(sellar(rotadas, "x", "y").version, 2);
  assert.throws(() => abrir(clavesCustodiaDesdeTexto(`2:${Buffer.alloc(32, 9).toString("base64")}`, 2),
    "m08_mp_custodia|a|credencial", s), { motivo: "custodia_ilegible" }, "clave retirada");
  for (const malo of [undefined, "", "1:corta", `0:${Buffer.alloc(32).toString("base64")}`,
    `1:${Buffer.alloc(31).toString("base64")}`, `1:${Buffer.alloc(32).toString("base64")},1:${Buffer.alloc(32).toString("base64")}`]) {
    assert.throws(() => clavesCustodiaDesdeTexto(malo, 1), { motivo: "claves_invalidas" }, String(malo));
  }
});

test("R2B-CUS-04 renovación, recuperación de renovaciones, revocación y credenciales huérfanas", async t => {
  const c = composicion(t, { puertas: ABIERTAS });
  tokensOAuth(c.e);
  const { estado } = iniciar(c);
  assert.equal((await c.comp.vinculos.completar(HIST, { estado, codigo: "TG-1", redirectUri: REDIRECT })).resultado, "habilitado");
  const v1 = fila(c, "SELECT secreto_ref, vence FROM m08_mp_vinculos WHERE version=1")!;

  c.e.estado.ahora = Number(v1.vence) - 86_400_000;
  c.control.limitar = "30";
  assert.deepEqual(await c.comp.vinculos.renovarProximos(7 * 86_400_000), [{ resultado: "bloqueado", motivo: "renovacion_aplazada" }]);
  assert.equal(c.comp.vinculos.estadoPropio(HIST).estado, "activo", "un 429 explícito no suspende el vínculo");
  assert.equal(c.comp.custodia.leer(String(v1.secreto_ref)) !== null, true);
  c.control.limitar = null;
  assert.deepEqual(await c.comp.vinculos.renovarProximos(7 * 86_400_000), [{ resultado: "habilitado", version: 2 }]);
  assert.equal(c.comp.custodia.leer(String(v1.secreto_ref)), null, "la generación sustituida pierde su material");
  assert.equal(JSON.parse(c.e.mp.llamadas.at(-1)!.cuerpo!).refresh_token, "renov-1");
  assert.equal(fila(c, "SELECT estado FROM m08_mp_vinculos WHERE version=1")?.estado, "sustituido");
  assert.deepEqual(await c.comp.vinculos.renovarProximos(7 * 86_400_000), [], "la nueva generación no vence pronto");

  // Caída en plena renovación: tras reiniciar se suspende y no se reintenta con material dudoso.
  c.e.db.prepare("UPDATE m08_mp_vinculos SET estado='renovando' WHERE version=2").run();
  const reiniciado = c.sobre(c.e.abrirConexion());
  const r = await reiniciado.ciclo();
  assert.equal(r.renovacionesSuspendidas, 1);
  assert.equal(reiniciado.vinculos.estadoPropio(HIST).estado, "suspendido");
  assert.throws(() => reiniciado.vinculos.iniciarPropio(HIST), { message: "conflicto" }, "suspendido exige revocar antes");

  const v2 = fila(c, "SELECT secreto_ref FROM m08_mp_vinculos WHERE version=2")!;
  reiniciado.vinculos.revocarPropio(HIST);
  reiniciado.vinculos.revocarPropio(HIST);
  assert.equal(reiniciado.vinculos.estadoPropio(HIST).estado, "sin_vinculo");
  assert.equal(c.comp.custodia.leer(String(v2.secreto_ref)), null);
  assert.equal(fila(c, "SELECT estado FROM m08_mp_vinculos WHERE version=2")?.estado, "revocado");

  const huerfana = c.comp.custodia.guardar(JSON.stringify({ acceso: "x", renovacion: "y" }), "credencial");
  assert.equal((await c.comp.ciclo()).custodia.credenciales, 0, "en gracia: puede estar en vuelo");
  c.e.estado.ahora += 300_000;
  assert.equal((await c.comp.ciclo()).custodia.credenciales, 1);
  assert.equal(c.comp.custodia.leer(huerfana), null);

  // Sin titularidad M02 vigente no hay vínculo ni lectura de estado.
  c.control.titulares.delete("hist");
  assert.throws(() => c.comp.vinculos.iniciarPropio(HIST), { message: "no_encontrado" });
  assert.throws(() => c.comp.vinculos.estadoPropio(HIST), { message: "no_encontrado" });
});
