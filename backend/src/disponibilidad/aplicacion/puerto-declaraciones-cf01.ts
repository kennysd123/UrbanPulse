// DH-UX02-01 · Declaración operativa del propietario sobre compromisos externos (puerto de aplicación).
// La declaración es una acreditación CF01 de origen `declaracion-propietario`: no emite ni sustituye OBS01.

export const TIPOS_DECLARACION = ["sin_compromisos_pendientes", "compromisos_registrados", "requiere_revision"] as const;
export type TipoDeclaracion = typeof TIPOS_DECLARACION[number];
export const ESTADOS_DECLARACION = ["vigente", "vencida", "revocada", "invalidada", "requiere_revision"] as const;
export type EstadoDeclaracion = typeof ESTADOS_DECLARACION[number];

/** Ventana mínima y máxima, en fechas civiles de Lima, y la predeterminada. */
export const VENTANA_DECLARACION = { minima: 1, maxima: 92, predeterminada: 30 } as const;

export type VentanaDeclaracion = Readonly<{ inicio: number; fin: number }>;

export type DeclaracionCf01 = Readonly<{
  declaracionId: string;
  origen: "declaracion-propietario";
  tipo: TipoDeclaracion;
  revisionEspacial: number;
  ventana: Readonly<{ inicio: string; fin: string; zona: "America/Lima" }>;
  emitidaEn: string;
  estado: EstadoDeclaracion;
  revocadaEn?: string;
  motivoRevocacion?: string;
}>;

export type RevocacionDeclaracion = DeclaracionCf01 | "inexistente" | "inactiva";

export interface PuertoDeclaracionesCf01 {
  /**
   * Registra la declaración dentro de la transacción de escritura en curso y sustituye la declaración activa
   * anterior de la misma revisión. Devuelve `undefined` si la revisión no existe o el contexto no es acreditable.
   */
  registrarDeclaracion(establecimientoId: string, declarante: string, tipo: TipoDeclaracion, revisionEspacial: number,
    ventana: VentanaDeclaracion, ahora: number): DeclaracionCf01 | undefined;
  revocarDeclaracion(establecimientoId: string, declaracionId: string, actor: string, motivo: string, ahora: number): RevocacionDeclaracion;
  /** Las más recientes primero. */
  listarDeclaraciones(establecimientoId: string, ahora: number, limite: number): DeclaracionCf01[];
}
