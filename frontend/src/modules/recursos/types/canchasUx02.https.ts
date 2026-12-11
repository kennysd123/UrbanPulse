export type UX02TipoCancha = "independiente" | "divisible" | "division";

export type UX02PendienteCancha =
  | "asignacion_espacial"
  | "horario"
  | "politica_comercial"
  | "activacion"
  | "declaracion_propietario"
  | "validacion_tecnica"
  | "vigencia_programada";

export type UX02SiguientePaso =
  | "registrar_horario"
  | "registrar_politica_comercial"
  | "configurar_canchas"
  | "declarar_compromisos"
  | "activar_canchas"
  | "validacion_tecnica_pendiente"
  | "listo";

export type UX02DeclaracionTipo =
  | "sin_compromisos_pendientes"
  | "compromisos_registrados"
  | "requiere_revision";

export type UX02DeclaracionEstado =
  | "vigente"
  | "vencida"
  | "revocada"
  | "invalidada"
  | "requiere_revision";

export type ADM01ConflictoTipo =
  | "reserva"
  | "retencion"
  | "compromiso_externo"
  | "bloqueo_operativo";

export type ADM01ConflictoCompromiso = {
  fecha: string;
  inicio: string;
  fin: string;
  diaSiguiente: boolean;
  recursoId: string;
  recursoNombre: string;
  tipo: ADM01ConflictoTipo;
};

export type ADM01DetalleConflictos = {
  conflictos: ADM01ConflictoCompromiso[];
  totalConflictos: number;
  hayMasConflictos: boolean;
  vigenciaSugerida?: string;
};

export type UX02SalidaProgramada = {
  recursoId: string;
  nombre: string;
  desde: string;
  motivo: "retiro" | "separacion";
};

export type UX02SeparacionInput = {
  principal: string;
  conservar: "completa" | "partes";
};

export type UX02Declaracion = {
  declaracionId: string;
  origen: "declaracion-propietario";
  tipo: UX02DeclaracionTipo;
  revisionEspacial: number;
  ventana: {
    inicio: string;
    fin: string;
    zona: "America/Lima";
  };
  emitidaEn: string;
  estado: UX02DeclaracionEstado;
  revocadaEn?: string;
  motivoRevocacion?: string;
};

export type UX02CanchaEstado = {
  recursoId: string;
  nombre: string;
  activo: boolean;
  tipo: UX02TipoCancha;
  papelVigente: UX02TipoCancha | null;
  divisiones?: [string, string] | string[];
  principalId?: string;
  configuracionComercial: "propia" | "heredada" | "sin_configurar";
  publicable: boolean;
  pendientes: UX02PendienteCancha[];
  fueraDeDistribucion?: boolean;
};

export type UX02EstadoCanchas = {
  establecimientoId: string;
  consultadaEn: string;
  revisionEspacial: number | null;
  vigenteDesde: string | null;
  estadoRevision: "vigente" | "programada" | null;
  revisionVigente: {
    revisionEspacial: number;
    vigenteDesde: string;
  } | null;
  horario: "registrado" | "pendiente";
  politicaComercial: "registrada" | "pendiente";
  validacionTecnica: "vigente" | "pendiente";
  cobertura: "acreditada" | "indeterminada";
  declaracion: UX02Declaracion | { estado: "ausente" };
  canchas: UX02CanchaEstado[];
  siguientePaso: UX02SiguientePaso;
  salidasProgramadas?: UX02SalidaProgramada[];
};

export type UX02CanalCompromiso = "presencial" | "telefono" | "whatsapp" | "otro";

export type UX02CompromisoInput = {
  cancha: string;
  periodo: {
    inicio: string;
    fin: string;
    zona: "America/Lima";
  };
  canal: UX02CanalCompromiso;
  motivo?: string;
};

export type UX02ConfiguracionCanchasRequest = {
  revisionEsperada: number | null;
  vigenciaDesde?: string;
  altas?: Array<{ ref: string; nombre: string }>;
  divisiones?: Array<{ principal: string; partes: [string, string] }>;
  separaciones?: UX02SeparacionInput[];
  retiros?: string[];
  activar?: string[];
  declaracion: {
    tipo: "sin_compromisos_pendientes" | "compromisos_registrados";
    hasta?: string;
    compromisos?: UX02CompromisoInput[];
  };
};

export type UX02ResultadoConfiguracion = {
  resultado: {
    revisionEspacial: number;
    vigenteDesde: string;
    recursosCreados: Array<{ ref: string; recursoId: string; nombre: string }>;
    activados: string[];
    noActivados: Array<{ recursoId: string; pendientes: UX02PendienteCancha[] }>;
    declaracionId: string;
    compromisosRegistrados: string[];
    retirados?: string[];
    separados?: Array<{ principal: string; conservar: "completa" | "partes"; salen: string[] }>;
  };
  estado: UX02EstadoCanchas;
};

export type UX02DeclaracionesLista = {
  establecimientoId: string;
  vigente: UX02Declaracion | null;
  historial: UX02Declaracion[];
};

export type UX02NuevaDeclaracionRequest = {
  tipo: UX02DeclaracionTipo;
  revisionEspacial: number;
  hasta?: string;
};
