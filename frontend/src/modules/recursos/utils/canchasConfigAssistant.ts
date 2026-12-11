import { formatearFechaHora } from "../../../shared/format/fechaHora";
import type { CF01Asignacion } from "../types/espacio.https";
import type {
  UX02CanchaEstado,
  UX02ConfiguracionCanchasRequest,
  UX02EstadoCanchas,
  UX02PendienteCancha,
  UX02SiguientePaso,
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
  validacion_tecnica: "Validación técnica pendiente (operador)",
  vigencia_programada: "Programada (entra en vigor en fecha indicada)",
};

export function describirPendienteCancha(pendiente: UX02PendienteCancha): string {
  return PENDIENTE_LABELS[pendiente];
}

export function describirPapelCancha(cancha: UX02CanchaEstado): string {
  if (cancha.tipo === "divisible") return "Cancha completa (divisible)";
  if (cancha.tipo === "division") return "División";
  return "Independiente";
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
        titulo: "Validación técnica del entorno pendiente (operador)",
        descripcion: "El operador debe completar la validación técnica inicial antes de publicar este establecimiento.",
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
export function canchasSinEspacio(estado: Pick<UX02EstadoCanchas, "canchas"> | null | undefined): { recursoId: string; nombre: string }[] {
  return (estado?.canchas ?? [])
    .filter((c) => c.pendientes.includes("asignacion_espacial"))
    .map(({ recursoId, nombre }) => ({ recursoId, nombre }));
}

/**
 * C1: incorpora a la distribución, como independientes, las canchas existentes sin espacio. La operación compuesta
 * asigna un espacio propio a cada cancha existente que no lo tiene y registra la declaración del titular en la misma
 * revisión; no crea canchas, no cambia divisiones y no activa nada.
 */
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
  nombreCompleta: string;
  nombreDivisionA: string;
  nombreDivisionB: string;
  activarAhora: boolean;
  vigenciaDesde?: string;
}): UX02ConfiguracionCanchasRequest {
  const altas: Array<{ ref: string; nombre: string }> = [];
  const activar: string[] = [];
  const principalRef = params.principalExistenteId || "principal";

  if (!params.principalExistenteId) {
    altas.push({ ref: principalRef, nombre: params.nombreCompleta.trim() || "Cancha Principal" });
  }
  altas.push({ ref: "div_a", nombre: params.nombreDivisionA.trim() || "Cancha A" });
  altas.push({ ref: "div_b", nombre: params.nombreDivisionB.trim() || "Cancha B" });

  if (params.activarAhora) {
    activar.push(principalRef, "div_a", "div_b");
  }

  return {
    revisionEsperada: params.revisionEsperada,
    ...(params.vigenciaDesde ? { vigenciaDesde: params.vigenciaDesde } : {}),
    altas,
    divisiones: [{ principal: principalRef, partes: ["div_a", "div_b"] }],
    ...(activar.length > 0 ? { activar } : {}),
    declaracion: {
      tipo: "sin_compromisos_pendientes",
      compromisos: [],
    },
  };
}
