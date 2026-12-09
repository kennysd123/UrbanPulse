import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { AccesoUsuarios } from "../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../src/usuarios/infraestructura/secretos-acceso.js";
import { COOKIE_SESION } from "../src/usuarios/presentacion/http-usuarios.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V7 } from "../src/piloto/infraestructura/base-https.js";
import { AutoridadPilotoM04 } from "../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaEsquema, huellaJson } from "../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import type { PoliticaPiloto } from "../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { revisionTitularDe } from "../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { componerInicioComercialGras } from "../src/reservas/infraestructura/composicion-inicio-gras.js";
import type { Actor } from "../src/reservas/aplicacion/puertos-inicio-gras.js";
import { componerPreferenciasMp, type PuertasPreferencias } from "../src/pagos/infraestructura/composicion-preferencias.js";
import type { LectorVigenciaM05 } from "../src/pagos/aplicacion/continuidad-gras.js";
import { aplicarDelta, APP, CLAVE_FIRMA, clavePrueba, REDIRECT } from "./arnes-preferencias.js";
import { CLAVES } from "./arnes-composicion.js";
import { baseTemporal } from "./fixture.js";
import { ProveedorPagosSimulado, type EscenarioPago } from "./proveedor-pagos-simulado.js";

// FUNCTIONAL-CLOSURE-01 · Recorrido E2E M05 → M08 → M05 sobre las composiciones reales (inicio comercial y
// confirmación de M05, ContinuidadGras y Checkout API Payments de M08), SQLite v7 + delta R2B temporal y HTTP local.
// El proveedor es SIMULADO (puerto `Transporte`): ningún resultado acredita pagos de Mercado Pago. Puertas abiertas
// solo aquí, con el simulador; las composiciones operativas las mantienen cerradas por defecto.

const AHORA_BASE = Date.UTC(2026, 11, 5, 18, 0, 0); // 13:00 Lima
const ORIGEN = "https://127.0.0.1";
const BLOQUE = (recurso: string, hora: number) => `g1.${recurso}.2026-12-05.${hora}`;
const BRICK = { token: "ff8080814c11e237014c1ff593b57b4d", medioPago: "visa", emisorId: "1",
  identificacion: { tipo: "DNI", numero: "12345678" } };
const PUERTAS_SIMULADAS: PuertasPreferencias = { sandboxConfirmado: true, permitirCreacion: true,
  criterioAmbienteAprobado: true, recibirAvisos: false, campanaIdentidad: null, criterioFinanciero: false,
  permitirPagosTarjeta: true };
const COMISION = 100;
const MARGEN_RECHAZO = 30_000;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cuerpo = Record<string, any>;

function sembrar(db: DatabaseSync, ahoraMs: number) {
  const ids = { estId: "est-e2e", recId: "gras-e2e", propId: "prop-e2e", cliId: "cli-e2e", otroId: "cli-e2e-2" };
  for (const [id, rol] of [[ids.propId, "propietario"], [ids.cliId, "cliente"], [ids.otroId, "cliente"]] as const) {
    db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)").run(id, `${id}@e2e.test`, ahoraMs);
    db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, ?)").run(id, rol);
  }
  db.prepare(`INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
    VALUES (?, 'Cancha E2E', 'cancha', 'ayacucho', 'Jr. E2E 1', -13.16, -74.22, 'publicado', NULL, 0)`).run(ids.estId);
  db.prepare(`INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
    VALUES (?, ?, ?, 'alta-https', ?, ?)`).run(ids.estId, ids.propId, ids.estId, ids.propId, ahoraMs);
  db.prepare(`INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo) VALUES (?, ?, 'Cancha E1', 'gras_sintetico', 1)`)
    .run(ids.recId, ids.estId);
  const semana = JSON.stringify([1, 2, 3, 4, 5, 6, 7].map(d => ({ diaSemana: d,
    intervalos: [{ horaApertura: "08:00", horaCierre: "23:00", diaSiguiente: false }] })));
  db.prepare(`INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
    VALUES ('hor-e2e', ?, '2026-12-01', ?, ?, ?, NULL)`).run(ids.estId, semana, ids.propId, ahoraMs);
  db.prepare("INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES (?, 'hor-e2e')").run(ids.estId);
  db.prepare("INSERT INTO cf01_unidades (id, establecimiento_id) VALUES ('unidad-e2e', ?)").run(ids.estId);
  const asignaciones = JSON.stringify([{ recursoId: ids.recId, unidades: ["unidad-e2e"] }]);
  db.prepare(`INSERT INTO cf01_espacio (establecimiento_id, revision, desde, asignaciones, huella_propuesta, actor, registrada_en)
    VALUES (?, 1, ?, ?, ?, ?, ?)`).run(ids.estId, ahoraMs - 86_400_000, asignaciones, huellaJson(asignaciones), ids.propId, ahoraMs);
  const revisionTitular = revisionTitularDe({ establecimiento_id: ids.estId, titular_id: ids.propId, referencia: ids.estId,
    origen: "alta-https", actor: ids.propId, fecha: ahoraMs });
  db.prepare(`INSERT INTO m02_a_politicas_gras (establecimiento_id, revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms)
    VALUES (?, 1, ?, NULL, ?, ?, ?)`).run(ids.estId, ahoraMs - 86_400_000, JSON.stringify({ v: 1, revisionTitular,
    modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 },
    franjas: [{ tipo: "diurna", inicioHora: "08:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
      { tipo: "nocturna", inicioHora: "18:00", finHora: "23:00", cruceMedianoche: false, tarifaCentimos: 10000 }] }),
  ids.propId, ahoraMs);
  db.prepare(`INSERT INTO m03_a_configuraciones_gras (recurso_id, revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms)
    VALUES (?, 1, ?, NULL, ?, ?, ?)`).run(ids.recId, ahoraMs - 86_400_000,
    JSON.stringify({ v: 1, modalidadPago: null, adelanto: null, franjas: null }), ids.propId, ahoraMs);
  return ids;
}

function emitirObs01(db: DatabaseSync, estId: string, ahoraMs: number, reloj: () => number) {
  const politica: PoliticaPiloto = { entorno: "piloto-e2e", revisionOperativa: "rev-op-e2e",
    operadores: [{ principal: "op-e2e", referencia: "ref-op-e2e" }] };
  const instancia = (db.prepare("SELECT instancia FROM disponibilidad_instancia WHERE unica = 1").get() as { instancia: string }).instancia;
  const autoridad = new AutoridadPilotoM04(db, "comp-e2e", () => politica, reloj);
  autoridad.emitir("op-e2e", { instancia, entorno: politica.entorno, establecimientoId: estId, incluirNuevosRecursos: false,
    venceEn: ahoraMs + 86_400_000, alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "todas-las-unidades",
    aislamiento: "piloto-sqlite", evidenciaImportaciones: "sin-importacion", inventarioFuentes: "cf01,m04,m05,m08",
    fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta", evidencia: "estado-cubierta" }] });
  return autoridad;
}

function sesion(db: DatabaseSync, secretos: SecretosUsuarios, cuentaId: string, ahoraMs: number): string {
  const token = secretos.emitirToken();
  const huella = secretos.huellaToken(token);
  assert.ok(huella);
  db.prepare(`INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en, revocada_en) VALUES (?, ?, ?, ?, NULL)`)
    .run(huella, cuentaId, ahoraMs, ahoraMs + 86_400_000);
  return token;
}

async function montar(t: TestContext) {
  const { ruta, abrirConexion } = baseTemporal(t, false);
  abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V7).close();
  const db = abrirConexion();
  // Delta R2B en la copia temporal. La migración conjunta (tarea 2.22) sigue pendiente: aquí se simula su efecto
  // reacreditando la huella de esquema de la instancia piloto; sin ese paso OBS01 declara la base incompatible.
  aplicarDelta(db);
  db.prepare("UPDATE disponibilidad_instancia SET huella_esquema = ? WHERE unica = 1").run(huellaEsquema(db));
  const reloj = { ahora: AHORA_BASE };
  const ahora = () => reloj.ahora;
  const ids = sembrar(db, AHORA_BASE);
  const autoridadM04 = emitirObs01(db, ids.estId, AHORA_BASE, ahora);
  const secretos = new SecretosUsuarios();
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, ahora, 86_400_000);
  const tokCli = sesion(db, secretos, ids.cliId, AHORA_BASE);
  const tokOtro = sesion(db, secretos, ids.otroId, AHORA_BASE);

  // M05 real (inicio, retención, confirmación, consultas) con ContinuidadGras M08 real; sin proveedor legado.
  const m05 = componerInicioComercialGras({ db, acceso, secretos, origen: ORIGEN, reloj: ahora, autoridadM04,
    claveReferenciaOpaca: randomBytes(32) });

  // M08 Checkout API Payments real sobre el MISMO coordinador y el lector de vigencia de M05.
  const mp = new ProveedorPagosSimulado();
  const SERVICIO: Actor = Object.freeze({ id: "servicio-m08", rol: "administrador" });
  const m08 = componerPreferenciasMp<Actor>({
    db, coordinador: m05.coordinador as never, m05: m05.lectorVigenciaM05 as unknown as LectorVigenciaM05,
    autorizarCliente: (_c, a, clienteId) => a.rol === "cliente" && a.id === clienteId ? a.id : null,
    identificarPropietario: (_c, a) => a.rol === "propietario" ? a.id : null,
    titularidad: (_c, p) => p === ids.propId,
    servicio: SERVICIO, esServicio: a => a === SERVICIO,
    http: { leerSesion: req => new RegExp(`(?:^|;\\s*)${COOKIE_SESION}=([^;]+)`).exec(String(req.headers.cookie ?? ""))?.[1],
      autenticar: tok => m05.autenticarActor(tok), desafio: 'Session realm="UrbanPulse"', origen: ORIGEN,
      retornoVinculo: `${ORIGEN}/propietario/pagos` },
    transporte: mp.transporte, claves: CLAVES,
    config: { app: APP, integradorId: "9000", redirectUri: REDIRECT, alcancesRequeridos: ["offline_access"],
      ttlEstadoMs: 600_000, secretoApp: () => "secreto-app-sintetico",
      preferencias: { titulo: "Reserva UrbanPulse", limiteMs: 200, limiteBytes: 64 * 1024, maxPaginas: 5, tamanoPagina: 2,
        backUrls: { success: ORIGEN + "/r?ok", pending: ORIGEN + "/r?p", failure: ORIGEN + "/r?f" },
        campoUrl: "init_point", hostsSalida: ["www.mercadopago.com.pe"], toleranciaFirmaMs: 300_000,
        claveFirma: app => app === APP ? CLAVE_FIRMA : "" },
      graciaCustodiaMs: 300_000, margenRenovacionMs: 7 * 86_400_000, leaseAvisoMs: 60_000,
      reconsulta: { baseMs: 10_000, maxMs: 600_000, maxPausaMs: 3_600_000, horizonteMs: 172_800_000, lote: 10, ventana: 200 },
      pagos: { descripcion: "Reserva UrbanPulse", margenRechazoMs: MARGEN_RECHAZO, hostsDesafio: ["acs.example.test"],
        tamanoPagina: 2, maxPaginas: 5, notificacion: null } },
    correoPagador: (_c, a) => a.rol === "cliente" ? "comprador-simulado@example.test" : null,
    puertas: PUERTAS_SIMULADAS, politica: () => ({ version: "comision-e2e", centimos: COMISION, acreditada: true }),
    reloj: ahora, nuevoId: randomUUID, azar: () => 0.5,
  });

  const srv = createServer((req: IncomingMessage, res: ServerResponse) => {
    (async () => {
      if (await m08.atender(req, res)) return;
      if (m05.atenderCondicionesGras(req, res)) return;
      if (await m05.atenderOperacionGrasB(req, res) || await m05.atenderOperacionesGras(req, res) ||
          await m05.atenderReservasGras(req, res)) return;
      res.statusCode = 404; res.end();
    })().catch(() => { if (!res.headersSent) { res.statusCode = 599; res.end(); } });
  });
  await new Promise<void>(r => srv.listen(0, "127.0.0.1", r));
  t.after(() => new Promise<void>(r => { srv.closeAllConnections(); srv.close(() => r()); }));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const pedir = (ruta: string, init: RequestInit = {}) => fetch(base + ruta, { redirect: "manual", ...init });
  const cab = (tok: string, extra: Record<string, string> = {}) => ({ Cookie: `${COOKIE_SESION}=${tok}`, Origin: ORIGEN, ...extra });
  const j = async (r: Response | Promise<Response>) => (await (await r).json()) as Cuerpo;

  // Recorrido M05: condiciones → inicio con retención (adelanto) → vínculo del receptor M08 creado por la obligación.
  async function retener(hora = 15, tok = tokCli, clave = `clave-inicio-e2e-${hora}`) {
    const cond = await j(pedir(`/api/v1/recursos/${ids.recId}/condiciones-gras?fecha=2026-12-05&clavesDeBloque=${BLOQUE(ids.recId, hora)}&opcion=adelanto`));
    const r = await pedir("/api/v1/operaciones-gras", { method: "POST", headers: cab(tok, { "Content-Type": "application/json",
      "Idempotency-Key": clave }), body: JSON.stringify({ establecimientoId: ids.estId, recursoId: ids.recId,
      clavesDeBloque: [BLOQUE(ids.recId, hora)], opcion: "adelanto", condicionesVersion: cond.condicionesVersion }) });
    const op = await j(r);
    assert.equal(r.status, 201, JSON.stringify({ op, cond }));
    assert.equal(op.estado, "retenida");
    return op as { procesoId: string; operacionId: string };
  }
  let vinculado = false;
  function vincular() {
    if (vinculado) return;
    const fila = db.prepare("SELECT receptor_id FROM m08_a_receptores WHERE propietario_id = ?").get(ids.propId) as
      { receptor_id: string } | undefined;
    assert.ok(fila, "M05 creó el receptor M08 del propietario");
    mp.tokens.set("tok-vendedor-sim", "1001");
    const secretoRef = m08.custodia.guardar(JSON.stringify({ acceso: "tok-vendedor-sim", renovacion: "renov-sim" }), "credencial");
    m05.coordinador.enEscritura((s, ahoraMs) => m08.registro.vincular(s as never, { receptor: fila.receptor_id, propietario: ids.propId,
      app: APP, vendedor: "1001", secretoRef, vence: ahoraMs + 180 * 86_400_000, clavePublica: clavePrueba("1001") },
    { alcances: "offline_access payments", creado: ahoraMs }));
    vinculado = true;
  }
  const rutaOp = (p: string) => `/api/v1/operaciones-gras/${p}`;
  const configuracion = (p: string, tok = tokCli) => pedir(`${rutaOp(p)}/configuracion-pago`, { headers: cab(tok) });
  const pagar = (p: string, clave: string, escenario?: EscenarioPago, tok = tokCli) => {
    if (escenario) mp.escenario = escenario;
    return pedir(`${rutaOp(p)}/intentos-pago`, { method: "POST", headers: cab(tok, { "Content-Type": "application/json",
      "Idempotency-Key": clave }), body: JSON.stringify(BRICK) });
  };
  const recuperar = (p: string, intento: string, tok = tokCli) =>
    pedir(`${rutaOp(p)}/intentos-pago/${intento}/recuperacion`, { method: "POST", headers: cab(tok) });
  const confirmar = (p: string, tok = tokCli) => pedir(`${rutaOp(p)}/confirmacion`, { method: "POST", headers: cab(tok) });
  const n = (sql: string, ...xs: string[]) => Number((db.prepare(sql).get(...xs) as { n: number }).n);
  return { db, reloj, ids, tokCli, tokOtro, mp, m05, m08, pedir, j, retener, vincular, configuracion, pagar, recuperar,
    confirmar, n };
}
type E2E = Awaited<ReturnType<typeof montar>>;

async function retenerYConfigurar(x: E2E, hora = 15) {
  const op = await x.retener(hora);
  x.vincular();
  const r = await x.configuracion(op.procesoId);
  assert.equal(r.status, 200);
  const cfg = await x.j(r);
  assert.deepEqual([cfg.publicKey, cfg.moneda, cfg.maxCuotas], [clavePrueba("1001"), "PEN", 1]);
  return { op, cfg };
}

test("E2E-PAY-01 aprobado: retención → configuración → pago → confirmación única con idempotencia y concurrencia", async t => {
  const x = await montar(t);
  const { op, cfg } = await retenerYConfigurar(x);
  assert.equal(cfg.importeCentimos, 2400, "adelanto 30 % de S/ 80.00 fijado por M05");

  const r = await x.pagar(op.procesoId, "brick-1", "aprobado");
  assert.equal(r.status, 201);
  const pago = await x.j(r);
  assert.deepEqual([pago.estado, pago.aplicable], ["verificado", true]);
  // Cuerpo enviado al proveedor: importes, comisión y pagador los fija el backend, nunca el navegador.
  const enviado = x.mp.posts[0]!.cuerpo;
  assert.deepEqual([enviado.transaction_amount, enviado.application_fee, enviado.installments], [24, 1, 1]);
  assert.equal((enviado.payer as Cuerpo).email, "comprador-simulado@example.test");
  assert.equal(JSON.stringify(pago).includes("tok-vendedor-sim"), false, "sin credenciales hacia la web");

  // Repetición del mismo envío: sin segundo POST al proveedor.
  const rep = await x.pagar(op.procesoId, "brick-1");
  assert.deepEqual([rep.status, (await x.j(rep)).motivo], [200, "repeticion"]);
  assert.equal(x.mp.posts.length, 1);

  // Confirmación concurrente: una sola reserva y una sola aplicación.
  const [a, b] = await Promise.all([x.confirmar(op.procesoId), x.confirmar(op.procesoId)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  const reservaId = (await x.j(a.status === 201 ? a : b)).reservaId as string;
  assert.equal((await x.confirmar(op.procesoId)).status, 200, "replay posterior");
  assert.equal(x.n("SELECT count(*) n FROM m05_b_reservas_gras"), 1);
  assert.equal(x.n("SELECT count(*) n FROM m08_c_aplicaciones"), 1);

  const detalle = await x.j(x.pedir(`/api/v1/reservas-gras/${reservaId}`, { headers: { Cookie: `${COOKIE_SESION}=${x.tokCli}` } }));
  assert.deepEqual(detalle.resumenFinanciero, { estado: "verificado", aplicadoCentimos: 2400, pendienteCentimos: 5600,
    recepcionPosterior: null });
  const otro = await x.pedir(`/api/v1/reservas-gras/${reservaId}`, { headers: { Cookie: `${COOKIE_SESION}=${x.tokOtro}` } });
  assert.equal(otro.status, 404, "reserva ajena: neutral");
  // Tras aplicar: sin nueva configuración de pago.
  const cerrada = await x.configuracion(op.procesoId);
  assert.deepEqual([cerrada.status, (await x.j(cerrada)).error], [409, "retencion_vencida"], "con reserva: sin nueva configuración");
});

test("E2E-PAY-02 rechazado: no confirma; nuevo intento con otra clave aprobado y confirmado", async t => {
  const x = await montar(t);
  const { op } = await retenerYConfigurar(x);
  assert.equal((await x.j(x.pagar(op.procesoId, "brick-r", "rechazado"))).estado, "rechazado");
  let c = await x.confirmar(op.procesoId);
  assert.deepEqual([c.status, (await x.j(c)).motivo], [409, "PAGO_RECHAZADO"]);
  assert.equal((await x.configuracion(op.procesoId)).status, 200, "un rechazo verificado libera la operación");
  assert.equal((await x.j(x.pagar(op.procesoId, "brick-a", "aprobado"))).estado, "verificado");
  c = await x.confirmar(op.procesoId);
  assert.equal(c.status, 201);
  assert.deepEqual([x.mp.posts.length, x.n("SELECT count(*) n FROM m05_b_reservas_gras")], [2, 1]);
});

test("E2E-PAY-03 pendiente: bloquea la confirmación y otro pago; la resolución posterior se recupera y confirma", async t => {
  const x = await montar(t);
  const { op } = await retenerYConfigurar(x);
  const p = await x.j(x.pagar(op.procesoId, "brick-p", "pendiente"));
  assert.equal(p.estado, "pendiente");
  let c = await x.confirmar(op.procesoId);
  // Un pago abierto de Payments mantiene el intento M08 en «incierto»: M05 responde PAGO_INCIERTO (no PAGO_EN_PROCESO).
  assert.deepEqual([c.status, (await x.j(c)).motivo], [409, "PAGO_INCIERTO"]);
  assert.equal((await x.configuracion(op.procesoId)).status, 409, "sin segundo pago mientras hay uno abierto");
  assert.equal((await x.j(x.recuperar(op.procesoId, p.intentoId))).estado, "pendiente");
  x.mp.resolver(x.mp.referencias()[0]!, "approved");
  const v = await x.j(x.recuperar(op.procesoId, p.intentoId));
  assert.deepEqual([v.estado, v.aplicable], ["verificado", true]);
  c = await x.confirmar(op.procesoId);
  assert.equal(c.status, 201);
  assert.equal(x.mp.posts.length, 1);
});

test("E2E-PAY-04 incierto: respuesta perdida sin reintento; la búsqueda recupera el aprobado y confirma una vez", async t => {
  const x = await montar(t);
  const { op } = await retenerYConfigurar(x);
  const i = await x.j(x.pagar(op.procesoId, "brick-i", "incierto"));
  assert.equal(i.estado, "incierto");
  let c = await x.confirmar(op.procesoId);
  assert.deepEqual([c.status, (await x.j(c)).motivo], [409, "PAGO_INCIERTO"]);
  assert.equal((await x.configuracion(op.procesoId)).status, 409, "incierto bloquea un pago nuevo");
  const v = await x.j(x.recuperar(op.procesoId, i.intentoId));
  assert.deepEqual([v.estado, v.aplicable], ["verificado", true]);
  c = await x.confirmar(op.procesoId);
  assert.equal(c.status, 201);
  assert.deepEqual([x.mp.posts.length, x.mp.pagos.length], [1, 1], "un solo POST y un solo pago");
});

test("E2E-PAY-05 rechazo de la solicitud (400): incierto hasta la búsqueda vacía tras el margen; diagnóstico solo en evidencia", async t => {
  const x = await montar(t);
  const { op } = await retenerYConfigurar(x);
  const r = await x.pagar(op.procesoId, "brick-400", "rechazo_solicitud");
  const cuerpo = await x.j(r);
  assert.deepEqual([cuerpo.estado, cuerpo.motivo], ["incierto", "rechazo_por_confirmar"]);
  assert.equal(JSON.stringify(cuerpo).includes("req-simulado-400"), false, "el diagnóstico no llega a la web");
  const evidencia = x.db.prepare("SELECT json_extract(contenido,'$.diagnosticoMP') d FROM m08_c_evidencias WHERE d IS NOT NULL").get() as
    { d: string } | undefined;
  assert.ok(evidencia, "diagnóstico saneado conservado como evidencia");
  assert.deepEqual(JSON.parse(evidencia.d).solicitud, "req-simulado-400");
  assert.equal((await x.j(x.recuperar(op.procesoId, cuerpo.intentoId))).motivo, "rechazo_por_confirmar");
  x.reloj.ahora += MARGEN_RECHAZO + 1;
  assert.deepEqual(Object.values(await x.j(x.recuperar(op.procesoId, cuerpo.intentoId))), ["rechazado", "solicitud_rechazada"]);
  assert.equal((await x.configuracion(op.procesoId)).status, 200, "sin efecto confirmado: se admite otro intento");
});

test("E2E-PAY-06 pago tardío: aprobado tras vencer la retención se conserva para conciliación y no confirma", async t => {
  const x = await montar(t);
  const { op, cfg } = await retenerYConfigurar(x);
  const p = await x.j(x.pagar(op.procesoId, "brick-t", "pendiente"));
  x.reloj.ahora = cfg.venceEnMs + 1;
  x.mp.resolver(x.mp.referencias()[0]!, "approved");
  const v = await x.j(x.recuperar(op.procesoId, p.intentoId));
  assert.deepEqual([v.estado, v.aplicable], ["verificado", false], "aprobado tardío: no aplicable");
  const c = await x.confirmar(op.procesoId);
  assert.deepEqual([c.status, (await x.j(c)).motivo], [409, "RETENCION_EXPIRADA"]);
  assert.equal(x.n("SELECT count(*) n FROM m05_b_reservas_gras"), 0);
  assert.equal(x.n("SELECT count(*) n FROM m08_c_aplicaciones"), 0);
  // Conciliación: el aprobado verificado queda conservado, sin aplicación ni nuevo cobro.
  const situacion = x.m05.coordinador.enLectura(corte => x.m05.continuidadM08.situacion(corte as never,
    { autoridad: "M05", procesoId: op.procesoId }));
  assert.equal(situacion?.tipo, "aprobado_verificado");
  const vencida = await x.configuracion(op.procesoId);
  assert.deepEqual([vencida.status, (await x.j(vencida)).error], [409, "retencion_vencida"], "retención vencida: sin nuevo pago");
  assert.equal(x.mp.posts.length, 1);
});
