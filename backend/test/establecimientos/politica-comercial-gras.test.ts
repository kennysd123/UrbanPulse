// A1 · Tarea 1.1 (M02): titularidad, revisiones, vigencias y restricciones de la política comercial de gras.
// Suite modular aislada sobre SQLite privada v5 + delta M02/M03 no registrado; no acredita la composición A4.

import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { abrirBaseHttps } from "../../src/piloto/infraestructura/base-https.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import {
  civilLimaAMs, finDeVigencia, interpretarFranjas, interpretarPoliticaPut, interpretarVigencia, partesLima,
  revisionAplicable, textoVigencia, validarNuevaRevision,
} from "../../src/establecimientos/dominio/politica-comercial-gras.js";
import {
  ErrorComercialGras, GestionPoliticaComercialGras, type Corte, type Escritura,
} from "../../src/establecimientos/aplicacion/politica-comercial-gras.js";
import {
  AmbitoComercialSqlite, RepositorioPoliticaComercialGrasSql,
} from "../../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { MIGRACION_POLITICA_COMERCIAL_GRAS } from "../../src/establecimientos/infraestructura/migracion-politica-comercial-gras.js";
import { MIGRACION_CONFIGURACION_COMERCIAL_GRAS } from "../../src/recursos/infraestructura/migracion-configuracion-comercial-gras.js";
import {
  crearHttpPoliticaComercialGras, LIMITE_CUERPO_COMERCIAL_GRAS, leerJsonComercial,
} from "../../src/establecimientos/presentacion/http-politica-comercial-gras.js";
import { PassThrough } from "node:stream";

const AHORA = Date.parse("2026-12-05T12:00:00Z"); // 07:00 America/Lima
const ORIGEN = "https://127.0.0.1:5191";
const franjasBase = [
  { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
  { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 12000 },
];
const put = (extra: Record<string, unknown> = {}) => ({
  revisionEsperada: null, vigenteDesde: "2026-12-05T08:00:00", modalidadPago: "eleccion",
  adelanto: { tipo: "porcentaje_pb", valor: 3000 }, franjas: franjasBase, ...extra,
});

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-a1-m02-"));
  return dir;
}

const credenciales = (nombre: string) => ({ correo: `${nombre}@example.test`, contrasena: randomBytes(24).toString("base64url") });

async function fixture(t: TestContext) {
  const ruta = join(temporal(t), "piloto.sqlite");
  const db = abrirBaseHttps(ruta);
  db.exec(MIGRACION_POLITICA_COMERCIAL_GRAS + MIGRACION_CONFIGURACION_COMERCIAL_GRAS);
  t.after(() => { if (db.isOpen) db.close(); rmSync(dirname(ruta), { recursive: true, force: true }); });
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, () => AHORA, 3_600_000);
  const sesion = async (nombre: string, rol: "propietario" | "cliente") => {
    const datos = credenciales(nombre);
    if (rol === "cliente") await acceso.registrar(datos);
    else assert.equal(await acceso.aprovisionar(datos, rol, "operador-a1"), true);
    const s = await acceso.iniciar(datos);
    assert.ok(s);
    return { token: s.token, id: s.principal.usuarioId };
  };
  const p1 = await sesion("p1", "propietario");
  const p2 = await sesion("p2", "propietario");
  const cliente = await sesion("cliente", "cliente");
  const repoEst = new RepositorioEstablecimientosHttps(db);
  const gestionEst = new GestionEstablecimientos(acceso, repoEst, randomUUID, () => AHORA);
  const alta = (token: string, categoria: "cancha" | "karaoke" = "cancha") => gestionEst.alta(token, {
    nombrePublico: "Cancha A1", categoria, ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. Prueba 100" },
  }).establecimientoId;
  const est = alta(p1.token);
  let reloj = AHORA;
  const ambito = new AmbitoComercialSqlite(db);
  const repo = new RepositorioPoliticaComercialGrasSql(db, ambito);
  const gestion = new GestionPoliticaComercialGras(acceso, ambito, repo, () => reloj);
  const transferir = (establecimientoId: string, a: string) => db.prepare(
    "UPDATE establecimientos_titularidad SET titular_id=?, referencia=?, fecha=? WHERE establecimiento_id=?",
  ).run(a, "transferencia-" + randomUUID(), AHORA + 1, establecimientoId);
  const filas = () => db.prepare("SELECT * FROM m02_a_politicas_gras ORDER BY establecimiento_id, revision").all();
  return { db, ruta, acceso, p1, p2, cliente, est, alta, ambito, repo, gestion, transferir, filas,
    avanzar: (ms: number) => { reloj += ms; } };
}

function servidor(t: TestContext, manejador: (req: IncomingMessage, res: ServerResponse) => Promise<boolean>) {
  const srv = createServer(async (req, res) => {
    if (!await manejador(req, res)) { res.statusCode = 418; res.end(); }
  });
  t.after(() => new Promise<void>(r => { srv.closeAllConnections(); srv.close(() => r()); }));
  return new Promise<(m: string, ruta: string, o?: { token?: string; cuerpo?: unknown; cabeceras?: Record<string, string> }) =>
    Promise<{ estado: number; cabeceras: IncomingMessage["headers"]; cuerpo: any }>>(resolve => {
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as AddressInfo;
      resolve((metodo, ruta, o = {}) => new Promise((ok, ko) => {
        const datos = o.cuerpo === undefined ? undefined : typeof o.cuerpo === "string" ? o.cuerpo : JSON.stringify(o.cuerpo);
        const req = request({ agent: false, host: "127.0.0.1", port, method: metodo, path: ruta, headers: {
          ...(o.token ? { cookie: `__Host-urbanpulse_sesion=${o.token}` } : {}),
          ...(datos !== undefined ? { "content-type": "application/json", "content-length": Buffer.byteLength(datos) } : {}),
          ...(metodo === "PUT" ? { origin: ORIGEN } : {}), ...o.cabeceras,
        } }, res => {
          const partes: Buffer[] = [];
          res.on("data", p => partes.push(p));
          res.on("end", () => {
            const texto = Buffer.concat(partes).toString("utf8");
            ok({ estado: res.statusCode ?? 0, cabeceras: res.headers, cuerpo: texto ? JSON.parse(texto) : undefined });
          });
        });
        req.on("error", ko);
        req.end(datos);
      }));
    });
  });
}

test("Dominio M02: DTO cerrado, franjas, adelanto DF-M08 y coherencia de modalidad", () => {
  const ok = interpretarPoliticaPut(put());
  assert.ok(ok);
  assert.equal(ok.politica.modalidadPago, "eleccion");
  assert.deepEqual(ok.politica.franjas.map(f => f.inicioHora), ["06:00", "18:00"]);
  assert.ok(interpretarPoliticaPut(put({ modalidadPago: "total", adelanto: null })));
  assert.ok(interpretarPoliticaPut(put({ modalidadPago: "adelanto", adelanto: { tipo: "fijo", valor: 1 } })));
  assert.ok(interpretarPoliticaPut(put({ adelanto: { tipo: "porcentaje_pb", valor: 10000 } })));
  const invalidos: Record<string, unknown>[] = [
    { ...put(), extra: 1 },
    Object.fromEntries(Object.entries(put()).filter(([k]) => k !== "franjas")),
    put({ vigenteDesde: "2026-12-05T08:30:00" }),
    put({ vigenteDesde: "2026-02-30T08:00:00" }),
    put({ vigenteDesde: "2026-12-05 08:00:00" }),
    put({ revisionEsperada: 0 }),
    put({ revisionEsperada: "1" }),
    put({ revisionEsperada: -0 }),
    put({ modalidadPago: "total" }),
    put({ modalidadPago: "adelanto", adelanto: null }),
    put({ modalidadPago: "credito" }),
    put({ adelanto: { tipo: "porcentaje_pb", valor: 10001 } }),
    put({ adelanto: { tipo: "porcentaje_pb", valor: 0 } }),
    put({ adelanto: { tipo: "fijo", valor: 1.5 } }),
    put({ adelanto: { tipo: "fijo", valor: Number.MAX_SAFE_INTEGER + 1 } }),
    put({ adelanto: { tipo: "fijo", valor: 100, extra: true } }),
    put({ franjas: [] }),
    put({ franjas: Array.from({ length: 25 }, () => franjasBase[0]) }),
    put({ franjas: [franjasBase[0], { ...franjasBase[0], inicioHora: "17:00", finHora: "19:00" }] }),
    put({ franjas: [{ ...franjasBase[1], cruceMedianoche: false }] }),
    put({ franjas: [{ ...franjasBase[0], finHora: "06:00" }] }),
    put({ franjas: [{ ...franjasBase[0], tarifaCentimos: 0 }] }),
    put({ franjas: [{ ...franjasBase[0], tarifaCentimos: "8000" }] }),
    put({ franjas: [{ ...franjasBase[0], tarifaCentimos: Number.MAX_SAFE_INTEGER + 2 }] }),
    put({ franjas: [{ ...franjasBase[0], inicioHora: "06:30" }] }),
    put({ franjas: [{ ...franjasBase[0], tipo: "tarde" }] }),
  ];
  for (const entrada of invalidos) assert.equal(interpretarPoliticaPut(entrada), undefined, JSON.stringify(entrada));
  assert.equal(interpretarPoliticaPut(Object.assign(Object.create(null), put())), undefined);
  assert.ok(interpretarFranjas([{ ...franjasBase[0], tarifaCentimos: Number.MAX_SAFE_INTEGER }]));
});

test("Tiempo civil America/Lima: conversión exacta, ida y vuelta, medianoche y vigencias semiabiertas", () => {
  assert.equal(civilLimaAMs("2026-12-05", 23), 1796529600000);
  assert.equal(civilLimaAMs("2026-12-06", 0), 1796533200000);
  assert.equal(textoVigencia(1796533200000), "2026-12-06T00:00:00");
  assert.deepEqual(partesLima(1796533200000 - 1), { fecha: "2026-12-05", hora: 23, minuto: 59, segundo: 59 });
  assert.equal(civilLimaAMs("2026-12-32", 0), undefined);
  assert.equal(civilLimaAMs("2026-12-05", 24), undefined);
  assert.equal(interpretarVigencia("2028-02-29T00:00:00")?.fecha, "2028-02-29");
  assert.equal(interpretarVigencia("2027-02-29T00:00:00"), undefined);
  const revs = [{ revision: 1, desdeMs: 1000 }, { revision: 2, desdeMs: 5000 }];
  assert.equal(revisionAplicable(revs, 999), undefined);
  assert.equal(revisionAplicable(revs, 1000)?.revision, 1);
  assert.equal(revisionAplicable(revs, 4999)?.revision, 1);
  assert.equal(revisionAplicable(revs, 5000)?.revision, 2);
  assert.equal(finDeVigencia(revs, 1000), 5000);
  assert.equal(finDeVigencia(revs, 5000), null);
  assert.equal(validarNuevaRevision(undefined, null, 2000, 2000), undefined);
  assert.equal(validarNuevaRevision(undefined, 1, 2000, 1000), "revision_desactualizada");
  assert.equal(validarNuevaRevision({ revision: 1, desdeMs: 3000 }, null, 4000, 1000), "revision_desactualizada");
  assert.equal(validarNuevaRevision({ revision: 1, desdeMs: 3000 }, 1, 3000, 1000), "vigencia_invalida");
  assert.equal(validarNuevaRevision({ revision: 1, desdeMs: 3000 }, 1, 4000, 4001), "vigencia_invalida");
});

test("Delta M02/M03 sobre copia v5 privada: sin registrar versión, FK, CHECK y unicidad de vigencia", async t => {
  const f = await fixture(t);
  assert.equal(f.db.prepare("PRAGMA user_version").get()?.user_version, 5);
  assert.equal(f.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  for (const tabla of ["m02_a_politicas_gras", "m03_a_configuraciones_gras"]) {
    assert.match(String(f.db.prepare("SELECT sql FROM sqlite_master WHERE name=?").get(tabla)?.sql), /STRICT$/);
  }
  const insertar = f.db.prepare("INSERT INTO m02_a_politicas_gras VALUES (?, ?, ?, ?, '{}', ?, 1)");
  assert.throws(() => insertar.run("inexistente", 1, 10, null, f.p1.id), /FOREIGN KEY/);
  assert.throws(() => insertar.run(f.est, 1, 10, 10, f.p1.id), /CHECK/);
  assert.throws(() => insertar.run(f.est, 0, 10, null, f.p1.id), /CHECK/);
  assert.throws(() => f.db.prepare("INSERT INTO m02_a_politicas_gras VALUES (?, 1, 10, NULL, 'x', ?, 1)").run(f.est, f.p1.id), /CHECK/);
  insertar.run(f.est, 1, 10, null, f.p1.id);
  assert.throws(() => insertar.run(f.est, 2, 10, null, f.p1.id), /UNIQUE/);
  f.db.close();
  const reabierta = abrirBaseHttps(f.ruta);
  try {
    assert.equal(reabierta.prepare("PRAGMA user_version").get()?.user_version, 5);
    assert.equal(reabierta.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
    assert.deepEqual(reabierta.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    reabierta.close();
  }
});

test("Titular registra y versiona; ajeno, cliente y anónimo son rechazados sin efectos", async t => {
  const f = await fixture(t);
  const alta = f.gestion.guardar(f.p1.token, f.est, put());
  assert.equal(alta.estado, 201);
  assert.deepEqual(alta.cuerpo, { establecimientoId: f.est, revision: 1, vigenteDesde: "2026-12-05T08:00:00",
    modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 }, franjas: franjasBase });
  assert.deepEqual(f.gestion.leer(f.p1.token, f.est), alta.cuerpo);
  const antes = JSON.stringify(f.filas());

  const rechazo = (accion: () => unknown, estado: number, codigo?: string) => assert.throws(accion, (e: unknown) =>
    e instanceof ErrorComercialGras && e.estado === estado && e.codigo === codigo);
  rechazo(() => f.gestion.leer(f.p2.token, f.est), 404);
  rechazo(() => f.gestion.guardar(f.p2.token, f.est, put({ revisionEsperada: 1, vigenteDesde: "2026-12-06T08:00:00" })), 404);
  rechazo(() => f.gestion.leer(f.p2.token, "no-existe"), 404);
  rechazo(() => f.gestion.leer(f.cliente.token, f.est), 403);
  rechazo(() => f.gestion.guardar(undefined, f.est, put()), 401);
  rechazo(() => f.gestion.guardar(f.p1.token, f.est, { ...put(), extra: true }), 400);
  assert.equal(JSON.stringify(f.filas()), antes);

  const segunda = f.gestion.guardar(f.p1.token, f.est, put({ revisionEsperada: 1, vigenteDesde: "2026-12-07T18:00:00",
    modalidadPago: "total", adelanto: null }));
  assert.equal(segunda.estado, 200);
  assert.equal(segunda.cuerpo.revision, 2);
  const filas = f.filas();
  assert.equal(filas.length, 2);
  assert.equal(JSON.stringify(filas[0]), JSON.stringify(JSON.parse(antes)[0]), "la revisión anterior se preserva intacta");
  assert.ok(filas.every(fila => fila.hasta_ms === null && fila.actor_id === f.p1.id && fila.registrada_en_ms === AHORA));
  f.ambito.leer(corte => {
    const revs = f.repo.politicas(corte, f.est);
    assert.deepEqual(revs.map(r => [r.revision, r.desdeMs]), [[1, civilLimaAMs("2026-12-05", 8)], [2, civilLimaAMs("2026-12-07", 18)]]);
    assert.equal(revisionAplicable(revs, civilLimaAMs("2026-12-07", 17)!)?.revision, 1);
  });
});

test("Revisión esperada, vigencia no retroactiva y conflictos de escritores concurrentes", async t => {
  const f = await fixture(t);
  const rechazo = (accion: () => unknown, estado: number, codigo?: string) => assert.throws(accion, (e: unknown) =>
    e instanceof ErrorComercialGras && e.estado === estado && e.codigo === codigo);
  rechazo(() => f.gestion.guardar(f.p1.token, f.est, put({ revisionEsperada: 1 })), 409, "revision_desactualizada");
  rechazo(() => f.gestion.guardar(f.p1.token, f.est, put({ vigenteDesde: "2026-12-05T06:00:00" })), 409, "vigencia_invalida");
  assert.equal(f.gestion.guardar(f.p1.token, f.est, put({ vigenteDesde: "2026-12-05T07:00:00" })).estado, 201);
  rechazo(() => f.gestion.guardar(f.p1.token, f.est, put()), 409, "revision_desactualizada");
  rechazo(() => f.gestion.guardar(f.p1.token, f.est, put({ revisionEsperada: 1, vigenteDesde: "2026-12-05T07:00:00" })),
    409, "vigencia_invalida");

  // Dos conexiones independientes leen la revisión 1; la primera escritura gana y la segunda se rechaza.
  const db2 = new DatabaseSync(f.ruta, { timeout: 200, enableForeignKeyConstraints: true });
  t.after(() => { if (db2.isOpen) db2.close(); });
  const ambito2 = new AmbitoComercialSqlite(db2);
  const gestion2 = new GestionPoliticaComercialGras(f.acceso, ambito2, new RepositorioPoliticaComercialGrasSql(db2, ambito2), () => AHORA);
  const leidaA = f.gestion.leer(f.p1.token, f.est).revision;
  const leidaB = gestion2.leer(f.p1.token, f.est).revision;
  assert.equal(leidaA, 1);
  assert.equal(leidaB, 1);
  assert.equal(gestion2.guardar(f.p1.token, f.est, put({ revisionEsperada: leidaB, vigenteDesde: "2026-12-06T07:00:00" })).estado, 200);
  rechazo(() => f.gestion.guardar(f.p1.token, f.est, put({ revisionEsperada: leidaA, vigenteDesde: "2026-12-06T09:00:00" })),
    409, "revision_desactualizada");
  assert.equal(f.filas().length, 2);

  // Contención: otro escritor retiene el bloqueo; la escritura falla sin efectos parciales (503 en HTTP).
  db2.exec("BEGIN IMMEDIATE");
  const http = await servidor(t, crearHttpPoliticaComercialGras(f.gestion, ORIGEN));
  const contendida = await http("PUT", `/api/v1/establecimientos/${f.est}/politica-comercial-gras`,
    { token: f.p1.token, cuerpo: put({ revisionEsperada: 2, vigenteDesde: "2026-12-08T07:00:00" }) });
  db2.exec("ROLLBACK");
  db2.close();
  assert.equal(contendida.estado, 503);
  assert.equal(f.db.isTransaction, false);
  assert.equal(f.filas().length, 2);
});

test("Titular P1 → P2: la titularidad se revalida en la escritura y la revisión de titular cambia", async t => {
  const f = await fixture(t);
  f.gestion.guardar(f.p1.token, f.est, put());
  const antes = f.ambito.leer(corte => f.repo.titular(corte, f.est));
  f.transferir(f.est, f.p2.id);
  const despues = f.ambito.leer(corte => f.repo.titular(corte, f.est));
  assert.equal(antes?.propietarioId, f.p1.id);
  assert.equal(despues?.propietarioId, f.p2.id);
  assert.notEqual(antes?.revisionTitular, despues?.revisionTitular);
  assert.throws(() => f.gestion.guardar(f.p1.token, f.est, put({ revisionEsperada: 1, vigenteDesde: "2026-12-06T08:00:00" })),
    (e: unknown) => e instanceof ErrorComercialGras && e.estado === 404);
  assert.throws(() => f.gestion.leer(f.p1.token, f.est), (e: unknown) => e instanceof ErrorComercialGras && e.estado === 404);
  assert.equal(f.gestion.guardar(f.p2.token, f.est, put({ revisionEsperada: 1, vigenteDesde: "2026-12-06T08:00:00" })).estado, 200);
  const revs = f.ambito.leer(corte => f.repo.politicas(corte, f.est));
  assert.deepEqual(revs.map(r => r.actorId), [f.p1.id, f.p2.id]);
  assert.deepEqual(revs.map(r => r.revisionTitular), [antes?.revisionTitular, despues?.revisionTitular]);
});

test("Categoría, retiro y ámbito: karaoke y retirado sin efectos; capacidades fabricadas o vencidas se rechazan", async t => {
  const f = await fixture(t);
  const karaoke = f.alta(f.p1.token, "karaoke");
  assert.throws(() => f.gestion.guardar(f.p1.token, karaoke, put()),
    (e: unknown) => e instanceof ErrorComercialGras && e.estado === 409 && e.codigo === "modalidad_incompatible");
  assert.throws(() => f.gestion.leer(f.p1.token, karaoke), (e: unknown) => e instanceof ErrorComercialGras && e.estado === 404);
  assert.throws(() => f.gestion.leer(f.p1.token, f.est),
    (e: unknown) => e instanceof ErrorComercialGras && e.estado === 404 && e.codigo === "politica_no_registrada");
  f.db.prepare("UPDATE establecimientos SET estado='retirado' WHERE id=?").run(f.est);
  assert.throws(() => f.gestion.guardar(f.p1.token, f.est, put()),
    (e: unknown) => e instanceof ErrorComercialGras && e.estado === 409 && e.codigo === "establecimiento_retirado");
  assert.equal(f.filas().length, 0);

  const fabricado = Object.freeze({}) as Corte;
  assert.throws(() => f.repo.titular(fabricado, f.est), /Corte no vigente/);
  const vencido = f.ambito.leer(corte => corte);
  assert.throws(() => f.repo.politicas(vencido, f.est), /Corte no vigente/);
  f.ambito.leer(corte => assert.throws(() => f.repo.registrarPolitica(corte as Escritura, f.est, {
    revision: 1, desdeMs: AHORA, politica: interpretarPoliticaPut(put())!.politica, actorId: f.p1.id, registradaEnMs: AHORA,
    revisionTitular: "0".repeat(64),
  }), /Escritura no vigente/));
  assert.throws(() => f.ambito.leer(() => f.ambito.leer(() => 1)), /anidada/);
  assert.equal(f.db.isTransaction, false);

  // Un fallo dentro de la escritura revierte la fila ya insertada.
  f.db.prepare("UPDATE establecimientos SET estado='borrador' WHERE id=?").run(f.est);
  const fallida = new GestionPoliticaComercialGras(f.acceso, f.ambito, {
    titular: (c, id) => f.repo.titular(c, id), establecimiento: (c, id) => f.repo.establecimiento(c, id),
    politicas: (c, id) => f.repo.politicas(c, id),
    registrarPolitica: (s, id, r) => { f.repo.registrarPolitica(s, id, r); throw new Error("fallo inyectado"); },
  }, () => AHORA);
  assert.throws(() => fallida.guardar(f.p1.token, f.est, put()), /fallo inyectado/);
  assert.equal(f.filas().length, 0);
});

test("HTTP M02: sesión, rol, Origin, DTO cerrado, 201/200, 404 neutral y conflictos distinguibles", async t => {
  const f = await fixture(t);
  const http = await servidor(t, crearHttpPoliticaComercialGras(f.gestion, ORIGEN));
  const ruta = `/api/v1/establecimientos/${f.est}/politica-comercial-gras`;

  const anonimo = await http("GET", ruta);
  assert.equal(anonimo.estado, 401);
  assert.equal(anonimo.cabeceras["www-authenticate"], 'Session realm="UrbanPulse"');
  assert.equal((await http("GET", ruta, { token: f.cliente.token })).estado, 403);
  const metodo = await http("DELETE", ruta, { token: f.p1.token });
  assert.equal(metodo.estado, 405);
  assert.equal(metodo.cabeceras.allow, "GET, PUT");
  assert.equal((await http("PUT", ruta, { token: f.p1.token, cuerpo: put(), cabeceras: { origin: "https://evil.test" } })).estado, 403);
  // D9 (R4): 415 tipo de contenido, 413 cuerpo > 16 384 bytes y 400 entrada inválida, sin escritura.
  const tipo = await http("PUT", ruta, { token: f.p1.token, cuerpo: put(), cabeceras: { "content-type": "text/plain" } });
  assert.deepEqual([tipo.estado, tipo.cuerpo], [415, { error: "tipo_contenido_no_admitido", mensaje: "Se requiere JSON UTF-8." }]);
  const relleno = (bytes: number) => { const base = JSON.stringify({ ...put(), relleno: "" }); return { ...put(), relleno: "x".repeat(bytes - Buffer.byteLength(base)) }; };
  assert.equal(Buffer.byteLength(JSON.stringify(relleno(LIMITE_CUERPO_COMERCIAL_GRAS + 1))), 16_385);
  const grande = await http("PUT", ruta, { token: f.p1.token, cuerpo: relleno(LIMITE_CUERPO_COMERCIAL_GRAS + 1) });
  assert.deepEqual([grande.estado, grande.cuerpo], [413, { error: "solicitud_demasiado_grande", mensaje: "El cuerpo supera el límite permitido." }]);
  const enLimite = await http("PUT", ruta, { token: f.p1.token, cuerpo: relleno(LIMITE_CUERPO_COMERCIAL_GRAS) });
  assert.deepEqual([enLimite.estado, enLimite.cuerpo.error], [400, "solicitud_invalida"], "16 384 bytes pasan el transporte; el DTO cerrado da 400");
  const tipoYTamano = await http("PUT", ruta, { token: f.p1.token, cuerpo: relleno(LIMITE_CUERPO_COMERCIAL_GRAS + 1), cabeceras: { "content-type": "text/plain" } });
  assert.equal(tipoYTamano.estado, 415, "el tipo se evalúa antes que el tamaño (paridad A2)");
  assert.equal((await http("PUT", ruta, { token: f.p1.token, cuerpo: "{" })).estado, 400);
  assert.equal((await http("PUT", ruta, { token: f.p1.token, cuerpo: { ...put(), extra: 1 } })).estado, 400);
  assert.equal((await http("PUT", ruta, { token: f.p1.token, cuerpo: put(), cabeceras: { "x-propietario-id": f.p1.id } })).estado, 400);
  assert.equal((await http("GET", ruta + "?x=1", { token: f.p1.token })).estado, 400);
  const sinPolitica = await http("GET", ruta, { token: f.p1.token });
  assert.deepEqual([sinPolitica.estado, sinPolitica.cuerpo.error], [404, "politica_no_registrada"]);
  assert.equal(f.filas().length, 0);

  const creada = await http("PUT", ruta, { token: f.p1.token, cuerpo: put() });
  assert.equal(creada.estado, 201);
  assert.equal(creada.cabeceras["cache-control"], "no-store");
  assert.equal(creada.cuerpo.revision, 1);
  const actualizada = await http("PUT", ruta, { token: f.p1.token, cuerpo: put({ revisionEsperada: 1, vigenteDesde: "2026-12-09T06:00:00" }) });
  assert.equal(actualizada.estado, 200);
  const conflicto = await http("PUT", ruta, { token: f.p1.token, cuerpo: put({ revisionEsperada: 1, vigenteDesde: "2026-12-10T06:00:00" }) });
  assert.deepEqual([conflicto.estado, conflicto.cuerpo.error], [409, "revision_desactualizada"]);

  const ajeno = await http("GET", ruta, { token: f.p2.token });
  const inexistente = await http("GET", "/api/v1/establecimientos/no-existe/politica-comercial-gras", { token: f.p2.token });
  assert.equal(ajeno.estado, 404);
  assert.deepEqual(ajeno.cuerpo, inexistente.cuerpo);
  assert.equal((await http("GET", "/api/v1/establecimientos/" + "x".repeat(65) + "/politica-comercial-gras", { token: f.p1.token })).estado, 400);
  assert.equal((await http("GET", "/api/v1/establecimientos/otra/ruta", { token: f.p1.token })).estado, 418);
});

test("D9 transporte: el flujo sin Content-Length que supera 16 384 bytes da 413; JSON no UTF-8 da 400", async () => {
  const flujo = (partes: Buffer[], tipo = "application/json; charset=utf-8") => {
    const req = Object.assign(new PassThrough(), { headers: {}, headersDistinct: { "content-type": [tipo] } });
    queueMicrotask(() => { for (const p of partes) req.write(p); req.end(); });
    return leerJsonComercial(req as unknown as IncomingMessage);
  };
  await assert.rejects(flujo([Buffer.alloc(10_000, 0x20), Buffer.alloc(6_385, 0x20)]), (e: any) => e.estado === 413);
  assert.deepEqual(await flujo([Buffer.from('{"a":'), Buffer.alloc(16_370, 0x20), Buffer.from("1}")]), { a: 1 });
  await assert.rejects(flujo([Buffer.from([0x7b, 0xff, 0x7d])]), (e: any) => e.estado === 400);
  await assert.rejects(flujo([Buffer.from("{}")], "application/xml"), (e: any) => e.estado === 415);
});
