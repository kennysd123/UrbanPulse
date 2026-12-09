import { ErrorFinanciero } from "../dominio/dinero.js";
import type { CheckoutPreferencias, Notificacion } from "../aplicacion/preferencias.js";
import type { VinculosPreferencias } from "../aplicacion/vinculos-preferencias.js";
import { SinConfiguracionPago, type CheckoutPagosApi } from "../aplicacion/checkout-pagos-api.js";
import type { ContinuidadGras } from "../aplicacion/continuidad-gras.js";
import type { TarjetaTokenizada } from "../aplicacion/pagos-api.js";

// Adaptadores HTTP de R2B sin montar. El agregador HTTPS compartido los compone en la integración
// conjunta. Tipos estructurales para no depender de node:http desde M08.
export interface PeticionHttp {
  method?: string;
  url?: string;
  headers: Readonly<Record<string, string | string[] | undefined>>;
  on(evento: string, oyente: (dato: Uint8Array) => void): unknown;
  off(evento: string, oyente: (dato: Uint8Array) => void): unknown;
  resume(): unknown;
}
export interface RespuestaHttp {
  statusCode: number;
  headersSent: boolean;
  setHeader(nombre: string, valor: string): unknown;
  end(cuerpo?: string): unknown;
}
export type AtenderHttp = (req: PeticionHttp, res: RespuestaHttp) => Promise<boolean>;

// consulta: lecturas remotas iniciadas por el cliente (recuperación). Sin SANDBOX_CONFIRMED queda cerrada (hallazgo 02).
export type HabilitacionPreferencias = Readonly<{ vinculacion: boolean; creacion: boolean; avisos: boolean; consulta: boolean }>;

export type PuertosHttpPreferencias<A> = Readonly<{
  leerSesion: (req: PeticionHttp) => string | undefined;
  autenticar: (token: string) => Promise<A | null>;
  desafio: string;
  origen: string;
  app: string;
  redirectUri: string;
  retornoVinculo: string;
  vinculos: VinculosPreferencias<A>;
  checkout: CheckoutPreferencias<A>;
  habilitacion: () => HabilitacionPreferencias;
  // Checkout API Payments (DH-PAY-01). Si está compuesto, atiende configuracion-pago, la creación de intentos-pago
  // con token del Brick y la recuperación de sus propios intentos. null: rutas de tarjeta no disponibles (503).
  pagosTarjeta?: CheckoutPagosApi<A> | null;
  demostracion?: ContinuidadGras<A>;
}>;

export const LIMITE_PAGO_TARJETA_BYTES = 2 * 1024;

export const RUTA_VINCULO_MP = "/api/v1/propietarios/me/vinculo-mercado-pago";
export const RUTA_CALLBACK_OAUTH_MP = "/oauth/mercadopago/callback";
export const RUTA_AVISOS_MP = "/notificaciones/mercado-pago";
export const LIMITE_AVISO_BYTES = 16 * 1024;

const MENSAJES: Record<string, string> = {
  sesion_requerida: "Se requiere una sesión válida.",
  origen_no_permitido: "Origen no permitido.",
  solicitud_invalida: "La solicitud no es válida.",
  no_encontrado: "Recurso no encontrado.",
  conflicto: "El estado actual no admite la operación.",
  no_verificado: "El pago aún no está verificado.",
  no_disponible: "Servicio no disponible. Reintente más tarde.",
  vinculacion_no_habilitada: "La vinculación con Mercado Pago no está habilitada en este entorno.",
  pagos_electronicos_no_habilitados: "Los pagos electrónicos no están habilitados en este entorno.",
  avisos_no_habilitados: "La recepción de avisos no está habilitada.",
  metodo_no_permitido: "Método no permitido.",
  tipo_contenido_no_admitido: "Se requiere JSON UTF-8.",
  solicitud_demasiado_grande: "El cuerpo supera el límite permitido.",
  firma_invalida: "Aviso no autenticado.",
  retencion_vencida: "La retención venció o la reserva ya existe; no se admite el pago.",
  intento_en_curso: "Existe un intento de pago con posible efecto financiero.",
  vendedor_discordante: "La cuenta receptora no coincide con la de intentos anteriores.",
  vinculo_no_disponible: "El propietario no tiene una cuenta de cobro disponible.",
  clave_publica_no_disponible: "La cuenta de cobro no tiene configuración de pago con tarjeta.",
  politica_no_disponible: "La política de comisión no está disponible.",
  error_interno: "Error interno.",
};

function encabezados(res: RespuestaHttp) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
}

function json(res: RespuestaHttp, estado: number, cuerpo?: unknown) {
  encabezados(res);
  res.statusCode = estado;
  if (cuerpo === undefined) { res.end(); return; }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(cuerpo));
}

function error(res: RespuestaHttp, estado: number, codigo: string, desafio?: string, reintentarS = 1) {
  if (estado === 401 && desafio) res.setHeader("WWW-Authenticate", desafio);
  if (estado === 503) res.setHeader("Retry-After", String(reintentarS));
  json(res, estado, { error: codigo, mensaje: MENSAJES[codigo] ?? MENSAJES.error_interno });
}

function errorDominio(res: RespuestaHttp, e: unknown) {
  if (e instanceof ErrorFinanciero) {
    const mapa = { invalido: [400, "solicitud_invalida"], no_encontrado: [404, "no_encontrado"],
      conflicto: [409, "conflicto"], no_verificado: [409, "no_verificado"], indisponible: [503, "no_disponible"] } as const;
    const [estado, codigo] = mapa[e.codigo];
    return error(res, estado, codigo);
  }
  return error(res, 500, "error_interno");
}

function cabeceraUnica(req: PeticionHttp, nombre: string): string | undefined {
  const v = req.headers[nombre];
  return typeof v === "string" ? v : undefined;
}

function tieneCuerpo(req: PeticionHttp): boolean {
  if (req.headers["transfer-encoding"] !== undefined) return true;
  const l = req.headers["content-length"];
  return l !== undefined && l !== "0";
}

function segmento(v: string): string | null {
  let d: string;
  try { d = decodeURIComponent(v); } catch { return null; }
  return /^[A-Za-z0-9_-]{1,64}$/.test(d) ? d : null;
}

// Números conservados como texto fuente: los IDs del proveedor exceden la precisión de double.
function parsearAviso(texto: string): Record<string, unknown> | null {
  type Revividor = (this: unknown, k: string, v: unknown, ctx?: { source?: unknown }) => unknown;
  const revividor: Revividor = (_k, v, ctx) => typeof v === "number" ? { fuente: String(ctx?.source ?? "") } : v;
  try {
    const v = JSON.parse(texto, revividor as (k: string, v: unknown) => unknown) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch { return null; }
}
function idTexto(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && typeof (v as { fuente?: unknown }).fuente === "string") {
    const f = (v as { fuente: string }).fuente;
    return /^[0-9]{1,30}$/.test(f) ? f : null;
  }
  return null;
}

// Solo el resultado del Card Payment Brick. Cualquier otro campo (importe, comisión, propietario, referencia) es 400.
function tarjetaDe(texto: string): TarjetaTokenizada | null {
  let v: unknown;
  try { v = JSON.parse(texto); } catch { return null; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const claves = Object.keys(o);
  if (claves.some(k => !["token", "medioPago", "emisorId", "identificacion"].includes(k))) return null;
  if (typeof o.token !== "string" || typeof o.medioPago !== "string") return null;
  if (o.emisorId !== undefined && o.emisorId !== null && typeof o.emisorId !== "string") return null;
  let identificacion: TarjetaTokenizada["identificacion"] = null;
  if (o.identificacion !== undefined && o.identificacion !== null) {
    const d = o.identificacion;
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    const x = d as Record<string, unknown>;
    if (Object.keys(x).some(k => k !== "tipo" && k !== "numero") || typeof x.tipo !== "string" ||
        typeof x.numero !== "string") return null;
    identificacion = { tipo: x.tipo, numero: x.numero };
  }
  return { token: o.token, medio: o.medioPago, emisor: (o.emisorId as string | null | undefined) ?? null, identificacion };
}

class ErrorCuerpo extends Error {
  constructor(readonly estado: number, readonly codigo: string) { super(codigo); }
}

function leerCuerpo(req: PeticionHttp, limite: number): Promise<string> {
  const tipo = req.headers["content-type"];
  if (typeof tipo !== "string" || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo)) {
    req.resume();
    return Promise.reject(new ErrorCuerpo(415, "tipo_contenido_no_admitido"));
  }
  const longitud = Number(req.headers["content-length"]);
  if (Number.isFinite(longitud) && longitud > limite) {
    req.resume();
    return Promise.reject(new ErrorCuerpo(413, "solicitud_demasiado_grande"));
  }
  return new Promise((resolver, rechazar) => {
    const partes: Uint8Array[] = [];
    let total = 0;
    let cerrado = false;
    const terminar = (e: Error | null) => {
      if (cerrado) return;
      cerrado = true;
      req.off("data", datos);
      req.off("end", fin);
      req.off("error", fallo);
      if (e) { req.resume(); rechazar(e); return; }
      try { resolver(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes))); }
      catch { rechazar(new ErrorCuerpo(400, "solicitud_invalida")); }
    };
    const datos = (parte: Uint8Array) => {
      total += parte.length;
      if (total > limite) terminar(new ErrorCuerpo(413, "solicitud_demasiado_grande"));
      else partes.push(parte);
    };
    const fin = () => terminar(null);
    const fallo = () => terminar(new ErrorCuerpo(400, "solicitud_invalida"));
    req.on("data", datos);
    req.on("end", fin);
    req.on("error", fallo);
  });
}

const MOTIVOS_PUBLICOS_TARJETA = new Set(["repeticion", "rechazo_por_confirmar", "solicitud_rechazada",
  "desafio_no_validado", "proveedor_limitado", "consulta_no_habilitada", "sin_acceso"]);

// Respuesta pública de un intento con tarjeta: sin pagoId, comisión ni datos del pagador.
function resultadoTarjeta(r: Readonly<{ intentoId?: string; estado: string; motivo?: string; aplicable?: boolean;
    reintentarTrasMs?: number; desafio?: Readonly<{ url: string; creq: string }> }>) {
  return { ...(r.intentoId ? { intentoId: r.intentoId } : {}), estado: r.estado, ...(r.motivo && MOTIVOS_PUBLICOS_TARJETA.has(r.motivo) ? { motivo: r.motivo } : {}),
    ...(r.aplicable !== undefined ? { aplicable: r.aplicable } : {}),
    ...(r.reintentarTrasMs !== undefined ? { reintentarTrasMs: r.reintentarTrasMs } : {}),
    ...(r.desafio ? { desafio: { url: r.desafio.url, creq: r.desafio.creq } } : {}) };
}

function resultadoDemostracion(estado: ReturnType<CheckoutPreferencias<unknown>["estado"]>, intentoId: string) {
  if (estado.intento?.intentoId !== intentoId) return { intentoId, estado: "incierto" };
  if (estado.incidencia) return { intentoId, estado: "incidencia" };
  switch (estado.intento.estado) {
    case "aprobado_verificado":
      return { intentoId, estado: "verificado", aplicable: estado.retencion.vigente || estado.aplicado };
    case "rechazado_verificado":
      return { intentoId, estado: "rechazado" };
    case "preparado":
    case "pendiente":
      return { intentoId, estado: "pendiente" };
    case "incierto":
      return { intentoId, estado: "incierto" };
  }
}

export function crearHttpPreferencias<A>(p: PuertosHttpPreferencias<A>): AtenderHttp {
  async function autenticar(req: PeticionHttp, res: RespuestaHttp): Promise<A | null> {
    const token = p.leerSesion(req);
    const actor = token ? await p.autenticar(token) : null;
    if (!actor) error(res, 401, "sesion_requerida", p.desafio);
    return actor;
  }
  // Comandos con cookie: Origin exacto y sin cuerpo.
  function comando(req: PeticionHttp, res: RespuestaHttp): boolean {
    if (req.headers.origin !== p.origen) { req.resume(); error(res, 403, "origen_no_permitido"); return false; }
    if (tieneCuerpo(req)) { req.resume(); error(res, 400, "solicitud_invalida"); return false; }
    return true;
  }
  function metodo(req: PeticionHttp, res: RespuestaHttp, permitidos: readonly string[]): boolean {
    if (permitidos.includes(req.method ?? "")) return true;
    req.resume();
    res.setHeader("Allow", permitidos.join(", "));
    error(res, 405, "metodo_no_permitido");
    return false;
  }
  function retorno(res: RespuestaHttp, resultado: string, motivo?: string) {
    const u = new URL(p.retornoVinculo);
    u.searchParams.set("vinculo", resultado);
    if (motivo) u.searchParams.set("motivo", motivo);
    encabezados(res);
    res.statusCode = 303;
    res.setHeader("Location", u.href);
    res.end();
  }

  return async (req, res) => {
    let url: URL;
    try { url = new URL(req.url ?? "/", "http://interno.invalid"); }
    catch { return false; }
    const ruta = url.pathname;

    try {
      if (ruta === RUTA_VINCULO_MP + "/autorizaciones") {
        if (!metodo(req, res, ["POST"])) return true;
        const actor = await autenticar(req, res);
        if (!actor || !comando(req, res)) return true;
        if (!p.habilitacion().vinculacion) {
          p.vinculos.estadoPropio(actor);
          error(res, 503, "vinculacion_no_habilitada", undefined, 3600);
          return true;
        }
        const r = p.vinculos.iniciarPropio(actor);
        json(res, 201, { urlAutorizacion: r.url, venceEnMs: r.vence });
        return true;
      }
      if (ruta === RUTA_VINCULO_MP) {
        if (!metodo(req, res, ["GET", "DELETE"])) return true;
        const actor = await autenticar(req, res);
        if (!actor) return true;
        if (req.method === "GET") {
          req.resume();
          const estado = p.vinculos.estadoPropio(actor);
          json(res, 200, p.demostracion ? { ...estado, entorno: "demostracion" } : estado);
          return true;
        }
        if (!comando(req, res)) return true;
        p.vinculos.revocarPropio(actor);
        json(res, 204);
        return true;
      }
      if (ruta === RUTA_CALLBACK_OAUTH_MP) {
        if (!metodo(req, res, ["GET"])) return true;
        req.resume();
        if (!p.habilitacion().vinculacion) { retorno(res, "no_habilitado"); return true; }
        const token = p.leerSesion(req);
        const actor = token ? await p.autenticar(token) : null;
        if (!actor) { retorno(res, "rechazado", "sesion_requerida"); return true; }
        const estados = url.searchParams.getAll("state");
        const codigos = url.searchParams.getAll("code");
        if (estados.length !== 1 || codigos.length > 1 || estados[0]!.length > 256) {
          retorno(res, "rechazado", "estado_invalido");
          return true;
        }
        // Una denegación también consume el state: el código vacío falla tras invalidarlo.
        const r = await p.vinculos.completar(actor, { estado: estados[0]!, codigo: codigos[0] ?? "",
          redirectUri: p.redirectUri });
        retorno(res, r.resultado, "motivo" in r ? r.motivo : undefined);
        return true;
      }
      if (ruta === RUTA_AVISOS_MP) {
        if (!metodo(req, res, ["POST"])) return true;
        if (!p.habilitacion().avisos) { req.resume(); error(res, 503, "avisos_no_habilitados", undefined, 60); return true; }
        const firma = cabeceraUnica(req, "x-signature");
        const entrega = cabeceraUnica(req, "x-request-id");
        const ids = url.searchParams.getAll("data.id");
        let cuerpo: Record<string, unknown> | null;
        try { cuerpo = parsearAviso(await leerCuerpo(req, LIMITE_AVISO_BYTES)); }
        catch (e) {
          if (e instanceof ErrorCuerpo) { error(res, e.estado, e.codigo); return true; }
          throw e;
        }
        const datos = cuerpo?.data && typeof cuerpo.data === "object" ? cuerpo.data as Record<string, unknown> : null;
        const usuario = cuerpo?.user_id === undefined || cuerpo?.user_id === null ? null : idTexto(cuerpo.user_id);
        if (!firma || !entrega || ids.length !== 1 || !cuerpo || !datos || typeof cuerpo.type !== "string" ||
            typeof cuerpo.action !== "string" || idTexto(datos.id) === null ||
            (cuerpo.user_id !== undefined && cuerpo.user_id !== null && usuario === null)) {
          error(res, 400, "solicitud_invalida");
          return true;
        }
        const n: Notificacion = { app: p.app, firma, entrega, id: ids[0]!, tipo: cuerpo.type,
          cuerpoId: idTexto(datos.id)!, accion: cuerpo.action, usuario };
        let r: string;
        try { r = p.checkout.recibirAviso(n); }
        catch (e) {
          // Firma o forma inválida: sin rastro durable. Persistencia no disponible: el proveedor reintenta.
          if (e instanceof ErrorFinanciero) { error(res, 503, "no_disponible"); return true; }
          if (e && typeof e === "object" && typeof (e as { motivo?: unknown }).motivo === "string") {
            error(res, 401, "firma_invalida");
            return true;
          }
          error(res, 503, "no_disponible");
          return true;
        }
        json(res, 200, { recibido: r });
        return true;
      }

      const op = /^\/api\/v1\/operaciones-gras\/([^/]+)\/(estado-financiero|configuracion-pago|intentos-pago)(?:\/([^/]+)\/(recuperacion))?$/
        .exec(ruta);
      if (!op) return false;
      const procesoId = segmento(op[1]!);
      const recurso = op[2]!;
      const intentoId = op[3] === undefined ? undefined : segmento(op[3]);
      if (recurso !== "intentos-pago" && op[3] !== undefined) return false;
      const tarjeta = p.pagosTarjeta ?? null;

      if (recurso === "configuracion-pago") {
        if (!metodo(req, res, ["GET"])) return true;
        req.resume();
        const actor = await autenticar(req, res);
        if (!actor) return true;
        const identidad = procesoId ? p.checkout.identidadDe(procesoId) : null;
        if (!identidad) { error(res, 404, "no_encontrado"); return true; }
        const estado = p.checkout.estado(actor, procesoId!);
        if (p.demostracion) {
          if (!estado.retencion.vigente) { error(res, 409, "retencion_vencida"); return true; }
          if (estado.incidencia || (estado.intento && estado.intento.estado !== "rechazado_verificado")) {
            error(res, 409, "intento_en_curso"); return true;
          }
          json(res, 200, { modalidad: "demostracion", importeCentimos: estado.requeridoCentimos,
            moneda: estado.moneda, venceEnMs: estado.retencion.venceEnMs, locale: "es-PE", maxCuotas: 1 });
          return true;
        }
        if (!tarjeta || !tarjeta.habilitacion().creacion) {
          error(res, 503, "pagos_electronicos_no_habilitados", undefined, 3600);
          return true;
        }
        try { json(res, 200, await tarjeta.configuracion(actor, identidad)); }
        catch (e) {
          if (!(e instanceof SinConfiguracionPago)) throw e;
          const conflicto = e.motivo === "retencion_vencida" || e.motivo === "intento_en_curso" ||
            e.motivo === "vendedor_discordante";
          error(res, conflicto ? 409 : 503, e.motivo, undefined, 300);
        }
        return true;
      }

      if (recurso === "estado-financiero") {
        if (!metodo(req, res, ["GET"])) return true;
        req.resume();
        const actor = await autenticar(req, res);
        if (!actor) return true;
        if (!procesoId) { error(res, 404, "no_encontrado"); return true; }
        const estado = p.checkout.estado(actor, procesoId);
        json(res, 200, p.demostracion ? { ...estado, entorno: "demostracion",
          pagoElectronicoDisponible: estado.retencion.vigente } : estado);
        return true;
      }

      if (!metodo(req, res, ["POST"])) return true;
      const actor = await autenticar(req, res);
      if (!actor) return true;
      // Creación con tarjeta: Origin exacto, Idempotency-Key y cuerpo JSON estricto del Brick.
      if (tarjeta && intentoId === undefined) {
        if (req.headers.origin !== p.origen) { req.resume(); error(res, 403, "origen_no_permitido"); return true; }
        const identidad = procesoId ? p.checkout.identidadDe(procesoId) : null;
        if (!identidad) { req.resume(); error(res, 404, "no_encontrado"); return true; }
        if (!tarjeta.habilitacion().creacion) {
          req.resume();
          p.checkout.estado(actor, procesoId!);
          error(res, 503, "pagos_electronicos_no_habilitados", undefined, 3600);
          return true;
        }
        const clave = cabeceraUnica(req, "idempotency-key");
        if (!clave || !/^[\x21-\x7E]{1,128}$/.test(clave)) { req.resume(); error(res, 400, "solicitud_invalida"); return true; }
        let datos: TarjetaTokenizada | null;
        try { datos = tarjetaDe(await leerCuerpo(req, LIMITE_PAGO_TARJETA_BYTES)); }
        catch (e) {
          if (e instanceof ErrorCuerpo) { error(res, e.estado, e.codigo); return true; }
          throw e;
        }
        if (!datos) { error(res, 400, "solicitud_invalida"); return true; }
        const r = await tarjeta.iniciar(actor, identidad, clave, datos);
        res.setHeader("Location", `/api/v1/operaciones-gras/${encodeURIComponent(procesoId!)}/intentos-pago/` +
          `${encodeURIComponent(r.intentoId)}/recuperacion`);
        if (r.reintentarTrasMs !== undefined) res.setHeader("Retry-After", String(Math.ceil(r.reintentarTrasMs / 1000)));
        json(res, r.motivo === "repeticion" ? 200 : 201, resultadoTarjeta(r));
        return true;
      }
      if (!comando(req, res)) return true;
      if (!procesoId || intentoId === null) { error(res, 404, "no_encontrado"); return true; }
      const identidad = p.checkout.identidadDe(procesoId);
      if (!identidad) { error(res, 404, "no_encontrado"); return true; }

      const anterior = p.checkout.estado(actor, procesoId);
      if (p.demostracion) {
        let id = intentoId;
        if (id === undefined) {
          const clave = cabeceraUnica(req, "idempotency-key");
          if (!clave || !/^[\x21-\x7E]{1,128}$/.test(clave)) { error(res, 400, "solicitud_invalida"); return true; }
          id = await p.demostracion.despachar(actor, identidad, clave);
        }
        await p.demostracion.recuperar(actor, identidad, id);
        const estado = p.checkout.estado(actor, procesoId);
        if (intentoId === undefined) {
          res.setHeader("Location", `/api/v1/operaciones-gras/${encodeURIComponent(procesoId)}/intentos-pago/${encodeURIComponent(id)}/recuperacion`);
        }
        json(res, intentoId !== undefined || anterior.intento?.intentoId === id ? 200 : 201,
          resultadoDemostracion(estado, id));
        return true;
      }

      if (intentoId === undefined) {
        if (!p.habilitacion().creacion) {
          error(res, 503, "pagos_electronicos_no_habilitados", undefined, 3600);
          return true;
        }
        const clave = cabeceraUnica(req, "idempotency-key");
        if (!clave || !/^[\x21-\x7E]{1,128}$/.test(clave)) { error(res, 400, "solicitud_invalida"); return true; }
        const intento = await p.checkout.iniciar(actor, identidad, clave);
        res.setHeader("Location", `/api/v1/operaciones-gras/${encodeURIComponent(procesoId)}/intentos-pago/` +
          `${encodeURIComponent(intento)}/recuperacion`);
        json(res, 201, { intentoId: intento });
        return true;
      }

      if (tarjeta && tarjeta.esPropio(identidad, intentoId)) {
        if (!tarjeta.habilitacion().consulta) {
          error(res, 503, "pagos_electronicos_no_habilitados", undefined, 3600);
          return true;
        }
        const r = await tarjeta.recuperar(actor, identidad, intentoId);
        if (r.reintentarTrasMs !== undefined) res.setHeader("Retry-After", String(Math.ceil(r.reintentarTrasMs / 1000)));
        json(res, 200, resultadoTarjeta(r));
        return true;
      }
      if (!p.habilitacion().consulta) {
        error(res, 503, "pagos_electronicos_no_habilitados", undefined, 3600);
        return true;
      }
      const r = await p.checkout.recuperar(actor, identidad, intentoId);
      if (r.reintentarTrasMs !== undefined) res.setHeader("Retry-After", String(Math.ceil(r.reintentarTrasMs / 1000)));
      json(res, 200, { estado: r.estado, ...(r.url ? { urlPago: r.url } : {}), ...(r.motivo ? { motivo: r.motivo } : {}),
        ...(r.reintentarTrasMs !== undefined ? { reintentarTrasMs: r.reintentarTrasMs } : {}) });
      return true;
    } catch (e) {
      if (res.headersSent) return true;
      errorDominio(res, e);
      return true;
    }
  };
}
