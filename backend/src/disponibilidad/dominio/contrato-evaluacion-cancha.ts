import type {
  FechaCivil,
  EntradaPeriodo,
  PeriodoValidado,
  CausaPeriodo,
} from "./periodo-temporal.js";

export type NoVacia<T> = readonly [T, ...T[]];

export type ReferenciaBloque = Readonly<{
  bloqueId: string;
  revisionSeleccionada: string;
}>;

export type EntradaEvaluacionCancha = Readonly<{
  recursoId: string;
  fecha: FechaCivil;
  bloque: ReferenciaBloque;
  periodoSeleccionado: EntradaPeriodo;
}>;

export type Ambito<P> = Readonly<{
  recursoId: string;
  uso: "cancha";
  fecha: FechaCivil;
  periodo: P;
}>;

export type Respaldo = Readonly<{
  evidenciaId: string;
  fuenteId: string;
  revision: string;
  hechoId: string;
  criterioRef: string;
  acreditacionRef: string;
  vigenciaRef: string;
}>;

export type ProcedenciaSintetica = Readonly<{
  naturaleza: "sintetica" | "operativa";
  conjuntoId: string;
  visionId: string;
  fuenteId: string;
  revision: string;
}>;

export type ClaseHecho =
  | "identidad"
  | "configuracion"
  | "espacio"
  | "efecto"
  | "limite-faltante"
  | "inventario";

export type ClaseEfecto =
  | "compromiso-confirmado"
  | "compromiso-externo"
  | "restriccion-operativa"
  | "efecto-de-recurso-relacionado"
  | "tiempo-operativo";

export type ClaseConsulta = "bloques" | "relaciones" | ClaseEfecto;

export type Afirmacion =
  | Readonly<{
      clase: "criterio";
      regla:
        | "igualdad-con-testigo"
        | "proyeccion-exhaustiva"
        | "huellas-disjuntas"
        | "cruce-mismo-uso";
    }>
  | Readonly<{
      clase: "acreditacion";
      hechoId: string;
      concesionId: string;
    }>
  | Readonly<{
      clase: "vigencia";
      hechoId: string;
    }>
  | Readonly<{
      clase: "cobertura";
      inventarioId: string;
      consulta: ClaseConsulta;
      elementosIds: readonly string[];
      respaldoInventario?: Respaldo;
    }>
  | Readonly<{
      clase: "espacio";
      hechoId: string;
    }>
  | Readonly<{
      clase: "alcance";
      hechosEspaciales: readonly [string, string];
    }>
  | Readonly<{
      clase: "incompatibilidad";
      hechoId: string;
      efectoId: string;
    }>
  | Readonly<{
      clase: "coherencia" | "mecanismo";
      corteId: string;
    }>;

export type ReferenciaResuelta<P> = Readonly<{
  ref: string;
  ambito: Ambito<P>;
  procedencia: ProcedenciaSintetica;
  nota?: string;
}> &
  Afirmacion;

export type Evidencia<T> =
  | Readonly<{
      estado: "conocida";
      respaldo: Respaldo;
      contenido: T;
    }>
  | Readonly<{
      estado: "desconocida";
      causa:
        | "ausente"
        | "no-inicializada"
        | "sin-acreditacion"
        | "vigencia-no-acreditada";
    }>
  | Readonly<{
      estado: "contradictoria";
      referencias: NoVacia<string>;
    }>;

export type Objetivo =
  | Readonly<{ tipo: "seleccion" }>
  | Readonly<{ tipo: "hecho" | "referencia" | "fuente"; id: string }>;

export type LimiteFaltante<P> = Readonly<{
  faltanteId: string;
  clase: "configuracion" | "espacial" | ClaseEfecto;
  afectados: NoVacia<Ambito<P>>;
  objetivosAfectados: readonly Objetivo[];
}>;

export type Faltante<P> = Readonly<{
  faltanteId: string;
  clase: LimiteFaltante<P>["clase"];
  delimitacion:
    | Readonly<{ estado: "desconocida" }>
    | Readonly<{
        estado: "acotada";
        limite: LimiteFaltante<P>;
        respaldo: Respaldo;
      }>;
}>;

export type ConfiguracionCancha<P> = Readonly<{
  recursoId: string;
  fecha: FechaCivil;
  revisionConfiguracion: string;
  cobertura:
    | Readonly<{ estado: "completa"; fundamentoRef: string }>
    | Readonly<{ estado: "parcial"; faltantes: NoVacia<Faltante<P>> }>;
  bloques: readonly Readonly<{ bloqueId: string; periodo: P }>[];
}>;

export type EvidenciaEspacial<P> = Readonly<{
  ambito: Ambito<P>;
  espacioEvaluadoRef: string;
  coberturaRelaciones:
    | Readonly<{ estado: "completa"; delimitacionRef: string }>
    | Readonly<{
        estado: "parcial";
        relacionesPendientes: NoVacia<Faltante<P>>;
      }>;
  relaciones: readonly Readonly<{
    otroRecursoId: string;
    alcanceRef: string;
    respaldo: Respaldo;
    relacion: "independencia-acreditada" | "interferencia-acreditada";
  }>[];
}>;

export type CoberturaClase<P> =
  | Readonly<{
      estado: "completa" | "no-aplicable";
      respaldo: Respaldo;
    }>
  | Readonly<{
      estado: "parcial";
      faltantes: NoVacia<Faltante<P>>;
    }>
  | Readonly<{
      estado: "desconocida" | "no-inicializada";
    }>;

export type EvidenciaOcupaciones<P> = Readonly<{
  ambito: Ambito<P>;
  cobertura: Readonly<Record<ClaseEfecto, CoberturaClase<P>>>;
  efectos: readonly Evidencia<
    Readonly<{
      efectoId: string;
      clase: ClaseEfecto;
      recursoAfectadoId: string;
      periodo: P;
      fundamentoIncompatibilidadRef: string;
    }>
  >[];
}>;

export type CoherenciaEvidencia =
  | Readonly<{
      estado: "acreditada";
      visionId: string;
      mecanismoRef: string;
      revisiones: NoVacia<Readonly<{ fuenteId: string; revision: string }>>;
      respaldoRef: string;
    }>
  | Readonly<{
      estado: "no-acreditada";
      causa:
        | "cambio-detectado"
        | "revisiones-incompatibles"
        | "cobertura-de-revisiones-insuficiente";
    }>;

export type DatosHecho<P> =
  | Readonly<{
      clase: "identidad";
      recursoId: string;
      establecimientoId: string;
      modalidad: "cancha" | "karaoke" | "salon" | "recreo";
    }>
  | Readonly<{
      clase: "configuracion";
      revisionConfiguracion: string;
      bloques: readonly Readonly<{ bloqueId: string; periodo: P }>[];
    }>
  | Readonly<{
      clase: "espacio";
      unidadesUso: NoVacia<string>;
    }>
  | Readonly<{
      clase: "efecto";
      efectoId: string;
      claseEfecto: ClaseEfecto;
      recursoAfectadoId: string;
      periodo: P;
    }>
  | Readonly<{
      clase: "limite-faltante";
      limite: LimiteFaltante<P>;
    }>
  | Readonly<{
      clase: "inventario";
      consulta: ClaseConsulta;
      estado: "enumerado" | "no-aplicable";
      miembros: readonly string[];
      universoRef: string;
    }>;

export type HechoSintetico<P> = Readonly<{
  hechoId: string;
  procedencia: ProcedenciaSintetica;
  ambito: Ambito<P>;
  emisorId: string;
  vigencia: Readonly<{ estado: "vigente" | "retirado"; periodo: P }>;
  datos: DatosHecho<P>;
}>;

export type ConcesionSintetica<P> = Readonly<{
  concesionId: string;
  emisorId: string;
  fuenteId: string;
  revision: string;
  clases: NoVacia<ClaseHecho>;
  ambito: Ambito<P>;
  estado: "habilitada" | "retirada";
}>;

export type UniversoSintetico<P> = Readonly<{
  universoId: string;
  procedencia: ProcedenciaSintetica;
  ambito: Ambito<P>;
  consulta: ClaseConsulta;
  aplicabilidad: "aplica" | "no-aplica";
  miembros: readonly string[];
}>;

export type BaseSintetica<P> = Readonly<{
  conjuntoId: string;
  corte: Readonly<{
    corteId: string;
    visionId: string;
    versiones: NoVacia<Readonly<{ fuenteId: string; revision: string }>>;
  }>;
  concesiones: readonly ConcesionSintetica<P>[];
  universos: readonly UniversoSintetico<P>[];
  hechos: readonly HechoSintetico<P>[];
}>;

export type PaqueteEvidencias<P> = Readonly<{
  naturaleza: "sintetica" | "operativa";
  baseSintetica: BaseSintetica<P>;
  referencias: readonly ReferenciaResuelta<P>[];
  recurso: Evidencia<
    Readonly<{
      recursoId: string;
      establecimientoId: string;
      modalidad: "cancha" | "karaoke" | "salon" | "recreo";
    }>
  >;
  configuracion: Evidencia<ConfiguracionCancha<P>>;
  espacial: Evidencia<EvidenciaEspacial<P>>;
  ocupaciones: Evidencia<EvidenciaOcupaciones<P>>;
  coherencia: CoherenciaEvidencia;
}>;

export type PeriodoPreparado =
  | Readonly<{ estado: "valido"; periodo: PeriodoValidado }>
  | Readonly<{ estado: "no-acreditado"; causas: readonly CausaPeriodo[] }>;

export type MotivoIndeterminado =
  | "recurso-sin-acreditar"
  | "configuracion-desconocida"
  | "seleccion-desactualizada"
  | "evidencia-espacial-insuficiente"
  | "dependencia-fuera-del-alcance"
  | "cobertura-de-ocupaciones-insuficiente"
  | "evidencia-contradictoria"
  | "vision-no-coherente";

export type CausaEntradaInvalida =
  | CausaPeriodo
  | "estructura"
  | "identificador"
  | "fecha-distinta-del-inicio"
  | "seleccion-no-corresponde-al-bloque";

export type ResultadoPuroCancha =
  | Readonly<{
      tipo: "entrada-invalida";
      causas: NoVacia<CausaEntradaInvalida>;
    }>
  | Readonly<{
      tipo: "fuera-de-alcance";
      motivo: "modalidad-no-incluida";
    }>
  | Readonly<{
      tipo: "no-determinable";
      motivos: NoVacia<MotivoIndeterminado>;
    }>
  | Readonly<{
      tipo: "impedido";
      motivo: "bloque-no-configurado" | "uso-incompatible";
    }>
  | Readonly<{
      tipo: "compatible-segun-evidencia";
      recursoId: string;
      bloqueId: string;
    }>;
