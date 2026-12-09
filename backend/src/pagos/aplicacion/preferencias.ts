import { ErrorFinanciero, centimosPositivos } from "../dominio/dinero.js";
import type { EstadoIntento } from "../dominio/pago.js";
import type { DiagnosticoProveedor } from "./diagnostico-proveedor.js";
import type { Corte, Escritura } from "./obligacion-inicio-gras.js";
import type { AmbitoContinuidad, ContextoFinancieroFijado, IdentidadA3, LectorVigenciaM05,
  RepositorioContinuidad, EscrituraContinuidad } from "./continuidad-gras.js";

export const AMBIENTE_MP_AISLADO = { proveedor: "mp-preferencias", entorno: "aislado" } as const;

// Versión de política congelada por intento. null omite marketplace_fee (decisión pendiente).
export type PoliticaComision = Readonly<{ version: string; centimos: number | null; acreditada: boolean }>;
// DH-MP-03: sandbox_explicito (live_mode=false) o identidad_sintetica (nivel 1, live_mode ausente).
export type AmbienteVinculo = "sandbox_explicito" | "identidad_sintetica";
export type Vinculo = Readonly<{ receptor: string; propietario: string; app: string; vendedor: string;
  version: number; secretoRef: string; vence: number; ambiente?: AmbienteVinculo;
  // public_key del vendedor tomada de la respuesta OAuth autorizada de este mismo vínculo. null: histórico sin clave,
  // ausente o incoherente con la credencial; el pago con tarjeta queda no disponible hasta renovar o revincular.
  clavePublica?: string | null }>;
// DH-MP-03 nivel 2: ambiente financiero acreditado condicionalmente para un vínculo de identidad sintética.
// Cerrado si no hay implementación. Nunca habilita la creación por sí solo (nivel 3 = puertas de creación).
export interface PuertoNivelFinanciero {
  acreditado(v: Vinculo): Promise<boolean>;
}
// vinculo es la generación fijada al intento. acceso es la generación vigente del mismo sujeto.
export type Sesion = Readonly<{ intento: string; referencia: string; vinculo: Vinculo; acceso: Vinculo | null;
  importe: number; desde: number; vence: number; politica: string; comision: number | null;
  preferencia: string | null }>;
export type Preferencia = Readonly<{ id: string; referencia: string; vendedor: string; moneda: string;
  importe: number; comision: number | null; vence: number; url: string }>;
// prueba solo es true con live_mode=false explícito. preferencia vacía: relación no acreditada.
export type Pago = Readonly<{ id: string; referencia: string; vendedor: string; moneda: string;
  importe: number; preferencia: string; estado: string; prueba: boolean; comisionObservada?: number | null }>;
export type Recurso = Readonly<{ tipo: "pago" | "preferencia"; id: string }>;
export type Observaciones = { preferencias: Preferencia[]; pagos: Pago[]; incompleto?: boolean;
  encontrados?: Recurso[] };
export type Notificacion = Readonly<{ app: string; firma: string; entrega: string; id: string; tipo: string;
  cuerpoId: string; accion: string; usuario: string | null }>;
export type Aviso = Readonly<{ app: string; entrega: string; pago: string; huella: string; vendedor: string | null }>;
export type AvisoPendiente = Aviso & Readonly<{ intento: string | null }>;

export interface PuertoPreferencias {
  autenticar(n: Notificacion, ahora: number): Aviso;
  crear(sesion: Sesion, acceso: Vinculo): Promise<Preferencia>;
  consultar(sesion: Sesion, acceso: Vinculo, avisados: readonly string[]): Promise<Observaciones>;
  consultarPago(acceso: Vinculo, pago: string): Promise<Pago | null>;
}
export interface RegistroPreferencias {
  activo(corte: Corte, receptor: string, ahora: number): Vinculo | null;
  porVendedor(corte: Corte, app: string, vendedor: string, ahora: number): Vinculo | null;
  fijar(scope: Escritura, sesion: Sesion): void;
  consumir(scope: Escritura, intento: string): void;
  sesion(corte: Corte, intento: string, ahora: number): Sesion | null;
  identidad(corte: Corte, intento: string): IdentidadA3 | null;
  porReferencia(corte: Corte, receptor: string, referencia: string): string | null;
  conocidos(corte: Corte, intento: string): readonly Recurso[];
  registrar(scope: Escritura, intento: string, observaciones: Observaciones, ahora: number): boolean;
  asociar(scope: Escritura, intento: string, preferencia: string): void;
  incidencia(scope: Escritura, intento: string, motivo: string, ahora: number): void;
  // Payments: rechazo de la creación (local o 400/422). Evidencia sin incidencia; no libera la guarda por sí sola.
  // diagnostico: respuesta saneada del proveedor (TARGETED-PAYMENT-RECOVERY-01), si la hubo.
  registrarRechazo(scope: Escritura, intento: string, estadoHttp: number, local: boolean, ahora: number,
    diagnostico?: DiagnosticoProveedor | null): void;
  // Diagnóstico saneado de un error no concluyente (401/403/5xx…): evidencia sin incidencia ni cambio de estado.
  registrarDiagnostico(scope: Escritura, intento: string, diagnostico: DiagnosticoProveedor, ahora: number): void;
  diagnosticos(corte: Corte, intento: string): readonly DiagnosticoProveedor[];
  rechazo(corte: Corte, intento: string): Readonly<{ estadoHttp: number; local: boolean; desdeMs: number }> | null;
  intentoDePago(corte: Corte, pago: string): string | null;
  recibir(scope: Escritura, aviso: Aviso, intento: string | null, ahora: number): "nuevo" | "duplicado" | "contradictorio";
  pendientes(corte: Corte, intento: string): Aviso[];
  tomarAvisos(scope: Escritura, ahora: number, leaseMs: number, limite: number): AvisoPendiente[];
  atribuir(scope: Escritura, aviso: Aviso, intento: string): void;
  completar(scope: Escritura, intento: string, aviso: Aviso): void;
  inciertos(corte: Corte, ahora: number, horizonteMs: number, limite: number):
    readonly Readonly<{ intento: string; identidad: IdentidadA3 }>[];
}

// Programación de reconsultas: backoff exponencial con jitter y pausa global ante Retry-After.
// El estado vive en memoria; tras un reinicio todo intento abierto vuelve a ser elegible.
export type PoliticaReconsulta = Readonly<{ baseMs: number; maxMs: number; maxPausaMs: number;
  horizonteMs: number; lote: number; ventana: number }>;
export class PlanificadorReconsultas {
  private readonly proximos = new Map<string, { fallos: number; proximo: number }>();
  private pausaHasta = 0;
  constructor(readonly politica: PoliticaReconsulta, private readonly azar: () => number = Math.random) {
    const p = politica;
    exigir([p.baseMs, p.maxMs, p.maxPausaMs, p.horizonteMs, p.lote, p.ventana].every(x => Number.isSafeInteger(x) && x > 0) &&
      p.baseMs <= p.maxMs && p.lote <= p.ventana);
  }
  pausado(ahora: number): boolean { return ahora < this.pausaHasta; }
  pausaRestante(ahora: number): number { return Math.max(this.pausaHasta - ahora, 0); }
  // Pausa global compartida con las consultas iniciadas por clientes (Retry-After del proveedor).
  pausar(ahora: number, ms: number): void {
    if (Number.isFinite(ms) && ms >= 0) {
      this.pausaHasta = Math.max(this.pausaHasta, ahora + Math.min(Math.ceil(ms), this.politica.maxPausaMs));
    }
  }
  debido(intento: string, ahora: number): boolean {
    const e = this.proximos.get(intento);
    return !this.pausado(ahora) && (!e || e.proximo <= ahora);
  }
  // Devuelve la espera aplicada. Retry-After nunca acorta el backoff y queda acotado por maxPausaMs.
  aplazar(intento: string, ahora: number, reintentarTrasMs: number | null = null): number {
    const e = this.proximos.get(intento) ?? { fallos: 0, proximo: 0 };
    e.fallos++;
    const techo = Math.min(this.politica.maxMs, this.politica.baseMs * 2 ** Math.min(e.fallos - 1, 30));
    const azar = Math.min(Math.max(this.azar(), 0), 1);
    let espera = Math.round(techo / 2 + azar * techo / 2);
    if (reintentarTrasMs !== null && Number.isFinite(reintentarTrasMs) && reintentarTrasMs >= 0) {
      const pausa = Math.min(Math.ceil(reintentarTrasMs), this.politica.maxPausaMs);
      espera = Math.max(espera, pausa);
      this.pausaHasta = Math.max(this.pausaHasta, ahora + pausa);
    }
    e.proximo = ahora + espera;
    this.proximos.set(intento, e);
    return espera;
  }
  olvidar(intento: string): void { this.proximos.delete(intento); }
  pendiente(intento: string): Readonly<{ fallos: number; proximo: number }> | null {
    const e = this.proximos.get(intento);
    return e ? { ...e } : null;
  }
}

export type EstadoFinanciero = Readonly<{
  procesoId: string; moneda: "PEN"; opcion: string; totalCentimos: number; requeridoCentimos: number;
  retencion: Readonly<{ venceEnMs: number | null; vigente: boolean }>; reservaId: string | null;
  pagoElectronicoDisponible: boolean;
  intento: Readonly<{ intentoId: string; estado: EstadoIntento; electronico: boolean }> | null;
  incidencia: boolean; aplicado: boolean;
}>;

export function pausaDe(e: unknown): number | null {
  const v = typeof e === "object" && e !== null ? (e as { reintentarTrasMs?: unknown }).reintentarTrasMs : undefined;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
}

export type EstadoCheckout = "incierto" | "incidencia" | "verificado" | "sin_salida" | "disponible";
export type ResultadoCheckout = Readonly<{ estado: EstadoCheckout; url?: string; motivo?: string;
  reintentarTrasMs?: number }>;

export function exigir(condicion: unknown): asserts condicion {
  if (!condicion) throw new ErrorFinanciero("conflicto");
}

const ABIERTOS = new Set(["pending", "in_process", "authorized", "in_mediation"]);
const SIN_EFECTO = new Set(["rejected", "cancelled"]);

function corresponde(s: Sesion, p: Preferencia): boolean {
  return p.referencia === s.referencia && p.vendedor === s.vinculo.vendedor && p.moneda === "PEN" &&
    p.importe === s.importe && p.comision === s.comision && p.vence === s.vence &&
    (s.preferencia === null || s.preferencia === p.id);
}

function concordante(s: Sesion, pref: Preferencia, pago: Pago): boolean {
  return pago.prueba && pago.preferencia === pref.id && pago.vendedor === s.vinculo.vendedor &&
    pago.referencia === s.referencia && pago.importe === s.importe && pago.moneda === "PEN";
}

type Autorizar<C> = (corte: Corte, credencial: C, contexto: ContextoFinancieroFijado,
  accion: "despachar" | "recuperar", clienteId: string) => string | null;

// Servicio hermano (Checkout API Payments) que comparte registro, avisos y reconsultas. Los intentos de su
// proveedor se encaminan a él; los de Preferencias siguen aquí.
export type CheckoutAlterno<C> = Readonly<{ proveedor: string;
  recuperar(servicio: C, i: IdentidadA3, intento: string): Promise<Readonly<{ estado: string; reintentarTrasMs?: number }>> }>;
export type OpcionesCheckout<C = unknown> = Readonly<{ margenMinimoMs: number; leaseAvisoMs: number;
  nivelFinanciero?: PuertoNivelFinanciero; alterno?: CheckoutAlterno<C> }>;

// Participa en las mismas escrituras de continuidad (Tx-D, Tx-V). La autorización del cliente
// y la existencia de una delegación financiera son comprobaciones independientes.
export class CheckoutPreferencias<C> {
  constructor(private readonly tx: AmbitoContinuidad, private readonly base: RepositorioContinuidad,
    private readonly registro: RegistroPreferencias, private readonly m05: LectorVigenciaM05,
    private readonly autorizar: Autorizar<C>, private readonly remoto: PuertoPreferencias,
    private readonly politica: () => PoliticaComision | null, private readonly nuevoId: () => string,
    private readonly opciones: OpcionesCheckout<C> = { margenMinimoMs: 0, leaseAvisoMs: 60_000 }) {
    exigir(Number.isSafeInteger(opciones.margenMinimoMs) && opciones.margenMinimoMs >= 0 &&
      Number.isSafeInteger(opciones.leaseAvisoMs) && opciones.leaseAvisoMs > 0);
  }

  private contexto(corte: Corte, actor: C, i: IdentidadA3, accion: "despachar" | "recuperar") {
    const c = this.base.leer(corte).contexto({ autoridad: "M05", procesoId: i.procesoId });
    const principal = c && this.autorizar(corte, actor, c, accion, c.clienteId);
    if (!c || !principal || i.operacionId !== c.operacionId || i.obligacionId !== c.obligacionId ||
        i.retencionId !== c.retencionId || i.procesoId !== c.procesoId) throw new ErrorFinanciero("no_encontrado");
    return { c, principal };
  }

  // Vencimiento absoluto de la retención original. A igualdad de instantes se considera vencida.
  private limite(corte: Corte, i: IdentidadA3, ahora: number): number {
    const v = this.m05.vigencia(corte, { autoridad: "M05", procesoId: i.procesoId }, ahora);
    exigir(v && v.retenida && v.reservaId === null && ahora + this.opciones.margenMinimoMs < v.venceEnMs);
    return v.venceEnMs;
  }

  private cargar(corte: Corte, i: IdentidadA3, intento: string, ahora: number): Sesion {
    const fila = this.base.leer(corte).intento(i.operacionId, intento);
    exigir(fila && fila.proveedor === AMBIENTE_MP_AISLADO.proveedor && fila.entorno === AMBIENTE_MP_AISLADO.entorno);
    const sesion = this.registro.sesion(corte, intento, ahora);
    exigir(sesion && fila.correlacion === sesion.referencia);
    return sesion;
  }

  async iniciar(actor: C, i: IdentidadA3, clave: string): Promise<string> {
    // DH-MP-03 nivel 2: un vínculo de identidad sintética exige ambiente financiero acreditado antes de
    // comprometer la guarda. La verificación remota corre fuera de la escritura; si falla no queda intento.
    const previo = this.tx.enLectura((corte, ahora) =>
      this.registro.activo(corte, this.contexto(corte, actor, i, "despachar").c.receptorId, ahora));
    let acreditado: Vinculo | null = null;
    if (previo?.ambiente === "identidad_sintetica") {
      const nivel = this.opciones.nivelFinanciero;
      let ok = false;
      try { ok = nivel !== undefined && await nivel.acreditado(previo); } catch { ok = false; }
      if (!ok) throw new ErrorFinanciero("indisponible");
      acreditado = previo;
    }
    const guardado = this.tx.enEscritura((scope, ahora) => {
      const { c, principal } = this.contexto(scope, actor, i, "despachar");
      const repo = this.base.escribir(scope);
      if (!clave.trim() || clave.length > 128) throw new ErrorFinanciero("invalido");
      const anterior = repo.repeticion(i.operacionId, principal, clave);
      if (anterior) {
        this.cargar(scope, i, anterior, ahora);
        return { intento: anterior, nuevo: false };
      }
      const vence = this.limite(scope, i, ahora);
      const ultimo = repo.ultimo(i.operacionId);
      // Un intento de Preferencias nunca libera la guarda por un rechazo aislado: la sesión
      // remota puede seguir admitiendo otro pago.
      exigir(!repo.incidencia(i.operacionId) && !repo.aplicado(i.operacionId) &&
        (!ultimo || (ultimo.estado === "rechazado_verificado" && ultimo.proveedor !== AMBIENTE_MP_AISLADO.proveedor)));
      const vinculo = this.registro.activo(scope, c.receptorId, ahora);
      exigir(vinculo && vinculo.propietario === c.propietarioId && c.moneda === "PEN");
      // La generación acreditada en el nivel 2 debe ser la misma que se fija al intento.
      exigir(vinculo.ambiente !== "identidad_sintetica" || (acreditado !== null &&
        acreditado.version === vinculo.version && acreditado.secretoRef === vinculo.secretoRef));
      const p = this.politica();
      exigir(p?.acreditada && p.version.trim() && (p.centimos === null ||
        (Number.isSafeInteger(p.centimos) && p.centimos >= 0 && p.centimos <= c.requeridoCentimos)));
      centimosPositivos(c.requeridoCentimos);
      const intento = this.nuevoId();
      const referencia = this.nuevoId();
      repo.preparar(c, { intentoId: intento, correlacion: referencia, estado: "preparado",
        secuencia: (ultimo?.secuencia ?? 0) + 1, ...AMBIENTE_MP_AISLADO }, principal, clave, ahora);
      this.registro.fijar(scope, { intento, referencia, vinculo, acceso: vinculo, importe: c.requeridoCentimos,
        desde: ahora, vence, politica: p.version, comision: p.centimos, preferencia: null });
      return { intento, nuevo: true };
    });
    const { intento } = guardado;
    if (!guardado.nuevo) return intento;

    // Solo quien comprometió la guarda llega aquí y consume una vez el permiso. Tras una caída
    // la recuperación es exclusivamente por lectura.
    const { sesion, acceso } = this.tx.enEscritura((scope, ahora) => {
      const { principal } = this.contexto(scope, actor, i, "despachar");
      const s = this.cargar(scope, i, intento, ahora);
      exigir(s.acceso && this.limite(scope, i, ahora) === s.vence);
      const repo = this.base.escribir(scope);
      exigir(!repo.incidencia(i.operacionId) && !s.preferencia && !repo.aplicado(i.operacionId));
      this.registro.consumir(scope, intento);
      repo.incierto(repo.intento(i.operacionId, intento)!, ahora, principal);
      return { sesion: s, acceso: s.acceso };
    });
    let p: Preferencia;
    try { p = await this.remoto.crear(sesion, acceso); }
    catch { return intento; }
    this.tx.enEscritura((scope, ahora) => {
      const colision = this.registro.registrar(scope, intento, { preferencias: [p], pagos: [] }, ahora);
      const actual = this.registro.sesion(scope, intento, ahora);
      if (!actual || colision || !corresponde(actual, p)) {
        this.registro.incidencia(scope, intento, "preferencia_discordante", ahora);
      } else this.registro.asociar(scope, intento, p.id);
    });
    return intento;
  }

  // Aviso autenticado y persistido antes del acuse. La atribución sigue siendo provisional hasta
  // reconsultar bajo el vínculo del intento. Una firma inválida no deja rastro durable.
  recibirAviso(n: Notificacion): "nuevo" | "duplicado" | "contradictorio" {
    return this.tx.enEscritura((scope, ahora) => {
      const aviso = this.remoto.autenticar(n, ahora);
      return this.registro.recibir(scope, aviso, this.registro.intentoDePago(scope, aviso.pago), ahora);
    });
  }

  async recuperar(actor: C, i: IdentidadA3, intento: string): Promise<ResultadoCheckout> {
    const { sesion, avisos } = this.tx.enLectura((corte, ahora) => {
      this.contexto(corte, actor, i, "recuperar");
      return { sesion: this.cargar(corte, i, intento, ahora), avisos: this.registro.pendientes(corte, intento) };
    });
    // Revocado, suspendido o vencido: no se consulta con otra credencial.
    if (!sesion.acceso) return { estado: "incierto", motivo: "sin_acceso" };
    let datos: Observaciones;
    try { datos = await this.remoto.consultar(sesion, sesion.acceso, avisos.map(a => a.pago)); }
    catch (e) {
      const pausa = pausaDe(e);
      return pausa === null ? { estado: "incierto" } :
        { estado: "incierto", motivo: "proveedor_limitado", reintentarTrasMs: pausa };
    }

    return this.tx.enEscritura((scope, ahora) => {
      const { c, principal } = this.contexto(scope, actor, i, "recuperar");
      const s = this.cargar(scope, i, intento, ahora);
      exigir(s.acceso?.version === sesion.acceso!.version && s.vinculo.receptor === c.receptorId &&
        s.importe === c.requeridoCentimos);
      const repo = this.base.escribir(scope);
      const pendientes = this.registro.pendientes(scope, intento);
      if (pendientes.some(a => !datos.pagos.some(p => p.id === a.pago))) datos.incompleto = true;
      const resultado = this.consolidar(scope, repo, i, s, datos, ahora, principal);
      if (!datos.incompleto) for (const a of pendientes) this.registro.completar(scope, intento, a);
      return resultado;
    });
  }

  // Encamina la reconsulta según el proveedor fijado al intento.
  private async recuperarSegun(servicio: C, i: IdentidadA3, intento: string): Promise<Readonly<{ estado: string;
      reintentarTrasMs?: number }>> {
    const alterno = this.opciones.alterno;
    const proveedor = this.tx.enLectura(corte => this.base.leer(corte).intento(i.operacionId, intento)?.proveedor);
    return alterno && proveedor === alterno.proveedor ? alterno.recuperar(servicio, i, intento) :
      this.recuperar(servicio, i, intento);
  }

  // Identidad A3 por proceso para la presentación. No revela nada: cada operación vuelve a autorizar.
  identidadDe(procesoId: string): IdentidadA3 | null {
    return this.tx.enLectura(corte => {
      const c = this.base.leer(corte).contexto({ autoridad: "M05", procesoId });
      return c ? { procesoId: c.procesoId, retencionId: c.retencionId, obligacionId: c.obligacionId,
        operacionId: c.operacionId } : null;
    });
  }

  // Consulta financiera del cliente titular. Separa retención, intento, incidencia y aplicación.
  estado(actor: C, procesoId: string): EstadoFinanciero {
    return this.tx.enLectura((corte, ahora) => {
      const lectura = this.base.leer(corte);
      const c = lectura.contexto({ autoridad: "M05", procesoId });
      if (!c || !this.autorizar(corte, actor, c, "recuperar", c.clienteId)) throw new ErrorFinanciero("no_encontrado");
      const v = this.m05.vigencia(corte, { autoridad: "M05", procesoId }, ahora);
      const ultimo = lectura.ultimo(c.operacionId);
      const vigente = Boolean(v?.retenida && v.reservaId === null && ahora < v.venceEnMs);
      return { procesoId, moneda: c.moneda, opcion: c.opcion, totalCentimos: c.totalCentimos,
        requeridoCentimos: c.requeridoCentimos, retencion: { venceEnMs: v?.venceEnMs ?? null, vigente },
        reservaId: v?.reservaId ?? null,
        pagoElectronicoDisponible: vigente && Boolean(this.registro.activo(corte, c.receptorId, ahora)),
        intento: ultimo ? { intentoId: ultimo.intentoId, estado: ultimo.estado,
          electronico: ultimo.proveedor === AMBIENTE_MP_AISLADO.proveedor ||
            ultimo.proveedor === this.opciones.alterno?.proveedor } : null,
        incidencia: lectura.incidencia(c.operacionId), aplicado: Boolean(lectura.aplicado(c.operacionId)) };
    });
  }

  // Ciclo de reconsulta por servicio. Un resultado terminal (verificado o incidencia) sale del plan.
  async reconsultar(servicio: C, plan: PlanificadorReconsultas):
      Promise<{ consultados: number; aplazados: number; cerrados: number }> {
    const ahora = () => this.tx.enLectura((_c, a) => a);
    const r = { consultados: 0, aplazados: 0, cerrados: 0 };
    const inicio = ahora();
    if (plan.pausado(inicio)) return r;
    const lote = this.tx.enLectura((corte, a) => this.registro.inciertos(corte, a, plan.politica.horizonteMs,
      plan.politica.ventana)).filter(x => plan.debido(x.intento, inicio)).slice(0, plan.politica.lote);
    for (const x of lote) {
      if (plan.pausado(ahora())) break;
      let res: Readonly<{ estado: string; reintentarTrasMs?: number }>;
      try { res = await this.recuperarSegun(servicio, x.identidad, x.intento); }
      catch { res = { estado: "incierto" }; }
      r.consultados++;
      if (res.estado === "verificado" || res.estado === "incidencia" || res.estado === "rechazado") { plan.olvidar(x.intento); r.cerrados++; }
      else { plan.aplazar(x.intento, ahora(), res.reintentarTrasMs ?? null); r.aplazados++; }
    }
    return r;
  }

  // Recuperación por lease: una caída del procesador deja el aviso pendiente para el siguiente.
  async procesarAvisos(servicio: C, limite = 10): Promise<{ procesados: number; aislados: number }> {
    const lote = this.tx.enEscritura((scope, ahora) =>
      this.registro.tomarAvisos(scope, ahora, this.opciones.leaseAvisoMs, limite));
    let procesados = 0;
    let aislados = 0;
    for (const a of lote) {
      let intento = a.intento;
      if (!intento) {
        intento = await this.atribuir(a);
        if (!intento) { aislados++; continue; }
      }
      const destino = intento;
      const identidad = this.tx.enLectura(corte => this.registro.identidad(corte, destino));
      if (!identidad) { aislados++; continue; }
      try {
        await this.recuperarSegun(servicio, identidad, destino);
        procesados++;
      } catch { /* El lease vence y el aviso vuelve a quedar disponible. */ }
    }
    return { procesados, aislados };
  }

  // El user_id recibido solo es una pista. Se consulta con el vínculo vigente de ese vendedor y
  // únicamente se acepta una referencia que pertenezca a un checkout de su receptor.
  private async atribuir(a: AvisoPendiente): Promise<string | null> {
    const vendedor = a.vendedor;
    if (!vendedor) return null;
    const v = this.tx.enLectura((corte, ahora) => this.registro.porVendedor(corte, a.app, vendedor, ahora));
    if (!v) return null;
    let pago: Pago | null;
    try { pago = await this.remoto.consultarPago(v, a.pago); }
    catch { return null; }
    if (!pago || pago.id !== a.pago || pago.vendedor !== v.vendedor) return null;
    const observado = pago;
    return this.tx.enEscritura((scope, ahora) => {
      const vigente = this.registro.porVendedor(scope, a.app, vendedor, ahora);
      if (!vigente || vigente.receptor !== v.receptor) return null;
      const intento = this.registro.porReferencia(scope, v.receptor, observado.referencia);
      if (intento) this.registro.atribuir(scope, a, intento);
      return intento;
    });
  }

  private consolidar(scope: Escritura, repo: EscrituraContinuidad, i: IdentidadA3, s: Sesion,
      datos: Observaciones, ahora: number, principal: string): ResultadoCheckout {
    const conflicto = (motivo: string): ResultadoCheckout => {
      this.registro.incidencia(scope, s.intento, motivo, ahora);
      return { estado: "incidencia", motivo };
    };
    if (this.registro.registrar(scope, s.intento, datos, ahora)) return conflicto("referencia_cruzada_o_contradiccion");
    // Todo recurso observado antes debe reaparecer. Si no, la enumeración no es completa.
    const vistos = new Set([...datos.preferencias.map(p => "preferencia:" + p.id), ...datos.pagos.map(p => "pago:" + p.id)]);
    if (this.registro.conocidos(scope, s.intento).some(r => !vistos.has(r.tipo + ":" + r.id))) datos.incompleto = true;
    if (datos.preferencias.length > 1) return conflicto("multiplicidad_preferencias");
    if (datos.incompleto) return repo.incidencia(i.operacionId) ? { estado: "incidencia" } : { estado: "incierto" };
    const pref = datos.preferencias[0];
    if (!pref) return datos.pagos.length ? conflicto("origen_ausente") : { estado: "incierto" };
    if (!corresponde(s, pref)) return conflicto("preferencia_discordante");
    this.registro.asociar(scope, s.intento, pref.id);
    if (datos.pagos.some(p => !concordante(s, pref, p))) return conflicto("pago_discordante");

    const canonico = repo.aprobado(s.intento);
    // Una lectura rezagada en estado abierto no degrada un aprobado ya verificado del mismo pago.
    const pagos = datos.pagos.map(p => canonico && p.id === canonico.pagoId && ABIERTOS.has(p.estado) ?
      { ...p, estado: "approved" } : p);
    const aprobados = pagos.filter(p => p.estado === "approved");
    const abiertos = pagos.filter(p => ABIERTOS.has(p.estado));
    if (pagos.some(p => p.estado !== "approved" && !ABIERTOS.has(p.estado) && !SIN_EFECTO.has(p.estado))) {
      return conflicto("estado_incompatible");
    }
    if (aprobados.length > 1) return conflicto("multiplicidad_pagos");
    if (canonico && aprobados[0]?.id !== canonico.pagoId) return conflicto("aprobado_contradicho");
    if (aprobados.length === 1) {
      // Solo un aprobado íntegro, sin otro efecto posible, se promueve como pago canónico.
      if (abiertos.length) return conflicto("efecto_adicional_posible");
      const fila = repo.intento(i.operacionId, s.intento)!;
      repo.observar(fila, { ...AMBIENTE_MP_AISLADO, eventoId: null, pagoId: aprobados[0]!.id,
        correlacion: s.referencia, estado: "aprobado_verificado", operacionId: i.operacionId,
        receptorId: s.vinculo.receptor, importeCentimos: s.importe, moneda: "PEN" }, true, ahora, principal);
      return { estado: repo.incidencia(i.operacionId) ? "incidencia" : "verificado" };
    }
    if (repo.incidencia(i.operacionId)) return { estado: "incidencia" };
    // Pendientes o rechazados: la sesión puede admitir otro efecto. Ni enlace ni nuevo intento.
    if (datos.pagos.length) return { estado: "sin_salida" };
    const v = this.m05.vigencia(scope, { autoridad: "M05", procesoId: i.procesoId }, ahora);
    if (!v?.retenida || v.reservaId !== null || v.venceEnMs !== s.vence || ahora >= s.vence ||
        this.registro.pendientes(scope, s.intento).length) {
      return { estado: "sin_salida" };
    }
    return { estado: "disponible", url: pref.url };
  }
}
