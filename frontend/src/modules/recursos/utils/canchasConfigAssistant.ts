import { formatearFechaHora } from "../../../shared/format/fechaHora";
import type { CF01Asignacion } from "../types/espacio.https";
import type {
  UX02CanchaEstado,
  UX02ConfiguracionCanchasRequest,
  UX02EstadoCanchas,
  UX02PendienteCancha,
  UX02ResultadoConfiguracion,
  UX02SalidaProgramada,
  UX02SiguientePaso,
  UX02TipoCancha,
} from "../types/canchasUx02.https";
import type { M03Recurso } from "../types/recurso.https";

export type TipoDistribucionCancha = "independiente" | "completa" | "division" | "sin_asignar";

export interface CanchaResumen {
  recursoId: string;
  nombre: string;
  activo: boolean;
  tipoDistribucion: TipoDistribucionCancha;
  etiquetaDistribucion: string;
  estadoConfiguracion: string;
  estadoComercial: string;
  unidades: string[];
}

export interface BorradorCanchaDivisible {
  nombreCompleta: string;
  esDivisible: boolean;
  nombreDivisionA: string;
  nombreDivisionB: string;
}

export function clasificarCanchasEstablecimiento(
  recursos: M03Recurso[],
  asignaciones: CF01Asignacion[],
): CanchaResumen[] {
  const asignacionPorRecurso = new Map<string, string[]>();
  for (const a of asignaciones) {
    asignacionPorRecurso.set(a.recursoId, a.unidades);
  }

  const usosPorUnidad = new Map<string, number>();
  for (const a of asignaciones) {
    for (const u of a.unidades) {
      usosPorUnidad.set(u, (usosPorUnidad.get(u) ?? 0) + 1);
    }
  }

  return recursos.map((r) => {
    const unidades = asignacionPorRecurso.get(r.recursoId) ?? [];
    let tipoDistribucion: TipoDistribucionCancha = "sin_asignar";
    let etiquetaDistribucion = "Independiente (pendiente de asignar)";

    if (unidades.length > 1) {
      tipoDistribucion = "completa";
      etiquetaDistribucion = "Cancha completa (divisible)";
    } else if (unidades.length === 1) {
      const usos = usosPorUnidad.get(unidades[0]) ?? 1;
      if (usos > 1) {
        tipoDistribucion = "division";
        etiquetaDistribucion = "División";
      } else {
        tipoDistribucion = "independiente";
        etiquetaDistribucion = "Independiente";
      }
    }

    return {
      recursoId: r.recursoId,
      nombre: r.nombre,
      activo: r.activo,
      tipoDistribucion,
      etiquetaDistribucion,
      estadoConfiguracion: unidades.length > 0 ? "Configurada" : "Requiere asignación",
      estadoComercial: r.activo ? "Activa" : "Pendiente de activar",
      unidades,
    };
  });
}

export function generarVistaPreviaDivisible(borrador: BorradorCanchaDivisible): {
  unidades: string[];
  unitLabels: Record<string, string>;
  resourceNames: Record<string, string>;
  asignaciones: CF01Asignacion[];
} {
  const nombreCompleta = borrador.nombreCompleta.trim() || "Cancha Principal";
  if (!borrador.esDivisible) {
    return {
      unidades: ["u_principal"],
      unitLabels: { u_principal: nombreCompleta },
      resourceNames: { draft_completa: nombreCompleta },
      asignaciones: [{ recursoId: "draft_completa", unidades: ["u_principal"] }],
    };
  }

  const nombreA = borrador.nombreDivisionA.trim() || "Cancha A";
  const nombreB = borrador.nombreDivisionB.trim() || "Cancha B";

  return {
    unidades: ["u_div_a", "u_div_b"],
    unitLabels: {
      u_div_a: nombreA,
      u_div_b: nombreB,
    },
    resourceNames: {
      draft_completa: nombreCompleta,
      draft_div_a: nombreA,
      draft_div_b: nombreB,
    },
    asignaciones: [
      { recursoId: "draft_completa", unidades: ["u_div_a", "u_div_b"] },
      { recursoId: "draft_div_a", unidades: ["u_div_a"] },
      { recursoId: "draft_div_b", unidades: ["u_div_b"] },
    ],
  };
}

const PENDIENTE_LABELS: Record<UX02PendienteCancha, string> = {
  asignacion_espacial: "Sin espacio en la distribución",
  horario: "Falta configurar horario",
  politica_comercial: "Falta configurar tarifas",
  activacion: "Pendiente de activar",
  declaracion_propietario: "Falta declaración de compromisos",
  validacion_tecnica: "Habilitación de la plataforma en proceso",
  vigencia_programada: "Programada (entra en vigor en fecha indicada)",
};

export function describirPendienteCancha(pendiente: UX02PendienteCancha): string {
  return PENDIENTE_LABELS[pendiente];
}

export function etiquetaTipoCancha(tipo: UX02TipoCancha): string {
  if (tipo === "divisible") return "Cancha completa (divisible)";
  if (tipo === "division") return "División";
  return "Independiente";
}

export function describirPapelCancha(cancha: UX02CanchaEstado): string {
  return etiquetaTipoCancha(cancha.tipo);
}

/**
 * ADM01 §5 (Canchas programadas):
 * Evalúa conjuntamente revisión vigente, revisión programada, `papelVigente`, `salidasProgramadas`
 * y fecha efectiva de salida, sin usar `fueraDeDistribucion` aisladamente.
 * Antes de la vigencia de salida, representa la cancha según su papel efectivo (`papelVigente`).
 */
export interface EvaluacionEfectivaCancha {
  situacion:
    | "vigente"
    | "salida_programada"
    | "alta_programada"
    | "cambio_papel_programado"
    | "retirada_efectiva";
  enDistribucionEfectivaHoy: boolean;
  enUltimaConfiguracion: boolean;
  papelEfectivo: UX02TipoCancha | null;
  papelEfectivoLabel: string;
  papelProgramadoLabel: string | null;
  salidaProgramada: {
    desde: string;
    desdeLabel: string;
    motivo: "retiro" | "separacion";
  } | null;
  vigenciaTexto: string;
}

export function evaluarEstadoEfectivoCancha(
  cancha: UX02CanchaEstado,
  estado: Pick<
    UX02EstadoCanchas,
    "estadoRevision" | "vigenteDesde" | "revisionVigente" | "salidasProgramadas"
  >,
): EvaluacionEfectivaCancha {
  const salida: UX02SalidaProgramada | undefined = (estado.salidasProgramadas ?? []).find(
    (s) => s.recursoId === cancha.recursoId,
  );
  const tieneRevisionProgramada = estado.estadoRevision === "programada";
  const tieneRevisionVigente = estado.revisionVigente !== null;
  const enEfectivaHoy = cancha.papelVigente !== null;
  const excluidaDeUltima = Boolean(cancha.fueraDeDistribucion);

  // Caso 1: excluida de la última configuración, pero todavía en vigor hasta la fecha efectiva de salida.
  if (excluidaDeUltima && (enEfectivaHoy || salida !== undefined)) {
    const papelActual = cancha.papelVigente ?? "independiente";
    const fechaSalida = salida?.desde ?? estado.vigenteDesde ?? "";
    const desdeLabel = fechaSalida ? formatearFechaHora(fechaSalida) : "la fecha programada";
    const motivo = salida?.motivo ?? (papelActual === "independiente" ? "retiro" : "separacion");
    return {
      situacion: "salida_programada",
      enDistribucionEfectivaHoy: true,
      enUltimaConfiguracion: false,
      papelEfectivo: papelActual,
      papelEfectivoLabel: etiquetaTipoCancha(papelActual),
      papelProgramadoLabel: motivo === "retiro" ? "Retiro programado" : "Sale al separarse",
      salidaProgramada: {
        desde: fechaSalida,
        desdeLabel,
        motivo,
      },
      vigenciaTexto: `${
        motivo === "retiro" ? "Retiro programado" : "Separación programada"
      } · Vigente como ${etiquetaTipoCancha(papelActual).toLowerCase()} hasta el ${desdeLabel}`,
    };
  }

  // Caso 2: salida ya efectiva (no tiene papel vigente ni salida futura pendiente).
  if (excluidaDeUltima && !enEfectivaHoy) {
    return {
      situacion: "retirada_efectiva",
      enDistribucionEfectivaHoy: false,
      enUltimaConfiguracion: false,
      papelEfectivo: null,
      papelEfectivoLabel: "Fuera de la distribución actual",
      papelProgramadoLabel: null,
      salidaProgramada: null,
      vigenciaTexto: "Retirada de la distribución (conservada para el historial de reservas)",
    };
  }

  // Caso 3: cancha creada o añadida únicamente en una revisión programada futura.
  if (!enEfectivaHoy && (tieneRevisionProgramada || cancha.pendientes.includes("vigencia_programada"))) {
    const entradaLabel = estado.vigenteDesde ? formatearFechaHora(estado.vigenteDesde) : "la fecha programada";
    return {
      situacion: "alta_programada",
      enDistribucionEfectivaHoy: false,
      enUltimaConfiguracion: true,
      papelEfectivo: null,
      papelEfectivoLabel: `${etiquetaTipoCancha(cancha.tipo)} (programada)`,
      papelProgramadoLabel: etiquetaTipoCancha(cancha.tipo),
      salidaProgramada: null,
      vigenciaTexto: `Entra en vigor el ${entradaLabel}`,
    };
  }

  // Caso 4: cancha vigente cuyo papel cambiará cuando entre en vigor la revisión programada.
  if (
    enEfectivaHoy &&
    tieneRevisionVigente &&
    tieneRevisionProgramada &&
    cancha.papelVigente !== cancha.tipo
  ) {
    const cambioLabel = estado.vigenteDesde ? formatearFechaHora(estado.vigenteDesde) : "la fecha programada";
    return {
      situacion: "cambio_papel_programado",
      enDistribucionEfectivaHoy: true,
      enUltimaConfiguracion: true,
      papelEfectivo: cancha.papelVigente,
      papelEfectivoLabel: etiquetaTipoCancha(cancha.papelVigente!),
      papelProgramadoLabel: etiquetaTipoCancha(cancha.tipo),
      salidaProgramada: null,
      vigenciaTexto: `Vigente hoy · Pasará a ${etiquetaTipoCancha(cancha.tipo).toLowerCase()} el ${cambioLabel}`,
    };
  }

  // Caso 5: cancha vigente ordinaria.
  const papelHoy = cancha.papelVigente ?? cancha.tipo;
  return {
    situacion: "vigente",
    enDistribucionEfectivaHoy: enEfectivaHoy,
    enUltimaConfiguracion: true,
    papelEfectivo: papelHoy,
    papelEfectivoLabel: etiquetaTipoCancha(papelHoy),
    papelProgramadoLabel: null,
    salidaProgramada: null,
    vigenciaTexto: "Vigente",
  };
}

export function describirEstadoRevision(
  estado: Pick<UX02EstadoCanchas, "estadoRevision" | "revisionEspacial" | "vigenteDesde" | "revisionVigente">,
): {
  esProgramada: boolean;
  textoActual: string;
  textoProgramada: string | null;
} {
  if (estado.estadoRevision === "programada") {
    const textoActual = estado.revisionVigente
      ? `Configuración actual, vigente desde ${formatearFechaHora(estado.revisionVigente.vigenteDesde)}`
      : "Sin configuración en vigor todavía";
    const textoProgramada = estado.vigenteDesde
      ? `Cambio programado · Entra en vigor el ${formatearFechaHora(estado.vigenteDesde)}`
      : "Cambio programado";
    return { esProgramada: true, textoActual, textoProgramada };
  }

  if (estado.estadoRevision === "vigente" && estado.revisionEspacial !== null) {
    return {
      esProgramada: false,
      textoActual: estado.vigenteDesde
        ? `Configuración actual, vigente desde ${formatearFechaHora(estado.vigenteDesde)}`
        : "Configuración actual",
      textoProgramada: null,
    };
  }

  return {
    esProgramada: false,
    textoActual: "Aún no hay una configuración registrada.",
    textoProgramada: null,
  };
}

export function describirSiguientePaso(
  paso: UX02SiguientePaso,
  establecimientoId: string,
): {
  titulo: string;
  descripcion: string;
  accionLabel: string | null;
  ruta?: string;
} {
  const est = encodeURIComponent(establecimientoId);
  switch (paso) {
    case "registrar_horario":
      return {
        titulo: "Paso siguiente: registrar horario de atención",
        descripcion: "Define los días y horas de atención del establecimiento antes de publicar tus canchas.",
        accionLabel: "Configurar horarios",
        ruta: `/cuenta/establecimientos/${est}/disponibilidad`,
      };
    case "registrar_politica_comercial":
      return {
        titulo: "Paso siguiente: registrar tarifas y modalidad de pago",
        descripcion: "Configura los precios por franja y si aceptas adelanto o pago total.",
        accionLabel: "Configurar tarifas",
        ruta: `/cuenta/establecimientos/${est}`,
      };
    case "configurar_canchas":
      return {
        titulo: "Paso siguiente: configurar tus canchas",
        descripcion: "Añade al menos una cancha independiente o configura una cancha divisible.",
        accionLabel: null,
      };
    case "declarar_compromisos":
      return {
        titulo: "Paso siguiente: confirmar tu declaración de compromisos externos",
        descripcion: "Indica si tus horarios ocupados y reservas externas están al día para habilitar las reservas.",
        accionLabel: null,
      };
    case "activar_canchas":
      return {
        titulo: "Paso siguiente: activar las canchas configuradas",
        descripcion: "Activa las canchas pendientes para que puedan recibir reservas.",
        accionLabel: "Activar canchas pendientes",
      };
    case "validacion_tecnica_pendiente":
      return {
        titulo: "Habilitación del establecimiento en proceso",
        descripcion: "No podemos habilitar las reservas públicas de este establecimiento en este momento. Inténtalo más tarde.",
        accionLabel: null,
      };
    case "listo":
    default:
      return {
        titulo: "Configuración lista",
        descripcion: "Tu establecimiento cumple los requisitos para recibir reservas.",
        accionLabel: null,
      };
  }
}

export function construirPayloadCanchaIndependiente(params: {
  revisionEsperada: number | null;
  nombre: string;
  activarAhora: boolean;
  vigenciaDesde?: string;
}): UX02ConfiguracionCanchasRequest {
  const ref = "cancha_nueva";
  return {
    revisionEsperada: params.revisionEsperada,
    ...(params.vigenciaDesde ? { vigenciaDesde: params.vigenciaDesde } : {}),
    altas: [{ ref, nombre: params.nombre.trim() }],
    ...(params.activarAhora ? { activar: [ref] } : {}),
    declaracion: {
      tipo: "sin_compromisos_pendientes",
      compromisos: [],
    },
  };
}

/** C1: canchas existentes sin espacio en la distribución (p. ej. creadas fuera de «Configuración de canchas»). */
export function canchasSinEspacio(
  estado: Pick<UX02EstadoCanchas, "canchas"> | null | undefined,
): { recursoId: string; nombre: string }[] {
  return (estado?.canchas ?? [])
    .filter((c) => !c.fueraDeDistribucion && c.pendientes.includes("asignacion_espacial"))
    .map(({ recursoId, nombre }) => ({ recursoId, nombre }));
}

export function construirPayloadIncorporarCanchas(revisionEsperada: number | null): UX02ConfiguracionCanchasRequest {
  return {
    revisionEsperada,
    altas: [],
    divisiones: [],
    activar: [],
    declaracion: { tipo: "sin_compromisos_pendientes", compromisos: [] },
  };
}

export function construirPayloadCanchaDivisible(params: {
  revisionEsperada: number | null;
  principalExistenteId?: string | null;
  divisionAExistenteId?: string | null;
  divisionBExistenteId?: string | null;
  nombreCompleta: string;
  nombreDivisionA: string;
  nombreDivisionB: string;
  activarAhora: boolean;
  vigenciaDesde?: string;
}): UX02ConfiguracionCanchasRequest {
  const altas: Array<{ ref: string; nombre: string }> = [];
  const activar: string[] = [];
  const principalRef = params.principalExistenteId || "principal";
  const divARef = params.divisionAExistenteId || "div_a";
  const divBRef = params.divisionBExistenteId || "div_b";

  if (!params.principalExistenteId) {
    altas.push({ ref: principalRef, nombre: params.nombreCompleta.trim() || "Cancha Principal" });
  }
  if (!params.divisionAExistenteId) {
    altas.push({ ref: divARef, nombre: params.nombreDivisionA.trim() || "Cancha A" });
  }
  if (!params.divisionBExistenteId) {
    altas.push({ ref: divBRef, nombre: params.nombreDivisionB.trim() || "Cancha B" });
  }

  if (params.activarAhora) {
    activar.push(principalRef, divARef, divBRef);
  }

  return {
    revisionEsperada: params.revisionEsperada,
    ...(params.vigenciaDesde ? { vigenciaDesde: params.vigenciaDesde } : {}),
    altas,
    divisiones: [{ principal: principalRef, partes: [divARef, divBRef] }],
    ...(activar.length > 0 ? { activar } : {}),
    declaracion: {
      tipo: "sin_compromisos_pendientes",
      compromisos: [],
    },
  };
}

/** D-08 (ADM01): separar una cancha divisible conservando la cancha completa o sus partes independientes. */
export function construirPayloadSepararCancha(params: {
  revisionEsperada: number | null;
  principalId: string;
  conservar: "completa" | "partes";
  vigenciaDesde?: string;
}): UX02ConfiguracionCanchasRequest {
  return {
    revisionEsperada: params.revisionEsperada,
    ...(params.vigenciaDesde ? { vigenciaDesde: params.vigenciaDesde } : {}),
    altas: [],
    divisiones: [],
    activar: [],
    separaciones: [{ principal: params.principalId, conservar: params.conservar }],
    declaracion: {
      tipo: "sin_compromisos_pendientes",
      compromisos: [],
    },
  };
}

/** D-08 (ADM01): retirar una cancha independiente de la distribución conservando su historial. */
export function construirPayloadRetirarCancha(params: {
  revisionEsperada: number | null;
  recursoId: string;
  vigenciaDesde?: string;
}): UX02ConfiguracionCanchasRequest {
  return {
    revisionEsperada: params.revisionEsperada,
    ...(params.vigenciaDesde ? { vigenciaDesde: params.vigenciaDesde } : {}),
    altas: [],
    divisiones: [],
    activar: [],
    retiros: [params.recursoId],
    declaracion: {
      tipo: "sin_compromisos_pendientes",
      compromisos: [],
    },
  };
}

export type ResumenActivacionCanchas = {
  /** Canchas que el backend activó en esta operación. */
  activadas: string[];
  /** Canchas registradas cuya activación quedó pendiente, con lo que falta en lenguaje natural. */
  inactivas: Array<{ recursoId: string; nombre: string; faltantes: string[] }>;
  /** Texto breve para el propietario; vacío si no se solicitó activar ninguna cancha. */
  mensaje: string;
  /** Configuración a completar primero (horario antes que tarifas), si alguna cancha quedó inactiva. */
  pasoPendiente: "registrar_horario" | "registrar_politica_comercial" | null;
};

/**
 * ADM01-E §6: distingue cancha registrada, activación solicitada y activación efectiva a partir de la respuesta de la
 * operación compuesta (`activados` / `noActivados[].pendientes`). Nunca presenta como activa una cancha que el backend
 * dejó inactiva.
 */
export function resumirActivacionCanchas(
  resultado: UX02ResultadoConfiguracion["resultado"],
  canchas: readonly Pick<UX02CanchaEstado, "recursoId" | "nombre">[],
): ResumenActivacionCanchas {
  const nombres = new Map<string, string>();
  for (const c of canchas) nombres.set(c.recursoId, c.nombre);
  for (const c of resultado.recursosCreados) nombres.set(c.recursoId, c.nombre);
  const nombre = (id: string) => nombres.get(id) ?? "La cancha";
  const activadas = resultado.activados.map(nombre);
  const inactivas = resultado.noActivados.map(({ recursoId, pendientes }) => ({
    recursoId,
    nombre: nombre(recursoId),
    faltantes: pendientes.map((p) => describirPendienteCancha(p).replace(/^Falta /, "").toLowerCase()),
  }));
  const partes: string[] = [];
  if (activadas.length) {
    partes.push(`${activadas.map((n) => `«${n}»`).join(", ")} ${activadas.length === 1 ? "quedó activa" : "quedaron activas"}.`);
  }
  for (const c of inactivas) {
    partes.push(`«${c.nombre}» quedó registrada pero inactiva: falta ${c.faltantes.join(" y ")}. Se activará cuando completes esa configuración y la actives.`);
  }
  const pendientes = new Set(resultado.noActivados.flatMap((n) => n.pendientes));
  const pasoPendiente = pendientes.has("horario")
    ? "registrar_horario"
    : pendientes.has("politica_comercial")
      ? "registrar_politica_comercial"
      : null;
  return { activadas, inactivas, mensaje: partes.join(" "), pasoPendiente };
}
