import { RECHAZOS_CANDIDATOS, RechazoSolicitud, tarjetaValida, type PagoApi, type PuertoPagosApi, type SolicitudPagoApi,
  type TarjetaTokenizada } from "../aplicacion/pagos-api.js";
import type { Vinculo } from "../aplicacion/preferencias.js";
import { centimosDe, decimalDe, entero, ErrorProveedor, idRemoto, lista, llamar, material, objeto, ORIGEN_API_MP, texto,
  type Limites, type Transporte } from "./adaptador-preferencias-http.js";
import type { BovedaSecretos } from "./seguridad-preferencias.js";

// Adaptador Checkout API Payments. Reutiliza el transporte endurecido de R2B (HTTPS, sin redirecciones, sin
// reintentos, límites de tiempo y tamaño, números con texto fuente). El token de tarjeta y el correo del pagador
// solo viajan en el cuerpo del POST; nunca se registran ni se devuelven.
export type ConfiguracionPagosApiHttp = Limites & Readonly<{
  tamanoPagina: number; maxPaginas: number; notificacion: string | null;
}>;


export class AdaptadorPagosApiHttp implements PuertoPagosApi {
  constructor(private readonly transporte: Transporte, private readonly boveda: BovedaSecretos,
    private readonly config: ConfiguracionPagosApiHttp) {
    if (!(config.limiteMs > 0) || !(config.limiteBytes > 0) || !(config.maxPaginas > 0) ||
        !(config.tamanoPagina > 0 && config.tamanoPagina <= 100)) throw new ErrorProveedor("formato");
    if (config.notificacion !== null && !/^https:\/\/[^\s/@]+\/\S*$/.test(config.notificacion)) throw new ErrorProveedor("formato");
  }

  async crear(acceso: Vinculo, s: SolicitudPagoApi, t: TarjetaTokenizada): Promise<PagoApi> {
    if (!tarjetaValida(t) ||
        !/^[\x21-\x7E]{1,128}$/.test(s.claveIdempotencia) || !/^[^@\s]{1,64}@[^@\s]{1,190}$/.test(s.pagadorEmail)) {
      throw new RechazoSolicitud(400, true);
    }
    const { acceso: token } = material(this.boveda, acceso.secretoRef);
    const decimales: string[] = [];
    const dec = (c: number) => { decimales.push(decimalDe(c)); return `\u0000dec${decimales.length - 1}\u0000`; };
    const cuerpo: Record<string, unknown> = {
      transaction_amount: dec(s.importe),
      installments: 1,
      token: t.token,
      payment_method_id: t.medio,
      ...(t.emisor !== null ? { issuer_id: t.emisor } : {}),
      description: s.descripcion,
      external_reference: s.referencia,
      capture: true,
      binary_mode: false,
      three_d_secure_mode: "optional",
      payer: { email: s.pagadorEmail,
        ...(t.identificacion ? { identification: { type: t.identificacion.tipo, number: t.identificacion.numero } } : {}) },
      ...(this.config.notificacion ? { notification_url: this.config.notificacion } : {}),
    };
    if (s.comision !== null) cuerpo.application_fee = dec(s.comision);
    const json = JSON.stringify(cuerpo).replace(/"\\u0000dec([0-9]+)\\u0000"/g, (_m, i: string) => decimales[Number(i)]!);
    let r: unknown;
    try {
      r = await llamar(this.transporte, this.config, "POST", ORIGEN_API_MP + "/v1/payments",
        { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Idempotency-Key": s.claveIdempotencia }, json);
    } catch (e) {
      if (e instanceof ErrorProveedor && (e.motivo === "http" || e.motivo === "acceso") && e.estado !== undefined &&
          RECHAZOS_CANDIDATOS.has(e.estado)) throw new RechazoSolicitud(e.estado, false, e.diagnostico ?? null);
      throw e;
    }
    return this.pago(r);
  }

  async consultar(acceso: Vinculo, pago: string): Promise<PagoApi | null> {
    const { acceso: token } = material(this.boveda, acceso.secretoRef);
    const r = await llamar(this.transporte, this.config, "GET", ORIGEN_API_MP + `/v1/payments/${encodeURIComponent(idRemoto(pago))}`,
      { Authorization: `Bearer ${token}` }, null, true);
    return r === null ? null : this.pago(r);
  }

  // Enumeración completa por referencia; si la paginación es incoherente se lanza (el llamador queda incierto).
  async buscar(acceso: Vinculo, referencia: string): Promise<readonly PagoApi[]> {
    const { acceso: token } = material(this.boveda, acceso.secretoRef);
    const pagos: PagoApi[] = [];
    let total: number | null = null;
    for (let pagina = 0; pagina < this.config.maxPaginas; pagina++) {
      const q = new URLSearchParams({ external_reference: referencia, sort: "date_created", criteria: "asc",
        limit: String(this.config.tamanoPagina), offset: String(pagina * this.config.tamanoPagina) });
      const o = objeto(await llamar(this.transporte, this.config, "GET", ORIGEN_API_MP + "/v1/payments/search?" + q,
        { Authorization: `Bearer ${token}` }, null));
      const paging = objeto(o.paging);
      const t = entero(paging.total);
      if (total !== null && t !== total) throw new ErrorProveedor("formato");
      total = t;
      const resultados = lista(o.results).map(x => this.pago(x));
      pagos.push(...resultados);
      if (pagos.length >= total || resultados.length < this.config.tamanoPagina) break;
    }
    if (total === null || pagos.length !== total || new Set(pagos.map(p => p.id)).size !== pagos.length) {
      throw new ErrorProveedor("formato");
    }
    return pagos;
  }

  pago(v: unknown): PagoApi {
    const o = objeto(v);
    const fees = o.fee_details === undefined || o.fee_details === null ? [] : lista(o.fee_details).map(objeto);
    const aplicacion = fees.filter(f => f.type === "application_fee");
    const info = o.three_ds_info === undefined || o.three_ds_info === null ? null : objeto(o.three_ds_info);
    let desafio: PagoApi["desafio"] = null;
    if (info && typeof info.external_resource_url === "string" && typeof info.creq === "string") {
      const u = new URL(texto(info.external_resource_url, 2048));
      if (u.protocol !== "https:" || u.username || u.password) throw new ErrorProveedor("formato");
      desafio = { url: u.href, creq: texto(info.creq, 8192) };
    }
    return { id: idRemoto(o.id), referencia: typeof o.external_reference === "string" ? o.external_reference : "",
      vendedor: idRemoto(o.collector_id), moneda: texto(o.currency_id, 3), importe: centimosDe(o.transaction_amount),
      comisionObservada: aplicacion.length ? aplicacion.reduce((a, f) => a + centimosDe(f.amount), 0) : null,
      estado: texto(o.status, 32), detalle: typeof o.status_detail === "string" ? o.status_detail.slice(0, 64) : "",
      prueba: o.live_mode === false, desafio };
  }
}
