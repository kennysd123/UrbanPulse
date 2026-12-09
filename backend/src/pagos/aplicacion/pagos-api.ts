import type { DiagnosticoProveedor } from "./diagnostico-proveedor.js";
import type { Vinculo } from "./preferencias.js";

export { diagnosticoDe, type CausaProveedor, type DiagnosticoProveedor } from "./diagnostico-proveedor.js";

// Checkout API Payments (DH-PAY-01, PAYMENTS-FUNCTIONAL-EXECUTION-01): POST /v1/payments con OAuth del vendedor y
// application_fee. Este archivo fija el contrato de aplicación y la clasificación de resultados; no conoce HTTP.

export const AMBIENTE_MP_PAYMENTS = { proveedor: "mp-payments", entorno: "aislado" } as const;

// Datos que el navegador obtiene del SDK oficial (Card Payment Brick). Nunca PAN, CVV ni vencimiento.
export type TarjetaTokenizada = Readonly<{ token: string; medio: string; emisor: string | null;
  identificacion: Readonly<{ tipo: string; numero: string }> | null }>;
// Importes, comisión, referencia y pagador los fija el backend. claveIdempotencia se persiste antes del POST.
export type SolicitudPagoApi = Readonly<{ referencia: string; importe: number; comision: number | null;
  pagadorEmail: string; claveIdempotencia: string; descripcion: string }>;
export type DesafioAutenticacion = Readonly<{ url: string; creq: string }>;
// prueba solo es true con live_mode=false explícito. comisionObservada: suma de fee_details application_fee.
export type PagoApi = Readonly<{ id: string; referencia: string; vendedor: string; moneda: string; importe: number;
  comisionObservada: number | null; estado: string; detalle: string; prueba: boolean;
  desafio: DesafioAutenticacion | null }>;

// Rechazo de la solicitud de creación (PAYMENTS-HTTP-COMPLETION-01). local=true: validación previa al envío, nada
// salió del backend y el intento se cierra sin efecto. Remoto: solo 400/422 (validación del cuerpo) son candidatos;
// el cierre exige además una búsqueda completa sin pagos tras un margen. 401, 403, 409, 5xx o timeout: incierto.
export const RECHAZOS_CANDIDATOS: ReadonlySet<number> = new Set([400, 422]);

export class RechazoSolicitud extends Error {
  constructor(readonly estadoHttp: number, readonly local = false,
    readonly diagnostico: DiagnosticoProveedor | null = null) { super("rechazo_solicitud"); }
}

// Forma del token del SDK: alfanumérico con al menos una letra (un PAN nunca pasa) y datos auxiliares acotados.
export const TOKEN_TARJETA = /^(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{20,64}$/;
export function tarjetaValida(t: TarjetaTokenizada): boolean {
  return TOKEN_TARJETA.test(t.token) && /^[a-z_]{2,30}$/.test(t.medio) && (t.emisor === null || /^[0-9]{1,12}$/.test(t.emisor)) &&
    (t.identificacion === null || (/^[A-Za-z]{2,10}$/.test(t.identificacion.tipo) &&
      /^[A-Za-z0-9-]{4,20}$/.test(t.identificacion.numero)));
}

// URL del desafío 3DS: solo HTTPS, sin credenciales ni puerto, hacia un host autorizado (exacto o subdominio).
export function desafioValido(d: DesafioAutenticacion, hosts: readonly string[]): boolean {
  if (d.url.length > 2048 || !/^[A-Za-z0-9+/=_-]{1,8192}$/.test(d.creq)) return false;
  let u: URL;
  try { u = new URL(d.url); } catch { return false; }
  const h = u.hostname.toLowerCase();
  return u.protocol === "https:" && !u.username && !u.password && !u.port && !u.hash &&
    hosts.some(x => h === x.toLowerCase() || h.endsWith("." + x.toLowerCase()));
}

export interface PuertoPagosApi {
  // Un único POST por intento; sin reintentos. Timeout o 5xx: resultado incierto (se recupera por búsqueda).
  crear(acceso: Vinculo, solicitud: SolicitudPagoApi, tarjeta: TarjetaTokenizada): Promise<PagoApi>;
  consultar(acceso: Vinculo, pago: string): Promise<PagoApi | null>;
  // Enumeración completa por external_reference con la credencial del vendedor del intento.
  buscar(acceso: Vinculo, referencia: string): Promise<readonly PagoApi[]>;
}

export type EsperadoPagoApi = Readonly<{ referencia: string; vendedor: string; importe: number; comision: number | null }>;
export type EstadoPagoApi = "verificado" | "rechazado" | "pendiente" | "desafio" | "incierto" | "incidencia";
// comision: solicitada (backend), observada (fee_details) y si coincide. La distribución efectiva no se declara aquí.
export type ResultadoPagoApi = Readonly<{ estado: EstadoPagoApi; motivo?: string; pagoId?: string;
  desafio?: DesafioAutenticacion; comision?: Readonly<{ solicitada: number | null; observada: number | null }> }>;

const ABIERTOS = new Set(["pending", "in_process", "authorized", "in_mediation"]);
const SIN_EFECTO = new Set(["rejected", "cancelled"]);

function concordante(e: EsperadoPagoApi, p: PagoApi): boolean {
  return p.prueba && p.referencia === e.referencia && p.vendedor === e.vendedor && p.importe === e.importe &&
    p.moneda === "PEN";
}

/**
 * Clasifica la enumeración completa de pagos de una referencia. Sin pagos el resultado es incierto (el POST pudo no
 * haber llegado); cualquier pago discordante, multiplicidad o estado desconocido abre incidencia. Un aprobado solo
 * se verifica si no queda otro efecto posible y si la comisión observada no contradice la solicitada.
 */
export function clasificarPagosApi(e: EsperadoPagoApi, pagos: readonly PagoApi[]): ResultadoPagoApi {
  const comision = (p?: PagoApi) => ({ solicitada: e.comision, observada: p?.comisionObservada ?? null });
  if (!pagos.length) return { estado: "incierto" };
  if (new Set(pagos.map(p => p.id)).size !== pagos.length) return { estado: "incidencia", motivo: "pago_duplicado_en_enumeracion" };
  if (pagos.some(p => !concordante(e, p))) return { estado: "incidencia", motivo: "pago_discordante" };
  if (pagos.some(p => p.estado !== "approved" && !ABIERTOS.has(p.estado) && !SIN_EFECTO.has(p.estado))) {
    return { estado: "incidencia", motivo: "estado_incompatible" };
  }
  const aprobados = pagos.filter(p => p.estado === "approved");
  const abiertos = pagos.filter(p => ABIERTOS.has(p.estado));
  if (aprobados.length > 1) return { estado: "incidencia", motivo: "multiplicidad_pagos" };
  if (aprobados.length === 1) {
    const a = aprobados[0]!;
    if (abiertos.length) return { estado: "incidencia", motivo: "efecto_adicional_posible", pagoId: a.id };
    if (a.comisionObservada !== null && a.comisionObservada !== e.comision) {
      return { estado: "incidencia", motivo: "comision_discordante", pagoId: a.id, comision: comision(a) };
    }
    return { estado: "verificado", pagoId: a.id, comision: comision(a) };
  }
  if (abiertos.length > 1) return { estado: "incidencia", motivo: "multiplicidad_pagos" };
  if (abiertos.length === 1) {
    const p = abiertos[0]!;
    return p.detalle === "pending_challenge" && p.desafio ?
      { estado: "desafio", pagoId: p.id, desafio: p.desafio } : { estado: "pendiente", pagoId: p.id, motivo: p.detalle };
  }
  // Todos rechazados o cancelados: cada POST es un pago distinto y ninguno puede aprobarse ya.
  return { estado: "rechazado", pagoId: pagos[pagos.length - 1]!.id, motivo: pagos[pagos.length - 1]!.detalle };
}
