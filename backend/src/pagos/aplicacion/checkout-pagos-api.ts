import { centimosPositivos, ErrorFinanciero } from "../dominio/dinero.js";
import type { Corte, Escritura } from "./obligacion-inicio-gras.js";
import type { AmbitoContinuidad, ContextoFinancieroFijado, EscrituraContinuidad, IdentidadA3, LectorVigenciaM05,
  RepositorioContinuidad } from "./continuidad-gras.js";
import { AMBIENTE_MP_PAYMENTS, clasificarPagosApi, desafioValido, diagnosticoDe, RechazoSolicitud, tarjetaValida,
  type DesafioAutenticacion, type PagoApi, type PuertoPagosApi, type TarjetaTokenizada } from "./pagos-api.js";
import { AMBIENTE_MP_AISLADO, exigir, pausaDe, type Pago, type PoliticaComision, type PuertoNivelFinanciero,
  type RegistroPreferencias, type Sesion, type Vinculo } from "./preferencias.js";

// Checkout API Payments sobre la misma continuidad M08 (Tx-D, Tx-V; Tx-C en ContinuidadGras.aplicarParaConfirmar).
// Un intento = un único POST /v1/payments con clave de idempotencia igual al id del intento (durable en Tx-D).
// Cerrado por defecto: sin habilitación no hay creación ni consultas remotas.

type Autorizar<C> = (corte: Corte, credencial: C, contexto: ContextoFinancieroFijado,
  accion: "despachar" | "recuperar", clienteId: string) => string | null;
export type HabilitacionPagosApi = Readonly<{ creacion: boolean; consulta: boolean }>;
export const PAGOS_API_CERRADO: HabilitacionPagosApi = Object.freeze({ creacion: false, consulta: false });
// margenRechazoMs: espera mínima tras un 400/422 antes de que una búsqueda completa vacía cierre el intento.
// hostsDesafio: hosts autorizados de la URL 3DS; una URL fuera de ellos no se entrega (estado pendiente).
export type OpcionesPagosApi = Readonly<{ margenMinimoMs: number; descripcion: string; margenRechazoMs: number;
  hostsDesafio: readonly string[]; nivelFinanciero?: PuertoNivelFinanciero; habilitacion?: () => HabilitacionPagosApi }>;

// Configuración pública del Card Payment Brick. Solo datos del vendedor receptor de esta operación.
export type ConfiguracionPagoTarjeta = Readonly<{ publicKey: string; importeCentimos: number; moneda: "PEN";
  locale: "es-PE"; maxCuotas: 1; venceEnMs: number }>;
// Motivos de no disponibilidad expuestos como códigos HTTP estables.
export type MotivoSinConfiguracion = "retencion_vencida" | "intento_en_curso" | "vinculo_no_disponible" |
  "clave_publica_no_disponible" | "vendedor_discordante" | "politica_no_disponible";
export class SinConfiguracionPago extends Error {
  constructor(readonly motivo: MotivoSinConfiguracion) { super(motivo); }
}

export type EstadoCheckoutPagosApi = "verificado" | "rechazado" | "pendiente" | "desafio" | "incierto" | "incidencia";
// aplicable=false: aprobado tardío conservado para conciliación; M05 ya no acredita el destino.
export type ResultadoCheckoutPagosApi = Readonly<{ estado: EstadoCheckoutPagosApi; motivo?: string; pagoId?: string;
  desafio?: DesafioAutenticacion; aplicable?: boolean; reintentarTrasMs?: number;
  comision?: Readonly<{ solicitada: number | null; observada: number | null }> }>;

const aPago = (p: PagoApi): Pago => ({ id: p.id, referencia: p.referencia, vendedor: p.vendedor, moneda: p.moneda,
  importe: p.importe, preferencia: "", estado: p.estado, prueba: p.prueba, comisionObservada: p.comisionObservada });

export class CheckoutPagosApi<C> {
  constructor(private readonly tx: AmbitoContinuidad, private readonly base: RepositorioContinuidad,
    private readonly registro: RegistroPreferencias, private readonly m05: LectorVigenciaM05,
    private readonly autorizar: Autorizar<C>, private readonly remoto: PuertoPagosApi,
    private readonly politica: () => PoliticaComision | null, private readonly nuevoId: () => string,
    private readonly correoPagador: (corte: Corte, actor: C) => string | null,
    private readonly opciones: OpcionesPagosApi) {
    exigir(Number.isSafeInteger(opciones.margenMinimoMs) && opciones.margenMinimoMs >= 0 && opciones.descripcion.trim() &&
      Number.isSafeInteger(opciones.margenRechazoMs) && opciones.margenRechazoMs >= 0 &&
      opciones.hostsDesafio.every(h => /^[a-z0-9.-]{3,253}$/.test(h) && h.includes(".")));
  }

  get proveedor(): string { return AMBIENTE_MP_PAYMENTS.proveedor; }
  habilitacion(): HabilitacionPagosApi { return this.opciones.habilitacion?.() ?? PAGOS_API_CERRADO; }

  // Encaminamiento HTTP: el intento pertenece a Payments. No autoriza; recuperar revalida titularidad.
  esPropio(i: IdentidadA3, intento: string): boolean {
    return this.tx.enLectura(corte => this.base.leer(corte).intento(i.operacionId, intento)?.proveedor ===
      AMBIENTE_MP_PAYMENTS.proveedor);
  }

  private contexto(corte: Corte, actor: C, i: IdentidadA3, accion: "despachar" | "recuperar") {
    const c = this.base.leer(corte).contexto({ autoridad: "M05", procesoId: i.procesoId });
    const principal = c && this.autorizar(corte, actor, c, accion, c.clienteId);
    if (!c || !principal || i.operacionId !== c.operacionId || i.obligacionId !== c.obligacionId ||
        i.retencionId !== c.retencionId || i.procesoId !== c.procesoId) throw new ErrorFinanciero("no_encontrado");
    return { c, principal };
  }

  private limite(corte: Corte, i: IdentidadA3, ahora: number): number {
    const v = this.m05.vigencia(corte, { autoridad: "M05", procesoId: i.procesoId }, ahora);
    exigir(v && v.retenida && v.reservaId === null && ahora + this.opciones.margenMinimoMs < v.venceEnMs);
    return v.venceEnMs;
  }

  private cargar(corte: Corte, i: IdentidadA3, intento: string, ahora: number): Sesion {
    const fila = this.base.leer(corte).intento(i.operacionId, intento);
    exigir(fila && fila.proveedor === AMBIENTE_MP_PAYMENTS.proveedor && fila.entorno === AMBIENTE_MP_PAYMENTS.entorno);
    const s = this.registro.sesion(corte, intento, ahora);
    exigir(s && fila.correlacion === s.referencia && s.preferencia === null);
    return s;
  }

  // Un intento previo solo deja de bloquear si quedó sin efecto posible: rechazo verificado de un proveedor
  // de pago único (no Preferencias, cuya sesión remota puede admitir otro pago). Un 400/422 llega aquí solo tras
  // confirmarse por búsqueda completa; pendiente, desafío o incierto siguen bloqueando.
  private liberado(ultimo: { estado: string; proveedor: string }): boolean {
    return ultimo.estado === "rechazado_verificado" && ultimo.proveedor !== AMBIENTE_MP_AISLADO.proveedor;
  }

  // El vendedor de un intento anterior de la operación fija la cuenta receptora: un vínculo nuevo con otra cuenta
  // (revinculación del propietario) no recibe pagos de esta operación.
  private vendedorHistorico(corte: Corte, ultimo: { intentoId: string } | null, vinculo: Vinculo, ahora: number): boolean {
    if (!ultimo) return true;
    const previa = this.registro.sesion(corte, ultimo.intentoId, ahora);
    return !previa || previa.vinculo.vendedor === vinculo.vendedor;
  }

  private async nivel(actor: C, i: IdentidadA3): Promise<Vinculo | null> {
    const previo = this.tx.enLectura((corte, ahora) =>
      this.registro.activo(corte, this.contexto(corte, actor, i, "despachar").c.receptorId, ahora));
    if (previo?.ambiente !== "identidad_sintetica") return null;
    let ok = false;
    try { ok = this.opciones.nivelFinanciero !== undefined && await this.opciones.nivelFinanciero.acreditado(previo); }
    catch { ok = false; }
    if (!ok) throw new SinConfiguracionPago("vinculo_no_disponible");
    return previo;
  }

  // Configuración del Card Payment Brick. Revalida cliente titular, retención vigente sin reserva, ausencia de
  // intento abierto, vínculo activo del receptor histórico, ambiente, política y clave pública del mismo vínculo.
  async configuracion(actor: C, i: IdentidadA3): Promise<ConfiguracionPagoTarjeta> {
    if (!this.habilitacion().creacion) throw new ErrorFinanciero("indisponible");
    const acreditado = await this.nivel(actor, i);
    return this.tx.enLectura((corte, ahora) => {
      const { c } = this.contexto(corte, actor, i, "despachar");
      const v = this.m05.vigencia(corte, { autoridad: "M05", procesoId: i.procesoId }, ahora);
      if (!v || !v.retenida || v.reservaId !== null || !(ahora + this.opciones.margenMinimoMs < v.venceEnMs)) {
        throw new SinConfiguracionPago("retencion_vencida");
      }
      const repo = this.base.leer(corte);
      const ultimo = repo.ultimo(i.operacionId);
      if (repo.incidencia(i.operacionId) || repo.aplicado(i.operacionId) || (ultimo && !this.liberado(ultimo))) {
        throw new SinConfiguracionPago("intento_en_curso");
      }
      const vinculo = this.registro.activo(corte, c.receptorId, ahora);
      if (!vinculo || vinculo.propietario !== c.propietarioId || c.moneda !== "PEN" ||
          (vinculo.ambiente === "identidad_sintetica" && (acreditado?.version !== vinculo.version ||
            acreditado.secretoRef !== vinculo.secretoRef))) throw new SinConfiguracionPago("vinculo_no_disponible");
      if (!this.vendedorHistorico(corte, ultimo, vinculo, ahora)) throw new SinConfiguracionPago("vendedor_discordante");
      if (!vinculo.clavePublica) throw new SinConfiguracionPago("clave_publica_no_disponible");
      const p = this.politica();
      if (!p?.acreditada || (p.centimos !== null && !(p.centimos < c.requeridoCentimos))) {
        throw new SinConfiguracionPago("politica_no_disponible");
      }
      centimosPositivos(c.requeridoCentimos);
      return { publicKey: vinculo.clavePublica, importeCentimos: c.requeridoCentimos, moneda: "PEN", locale: "es-PE",
        maxCuotas: 1, venceEnMs: v.venceEnMs };
    });
  }

  async iniciar(actor: C, i: IdentidadA3, clave: string, tarjeta: TarjetaTokenizada):
      Promise<ResultadoCheckoutPagosApi & Readonly<{ intentoId: string }>> {
    if (!this.habilitacion().creacion) throw new ErrorFinanciero("indisponible");
    // Un token malformado no abre intento: nada se consume ni se envía.
    if (!tarjetaValida(tarjeta)) throw new ErrorFinanciero("invalido");
    // DH-MP-03 nivel 2 fuera de la escritura, igual que en Preferencias.
    let acreditado: Vinculo | null;
    try { acreditado = await this.nivel(actor, i); }
    catch (e) { throw e instanceof SinConfiguracionPago ? new ErrorFinanciero("indisponible") : e; }
    const guardado = this.tx.enEscritura((scope, ahora) => {
      const { c, principal } = this.contexto(scope, actor, i, "despachar");
      const repo = this.base.escribir(scope);
      if (!clave.trim() || clave.length > 128) throw new ErrorFinanciero("invalido");
      const anterior = repo.repeticion(i.operacionId, principal, clave);
      if (anterior) {
        this.cargar(scope, i, anterior, ahora);
        return { intento: anterior, nuevo: false as const };
      }
      const vence = this.limite(scope, i, ahora);
      const ultimo = repo.ultimo(i.operacionId);
      exigir(!repo.incidencia(i.operacionId) && !repo.aplicado(i.operacionId) && (!ultimo || this.liberado(ultimo)));
      const vinculo = this.registro.activo(scope, c.receptorId, ahora);
      exigir(vinculo && vinculo.propietario === c.propietarioId && c.moneda === "PEN" && vinculo.clavePublica &&
        this.vendedorHistorico(scope, ultimo, vinculo, ahora));
      exigir(vinculo.ambiente !== "identidad_sintetica" || (acreditado !== null &&
        acreditado.version === vinculo.version && acreditado.secretoRef === vinculo.secretoRef));
      const p = this.politica();
      exigir(p?.acreditada && p.version.trim() && (p.centimos === null ||
        (Number.isSafeInteger(p.centimos) && p.centimos >= 0 && p.centimos < c.requeridoCentimos)));
      centimosPositivos(c.requeridoCentimos);
      const pagador = this.correoPagador(scope, actor);
      exigir(pagador);
      const intento = this.nuevoId();
      const referencia = this.nuevoId();
      repo.preparar(c, { intentoId: intento, correlacion: referencia, estado: "preparado",
        secuencia: (ultimo?.secuencia ?? 0) + 1, ...AMBIENTE_MP_PAYMENTS }, principal, clave, ahora);
      this.registro.fijar(scope, { intento, referencia, vinculo, acceso: vinculo, importe: c.requeridoCentimos,
        desde: ahora, vence, politica: p.version, comision: p.centimos, preferencia: null });
      return { intento, nuevo: true as const, pagador };
    });
    const intento = guardado.intento;
    // Repetición: nunca un segundo POST (el token de tarjeta es de un solo uso). El estado se recupera aparte.
    if (!guardado.nuevo) return { intentoId: intento, estado: "incierto", motivo: "repeticion" };

    const { sesion, acceso, principal } = this.tx.enEscritura((scope, ahora) => {
      const { principal } = this.contexto(scope, actor, i, "despachar");
      const s = this.cargar(scope, i, intento, ahora);
      exigir(s.acceso && this.limite(scope, i, ahora) === s.vence);
      const repo = this.base.escribir(scope);
      exigir(!repo.incidencia(i.operacionId) && !repo.aplicado(i.operacionId));
      this.registro.consumir(scope, intento);
      repo.incierto(repo.intento(i.operacionId, intento)!, ahora, principal);
      return { sesion: s, acceso: s.acceso, principal };
    });
    let pago: PagoApi;
    try {
      pago = await this.remoto.crear(acceso, { referencia: sesion.referencia, importe: sesion.importe,
        comision: sesion.comision, pagadorEmail: guardado.pagador, claveIdempotencia: intento,
        descripcion: this.opciones.descripcion }, tarjeta);
    } catch (e) {
      if (e instanceof RechazoSolicitud) {
        // Local: nada salió del backend, cierre inmediato. Remoto 400/422: candidato hasta búsqueda completa vacía.
        this.tx.enEscritura((scope, ahora) => {
          const repo = this.base.escribir(scope);
          this.registro.registrarRechazo(scope, intento, e.estadoHttp, e.local, ahora, e.diagnostico);
          if (e.local) repo.cerrarSinEfecto(repo.intento(i.operacionId, intento)!, "sin_envio", ahora, principal);
        });
        return e.local ? { intentoId: intento, estado: "rechazado", motivo: "solicitud_rechazada" } :
          { intentoId: intento, estado: "incierto", motivo: "rechazo_por_confirmar",
            reintentarTrasMs: this.opciones.margenRechazoMs };
      }
      // Timeout, 5xx o formato: el pago pudo crearse. Sin reintento ni clave nueva; se recupera por búsqueda.
      // Si el proveedor respondió, su diagnóstico saneado queda como evidencia (no cambia el estado).
      const diagnostico = diagnosticoDe(e);
      if (diagnostico) {
        try { this.tx.enEscritura((scope, ahora) => this.registro.registrarDiagnostico(scope, intento, diagnostico, ahora)); }
        catch { /* la evidencia es auxiliar: su fallo no altera el resultado incierto */ }
      }
      return { intentoId: intento, estado: "incierto" };
    }
    const r = this.tx.enEscritura((scope, ahora) =>
      this.consolidar(scope, this.base.escribir(scope), i, this.cargar(scope, i, intento, ahora), [pago], false,
        ahora, principal));
    return { intentoId: intento, ...r };
  }

  async recuperar(actor: C, i: IdentidadA3, intento: string): Promise<ResultadoCheckoutPagosApi> {
    if (!this.habilitacion().consulta) return { estado: "incierto", motivo: "consulta_no_habilitada" };
    const { sesion, avisos } = this.tx.enLectura((corte, ahora) => {
      this.contexto(corte, actor, i, "recuperar");
      return { sesion: this.cargar(corte, i, intento, ahora), avisos: this.registro.pendientes(corte, intento) };
    });
    if (!sesion.acceso) return { estado: "incierto", motivo: "sin_acceso" };
    const pagos: PagoApi[] = [];
    let completo = true;
    try {
      pagos.push(...await this.remoto.buscar(sesion.acceso, sesion.referencia));
      // Un aviso puede preceder a la indexación de la búsqueda: se consulta directamente.
      for (const a of avisos) {
        if (pagos.some(p => p.id === a.pago)) continue;
        const p = await this.remoto.consultar(sesion.acceso, a.pago);
        if (p) pagos.push(p); else completo = false;
      }
    } catch (e) {
      const pausa = pausaDe(e);
      return pausa === null ? { estado: "incierto" } : { estado: "incierto", motivo: "proveedor_limitado", reintentarTrasMs: pausa };
    }
    return this.tx.enEscritura((scope, ahora) => {
      const { c, principal } = this.contexto(scope, actor, i, "recuperar");
      const s = this.cargar(scope, i, intento, ahora);
      exigir(s.acceso?.version === sesion.acceso!.version && s.vinculo.receptor === c.receptorId &&
        s.importe === c.requeridoCentimos);
      const pendientes = this.registro.pendientes(scope, intento);
      if (pendientes.some(a => !pagos.some(p => p.id === a.pago))) completo = false;
      const r = this.consolidar(scope, this.base.escribir(scope), i, s, pagos, completo, ahora, principal);
      if (completo) for (const a of pendientes) this.registro.completar(scope, intento, a);
      return r;
    });
  }

  private consolidar(scope: Escritura, repo: EscrituraContinuidad, i: IdentidadA3, s: Sesion,
      pagos: readonly PagoApi[], completo: boolean, ahora: number, principal: string): ResultadoCheckoutPagosApi {
    const incidencia = (motivo: string): ResultadoCheckoutPagosApi => {
      this.registro.incidencia(scope, s.intento, motivo, ahora);
      return { estado: "incidencia", motivo };
    };
    const rechazo = this.registro.rechazo(scope, s.intento);
    if (rechazo && pagos.length) return incidencia("efecto_tras_rechazo_solicitud");
    if (this.registro.registrar(scope, s.intento, { preferencias: [], pagos: pagos.map(aPago) }, ahora)) {
      return incidencia("referencia_cruzada_o_contradiccion");
    }
    if (repo.incidencia(i.operacionId)) return { estado: "incidencia" };
    if (rechazo) {
      const fila = repo.intento(i.operacionId, s.intento)!;
      if (fila.estado === "rechazado_verificado") return { estado: "rechazado", motivo: "solicitud_rechazada" };
      // Ausencia de efecto: enumeración completa vacía después del margen. Antes, sigue siendo incierto.
      const espera = rechazo.desdeMs + this.opciones.margenRechazoMs - ahora;
      if (!completo || espera > 0) {
        return { estado: "incierto", motivo: "rechazo_por_confirmar", ...(espera > 0 ? { reintentarTrasMs: espera } : {}) };
      }
      repo.cerrarSinEfecto(fila, `http_${rechazo.estadoHttp}`, ahora, principal);
      return { estado: "rechazado", motivo: "solicitud_rechazada" };
    }
    // Todo pago observado antes debe reaparecer en una enumeración completa.
    const vistos = new Set(pagos.map(p => p.id));
    if (completo && this.registro.conocidos(scope, s.intento).some(r => r.tipo !== "pago" || !vistos.has(r.id))) {
      return { estado: "incierto" };
    }
    const canonico = repo.aprobado(s.intento);
    // Una lectura rezagada en estado abierto no degrada un aprobado ya verificado del mismo pago.
    const vista = pagos.map(p => canonico && p.id === canonico.pagoId && p.estado !== "approved" &&
      ["pending", "in_process", "authorized"].includes(p.estado) ? { ...p, estado: "approved" } : p);
    const clasificado = clasificarPagosApi({ referencia: s.referencia, vendedor: s.vinculo.vendedor, importe: s.importe,
      comision: s.comision }, vista);
    // Una URL 3DS no autorizada nunca llega al navegador: el pago sigue pendiente y se reconsulta.
    const r: typeof clasificado = clasificado.estado === "desafio" && !desafioValido(clasificado.desafio!, this.opciones.hostsDesafio) ?
      { estado: "pendiente", pagoId: clasificado.pagoId, motivo: "desafio_no_validado" } : clasificado;
    if (r.estado === "incidencia") return { ...incidencia(r.motivo ?? "incidencia"), ...(r.comision ? { comision: r.comision } : {}) };
    if (canonico && (r.estado !== "verificado" || r.pagoId !== canonico.pagoId)) return incidencia("aprobado_contradicho");
    const fila = repo.intento(i.operacionId, s.intento)!;
    const evidencia = (estado: "aprobado_verificado" | "rechazado_verificado", pagoId: string) => ({
      ...AMBIENTE_MP_PAYMENTS, eventoId: null, pagoId, correlacion: s.referencia, estado, operacionId: i.operacionId,
      receptorId: s.vinculo.receptor, importeCentimos: s.importe, moneda: "PEN" });
    if (r.estado === "verificado") {
      repo.observar(fila, evidencia("aprobado_verificado", r.pagoId!), true, ahora, principal);
      if (repo.incidencia(i.operacionId)) return { estado: "incidencia" };
      const v = this.m05.vigencia(scope, { autoridad: "M05", procesoId: i.procesoId }, ahora);
      const aplicable = Boolean(repo.aplicado(i.operacionId)) ||
        Boolean(v?.retenida && v.reservaId === null && ahora < v.venceEnMs);
      return { ...r, aplicable };
    }
    if (r.estado === "rechazado") {
      repo.observar(fila, evidencia("rechazado_verificado", r.pagoId!), true, ahora, principal);
      return repo.incidencia(i.operacionId) ? { estado: "incidencia" } : r;
    }
    return r;
  }
}
