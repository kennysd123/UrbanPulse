import { centimosPositivos, ErrorFinanciero, pendienteTrasAplicar } from "../dominio/dinero.js";
import { type EstadoIntento, type Evidencia } from "../dominio/pago.js";
import type { Centimos, Corte, Escritura, Id, MsUtc, Opcion, Sha256, Sujeto } from "./obligacion-inicio-gras.js";
import type { ConsultaProveedor, ProveedorPagos, ReferenciaProveedor } from "./puertos.js";

export type IdentidadA3 = Readonly<{ procesoId: Id; retencionId: Id; obligacionId: Id; operacionId: Id }>;
export type ContextoFinancieroFijado = IdentidadA3 & Readonly<{
  receptorId: Id; propietarioId: Id; moneda: "PEN"; totalCentimos: Centimos; requeridoCentimos: Centimos;
  opcion: Opcion; condicionesVersion: Sha256; huellaInstantanea: Sha256;
}>;
type Contexto = ContextoFinancieroFijado & { clienteId: Id };
type Intento = { intentoId: Id; correlacion: string; estado: EstadoIntento; secuencia: number;
  proveedor: string; entorno: string };
type Aprobacion = { evidenciaId: number; pagoId: string; verificadaEnMs: MsUtc };
type AplicacionGuardada = { aplicacionId: Id; intentoId: Id; aplicadaEnMs: MsUtc };
type Aprobado = Pick<ContextoFinancieroFijado, "receptorId" | "moneda" | "huellaInstantanea"> &
  { identidad: IdentidadA3; intentoId: Id; importeCentimos: Centimos; verificadaEnMs: MsUtc };
export type SituacionFinancieraM08 =
  | { tipo: "sin_intento" | "en_proceso" | "incierto" | "rechazado_verificado" | "incidencia" }
  | ({ tipo: "aprobado_verificado" } & Aprobado)
  | ({ tipo: "aplicado"; constancia: ConstanciaAplicacion; incidencia: boolean } & Aprobado);
export type SolicitudAplicacionConfirmacion = Readonly<{
  identidad: IdentidadA3; intentoId: Id; destino: Sujeto; huellaInstantanea: Sha256;
  requeridoCentimos: Centimos; receptorId: Id; moneda: "PEN";
}>;
export type ConstanciaAplicacion = Readonly<{
  aplicacionId: Id; operacionId: Id; intentoId: Id; destino: Sujeto;
  importeCentimos: Centimos; moneda: "PEN"; aplicadaEnMs: MsUtc;
}>;
export type ResultadoAplicacionM08 =
  | { ok: true; constancia: ConstanciaAplicacion; replay: boolean }
  | { ok: false; motivo: "no_verificado" | "discordante" | "incidencia" |
      "destino_no_acreditado" | "aplicado_a_otro_destino" };
export type ResumenFinancieroM08 = Readonly<{
  moneda: "PEN"; totalCentimos: Centimos; requeridoCentimos: Centimos; aplicadoCentimos: Centimos | null;
  pendienteCentimos: Centimos | null; recepcionPosterior: null;
}>;
export interface SituacionFinancieraPuertoM08 {
  situacion(corte: Corte, sujeto: Sujeto): SituacionFinancieraM08 | null;
}
export interface ResumenFinancieroPuertoM08 {
  resumen(corte: Corte, sujeto: Sujeto): ResumenFinancieroM08 | null;
}
export interface AplicacionConfirmacionPuertoM08 {
  aplicarParaConfirmar(scope: Escritura, solicitud: SolicitudAplicacionConfirmacion): ResultadoAplicacionM08;
}
export interface AutoridadDestinoM05 {
  acreditaDestino(scope: Escritura, identidad: IdentidadA3, destino: Sujeto): boolean;
}
export interface LectorVigenciaM05 {
  vigencia(corte: Corte, sujeto: Sujeto, ahoraMs: MsUtc):
    Readonly<{ venceEnMs: MsUtc; retenida: boolean; reservaId: Id | null }> | null;
}
export interface LectorEvaluacionesM05 {
  evaluaciones(corte: Corte, sujeto: Sujeto):
    readonly Readonly<{ motivo: string; evaluadaEnMs: MsUtc; origen: "cliente" | "servicio" }>[];
}
export interface AmbitoContinuidad {
  enLectura<T>(fn: (corte: Corte, ahoraMs: MsUtc) => T): T;
  enEscritura<T>(fn: (scope: Escritura, ahoraMs: MsUtc) => T): T;
  ahoraEn(corte: Corte): MsUtc;
}

export interface LecturaContinuidad {
  contexto(sujeto: Sujeto): Contexto | null;
  ultimo(operacionId: Id): Intento | null;
  intento(operacionId: Id, intentoId: Id): Intento | null;
  repeticion(operacionId: Id, principal: string, clave: string): Id | null;
  incidencia(operacionId: Id): boolean;
  aprobado(intentoId: Id): Aprobacion | null;
  aplicado(operacionId: Id): AplicacionGuardada | null;
}
export interface EscrituraContinuidad extends LecturaContinuidad {
  preparar(contexto: Contexto, intento: Intento, principal: string, clave: string, ahora: MsUtc): void;
  observar(intento: Intento, evidencia: Evidencia, concordante: boolean, ahora: MsUtc, principal: string): void;
  incierto(intento: Intento, ahora: MsUtc, principal: string): void;
  // El proveedor rechazó la creación sin crear pago (respuesta concluyente). Cierra el intento como rechazado
  // verificado sin referencia de pago; libera la guarda de la operación.
  cerrarSinEfecto(intento: Intento, motivo: string, ahora: MsUtc, principal: string): void;
  aplicar(contexto: Contexto, aplicacion: AplicacionGuardada, aprobado: Aprobacion): void;
}
export interface RepositorioContinuidad {
  leer(corte: Corte): LecturaContinuidad;
  escribir(scope: Escritura): EscrituraContinuidad;
}

function identidad(c: Contexto): IdentidadA3 {
  return { procesoId: c.procesoId, retencionId: c.retencionId,
    obligacionId: c.obligacionId, operacionId: c.operacionId };
}

function coincide(c: Contexto, i: IdentidadA3): boolean {
  return c.procesoId === i.procesoId && c.retencionId === i.retencionId &&
    c.obligacionId === i.obligacionId && c.operacionId === i.operacionId;
}

function constancia(c: Contexto, a: AplicacionGuardada): ConstanciaAplicacion {
  return { ...a, operacionId: c.operacionId, destino: { autoridad: "M05", procesoId: c.procesoId },
    importeCentimos: c.requeridoCentimos, moneda: c.moneda };
}

export class ContinuidadGras<Credencial> implements SituacionFinancieraPuertoM08,
    ResumenFinancieroPuertoM08, AplicacionConfirmacionPuertoM08 {
  constructor(
    private readonly ambito: AmbitoContinuidad,
    private readonly repo: RepositorioContinuidad,
    private readonly m05: LectorVigenciaM05 & AutoridadDestinoM05,
    private readonly autorizar: (corte: Corte, credencial: Credencial, contexto: ContextoFinancieroFijado,
      accion: "despachar" | "recuperar", clienteId: Id) => string | null,
    private readonly proveedor: ProveedorPagos,
    private readonly ambiente: Readonly<{ proveedor: string; entorno: string }>,
    private readonly nuevoId: () => Id,
  ) {}

  private autorizado(corte: Corte, repo: LecturaContinuidad, credencial: Credencial,
      i: IdentidadA3, accion: "despachar" | "recuperar") {
    const c = repo.contexto({ autoridad: "M05", procesoId: i.procesoId });
    const principal = c && this.autorizar(corte, credencial, c, accion, c.clienteId);
    if (!c || !principal || !coincide(c, i)) throw new ErrorFinanciero("no_encontrado");
    return { c, principal };
  }

  private vigente(corte: Corte, sujeto: Sujeto, ahora: MsUtc): boolean {
    const estado = this.m05.vigencia(corte, sujeto, ahora);
    return estado !== null && estado.retenida && estado.reservaId === null && ahora < estado.venceEnMs;
  }

  private referencia(c: Contexto, intento: Intento): ReferenciaProveedor {
    return { intentoId: intento.intentoId, correlacion: intento.correlacion, operacionId: c.operacionId,
      receptorId: c.receptorId, importeCentimos: c.requeridoCentimos, moneda: c.moneda };
  }

  async despachar(credencial: Credencial, i: IdentidadA3, clave: string): Promise<Id> {
    if (this.ambiente.proveedor === "mp-preferencias") throw new ErrorFinanciero("conflicto");
    const preparado = this.ambito.enEscritura((scope, ahora) => {
      const repo = this.repo.escribir(scope);
      const { c, principal } = this.autorizado(scope, repo, credencial, i, "despachar");
      if (clave.length === 0 || clave.length > 128) throw new ErrorFinanciero("invalido");
      const replay = repo.repeticion(c.operacionId, principal, clave);
      if (replay) return { intentoId: replay, referencia: null };
      const ultimo = repo.ultimo(c.operacionId);
      if (!this.vigente(scope, { autoridad: "M05", procesoId: c.procesoId }, ahora) ||
          repo.incidencia(c.operacionId) || (ultimo && ultimo.estado !== "rechazado_verificado")) {
        throw new ErrorFinanciero("conflicto");
      }
      const intento: Intento = { intentoId: this.nuevoId(), correlacion: this.nuevoId(), estado: "preparado",
        secuencia: (ultimo?.secuencia ?? 0) + 1, ...this.ambiente };
      centimosPositivos(c.requeridoCentimos);
      repo.preparar(c, intento, principal, clave, ahora);
      return { intentoId: intento.intentoId, referencia: this.referencia(c, intento) };
    });
    const { referencia } = preparado;
    if (referencia) {
      // La respuesta de emisión es una observación. Únicamente la consulta puede verificar el pago.
      const respuesta = await this.observar(() =>
        this.proveedor.iniciar(referencia, referencia.correlacion));
      if (respuesta.tipo !== "acreditado") {
        this.persistir(credencial, i, preparado.intentoId, respuesta, "despachar");
      }
    }
    return preparado.intentoId;
  }

  async recuperar(credencial: Credencial, i: IdentidadA3, intentoId: Id, senal?: unknown): Promise<void> {
    const referencia = this.ambito.enLectura(corte => {
      const repo = this.repo.leer(corte);
      const { c } = this.autorizado(corte, repo, credencial, i, "recuperar");
      const intento = repo.intento(c.operacionId, intentoId);
      if (!intento) throw new ErrorFinanciero("no_encontrado");
      // El puerto histórico admite una sola evidencia. Preferencias exige enumerar todos los efectos.
      if (intento.proveedor === "mp-preferencias" || intento.proveedor !== this.ambiente.proveedor ||
          intento.entorno !== this.ambiente.entorno) throw new ErrorFinanciero("conflicto");
      return this.referencia(c, intento);
    });
    // El adaptador autentica la señal. Una señal válida tampoco reemplaza la consulta correlacionada.
    const aviso = senal === undefined ? null :
      await this.observar(() => this.proveedor.verificarNotificacion(senal));
    if (aviso && (aviso.tipo !== "acreditado" || aviso.evidencia.correlacion !== referencia.correlacion ||
        aviso.evidencia.operacionId !== referencia.operacionId)) return;
    const consulta = await this.observar(() => this.proveedor.consultar(referencia));
    this.persistir(credencial, i, intentoId, consulta, "recuperar");
  }

  private async observar(io: () => Promise<ConsultaProveedor>): Promise<ConsultaProveedor> {
    try { return await io(); }
    catch { return { tipo: "incierto" }; }
  }

  private persistir(credencial: Credencial, i: IdentidadA3, intentoId: Id,
      consulta: ConsultaProveedor, accion: "despachar" | "recuperar"): void {
    this.ambito.enEscritura((scope, ahora) => {
      const repo = this.repo.escribir(scope);
      const { c, principal } = this.autorizado(scope, repo, credencial, i, accion);
      const intento = repo.intento(c.operacionId, intentoId);
      if (!intento) throw new ErrorFinanciero("no_encontrado");
      if (consulta.tipo !== "acreditado") {
        repo.incierto(intento, ahora, principal);
        return;
      }
      const e = consulta.evidencia;
      const concordante = e.proveedor === intento.proveedor && e.entorno === intento.entorno &&
        e.correlacion === intento.correlacion && e.operacionId === c.operacionId &&
        e.receptorId === c.receptorId && e.moneda === c.moneda && e.importeCentimos === c.requeridoCentimos &&
        e.pagoId.length > 0;
      repo.observar(intento, e, concordante, ahora, principal);
    });
  }

  situacion(corte: Corte, sujeto: Sujeto): SituacionFinancieraM08 | null {
    const repo = this.repo.leer(corte);
    const c = repo.contexto(sujeto);
    if (!c) return null;
    const intento = repo.ultimo(c.operacionId);
    if (!intento) return { tipo: "sin_intento" };
    const incidencia = repo.incidencia(c.operacionId);
    const a = repo.aplicado(c.operacionId);
    const aprobado = repo.aprobado(a?.intentoId ?? intento.intentoId);
    if (aprobado && (a || !incidencia)) {
      const datos = { identidad: identidad(c), intentoId: a?.intentoId ?? intento.intentoId,
        importeCentimos: c.requeridoCentimos, moneda: c.moneda, receptorId: c.receptorId,
        huellaInstantanea: c.huellaInstantanea, verificadaEnMs: aprobado.verificadaEnMs };
      return a ? { tipo: "aplicado", ...datos, constancia: constancia(c, a), incidencia } :
        { tipo: "aprobado_verificado", ...datos };
    }
    if (incidencia) return { tipo: "incidencia" };
    if (intento.estado === "incierto" || intento.estado === "rechazado_verificado") return { tipo: intento.estado };
    return { tipo: "en_proceso" };
  }

  resumen(corte: Corte, sujeto: Sujeto): ResumenFinancieroM08 | null {
    const repo = this.repo.leer(corte);
    const c = repo.contexto(sujeto);
    if (!c) return null;
    const aplicado = repo.aplicado(c.operacionId) ? c.requeridoCentimos : null;
    return { moneda: c.moneda, totalCentimos: c.totalCentimos, requeridoCentimos: c.requeridoCentimos,
      aplicadoCentimos: aplicado, pendienteCentimos: aplicado === null ? null :
        pendienteTrasAplicar(c.totalCentimos, aplicado), recepcionPosterior: null };
  }

  aplicarParaConfirmar(scope: Escritura, s: SolicitudAplicacionConfirmacion): ResultadoAplicacionM08 {
    const repo = this.repo.escribir(scope);
    const ahora = this.ambito.ahoraEn(scope);
    const c = repo.contexto({ autoridad: "M05", procesoId: s.identidad.procesoId });
    if (!c || !coincide(c, s.identidad) || c.receptorId !== s.receptorId || c.moneda !== s.moneda ||
        c.huellaInstantanea !== s.huellaInstantanea || c.requeridoCentimos !== s.requeridoCentimos) {
      return { ok: false, motivo: "discordante" };
    }
    const anterior = repo.aplicado(c.operacionId);
    if (s.destino.autoridad !== "M05" || s.destino.procesoId !== c.procesoId) {
      return { ok: false, motivo: anterior ? "aplicado_a_otro_destino" : "destino_no_acreditado" };
    }
    if (anterior) {
      return anterior.intentoId === s.intentoId ? { ok: true, constancia: constancia(c, anterior), replay: true } :
        { ok: false, motivo: "discordante" };
    }
    if (repo.incidencia(c.operacionId)) return { ok: false, motivo: "incidencia" };
    const intento = repo.intento(c.operacionId, s.intentoId);
    const aprobado = intento?.estado === "aprobado_verificado" && repo.aprobado(s.intentoId);
    if (!aprobado) return { ok: false, motivo: "no_verificado" };
    if (!this.vigente(scope, s.destino, ahora) || !this.m05.acreditaDestino(scope, identidad(c), s.destino)) {
      return { ok: false, motivo: "destino_no_acreditado" };
    }
    const aplicacion = { aplicacionId: this.nuevoId(), intentoId: s.intentoId, aplicadaEnMs: ahora };
    repo.aplicar(c, aplicacion, aprobado);
    return { ok: true, constancia: constancia(c, aplicacion), replay: false };
  }
}
