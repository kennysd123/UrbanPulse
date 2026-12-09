import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { ContinuidadGras, type AmbitoContinuidad } from "../src/pagos/aplicacion/continuidad-gras.js";
import type { Corte } from "../src/pagos/aplicacion/obligacion-inicio-gras.js";
import { CheckoutPreferencias, type PoliticaComision, type Vinculo } from "../src/pagos/aplicacion/preferencias.js";
import type { ConsultaProveedor, ProveedorPagos, ReferenciaProveedor } from "../src/pagos/aplicacion/puertos.js";
import { VinculosPreferencias, type AlmacenAutorizaciones, type AutorizacionPendiente,
  type ConfiguracionVinculos } from "../src/pagos/aplicacion/vinculos-preferencias.js";
import { AdaptadorOAuthHttp, AdaptadorPreferenciasHttp, type RespuestaHttp, type SolicitudHttp,
  type Transporte } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { DDL_PREFERENCIAS_MP } from "../src/pagos/infraestructura/migracion-preferencias.js";
import { RegistroPreferenciasSql } from "../src/pagos/infraestructura/repositorio-preferencias.js";
import { RepositorioContinuidadGrasSql } from "../src/pagos/infraestructura/repositorio-continuidad-gras-sql.js";
import type { BovedaSecretos } from "../src/pagos/infraestructura/seguridad-preferencias.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V7 } from "../src/piloto/infraestructura/base-https.js";
import { CoordinadorInicioGrasSql } from "../src/piloto/infraestructura/coordinador-inicio-gras.js";
import { baseTemporal } from "./fixture.js";

export const ADQUIRIDA = Date.UTC(2026, 11, 6, 12, 0, 0);
export const VENCE = ADQUIRIDA + 600_000;
export const HUELLA = "c".repeat(64);
export const APP = "app-urbanpulse-prueba";
export const CLAVE_FIRMA = "clave-firma-sintetica";
export const REDIRECT = "https://laboratorio.example.test/oauth/mercadopago/callback";
// public_key de prueba sintética, distinta por vendedor (forma TEST-uuid).
export const clavePrueba = (vendedor: string) => `TEST-00000000-0000-4000-8000-${vendedor.padStart(12, "0")}`;
export const identidad = (n = 1) => ({ procesoId: `proceso-${n}`, retencionId: `ret-${n}`,
  obligacionId: `ob-${n}`, operacionId: `op-${n}` });
export const sujeto = (n = 1) => ({ autoridad: "M05" as const, procesoId: identidad(n).procesoId });

// Siembra Gras mínima. Procesos 1–2 del receptor histórico, proceso 3 del receptor B.
export function sembrar(db: DatabaseSync): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`
      INSERT INTO usuarios_cuenta (id, correo, creada_en) VALUES
        ('cliente','cliente@example.test',1000),('hist','hist@example.test',1000),('nuevo','nuevo@example.test',1000);
      INSERT INTO establecimientos (id,nombre,categoria,distrito,direccion,estado,autoriza)
        VALUES ('est','Complejo','cancha','ayacucho','Jr. Prueba','publicado',0);
      INSERT INTO establecimientos_titularidad (establecimiento_id,titular_id,referencia,origen,actor,fecha)
        VALUES ('est','nuevo','doc-1','registro','nuevo',1000);
      INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo)
        VALUES ('recurso','est','Cancha','gras_sintetico',1);
      INSERT INTO m08_a_receptores VALUES ('receptor-hist','hist',1000),('receptor-b','nuevo',1000);
    `);
    for (const n of [1, 2, 3]) {
      const { procesoId, retencionId, obligacionId, operacionId } = identidad(n);
      const [propietario, receptor] = n === 3 ? ["nuevo", "receptor-b"] : ["hist", "receptor-hist"];
      db.prepare("INSERT INTO m05_a_inicios_gras VALUES (?,'cliente','est','recurso')").run(procesoId);
      db.prepare("INSERT INTO m05_a_retenciones_gras VALUES (?,?,?,?,900000,960000)").run(retencionId, procesoId, ADQUIRIDA, VENCE);
      db.prepare("INSERT INTO m05_a_instantaneas_gras VALUES (?,?,?,?,'{}')").run(procesoId, retencionId, "v1", HUELLA);
      db.prepare(`INSERT INTO m08_a_obligaciones VALUES
        (?,'M05',?,?,'v1',?,'cliente',?,?,'gras','PEN','eleccion','adelanto',10501,2501,2501)`)
        .run(obligacionId, procesoId, retencionId, HUELLA, propietario, receptor);
      db.prepare("INSERT INTO m08_a_operaciones VALUES (?,?,?,1000)").run(operacionId, obligacionId, procesoId);
    }
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

// Aplicación aislada del delta en una transacción controlada por la prueba. Sin user_version nueva.
export function aplicarDelta(db: DatabaseSync, fallarTrasDdl = false): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 7);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    db.exec(DDL_PREFERENCIAS_MP);
    if (fallarTrasDdl) throw new Error("fallo inyectado tras DDL");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export function bovedaMemoria() {
  const datos = new Map<string, string>();
  let n = 0;
  const boveda: BovedaSecretos & { datos: Map<string, string> } = {
    datos,
    guardar: valor => { const ref = `ref-${++n}`; datos.set(ref, valor); return ref; },
    leer: ref => datos.get(ref) ?? null,
    descartar: ref => { datos.delete(ref); },
  };
  return boveda;
}

export function almacenMemoria(): AlmacenAutorizaciones & { datos: Map<string, AutorizacionPendiente> } {
  const datos = new Map<string, AutorizacionPendiente>();
  return {
    datos,
    emitir: (_s, a) => { assert.equal(datos.has(a.estadoHash), false); datos.set(a.estadoHash, a); },
    consumir: (_s, h) => { const a = datos.get(h) ?? null; datos.delete(h); return a; },
  };
}

type PrefRemota = { id: string; cuerpo: Record<string, unknown>; vendedor: string };
type PagoRemoto = { id: string; estado: string; referencia: string; importe: string; moneda: string; vendedor: string;
  live: string; orden: string | null; preferencia: string | null };

// Doble HTTP controlado de Mercado Pago. Nunca abre red.
export class MercadoPagoSimulado {
  llamadas: { metodo: string; ruta: string; cuerpo: string | null; cabeceras: Readonly<Record<string, string>> }[] = [];
  tokens = new Map<string, string>();
  prefs: PrefRemota[] = [];
  pagos: PagoRemoto[] = [];
  oauth: (cuerpo: Record<string, unknown>) => RespuestaHttp = () => this.json(500, {});
  modoCrear: "ok" | "colgar" | "perder" | "error" | "malformado" = "ok";
  colgarConsultas = false;
  totalInconsistente = false;
  ocultarPagos = new Set<string>();
  // /users/me por vendedor (DH-MP-03). Por omisión: test_user MPE del mismo vendedor.
  perfiles = new Map<string, Record<string, unknown>>();
  fallaPerfil = false;
  // Checkout API Payments: pagos completos tal como los devuelve /v1/payments.
  pagosTarjeta: { vendedor: string; cuerpo: Record<string, unknown> }[] = [];
  modoTarjeta: "approved" | "rejected" | "in_process" | "reto" | "400" | "401" | "colgar" = "approved";
  urlReto = "https://acs.example.test/challenge";
  private secuencia = 0;

  private crearPagoTarjeta(s: SolicitudHttp, vendedor: string): RespuestaHttp | Promise<RespuestaHttp> {
    // Cuerpo con forma de error del proveedor; la descripción repite un correo para probar el saneado.
    if (this.modoTarjeta === "400") {
      return { ...this.json(400, { message: "Invalid users involved", error: "bad_request", status: 400,
        cause: [{ code: 2034, description: "Invalid users involved comprador@example.test" }] }), solicitud: "req-sim-400" };
    }
    if (this.modoTarjeta === "401") return { ...this.json(401, { message: "unauthorized" }), solicitud: "req-sim-401" };
    const b = JSON.parse(s.cuerpo!) as Record<string, unknown>;
    const reto = this.modoTarjeta === "reto";
    const estado = reto ? "pending" : this.modoTarjeta === "colgar" ? "approved" : this.modoTarjeta;
    const cuerpo: Record<string, unknown> = { id: 80000000000 + ++this.secuencia, status: estado,
      status_detail: reto ? "pending_challenge" : estado === "approved" ? "accredited" : estado === "rejected" ?
        "cc_rejected_other_reason" : "pending_contingency",
      external_reference: b.external_reference, collector_id: Number(vendedor), currency_id: "PEN",
      transaction_amount: b.transaction_amount, live_mode: false,
      fee_details: b.application_fee === undefined ? [] : [{ type: "application_fee", amount: b.application_fee }],
      ...(reto ? { three_ds_info: { external_resource_url: this.urlReto, creq: "eyJtZXNzYWdlVHlwZSI6IkNSZXEifQ" } } : {}) };
    this.pagosTarjeta.push({ vendedor, cuerpo });
    if (this.modoTarjeta === "colgar") {
      return new Promise<RespuestaHttp>((_r, rechazar) => s.senal.addEventListener("abort", () => rechazar(new Error("abort"))));
    }
    return this.json(201, cuerpo);
  }

  json(estado: number, cuerpo: unknown): RespuestaHttp {
    return { estado, cuerpo: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), redirigida: false,
      tipo: "application/json; charset=utf-8" };
  }

  crearPago(p: Partial<PagoRemoto> & { referencia: string; preferencia: string | null }): string {
    const id = p.id ?? String(70000000000 + ++this.secuencia);
    this.pagos.push({ id, estado: "approved", importe: "25.01", moneda: "PEN", vendedor: "1001", live: "false",
      orden: p.preferencia ? `mo-${id}` : null, ...p });
    return id;
  }

  private prefJson(p: PrefRemota): string {
    return JSON.stringify({ ...p.cuerpo, id: p.id, collector_id: Number(p.vendedor),
      init_point: `https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=${p.id}`,
      sandbox_init_point: `https://sandbox.mercadopago.com.pe/checkout/v1/redirect?pref_id=${p.id}` });
  }

  private pagoJson(p: PagoRemoto): string {
    const orden = p.orden ? `{"type":"mercadopago","id":"${p.orden}"}` : "null";
    return `{"id":${p.id},"status":"${p.estado}","currency_id":"${p.moneda}","transaction_amount":${p.importe},` +
      `"external_reference":"${p.referencia}","collector_id":${p.vendedor},${p.live === "omitido" ? "" : `"live_mode":${p.live},`}` +
      `"order":${orden}}`;
  }

  transporte: Transporte = async (s: SolicitudHttp) => {
    const url = new URL(s.url);
    this.llamadas.push({ metodo: s.metodo, ruta: url.pathname + url.search, cuerpo: s.cuerpo, cabeceras: s.cabeceras });
    assert.equal(url.origin, "https://api.mercadopago.com");
    if (url.pathname === "/oauth/token") return this.oauth(JSON.parse(s.cuerpo!));
    const vendedor = this.tokens.get(s.cabeceras.Authorization?.replace(/^Bearer /, "") ?? "");
    if (!vendedor) return this.json(401, { message: "unauthorized" });
    if (s.metodo === "GET" && url.pathname === "/users/me") {
      if (this.fallaPerfil) return this.json(503, {});
      return this.json(200, this.perfiles.get(vendedor) ?? { id: Number(vendedor), site_id: "MPE", tags: ["normal", "test_user"] });
    }
    const q = url.searchParams;
    const pagina = <T>(xs: T[]) => xs.slice(Number(q.get("offset")), Number(q.get("offset")) + Number(q.get("limit")));
    if (s.metodo === "POST" && url.pathname === "/v1/payments") return this.crearPagoTarjeta(s, vendedor);
    const tarjeta = this.pagosTarjeta.filter(p => p.vendedor === vendedor);
    if (url.pathname === "/v1/payments/search" && tarjeta.some(p => p.cuerpo.external_reference === q.get("external_reference"))) {
      const xs = tarjeta.filter(p => p.cuerpo.external_reference === q.get("external_reference"));
      return this.json(200, { paging: { total: xs.length, offset: Number(q.get("offset")), limit: Number(q.get("limit")) },
        results: pagina(xs).map(p => p.cuerpo) });
    }
    const unPago = /^\/v1\/payments\/([0-9]+)$/.exec(url.pathname);
    const enTarjeta = unPago ? tarjeta.find(p => String(p.cuerpo.id) === unPago[1]) : undefined;
    if (enTarjeta) return this.json(200, enTarjeta.cuerpo);
    if (s.metodo === "POST" && url.pathname === "/checkout/preferences") {
      const cuerpo = JSON.parse(s.cuerpo!) as Record<string, unknown>;
      if (this.modoCrear === "error") return this.json(500, {});
      if (this.modoCrear === "malformado") return this.json(201, "{\"id\":");
      const p = { id: `${vendedor}-pref-${++this.secuencia}`, cuerpo, vendedor };
      this.prefs.push(p);
      if (this.modoCrear === "colgar" || this.modoCrear === "perder") {
        return new Promise<RespuestaHttp>((_r, rechazar) => s.senal.addEventListener("abort", () => rechazar(new Error("abort"))));
      }
      return this.json(201, this.prefJson(p));
    }
    if (this.colgarConsultas) return new Promise<RespuestaHttp>(() => {});
    if (url.pathname === "/checkout/preferences/search") {
      const xs = this.prefs.filter(p => p.vendedor === vendedor && p.cuerpo.external_reference === q.get("external_reference"));
      return this.json(200, { elements: pagina(xs).map(p => ({ id: p.id })),
        total: xs.length + (this.totalInconsistente && Number(q.get("offset")) > 0 ? 1 : 0) });
    }
    const pref = /^\/checkout\/preferences\/(.+)$/.exec(url.pathname);
    if (pref) {
      const p = this.prefs.find(x => x.id === decodeURIComponent(pref[1]!) && x.vendedor === vendedor);
      return p ? this.json(200, this.prefJson(p)) : this.json(404, {});
    }
    const visibles = this.pagos.filter(p => p.vendedor === vendedor);
    if (url.pathname === "/v1/payments/search") {
      const xs = visibles.filter(p => p.referencia === q.get("external_reference") && !this.ocultarPagos.has(p.id));
      return this.json(200, `{"paging":{"total":${xs.length},"offset":${q.get("offset")},"limit":${q.get("limit")}},` +
        `"results":[${pagina(xs).map(p => `{"id":${p.id}}`).join(",")}]}`);
    }
    const pago = /^\/v1\/payments\/([0-9]+)$/.exec(url.pathname);
    if (pago) {
      const p = visibles.find(x => x.id === pago[1]);
      return p ? this.json(200, this.pagoJson(p)) : this.json(404, {});
    }
    const orden = /^\/merchant_orders\/(.+)$/.exec(url.pathname);
    if (orden) {
      const p = visibles.find(x => x.orden === orden[1]);
      return p ? this.json(200, `{"id":"${p.orden}","preference_id":"${p.preferencia}","payments":[{"id":${p.id}}]}`) :
        this.json(404, {});
    }
    return this.json(404, {});
  };
}

export function firmar(entrega: string, id: string, tsS: number, clave = CLAVE_FIRMA): string {
  const v1 = createHmac("sha256", clave).update(`id:${id};request-id:${entrega};ts:${tsS};`).digest("hex");
  return `ts=${tsS},v1=${v1}`;
}

export function notificacion(pago: string, entrega: string, ahoraMs: number, usuario: string | null = "1001") {
  return { app: APP, firma: firmar(entrega, pago, Math.floor(ahoraMs / 1000)), entrega, id: pago, tipo: "payment",
    cuerpoId: pago, accion: "payment.updated", usuario };
}

export function adaptadorPreferencias(mp: MercadoPagoSimulado, boveda: BovedaSecretos, limiteMs = 200) {
  return new AdaptadorPreferenciasHttp(mp.transporte, boveda, {
    app: APP, titulo: "Reserva UrbanPulse", limiteMs, limiteBytes: 64 * 1024, maxPaginas: 5, tamanoPagina: 2,
    backUrls: { success: "https://app.example.test/mis-operaciones/retorno?r=ok",
      pending: "https://app.example.test/mis-operaciones/retorno?r=pendiente",
      failure: "https://app.example.test/mis-operaciones/retorno?r=fallo" },
    campoUrl: "init_point", hostsSalida: ["www.mercadopago.com.pe"], toleranciaFirmaMs: 300_000,
    claveFirma: app => app === APP ? CLAVE_FIRMA : "",
  });
}

export function entorno(t: TestContext, opciones: { delta?: boolean } = {}) {
  const { ruta, abrirConexion } = baseTemporal(t, false);
  abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V7).close();
  const db = abrirConexion();
  sembrar(db);
  if (opciones.delta !== false) aplicarDelta(db);
  const mp = new MercadoPagoSimulado();
  const boveda = bovedaMemoria();
  const almacen = almacenMemoria();
  const estado = {
    ahora: ADQUIRIDA + 60_000, autorizado: true, destino: true,
    reservas: new Set<string>(),
    politica: { version: "comision-v1", centimos: 250, acreditada: true } as PoliticaComision | null,
    criterio: true,
    legado: { emisiones: 0, consultar: async (_ref: ReferenciaProveedor): Promise<ConsultaProveedor> => ({ tipo: "incierto" }) },
  };
  boveda.datos.set("app-secret", "secreto-app-sintetico");

  function montar(conexion: DatabaseSync) {
    const coordinador = new CoordinadorInicioGrasSql(conexion, () => estado.ahora);
    const ambito: AmbitoContinuidad = {
      enLectura: fn => coordinador.enLectura(fn),
      enEscritura: fn => coordinador.enEscritura(fn),
      ahoraEn: corte => coordinador.ahoraEn(corte),
    };
    const resolver = coordinador.resolverDb.bind(coordinador);
    const repo = new RepositorioContinuidadGrasSql(conexion, resolver);
    const registro = new RegistroPreferenciasSql(conexion, resolver);
    const m05 = {
      vigencia: (corte: Corte, s: { procesoId: string }, ahora: number) => {
        assert.equal(ahora, ambito.ahoraEn(corte));
        const r = coordinador.resolverDb(corte, false).prepare(
          "SELECT vence_en_ms FROM m05_a_retenciones_gras WHERE proceso_id = ?").get(s.procesoId);
        return r ? { venceEnMs: Number(r.vence_en_ms), retenida: true,
          reservaId: estado.reservas.has(s.procesoId) ? s.procesoId : null } : null;
      },
      acreditaDestino: () => estado.destino,
    };
    const autorizar = (_c: Corte, credencial: string, _ctx: unknown, _a: unknown, clienteId: string) =>
      estado.autorizado && (credencial === clienteId || credencial === "servicio") ? `${credencial}:${clienteId}` : null;
    const legado: ProveedorPagos = {
      iniciar: async () => { estado.legado.emisiones++; return { tipo: "incierto" }; },
      consultar: ref => estado.legado.consultar(ref),
      verificarNotificacion: async () => ({ tipo: "indisponible" }),
    };
    const continuidad = new ContinuidadGras(ambito, repo, m05, autorizar, legado,
      { proveedor: "doble", entorno: "experimental-m08-r2a" }, randomUUID);
    const checkout = new CheckoutPreferencias(ambito, repo, registro, m05, autorizar, adaptadorPreferencias(mp, boveda),
      () => estado.politica, randomUUID);
    const config: ConfiguracionVinculos = { app: APP, redirectUri: REDIRECT, integradorId: "9000",
      alcancesRequeridos: ["offline_access"], ttlEstadoMs: 600_000, prueba: true,
      get criterioAmbienteAprobado() { return estado.criterio; } };
    const titulares: Record<string, string> = { "receptor-hist": "hist", "receptor-b": "nuevo" };
    const vinculos = new VinculosPreferencias(ambito, registro, almacen,
      new AdaptadorOAuthHttp(mp.transporte, boveda, { app: APP, secretoApp: () => boveda.leer("app-secret"), limiteMs: 200, limiteBytes: 64 * 1024 }),
      (_c, actor: string, receptor) => titulares[receptor] === actor ? { actorId: actor, propietario: actor } : null, config);
    return { coordinador, ambito, repo, registro, continuidad, checkout, vinculos, m05, autorizar };
  }

  // Vínculo sembrado sin OAuth para aislar los casos de checkout.
  function vincular(app: ReturnType<typeof montar>, receptor = "receptor-hist", vendedor = "1001", token = "tok-a",
      clavePublica: string | null = clavePrueba(vendedor)): Vinculo {
    mp.tokens.set(token, vendedor);
    const secretoRef = boveda.guardar(JSON.stringify({ acceso: token, renovacion: "renov-" + token }));
    return app.ambito.enEscritura((s, ahora) => app.registro.vincular(s, { receptor,
      propietario: receptor === "receptor-b" ? "nuevo" : "hist", app: APP, vendedor, secretoRef,
      vence: ahora + 86_400_000, clavePublica }, { alcances: "offline_access payments", creado: ahora }));
  }

  const principal = montar(db);
  return { db, ruta, abrirConexion, mp, boveda, almacen, estado, montar, vincular, ...principal };
}
