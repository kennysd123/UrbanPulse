import type { Aviso, Notificacion, Observaciones, Pago, Preferencia, PuertoNivelFinanciero, PuertoPreferencias,
  Recurso, Sesion, Vinculo } from "../aplicacion/preferencias.js";
import type { AmbienteObservado, CredencialObservada, EstructuraToken, PerfilObservado,
  PuertoOAuth } from "../aplicacion/vinculos-preferencias.js";
import type { CausaProveedor, DiagnosticoProveedor } from "../aplicacion/diagnostico-proveedor.js";
import { ErrorSeguridad, generarPkce, sha256Hex, verificarFirmaAviso, type BovedaSecretos } from "./seguridad-preferencias.js";

// Transporte inyectado. La implementación real debe validar TLS, no seguir redirecciones, no
// reintentar y cortar la lectura al superar limiteBytes. En las pruebas es un doble controlado.
export type SolicitudHttp = Readonly<{ metodo: "GET" | "POST"; url: string; cabeceras: Readonly<Record<string, string>>;
  cuerpo: string | null; limiteBytes: number; senal: AbortSignal }>;
// reintentar: valor crudo de Retry-After cuando el proveedor lo envía. solicitud: x-request-id del proveedor.
export type RespuestaHttp = Readonly<{ estado: number; cuerpo: string; redirigida: boolean; tipo: string | null;
  reintentar?: string | null; solicitud?: string | null }>;
export type Transporte = (s: SolicitudHttp) => Promise<RespuestaHttp>;

export const ORIGEN_API_MP = "https://api.mercadopago.com";
export const ORIGEN_AUTORIZACION_MP_PE = "https://auth.mercadopago.com.pe";

export type MotivoProveedor = "timeout" | "tamano" | "redireccion" | "http" | "formato" | "acceso" | "credencial" |
  "limite";
export class ErrorProveedor extends Error {
  constructor(readonly motivo: MotivoProveedor, readonly estado?: number, readonly reintentarTrasMs?: number,
    readonly diagnostico?: DiagnosticoProveedor) {
    super(motivo);
  }
}

// TARGETED-PAYMENT-RECOVERY-01: texto del proveedor sin correos, credenciales, tokens ni secuencias numéricas
// largas (posibles PAN o documentos), sin controles y acotado. Nunca se conserva el cuerpo crudo.
export function saneado(v: unknown, max: number): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const t = String(v)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, "[correo]")
    .replace(/\b(?:TEST|APP_USR)-[A-Za-z0-9-]+/g, "[credencial]")
    .replace(/\b(?=[A-Za-z0-9]*[0-9])(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{20,}\b/g, "[token]")
    .replace(/[0-9]{9,}/g, "[numero]")
    .trim();
  return t ? t.slice(0, max) : null;
}

// Diagnóstico de una respuesta de error: solo message, error, status, cause[].code/description y x-request-id.
export function diagnosticoRespuesta(r: RespuestaHttp): DiagnosticoProveedor {
  let o: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(r.cuerpo);
    if (v !== null && typeof v === "object" && !Array.isArray(v)) o = v as Record<string, unknown>;
  } catch { /* cuerpo no JSON: solo estado e identificador */ }
  const crudas = Array.isArray(o.cause) ? o.cause : o.cause !== null && typeof o.cause === "object" ? [o.cause] : [];
  const causas: CausaProveedor[] = [];
  for (const c of crudas.slice(0, 10)) {
    if (c === null || typeof c !== "object") continue;
    const x = c as Record<string, unknown>;
    const codigo = typeof x.code === "number" || typeof x.code === "string" ? String(x.code) : "";
    if (/^[A-Za-z0-9_.-]{1,40}$/.test(codigo)) causas.push({ codigo, descripcion: saneado(x.description, 300) });
  }
  const id = typeof r.solicitud === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(r.solicitud) ? r.solicitud : null;
  const estado = saneado(o.status, 16);
  return { estadoHttp: r.estado, mensaje: saneado(o.message, 300), error: saneado(o.error, 100),
    estado: estado !== null && /^[A-Za-z0-9_ -]{1,16}$/.test(estado) ? estado : null, causas, solicitud: id };
}

// Retry-After en segundos o fecha HTTP. Valores inválidos se ignoran; el backoff local sigue rigiendo.
export const MAXIMA_PAUSA_PROVEEDOR_MS = 3_600_000;
export function pausaRetryAfter(valor: string | null | undefined, ahoraMs: number): number | null {
  if (!valor) return null;
  const v = valor.trim();
  if (/^[0-9]{1,7}$/.test(v)) return Math.min(Number(v) * 1000, MAXIMA_PAUSA_PROVEEDOR_MS);
  if (!/^[A-Z][a-z]{2}, [0-9]{2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}:[0-9]{2} GMT$/.test(v)) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.min(Math.max(t - ahoraMs, 0), MAXIMA_PAUSA_PROVEEDOR_MS) : null;
}

// Transporte operativo sobre fetch de Node: TLS verificado por el runtime (no definir
// NODE_TLS_REJECT_UNAUTHORIZED), solo orígenes HTTPS permitidos, sin seguir redirecciones, sin
// reintentos y con corte de lectura al superar el límite. Las pruebas lo ejercitan con un fetch doble.
export type OpcionesTransporte = Readonly<{ fetch?: typeof fetch; origenes?: readonly string[] }>;
export function transporteFetch(o: OpcionesTransporte = {}): Transporte {
  const ejecutar = o.fetch ?? fetch;
  const origenes = o.origenes ?? [ORIGEN_API_MP];
  return async s => {
    const url = new URL(s.url);
    if (url.protocol !== "https:" || !origenes.includes(url.origin) || url.username || url.password) {
      throw new ErrorProveedor("redireccion");
    }
    const r = await ejecutar(url, { method: s.metodo, headers: { ...s.cabeceras }, body: s.cuerpo ?? undefined,
      redirect: "manual", signal: s.senal, cache: "no-store" });
    const redirigida = r.type === "opaqueredirect" || r.redirected || (r.status >= 300 && r.status < 400);
    const declarada = Number(r.headers.get("content-length"));
    if (Number.isFinite(declarada) && declarada > s.limiteBytes) {
      await r.body?.cancel().catch(() => undefined);
      throw new ErrorProveedor("tamano");
    }
    const partes: Uint8Array[] = [];
    let total = 0;
    const lector = r.body?.getReader();
    if (lector) {
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        total += value.byteLength;
        if (total > s.limiteBytes) {
          await lector.cancel().catch(() => undefined);
          throw new ErrorProveedor("tamano");
        }
        partes.push(value);
      }
    }
    let cuerpo: string;
    try { cuerpo = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes)); }
    catch { throw new ErrorProveedor("formato"); }
    return { estado: r.status, cuerpo, redirigida, tipo: r.headers.get("content-type"),
      reintentar: r.headers.get("retry-after"), solicitud: r.headers.get("x-request-id") };
  };
}

// Conserva el texto fuente de cada número para no perder precisión en IDs ni importes.
export class NumeroFuente {
  constructor(readonly texto: string) {}
}
type Revividor = (this: unknown, clave: string, valor: unknown, contexto?: { source?: unknown }) => unknown;
export function parsearJson(texto: string): unknown {
  let fuente = true;
  const revividor: Revividor = (_clave, valor, contexto) => {
    if (typeof valor !== "number") return valor;
    if (typeof contexto?.source !== "string") { fuente = false; return valor; }
    return new NumeroFuente(contexto.source);
  };
  let valor: unknown;
  try { valor = JSON.parse(texto, revividor as (k: string, v: unknown) => unknown); }
  catch { throw new ErrorProveedor("formato"); }
  if (!fuente) throw new ErrorProveedor("formato");
  return valor;
}

export function objeto(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v) || v instanceof NumeroFuente) throw new ErrorProveedor("formato");
  return v as Record<string, unknown>;
}
export function lista(v: unknown): unknown[] {
  if (!Array.isArray(v)) throw new ErrorProveedor("formato");
  return v;
}
export function texto(v: unknown, max = 256): string {
  if (typeof v !== "string" || v.length < 1 || v.length > max) throw new ErrorProveedor("formato");
  return v;
}
export function idRemoto(v: unknown): string {
  if (v instanceof NumeroFuente && /^[1-9][0-9]{0,29}$/.test(v.texto)) return v.texto;
  if (typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v)) return v;
  throw new ErrorProveedor("formato");
}
export function entero(v: unknown): number {
  if (!(v instanceof NumeroFuente) || !/^(0|[1-9][0-9]{0,14})$/.test(v.texto)) throw new ErrorProveedor("formato");
  return Number(v.texto);
}
// Conversión decimal exacta, sin aritmética binaria. Más de dos decimales o exponentes: rechazo.
export function centimosDe(v: unknown): number {
  if (!(v instanceof NumeroFuente)) throw new ErrorProveedor("formato");
  const m = /^(0|[1-9][0-9]{0,13})(?:\.([0-9]{1,2}))?$/.exec(v.texto);
  if (!m) throw new ErrorProveedor("formato");
  const c = BigInt(m[1]!) * 100n + BigInt((m[2] ?? "0").padEnd(2, "0"));
  if (c > BigInt(Number.MAX_SAFE_INTEGER)) throw new ErrorProveedor("formato");
  return Number(c);
}
export function decimalDe(centimos: number): string {
  if (!Number.isSafeInteger(centimos) || centimos < 0) throw new ErrorProveedor("formato");
  const c = BigInt(centimos);
  return `${c / 100n}.${String(c % 100n).padStart(2, "0")}`;
}
const ISO = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?(Z|[+-][0-9]{2}:[0-9]{2})$/;
function instante(v: unknown): number {
  const t = typeof v === "string" && ISO.test(v) ? Date.parse(v) : NaN;
  if (!Number.isSafeInteger(t)) throw new ErrorProveedor("formato");
  return t;
}

export type Limites = Readonly<{ limiteMs: number; limiteBytes: number; reloj?: () => number }>;

export async function llamar(transporte: Transporte, l: Limites, metodo: "GET" | "POST", url: string,
    cabeceras: Record<string, string>, cuerpo: string | null, admite404 = false): Promise<unknown | null> {
  const control = new AbortController();
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<never>((_resolver, rechazar) => {
    reloj = setTimeout(() => { control.abort(); rechazar(new ErrorProveedor("timeout")); }, l.limiteMs);
  });
  try {
    const r = await Promise.race([transporte({ metodo, url, cabeceras: { Accept: "application/json", ...cabeceras },
      cuerpo, limiteBytes: l.limiteBytes, senal: control.signal }), tope]);
    if (r.redirigida || (r.estado >= 300 && r.estado < 400)) throw new ErrorProveedor("redireccion", r.estado);
    if (new TextEncoder().encode(r.cuerpo).length > l.limiteBytes) throw new ErrorProveedor("tamano");
    if (r.estado === 404 && admite404) return null;
    if (r.estado === 429 || r.estado === 503) {
      throw new ErrorProveedor("limite", r.estado, pausaRetryAfter(r.reintentar, (l.reloj ?? Date.now)()) ?? undefined);
    }
    if (r.estado === 401 || r.estado === 403) throw new ErrorProveedor("acceso", r.estado, undefined, diagnosticoRespuesta(r));
    if (r.estado < 200 || r.estado > 299) throw new ErrorProveedor("http", r.estado, undefined, diagnosticoRespuesta(r));
    if (!r.tipo || !/^application\/json(\s*;|$)/i.test(r.tipo)) throw new ErrorProveedor("formato");
    return parsearJson(r.cuerpo);
  } finally {
    clearTimeout(reloj);
  }
}

type MaterialDelegado = { acceso: string; renovacion: string };

// Estructura observable del token (prefijo, aplicación y usuario embebidos). El token nunca sale de aquí.
export function estructuraToken(acceso: string): EstructuraToken {
  const m = /^(APP_USR|TEST)-([0-9]{6,25})-[0-9]{6}-[A-Za-z0-9]+-([0-9]{5,20})$/.exec(acceso);
  return m ? { tipo: m[1] as "TEST" | "APP_USR", app: m[2]!, usuario: m[3]! } : { tipo: "otro", app: null, usuario: null };
}

// GET /users/me con la credencial delegada. Solo se conservan id, sitio y la marca test_user.
async function perfilMp(transporte: Transporte, l: Limites, acceso: string): Promise<PerfilObservado> {
  const r = objeto(await llamar(transporte, l, "GET", ORIGEN_API_MP + "/users/me", { Authorization: `Bearer ${acceso}` }, null));
  const tags = Array.isArray(r.tags) ? r.tags : [];
  return { id: idRemoto(r.id), sitio: texto(r.site_id, 8), pruebas: tags.includes("test_user") };
}
export function material(boveda: BovedaSecretos, referencia: string): MaterialDelegado {
  const crudo = boveda.leer(referencia);
  if (!crudo) throw new ErrorProveedor("credencial");
  let m: Partial<MaterialDelegado> | null;
  try { m = JSON.parse(crudo) as Partial<MaterialDelegado> | null; }
  catch { throw new ErrorProveedor("credencial"); }
  if (!m || typeof m.acceso !== "string" || !m.acceso || typeof m.renovacion !== "string") throw new ErrorProveedor("credencial");
  return m as MaterialDelegado;
}

export type ConfiguracionPreferenciasHttp = Readonly<{
  app: string; titulo: string; limiteMs: number; limiteBytes: number; maxPaginas: number; tamanoPagina: number;
  backUrls: Readonly<{ success: string; pending: string; failure: string }>;
  // Campo de URL hospedada y hosts admitidos: pendientes de contrato confirmado del entorno.
  campoUrl: "init_point" | "sandbox_init_point"; hostsSalida: readonly string[];
  toleranciaFirmaMs: number; claveFirma: (app: string) => string; reloj?: () => number;
}>;

export class AdaptadorPreferenciasHttp implements PuertoPreferencias {
  constructor(private readonly transporte: Transporte, private readonly boveda: BovedaSecretos,
    private readonly config: ConfiguracionPreferenciasHttp) {
    if (!(config.limiteMs > 0) || !(config.limiteBytes > 0) || !(config.maxPaginas > 0) ||
        !(config.tamanoPagina > 0 && config.tamanoPagina <= 100) || !config.hostsSalida.length) {
      throw new ErrorProveedor("formato");
    }
  }

  private get(ruta: string, token: string, admite404 = false) {
    return llamar(this.transporte, this.config, "GET", ORIGEN_API_MP + ruta, { Authorization: `Bearer ${token}` },
      null, admite404);
  }

  // Un único POST por permiso consumido. Ningún reintento automático ante error o timeout.
  async crear(s: Sesion, acceso: Vinculo): Promise<Preferencia> {
    const { acceso: token } = material(this.boveda, acceso.secretoRef);
    const decimales: string[] = [];
    const dec = (c: number) => { decimales.push(decimalDe(c)); return `\u0000dec${decimales.length - 1}\u0000`; };
    const cuerpo: Record<string, unknown> = {
      items: [{ id: "reserva-gras", title: this.config.titulo, quantity: 1, currency_id: "PEN", unit_price: dec(s.importe) }],
      external_reference: s.referencia,
      expires: true,
      expiration_date_from: new Date(s.desde).toISOString(),
      expiration_date_to: new Date(s.vence).toISOString(),
      back_urls: this.config.backUrls,
    };
    if (s.comision !== null) cuerpo.marketplace_fee = dec(s.comision);
    const json = JSON.stringify(cuerpo).replace(/"\\u0000dec([0-9]+)\\u0000"/g, (_m, i: string) => decimales[Number(i)]!);
    const r = await llamar(this.transporte, this.config, "POST", ORIGEN_API_MP + "/checkout/preferences",
      { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, json);
    return this.preferencia(r);
  }

  preferencia(v: unknown): Preferencia {
    const o = objeto(v);
    const items = lista(o.items);
    if (items.length !== 1 || o.expires !== true) throw new ErrorProveedor("formato");
    const item = objeto(items[0]);
    if (entero(item.quantity) !== 1) throw new ErrorProveedor("formato");
    const url = new URL(texto(o[this.config.campoUrl], 2048));
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !this.config.hostsSalida.includes(url.hostname)) throw new ErrorProveedor("formato");
    return { id: idRemoto(o.id), referencia: texto(o.external_reference, 128), vendedor: idRemoto(o.collector_id),
      moneda: texto(item.currency_id, 3), importe: centimosDe(item.unit_price),
      comision: o.marketplace_fee === undefined || o.marketplace_fee === null ? null : centimosDe(o.marketplace_fee),
      vence: instante(o.expiration_date_to), url: url.href };
  }

  async pago(v: unknown, token: string): Promise<Pago> {
    const o = objeto(v);
    const id = idRemoto(o.id);
    let preferencia = "";
    // Relación pago → preferencia por la orden comercial. Lectura candidata pendiente de verificar
    // permisos y campos en sandbox. Sin relación inequívoca queda vacía y abre incidencia.
    const orden = o.order === undefined || o.order === null ? null : objeto(o.order);
    if (orden && orden.type === "mercadopago") {
      const mo = await this.get(`/merchant_orders/${encodeURIComponent(idRemoto(orden.id))}`, token, true);
      if (mo) {
        const m = objeto(mo);
        const pagos = lista(m.payments ?? []).map(p => idRemoto(objeto(p).id));
        if (typeof m.preference_id === "string" && pagos.includes(id)) preferencia = idRemoto(m.preference_id);
      }
    }
    return { id, referencia: typeof o.external_reference === "string" ? o.external_reference : "",
      vendedor: idRemoto(o.collector_id), moneda: texto(o.currency_id, 3), importe: centimosDe(o.transaction_amount),
      preferencia, estado: texto(o.status, 32), prueba: o.live_mode === false };
  }

  // Enumera ambas colecciones hasta agotar la paginación. Cualquier inconsistencia marca incompleto.
  private async buscar(ruta: string, token: string, extraer: (o: Record<string, unknown>) =>
      { ids: string[]; total: number }): Promise<{ ids: string[]; completo: boolean }> {
    const ids: string[] = [];
    let offset = 0;
    let total: number | null = null;
    for (let pagina = 0; pagina < this.config.maxPaginas; pagina++) {
      const r = extraer(objeto(await this.get(`${ruta}&offset=${offset}&limit=${this.config.tamanoPagina}`, token)));
      if (total !== null && r.total !== total) return { ids, completo: false };
      total = r.total;
      for (const id of r.ids) if (!ids.includes(id)) ids.push(id);
      offset += r.ids.length;
      if (offset >= total) return { ids, completo: offset === total && ids.length === total };
      if (r.ids.length === 0) return { ids, completo: false };
    }
    return { ids, completo: false };
  }

  async consultar(s: Sesion, acceso: Vinculo, avisados: readonly string[]): Promise<Observaciones> {
    const { acceso: token } = material(this.boveda, acceso.secretoRef);
    const ref = encodeURIComponent(s.referencia);
    const prefs = await this.buscar(`/checkout/preferences/search?external_reference=${ref}`, token, o => ({
      ids: lista(o.elements).map(e => idRemoto(objeto(e).id)), total: entero(o.total) }));
    const pagos = await this.buscar(`/v1/payments/search?external_reference=${ref}&sort=date_created&criteria=asc`, token,
      o => ({ ids: lista(o.results).map(e => idRemoto(objeto(e).id)), total: entero(objeto(o.paging).total) }));
    const datos: Observaciones = { preferencias: [], pagos: [], incompleto: !prefs.completo || !pagos.completo,
      encontrados: [] };
    const faltante = (r: Recurso) => { datos.incompleto = true; datos.encontrados!.push(r); };
    for (const id of new Set([...prefs.ids, ...(s.preferencia ? [s.preferencia] : [])])) {
      const r = await this.get(`/checkout/preferences/${encodeURIComponent(idRemoto(id))}`, token, true);
      if (r) datos.preferencias.push(this.preferencia(r)); else faltante({ tipo: "preferencia", id });
    }
    for (const id of new Set([...pagos.ids, ...avisados])) {
      const r = await this.get(`/v1/payments/${encodeURIComponent(idRemoto(id))}`, token, true);
      if (r) datos.pagos.push(await this.pago(r, token)); else faltante({ tipo: "pago", id });
    }
    return datos;
  }

  async consultarPago(acceso: Vinculo, pago: string): Promise<Pago | null> {
    const { acceso: token } = material(this.boveda, acceso.secretoRef);
    const r = await this.get(`/v1/payments/${encodeURIComponent(idRemoto(pago))}`, token, true);
    return r ? this.pago(r, token) : null;
  }

  autenticar(n: Notificacion, ahora: number): Aviso {
    if (n.app !== this.config.app || n.tipo !== "payment" || !/^payment\.(created|updated)$/.test(n.accion) ||
        n.id !== n.cuerpoId || (n.usuario !== null && !/^[0-9]{1,30}$/.test(n.usuario))) {
      throw new ErrorSeguridad("aviso_ambiguo");
    }
    const { id } = verificarFirmaAviso({ firma: n.firma, entrega: n.entrega, id: n.id },
      this.config.claveFirma(n.app), ahora, this.config.toleranciaFirmaMs);
    return { app: n.app, entrega: n.entrega, pago: id, vendedor: n.usuario,
      huella: sha256Hex(JSON.stringify([n.app, n.entrega, id, n.tipo, n.accion, n.usuario])) };
  }
}

// El secreto de la aplicación llega por configuración externa (gestor de secretos o variable), no por base.
export type ConfiguracionOAuthHttp = Readonly<{ app: string; secretoApp: () => string | null; limiteMs: number;
  limiteBytes: number; reloj?: () => number }>;

export class AdaptadorOAuthHttp implements PuertoOAuth {
  constructor(private readonly transporte: Transporte, private readonly boveda: BovedaSecretos,
    private readonly config: ConfiguracionOAuthHttp) {}

  preparar() { return generarPkce(this.boveda); }
  hashEstado(estado: string) { return sha256Hex(estado); }
  descartar(referencia: string) { this.boveda.descartar(referencia); }

  urlAutorizacion(p: Readonly<{ app: string; estado: string; desafio: string; redirectUri: string; prueba: boolean }>) {
    const u = new URL("/authorization", ORIGEN_AUTORIZACION_MP_PE);
    u.search = new URLSearchParams({ client_id: p.app, response_type: "code", platform_id: "mp", state: p.estado,
      redirect_uri: p.redirectUri, code_challenge: p.desafio, code_challenge_method: "S256" }).toString();
    return u.href;
  }

  private async token(cuerpo: Record<string, unknown>, ahora: number): Promise<CredencialObservada> {
    const secreto = this.config.secretoApp();
    if (!secreto) throw new ErrorProveedor("credencial");
    const r = objeto(await llamar(this.transporte, this.config, "POST", ORIGEN_API_MP + "/oauth/token",
      { "Content-Type": "application/json" }, JSON.stringify({ client_id: this.config.app, client_secret: secreto, ...cuerpo })));
    const acceso = texto(r.access_token, 4096);
    const renovacion = texto(r.refresh_token, 4096);
    if (typeof r.token_type !== "string" || r.token_type.toLowerCase() !== "bearer") throw new ErrorProveedor("formato");
    const vigencia = entero(r.expires_in);
    if (vigencia < 1) throw new ErrorProveedor("formato");
    const ambiente: AmbienteObservado = r.live_mode === false ? "sandbox_explicito" : r.live_mode === true ? "produccion" :
      r.live_mode === undefined ? "ausente" : "invalido";
    const vendedor = idRemoto(r.user_id);
    const alcances = typeof r.scope === "string" ? r.scope.split(" ").filter(Boolean) : [];
    // public_key de la misma respuesta autorizada. Forma inválida o ausente: null (nunca se sustituye por otra).
    const clavePublica = typeof r.public_key === "string" &&
      /^(TEST|APP_USR)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.public_key) ? r.public_key : null;
    return { secretoRef: this.boveda.guardar(JSON.stringify({ acceso, renovacion }), "credencial"), vendedor,
      venceMs: ahora + vigencia * 1000, alcances, ambiente, pruebaSolicitada: cuerpo.test_token === true,
      estructura: estructuraToken(acceso), clavePublica };
  }

  perfil(secretoRef: string): Promise<PerfilObservado> {
    let acceso: string;
    try { acceso = material(this.boveda, secretoRef).acceso; }
    catch (e) { return Promise.reject(e); }
    return perfilMp(this.transporte, this.config, acceso);
  }

  canjear(p: Readonly<{ codigo: string; verificadorRef: string; redirectUri: string; prueba: boolean }>, ahora: number) {
    const verificador = this.boveda.leer(p.verificadorRef);
    if (!verificador) return Promise.reject(new ErrorProveedor("credencial"));
    return this.token({ grant_type: "authorization_code", code: p.codigo, redirect_uri: p.redirectUri,
      code_verifier: verificador, ...(p.prueba ? { test_token: true } : {}) }, ahora);
  }

  renovar(p: Readonly<{ secretoRef: string; prueba: boolean }>, ahora: number) {
    let renovacion: string;
    try { renovacion = material(this.boveda, p.secretoRef).renovacion; }
    catch (e) { return Promise.reject(e); }
    return this.token({ grant_type: "refresh_token", refresh_token: renovacion,
      ...(p.prueba ? { test_token: true } : {}) }, ahora);
  }
}

// DH-MP-03 nivel 2 para vínculos de identidad sintética. Exige conjuntamente: criterio DH-MP-02
// autorizado, token TEST- con aplicación y usuario embebidos coincidentes, atestación vigente de
// preflight de solo lectura y comprador sintético acreditado (externa a M08) y /users/me actual
// test_user MPE del mismo vendedor. Cualquier duda devuelve false. No habilita la creación (nivel 3).
export type AtestacionFinanciera = Readonly<{ vendedor: string; preflightConforme: boolean;
  compradorAcreditado: boolean; venceMs: number }>;
export type ConfiguracionNivelFinanciero = Readonly<{ app: string; criterioFinanciero: boolean;
  atestacion: (vendedor: string) => AtestacionFinanciera | null; limiteMs: number; limiteBytes: number;
  reloj?: () => number }>;

export class AcreditacionFinancieraMp implements PuertoNivelFinanciero {
  constructor(private readonly transporte: Transporte, private readonly boveda: BovedaSecretos,
    private readonly config: ConfiguracionNivelFinanciero) {}

  async acreditado(v: Vinculo): Promise<boolean> {
    if (!this.config.criterioFinanciero || v.ambiente !== "identidad_sintetica" || v.app !== this.config.app) return false;
    let acceso: string;
    try { acceso = material(this.boveda, v.secretoRef).acceso; } catch { return false; }
    const e = estructuraToken(acceso);
    if (e.tipo !== "TEST" || e.app !== this.config.app || e.usuario !== v.vendedor) return false;
    const a = this.config.atestacion(v.vendedor);
    const ahora = (this.config.reloj ?? Date.now)();
    if (!a || a.vendedor !== v.vendedor || a.preflightConforme !== true || a.compradorAcreditado !== true ||
        !(a.venceMs > ahora)) return false;
    let p: PerfilObservado;
    try { p = await perfilMp(this.transporte, this.config, acceso); } catch { return false; }
    return p.id === v.vendedor && p.pruebas && p.sitio === "MPE";
  }
}
