export type Id = string;
export type Sha256 = string;
export type MsUtc = number;
export type Centimos = number;
export type FechaCivil = string;
export type Revision = number;
export type Modo = "total" | "adelanto" | "eleccion";
export type Opcion = "total" | "adelanto";
export type Adelanto = Readonly<{ tipo: "fijo" | "porcentaje_pb"; valor: number }>;
export type Actor = Readonly<{ id: Id; rol: "cliente" | "propietario" | "administrador" }>;
export type Vigencia = Readonly<{ desdeMs: MsUtc; hastaMs: MsUtc | null }>;
export type Franja = Readonly<{
  tipo: "diurna" | "nocturna";
  inicioHora: string;
  finHora: string;
  cruceMedianoche: boolean;
  tarifaCentimos: Centimos;
}>;
export type PoliticaPut = Readonly<{
  revisionEsperada: Revision | null;
  vigenteDesde: string;
  modalidadPago: Modo;
  adelanto: Adelanto | null;
  franjas: readonly Franja[];
}>;
export type ConfiguracionPut = Readonly<{
  revisionEsperada: Revision | null;
  vigenteDesde: string;
  modalidadPago: Modo | null;
  adelanto: Adelanto | null;
  franjas: readonly Franja[] | null;
}>;
export type Revisiones = Readonly<{
  titular: string;
  politica: Revision;
  configuracion: Revision | null;
  espacio: Revision;
  malla: Sha256;
}>;
export type Titularidad = Readonly<{ propietarioId: Id; revisionTitular: string }>;
export type Evidencia = Readonly<{
  productor: string;
  revision: string;
  huella: Sha256;
  estado: "cubierto" | "excluido";
  desdeMs: MsUtc;
  hastaMs: MsUtc;
}>;
export type Bloque = Readonly<{
  clave: string;
  inicioMs: MsUtc;
  finMs: MsUtc;
  revisionMalla: Revision;
  franja: "diurna" | "nocturna";
  tarifaCentimos: Centimos;
}>;
export type Seleccion = Readonly<{
  establecimientoId: Id;
  recursoId: Id;
  clavesDeBloque: readonly string[];
}>;
export type ConsultaCondiciones = Readonly<{
  recursoId: Id;
  fecha: FechaCivil;
  clavesDeBloque: readonly string[];
  opcion?: Opcion;
}>;
export type Oferta = Readonly<{
  establecimientoId: Id;
  recursoId: Id;
  propietarioId: Id;
  revisiones: Revisiones;
  huellaComposicion: Sha256;
  evidencias: readonly Evidencia[];
  bloques: readonly Bloque[];
  unidades: readonly Id[];
  moneda: "PEN";
  modalidad: Modo;
  adelanto: Adelanto | null;
  totalCentimos: Centimos;
  adelantoCentimos: Centimos | null;
}>;
export type Condiciones =
  | Readonly<{
      cobertura: "Libre";
      oferta: Oferta;
      condicionesVersion: Sha256;
      opcionEfectiva: Opcion | null;
      requeridoCentimos: Centimos | null;
    }>
  | Readonly<{ cobertura: "No disponible" | "Por verificar"; recursoId: Id }>;

export type InicioHttp = Readonly<Seleccion & { condicionesVersion: Sha256; opcion?: Opcion }>;
export type Sujeto = Readonly<{ autoridad: "M05"; procesoId: Id }>;
export type Instantanea = Readonly<
  Omit<Oferta, "modalidad" | "adelanto"> & {
    procesoId: Id;
    clienteId: Id;
    retencionId: Id;
    condicionesVersion: Sha256;
    inicioUsoMs: MsUtc;
    finUsoMs: MsUtc;
    adquiridaEnMs: MsUtc;
    venceEnMs: MsUtc;
    modoPago: Modo;
    opcionEfectiva: Opcion;
    requeridoCentimos: Centimos;
  }
>;
export type InstantaneaSellada = Readonly<Instantanea & { huella: Sha256 }>;
export type CanonFijacion = Readonly<{
  version: 2;
  perfil: "https";
  claveInterna: Sha256;
  huellaInstantanea: Sha256;
}>;
export type EntradaFijacion = Readonly<{ sujeto: Sujeto; canon: CanonFijacion }>;
export type Referencia = Readonly<{
  obligacionId: Id;
  operacionId: Id;
  receptor: Readonly<{ receptorId: Id; propietarioId: Id }>;
  estado: "pendiente_de_aplicacion";
}>;
export type Operacion = Readonly<{
  procesoId: Id;
  retencionId: Id;
  obligacionId: Id;
  operacionId: Id;
  estado: "retenida" | "expirada";
  estadoObligacion: "pendiente";
  adquiridaEn: string;
  venceEn: string;
  moneda: "PEN";
  totalCentimos: Centimos;
  adelantoCentimos: Centimos | null;
  modalidadPago: Modo;
  opcion: Opcion;
  requeridoCentimos: Centimos;
  condicionesVersion: Sha256;
  clavesDeBloque: readonly string[];
  desglose: readonly Readonly<{
    claveDeBloque: string;
    franja: Bloque["franja"];
    tarifaCentimos: Centimos;
  }>[];
}>;

export type ErrorInicio =
  | "ENTRADA_INVALIDA"
  | "SESION_REQUERIDA"
  | "ROL_NO_PERMITIDO"
  | "NO_ENCONTRADO"
  | "SELECCION_INCOMPATIBLE"
  | "REVISION_COMERCIAL_DESACTUALIZADA"
  | "COBERTURA_INSUFICIENTE"
  | "CLAVE_IDEMPOTENTE_INCONGRUENTE"
  | "RETENCION_ACTIVA_EXISTENTE"
  | "LIMITE_INICIOS_EXCEDIDO"
  | "CONTENCION_TEMPORAL"
  | "RESULTADO_INCIERTO";

export type Resultado<T> =
  | Readonly<{ ok: true; valor: T }>
  | Readonly<{ ok: false; error: ErrorInicio; retryAfterSegundos?: number }>;

declare const corteBrand: unique symbol;
declare const escrituraBrand: unique symbol;
export type Corte = Readonly<{ [corteBrand]: true }>;
export type Escritura = Corte & Readonly<{ [escrituraBrand]: true }>;

export interface LecturaTitularM02 {
  titular(corte: Corte, establecimientoId: Id): Titularidad | null;
}

export interface FuenteCondicionesCF02 {
  consultar(corte: Corte, entrada: ConsultaCondiciones): Resultado<Condiciones>;
  reevaluar(scope: Escritura, seleccion: Seleccion, opcion?: Opcion): Resultado<Condiciones>;
}

export interface LecturaRetencionesM05 {
  leer(
    corte: Corte,
    consulta: Readonly<{
      establecimientoId: Id;
      unidades: readonly Id[];
      inicioMs: MsUtc;
      finMs: MsUtc;
      ahoraMs: MsUtc;
    }>,
  ): Readonly<{
    evidencia: readonly Evidencia[];
    retenciones: readonly Readonly<{
      retencionId: Id;
      unidades: readonly Id[];
      inicioMs: MsUtc;
      finMs: MsUtc;
      venceMs: MsUtc;
    }>[];
  }>;
}

export interface LectorProvisionalM05 {
  leerProvisional(scope: Escritura, sujeto: Sujeto): InstantaneaSellada | null;
}

export interface ObligacionInicioM08 {
  fijarEnInicio(scope: Escritura, entrada: EntradaFijacion): Referencia;
  recuperarPorSujeto(corte: Corte, sujeto: Sujeto): Referencia | null;
}

export interface OperacionesM05 {
  iniciar(
    actor: Actor,
    claveHttp: string,
    entrada: InicioHttp,
  ): Resultado<Readonly<{ replay: boolean; operacion: Operacion }>>;
  consultar(actor: Actor, procesoId: Id): Resultado<Operacion>;
}

export type Canon = Readonly<{ bytes: Uint8Array; sha256: Sha256 }>;

export interface CanonGrasV2 {
  canonHttp(entrada: InicioHttp): Canon;
  canonCondiciones(entrada: Oferta): Canon;
  canonInstantanea(entrada: Instantanea): Canon;
  canonClaveInterna(entrada: Readonly<{ perfil: "https"; procesoId: Id }>): Canon;
  canonFijacion(
    entrada: Readonly<{
      perfil: "https";
      actorId: Id;
      procesoId: Id;
      claveInterna: Sha256;
      huellaInstantanea: Sha256;
    }>,
  ): Canon;
}

export type RegistroIdempotenciaM05 = Readonly<{
  huella: Sha256;
  canonJson: string;
  procesoId: Id;
}>;

export type RegistroOperacionPersistidaM05 = Readonly<{
  instantanea: InstantaneaSellada;
  obligacionId: Id;
  operacionId: Id;
}>;

/**
 * Lectura de la confirmación autoritativa y persistida de M05 (Reserva `confirmada` de M05-B) para un proceso,
 * dentro del mismo ámbito transaccional del inicio. Un pago aprobado o aplicado sin Reserva no cuenta.
 */
export interface ConfirmacionPersistidaM05 {
  reservaConfirmada(corte: Corte, procesoId: Id): boolean;
}

export type RetencionActivaM05 = Readonly<{
  retencionId: Id;
  unidades: readonly Id[];
  inicioMs: MsUtc;
  finMs: MsUtc;
  venceMs: MsUtc;
}>;

export interface RepositorioInicioGras {
  buscarIdempotencia(
    corte: Corte,
    actorId: Id,
    claveHttp: string,
  ): RegistroIdempotenciaM05 | null;
  /**
   * Procesos del cliente cuya retención sigue vigente (`vence_en_ms > ahoraMs`), confirmados o no. La regla de
   * `RETENCION_ACTIVA_EXISTENTE` la aplica el caso de uso (UX02 FINAL-REMEDIATION-M05-01).
   */
  procesosConRetencionActivaCliente(corte: Corte, clienteId: Id, ahoraMs: MsUtc): readonly Id[];
  adquisicionesRecientesCliente(
    corte: Corte,
    clienteId: Id,
    desdeExclusivoMs: MsUtc,
  ): readonly MsUtc[];
  retencionesActivasPorUnidades(
    corte: Corte,
    establecimientoId: Id,
    unidades: readonly Id[],
    inicioMs: MsUtc,
    finMs: MsUtc,
    ahoraMs: MsUtc,
  ): readonly RetencionActivaM05[];
  guardarPadresEInstantanea(scope: Escritura, instantanea: InstantaneaSellada): void;
  guardarResultadoEIdempotencia(
    scope: Escritura,
    entrada: Readonly<{
      actorId: Id;
      claveHttp: string;
      canonJson: string;
      huellaHttp: Sha256;
      procesoId: Id;
      retencionId: Id;
      operacionId: Id;
      obligacionId: Id;
    }>,
  ): void;
  leerInstantaneaPorProceso(scope: Corte, procesoId: Id): InstantaneaSellada | null;
  leerOperacionPorProceso(corte: Corte, procesoId: Id): RegistroOperacionPersistidaM05 | null;
}

export interface AmbitoInicioGras {
  enLectura<T>(fn: (corte: Corte, ahoraMs: MsUtc) => T): T;
  enEscritura<T>(fn: (scope: Escritura, ahoraMs: MsUtc) => T): T;
}

export interface GeneradorIdsInicioGras {
  nuevoProcesoId(): Id;
  nuevaRetencionId(): Id;
}

export type ConsultaCoberturaM05 = Readonly<{
  establecimientoId: Id;
  unidades: readonly Id[];
  inicioMs: MsUtc;
  finMs: MsUtc;
  ahoraMs: MsUtc;
}>;

export interface FuenteAcreditacionCoberturaM05 {
  evaluarCobertura(
    corte: Corte,
    consulta: ConsultaCoberturaM05,
    retenciones: readonly RetencionActivaM05[],
  ): readonly Evidencia[];
}

export interface RevalidacionAutorizacionM01 {
  revalidar(corte: Corte, ahoraMs: MsUtc, actor: Actor): Resultado<Actor>;
}
