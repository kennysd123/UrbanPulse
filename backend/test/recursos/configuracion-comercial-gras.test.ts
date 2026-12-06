// A1 · Tarea 1.1 (M03): específicos versionados por recurso, herencia, restricciones M02 y unidades.
// Suite modular aislada sobre SQLite privada v5 + delta M02/M03 no registrado; no acredita la composición A4.

import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { abrirBaseHttps, enEscritura } from "../../src/piloto/infraestructura/base-https.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { GestionRecursosHttps } from "../../src/recursos/aplicacion/gestion-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { RepositorioEspacioCf01 } from "../../src/recursos/infraestructura/repositorio-espacio-cf01.js";
import { ErrorComercialGras, GestionPoliticaComercialGras } from "../../src/establecimientos/aplicacion/politica-comercial-gras.js";
import {
  AmbitoComercialSqlite, RepositorioPoliticaComercialGrasSql,
} from "../../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { MIGRACION_POLITICA_COMERCIAL_GRAS } from "../../src/establecimientos/infraestructura/migracion-politica-comercial-gras.js";
import { civilLimaAMs, type PoliticaGras } from "../../src/establecimientos/dominio/politica-comercial-gras.js";
import {
  interpretarConfiguracionPut, politicaEfectiva, resolverUnidades, type EspecificosGras,
} from "../../src/recursos/dominio/configuracion-comercial-gras.js";
import {
  GestionConfiguracionComercialGras, politicasAfectadas, unidadesDeSeleccion,
} from "../../src/recursos/aplicacion/configuracion-comercial-gras.js";
import { RepositorioConfiguracionComercialGrasSql } from "../../src/recursos/infraestructura/repositorio-configuracion-comercial-gras-sql.js";
import { MIGRACION_CONFIGURACION_COMERCIAL_GRAS } from "../../src/recursos/infraestructura/migracion-configuracion-comercial-gras.js";
import { crearHttpConfiguracionComercialGras } from "../../src/recursos/presentacion/http-configuracion-comercial-gras.js";

const AHORA = Date.parse("2026-12-05T12:00:00Z");
const ORIGEN = "https://127.0.0.1:5191";
const diurna = { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 } as const;
const nocturna = { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 12000 } as const;
const pb3000 = { tipo: "porcentaje_pb", valor: 3000 } as const;
const politicaPut = (extra: Record<string, unknown> = {}) => ({ revisionEsperada: null, vigenteDesde: "2026-12-05T08:00:00",
  modalidadPago: "eleccion", adelanto: pb3000, franjas: [diurna, nocturna], ...extra });
const configPut = (extra: Record<string, unknown> = {}) => ({ revisionEsperada: null, vigenteDesde: "2026-12-05T09:00:00",
  modalidadPago: null, adelanto: null, franjas: null, ...extra });
const general = (extra: Partial<PoliticaGras> = {}): PoliticaGras =>
  ({ modalidadPago: "eleccion", adelanto: pb3000, franjas: [diurna, nocturna], ...extra });
const especifico = (extra: Partial<EspecificosGras> = {}): EspecificosGras =>
  ({ modalidadPago: null, adelanto: null, franjas: null, ...extra });

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-a1-m03-"));
  return dir;
}

async function fixture(t: TestContext) {
  const dir = temporal(t);
  const db = abrirBaseHttps(join(dir, "piloto.sqlite"));
  db.exec(MIGRACION_POLITICA_COMERCIAL_GRAS + MIGRACION_CONFIGURACION_COMERCIAL_GRAS);
  t.after(() => { if (db.isOpen) db.close(); rmSync(dir, { recursive: true, force: true }); });
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, () => AHORA, 3_600_000);
  const sesion = async (nombre: string, rol: "propietario" | "cliente") => {
    const datos = { correo: `${nombre}@example.test`, contrasena: randomBytes(24).toString("base64url") };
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
  const recursos = new GestionRecursosHttps(acceso, repoEst, new RepositorioRecursosHttps(db), randomUUID);
  const establecimiento = (token: string) => gestionEst.alta(token, {
    nombrePublico: "Cancha M03", categoria: "cancha", ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. M03 1" },
  }).establecimientoId;
  const recurso = (token: string, est: string) => recursos.alta(token, est, { nombre: "Gras " + randomUUID().slice(0, 4) }).recurso.recursoId;
  const est = establecimiento(p1.token);
  const rec = recurso(p1.token, est);
  const ambito = new AmbitoComercialSqlite(db);
  const repoM02 = new RepositorioPoliticaComercialGrasSql(db, ambito);
  const repoM03 = new RepositorioConfiguracionComercialGrasSql(db, ambito);
  const politicas = new GestionPoliticaComercialGras(acceso, ambito, repoM02, () => AHORA);
  const gestion = new GestionConfiguracionComercialGras(acceso, ambito, repoM03, repoM02, () => AHORA);
  const filas = () => db.prepare("SELECT * FROM m03_a_configuraciones_gras ORDER BY recurso_id, revision").all();
  return { db, acceso, p1, p2, cliente, est, rec, establecimiento, recurso, ambito, repoM02, repoM03, politicas, gestion, filas };
}

test("Dominio M03: DTO con null heredable, coherencia interna y precedencia por campo con restricciones M02", () => {
  const ok = interpretarConfiguracionPut(configPut({ modalidadPago: "total", franjas: [diurna] }));
  assert.deepEqual(ok?.especificos, { modalidadPago: "total", adelanto: null, franjas: [diurna] });
  assert.ok(interpretarConfiguracionPut(configPut()));
  for (const invalido of [
    configPut({ modalidadPago: "total", adelanto: pb3000 }), configPut({ modalidadPago: "credito" }),
    configPut({ franjas: [] }), configPut({ adelanto: { tipo: "porcentaje_pb", valor: 0 } }),
    configPut({ vigenteDesde: "2026-12-05T09:15:00" }), { ...configPut(), extra: null },
    Object.fromEntries(Object.entries(configPut()).filter(([k]) => k !== "adelanto")),
  ]) assert.equal(interpretarConfiguracionPut(invalido), undefined, JSON.stringify(invalido));

  // Herencia completa: sin específico rige M02.
  assert.deepEqual(politicaEfectiva(general(), null), { ok: true, politica: general() });
  assert.deepEqual(politicaEfectiva(general(), especifico()), { ok: true, politica: general() });
  // Sobrescritura parcial: modalidad total desde elección elimina el adelanto; franjas como conjunto completo.
  assert.deepEqual(politicaEfectiva(general(), especifico({ modalidadPago: "total", franjas: [diurna] })),
    { ok: true, politica: { modalidadPago: "total", adelanto: null, franjas: [diurna] } });
  // Adelanto específico reemplaza el par completo; modalidad adelanto hereda el par M02.
  assert.deepEqual(politicaEfectiva(general(), especifico({ adelanto: { tipo: "fijo", valor: 500 } })).ok, true);
  assert.deepEqual(politicaEfectiva(general(), especifico({ modalidadPago: "adelanto" })),
    { ok: true, politica: { modalidadPago: "adelanto", adelanto: pb3000, franjas: [diurna, nocturna] } });
  // Restricciones obligatorias: las opciones de M02 acotan la modalidad específica.
  const total = general({ modalidadPago: "total", adelanto: null });
  assert.deepEqual(politicaEfectiva(total, especifico({ modalidadPago: "eleccion", adelanto: pb3000 })), { ok: false, motivo: "restriccion_comercial" });
  assert.deepEqual(politicaEfectiva(total, especifico({ modalidadPago: "adelanto", adelanto: pb3000 })), { ok: false, motivo: "restriccion_comercial" });
  assert.deepEqual(politicaEfectiva(total, especifico({ adelanto: pb3000 })), { ok: false, motivo: "restriccion_comercial" });
  assert.deepEqual(politicaEfectiva(general({ modalidadPago: "adelanto" }), especifico({ modalidadPago: "eleccion" })),
    { ok: false, motivo: "restriccion_comercial" });
  assert.deepEqual(politicaEfectiva(general({ modalidadPago: "adelanto" }), especifico({ modalidadPago: "total" })),
    { ok: false, motivo: "restriccion_comercial" });
  assert.deepEqual(politicaEfectiva(total, especifico({ franjas: [nocturna] })).ok, true);
});

test("Unidades M03: una revisión espacial por selección; cambio a mitad, ambigüedad y ausencia", () => {
  const revs = [
    { revision: 1, desde: 0, asignaciones: [{ recursoId: "gras-01", unidades: ["u-b", "u-a"] }] },
    { revision: 2, desde: 10_000, asignaciones: [{ recursoId: "gras-01", unidades: ["u-c"] }, { recursoId: "gras-02", unidades: ["u-d"] }] },
  ];
  assert.deepEqual(resolverUnidades(revs, "gras-01", 0, 10_000), { estado: "resuelta", revision: 1, unidades: ["u-a", "u-b"] });
  assert.deepEqual(resolverUnidades(revs, "gras-01", 10_000, 20_000), { estado: "resuelta", revision: 2, unidades: ["u-c"] });
  assert.deepEqual(resolverUnidades(revs, "gras-01", 5_000, 15_000), { estado: "cambio" });
  assert.deepEqual(resolverUnidades(revs, "gras-02", 0, 5_000), { estado: "ausente" });
  assert.deepEqual(resolverUnidades([], "gras-01", 0, 5_000), { estado: "ausente" });
  assert.deepEqual(resolverUnidades([{ revision: 1, desde: 0, asignaciones: [{ recursoId: "gras-01", unidades: ["u", "u"] }] }],
    "gras-01", 0, 5_000), { estado: "ambigua" });
  assert.deepEqual(resolverUnidades([{ revision: 1, desde: 0, asignaciones: [{ recursoId: "gras-01", unidades: [] }] }],
    "gras-01", 0, 5_000), { estado: "ambigua" });
  assert.deepEqual(resolverUnidades(revs, "gras-01", 5_000, 5_000), { estado: "ambigua" });
});

test("Titular configura con herencia, null limpia el override y el historial se preserva", async t => {
  const f = await fixture(t);
  assert.throws(() => f.gestion.leer(f.p1.token, f.rec),
    (e: unknown) => e instanceof ErrorComercialGras && e.estado === 404 && e.codigo === "politica_no_registrada");
  assert.throws(() => f.gestion.guardar(f.p1.token, f.rec, configPut()),
    (e: unknown) => e instanceof ErrorComercialGras && e.estado === 409 && e.codigo === "politica_no_registrada");
  f.politicas.guardar(f.p1.token, f.est, politicaPut());

  const vacia = f.gestion.leer(f.p1.token, f.rec);
  assert.deepEqual(vacia, { recursoId: f.rec, revision: null, vigenteDesde: null,
    heredado: { modalidadPago: "eleccion", adelanto: pb3000, franjas: [diurna, nocturna] }, especifico: null });

  const alta = f.gestion.guardar(f.p1.token, f.rec, configPut({ modalidadPago: "total", franjas: [{ ...diurna, tarifaCentimos: 9900 }] }));
  assert.equal(alta.estado, 201);
  assert.deepEqual(alta.cuerpo.especifico, { modalidadPago: "total", adelanto: null, franjas: [{ ...diurna, tarifaCentimos: 9900 }] });
  const limpia = f.gestion.guardar(f.p1.token, f.rec, configPut({ revisionEsperada: 1, vigenteDesde: "2026-12-06T09:00:00" }));
  assert.equal(limpia.estado, 200);
  assert.deepEqual(limpia.cuerpo.especifico, { modalidadPago: null, adelanto: null, franjas: null });
  assert.deepEqual(f.gestion.leer(f.p1.token, f.rec), limpia.cuerpo);
  const filas = f.filas();
  assert.equal(filas.length, 2);
  assert.match(String(filas[0].especificos_json), /"modalidadPago":"total"/);
  assert.ok(filas.every(fila => fila.hasta_ms === null && fila.actor_id === f.p1.id));
});

test("Restricciones, vigencias, titularidad y recurso ajeno se rechazan sin sustituir la última revisión", async t => {
  const f = await fixture(t);
  f.politicas.guardar(f.p1.token, f.est, politicaPut({ modalidadPago: "total", adelanto: null }));
  const rechazo = (accion: () => unknown, estado: number, codigo?: string) => assert.throws(accion, (e: unknown) =>
    e instanceof ErrorComercialGras && e.estado === estado && e.codigo === codigo);
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ modalidadPago: "eleccion", adelanto: pb3000 })), 409, "restriccion_comercial");
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ adelanto: pb3000 })), 409, "restriccion_comercial");
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ vigenteDesde: "2026-12-05T06:00:00" })), 409, "vigencia_invalida");
  assert.equal(f.filas().length, 0);
  assert.equal(f.gestion.guardar(f.p1.token, f.rec, configPut({ franjas: [nocturna] })).estado, 201);
  const integra = JSON.stringify(f.filas());
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ revisionEsperada: 1 })), 409, "vigencia_invalida");
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ vigenteDesde: "2026-12-06T09:00:00" })), 409, "revision_desactualizada");
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, { ...configPut({ revisionEsperada: 1 }), sobra: 1 }), 400);

  // Un recurso de otro titular y la pérdida de titularidad responden 404 neutral.
  const est2 = f.establecimiento(f.p2.token);
  const rec2 = f.recurso(f.p2.token, est2);
  rechazo(() => f.gestion.leer(f.p1.token, rec2), 404);
  rechazo(() => f.gestion.guardar(f.p1.token, rec2, configPut()), 404);
  rechazo(() => f.gestion.leer(f.cliente.token, f.rec), 403);
  f.db.prepare("UPDATE establecimientos_titularidad SET titular_id=?, fecha=? WHERE establecimiento_id=?").run(f.p2.id, AHORA + 1, f.est);
  rechazo(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ revisionEsperada: 1, vigenteDesde: "2026-12-06T09:00:00" })), 404);
  assert.equal(JSON.stringify(f.filas()), integra);
  assert.equal(f.gestion.guardar(f.p2.token, f.rec, configPut({ revisionEsperada: 1, vigenteDesde: "2026-12-06T09:00:00" })).estado, 200);
  f.db.prepare("UPDATE establecimientos SET estado='retirado' WHERE id=?").run(f.est);
  rechazo(() => f.gestion.guardar(f.p2.token, f.rec, configPut({ revisionEsperada: 2, vigenteDesde: "2026-12-07T09:00:00" })),
    409, "establecimiento_retirado");
});

test("El específico respeta también revisiones M02 futuras que gobernarán su vigencia", async t => {
  const f = await fixture(t);
  f.politicas.guardar(f.p1.token, f.est, politicaPut());
  f.politicas.guardar(f.p1.token, f.est, politicaPut({ revisionEsperada: 1, vigenteDesde: "2026-12-10T00:00:00",
    modalidadPago: "total", adelanto: null }));
  const politicas = f.ambito.leer(c => f.repoM02.politicas(c, f.est));
  assert.deepEqual(politicasAfectadas(politicas, civilLimaAMs("2026-12-06", 0)!).map(p => p.revision), [1, 2]);
  assert.deepEqual(politicasAfectadas(politicas, civilLimaAMs("2026-12-11", 0)!).map(p => p.revision), [2]);
  assert.throws(() => f.gestion.guardar(f.p1.token, f.rec, configPut({ modalidadPago: "adelanto" })),
    (e: unknown) => e instanceof ErrorComercialGras && e.codigo === "restriccion_comercial");
  assert.equal(f.gestion.guardar(f.p1.token, f.rec, configPut({ modalidadPago: "total" })).estado, 201);
});

test("Unidades M03 desde la configuración espacial versionada del establecimiento", async t => {
  const f = await fixture(t);
  const espacio = new RepositorioEspacioCf01(f.db);
  enEscritura(f.db, () => {
    espacio.guardar(f.est, { revision: 1, desde: 0, asignaciones: [{ recursoId: f.rec, unidades: ["u-2", "u-1"] }] },
      ["u-1", "u-2"], f.p1.id, AHORA, "p1");
    espacio.guardar(f.est, { revision: 2, desde: AHORA + 7_200_000, asignaciones: [{ recursoId: f.rec, unidades: ["u-1"] }] },
      [], f.p1.id, AHORA, "p2");
  });
  f.ambito.leer(corte => {
    const consulta = (inicioMs: number, finMs: number) => unidadesDeSeleccion(f.repoM03, corte,
      { establecimientoId: f.est, recursoId: f.rec, inicioMs, finMs });
    assert.deepEqual(consulta(AHORA, AHORA + 3_600_000), { estado: "resuelta", revision: 1, unidades: ["u-1", "u-2"] });
    assert.deepEqual(consulta(AHORA + 3_600_000, AHORA + 10_800_000), { estado: "cambio" });
    assert.deepEqual(consulta(AHORA + 7_200_000, AHORA + 10_800_000), { estado: "resuelta", revision: 2, unidades: ["u-1"] });
    assert.deepEqual(f.repoM03.recurso(corte, f.rec), { recursoId: f.rec, establecimientoId: f.est, modalidad: "gras_sintetico", activo: false });
    assert.equal(f.repoM03.recurso(corte, "no-existe"), null);
  });
});

test("HTTP M03: sesión, Origin, DTO, 201/200, 404 neutral y 409 distinguible", async t => {
  const f = await fixture(t);
  f.politicas.guardar(f.p1.token, f.est, politicaPut());
  const manejar = crearHttpConfiguracionComercialGras(f.gestion, ORIGEN);
  const srv = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    if (!await manejar(req, res)) { res.statusCode = 418; res.end(); }
  });
  await new Promise<void>(r => srv.listen(0, "127.0.0.1", r));
  t.after(() => new Promise<void>(r => { srv.closeAllConnections(); srv.close(() => r()); }));
  const { port } = srv.address() as AddressInfo;
  const http = (metodo: string, ruta: string, token?: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) =>
    new Promise<{ estado: number; allow?: string; cuerpo: any }>((ok, ko) => {
      const datos = cuerpo === undefined ? undefined : JSON.stringify(cuerpo);
      const req = request({ agent: false, host: "127.0.0.1", port, method: metodo, path: ruta, headers: {
        ...(token ? { cookie: `__Host-urbanpulse_sesion=${token}` } : {}),
        ...(datos ? { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(datos) } : {}),
        ...(metodo === "PUT" ? { origin: ORIGEN } : {}), ...cabeceras,
      } }, res => {
        const partes: Buffer[] = [];
        res.on("data", p => partes.push(p));
        res.on("end", () => ok({ estado: res.statusCode ?? 0, allow: res.headers.allow,
          cuerpo: partes.length ? JSON.parse(Buffer.concat(partes).toString("utf8")) : undefined }));
      });
      req.on("error", ko);
      req.end(datos);
    });
  const ruta = `/api/v1/recursos/${f.rec}/configuracion-comercial-gras`;
  assert.equal((await http("GET", ruta)).estado, 401);
  assert.equal((await http("GET", ruta, f.cliente.token)).estado, 403);
  assert.deepEqual([(await http("PATCH", ruta, f.p1.token)).estado, (await http("PATCH", ruta, f.p1.token)).allow], [405, "GET, PUT"]);
  assert.equal((await http("PUT", ruta, f.p1.token, configPut(), { origin: "https://otro.test" })).estado, 403);
  assert.equal((await http("PUT", ruta, f.p1.token, { ...configPut(), x: 1 })).estado, 400);
  const creada = await http("PUT", ruta, f.p1.token, configPut({ modalidadPago: "adelanto" }));
  assert.equal(creada.estado, 201);
  assert.equal(creada.cuerpo.revision, 1);
  assert.equal((await http("PUT", ruta, f.p1.token, configPut({ revisionEsperada: 1, vigenteDesde: "2026-12-07T09:00:00" }))).estado, 200);
  const conflicto = await http("PUT", ruta, f.p1.token, configPut({ revisionEsperada: 1, vigenteDesde: "2026-12-08T09:00:00" }));
  assert.deepEqual([conflicto.estado, conflicto.cuerpo.error], [409, "revision_desactualizada"]);
  const ajeno = await http("GET", ruta, f.p2.token);
  const inexistente = await http("GET", "/api/v1/recursos/no-existe/configuracion-comercial-gras", f.p2.token);
  assert.equal(ajeno.estado, 404);
  assert.deepEqual(ajeno.cuerpo, inexistente.cuerpo);
});
