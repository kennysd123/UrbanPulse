export type M08EstadoVisual =
  | "preparando"
  | "no_disponible"
  | "listo"
  | "procesando"
  | "desafio"
  | "pendiente"
  | "incierto"
  | "rechazado"
  | "aprobado"
  | "confirmada"
  | "expirada"
  | "tardio"
  | "incidencia";

export type M08EstadoIntento =
  | "preparado"
  | "incierto"
  | "pendiente"
  | "aprobado_verificado"
  | "rechazado_verificado";

export interface M08RetencionResumen {
  venceEnMs: number | null;
  vigente: boolean;
}

export interface M08IntentoResumen {
  intentoId: string;
  estado: M08EstadoIntento;
  electronico: boolean;
}

export interface M08Desafio3ds {
  url: string;
  creq: string;
}

/** R2BMpEstadoFinanciero (OpenAPI 2.20) */
export interface M08EstadoFinanciero {
  procesoId: string;
  moneda: "PEN";
  opcion: "total" | "adelanto";
  totalCentimos: number;
  requeridoCentimos: number;
  retencion: M08RetencionResumen;
  reservaId: string | null;
  pagoElectronicoDisponible: boolean;
  entorno?: "demostracion";
  intento: M08IntentoResumen | null;
  incidencia: boolean;
  aplicado: boolean;
  /** Campos auxiliares opcionales para escenarios aislados de desafío/reintento */
  desafio?: M08Desafio3ds | null;
  tardio?: boolean;
  motivo?: string | null;
}

/** R2BMpConfiguracionPago (OpenAPI 2.20) */
export interface M08ConfiguracionPago {
  publicKey?: string;
  modalidad?: "demostracion";
  importeCentimos: number;
  moneda: "PEN";
  locale: "es-PE";
  maxCuotas: 1;
  venceEnMs: number;
}

/** R2BMpPagoTarjeta (OpenAPI 2.20) */
export interface M08BrickSubmitPayload {
  token: string;
  medioPago: string;
  emisorId?: string | null;
  identificacion?: {
    tipo: string;
    numero: string;
  } | null;
}

/** R2BMpResultadoTarjeta (OpenAPI 2.20) */
export interface M08ResultadoTarjeta {
  intentoId?: string;
  estado: "verificado" | "rechazado" | "pendiente" | "desafio" | "incierto" | "incidencia";
  motivo?: string;
  aplicable?: boolean;
  reintentarTrasMs?: number;
  retryAfterSeconds?: number;
  desafio?: M08Desafio3ds;
  reservaId?: string | null;
}

/** R2BMpEstadoVinculo (OpenAPI 2.20) */
export type M08EstadoVinculoPropietario =
  | "sin_vinculo"
  | "activo"
  | "renovando"
  | "suspendido";

export interface M08VinculoFinancieroPropietario {
  estado: M08EstadoVinculoPropietario;
  version: number | null;
  venceEnMs: number | null;
  cuenta: string | null;
  entorno?: "demostracion";
}

/** R2BMpAutorizacion (OpenAPI 2.20) */
export interface M08InicioOAuthRespuesta {
  urlAutorizacion: string;
  venceEnMs: number;
}

export interface M08PaymentsPort {
  getEstadoFinanciero(procesoId: string, signal?: AbortSignal): Promise<M08EstadoFinanciero>;
  getConfiguracionPago(procesoId: string, signal?: AbortSignal): Promise<M08ConfiguracionPago>;
  iniciarIntentoPago(
    procesoId: string,
    idempotencyKey: string,
    payload: M08BrickSubmitPayload | undefined,
    signal?: AbortSignal,
  ): Promise<M08ResultadoTarjeta>;
  recuperarIntentoPago(
    procesoId: string,
    intentoId: string,
    signal?: AbortSignal,
  ): Promise<M08ResultadoTarjeta>;
  confirmarReservaM05(
    procesoId: string,
    signal?: AbortSignal,
  ): Promise<{ reservaId: string }>;
  getVinculoFinanciero(signal?: AbortSignal): Promise<M08VinculoFinancieroPropietario>;
  iniciarVinculoOAuth(signal?: AbortSignal): Promise<M08InicioOAuthRespuesta>;
  revocarVinculoFinanciero(signal?: AbortSignal): Promise<void>;
}
