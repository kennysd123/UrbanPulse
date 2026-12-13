import { ApiError, callRaw } from "../../../shared/api/httpClient";
import { formatearHora } from "../../../shared/format/fechaHora";
import { extraerDetalleConflictos } from "../../recursos";
import { M04ScheduleConflictError, isUncertainM04Error } from "../api/disponibilidad.https.api";
import { ISO_DAY_LABELS, type M04Dia, type M04DiaSemana } from "../types/disponibilidad.https";

export interface Ux03EdicionLimite {
  recursoId: string;
  revisionEsperada: string | null;
  revisionGeneralEsperada: string;
  vigenteDesde: string;
  dias: M04Dia[] | null;
}

export interface Ux03LimiteHorario {
  establecimientoId: string;
  recursoId: string;
  revisionGeneral: string;
  revisionHorario: string | null;
  vigenteDesde: string | null;
  dias: M04Dia[] | null;
  revisionVigente: string | null;
  diasVigentes: M04Dia[] | null;
  estadoVigenciaUltima: "sin_programacion" | "pendiente" | "vigente";
}

export interface Ux03LimiteHorarioGuardado extends Ux03LimiteHorario {
  cambioAplicado: boolean;
}

const TIMEOUT_MS = 12_000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function individualSchedulePath(establecimientoId: string, recursoId: string): string {
  const qs = new URLSearchParams({ recursoId });
  return `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}/horarios-atencion?${qs.toString()}`;
}

/**
 * Compatible 1 a 1 con `leerLimite(id, recursoId)` de `frontend/src/shared/ux03.ts` (R1.1).
 * `GET /api/v1/propietario/establecimientos/{id}/horarios-atencion?recursoId={recursoId}`.
 */
export async function leerLimite(
  establecimientoId: string,
  recursoId: string,
  signal?: AbortSignal,
): Promise<Ux03LimiteHorario> {
  const response = await callRaw(individualSchedulePath(establecimientoId, recursoId), {
    method: "GET",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
  });
  if (response.status !== 200) {
    const errBody = await response.json().catch(() => null);
    const code =
      errBody && typeof errBody === "object" && "error" in errBody && typeof errBody.error === "string"
        ? errBody.error
        : undefined;
    throw new ApiError(response.status, [], code);
  }
  return (await response.json()) as Ux03LimiteHorario;
}

/**
 * Compatible 1 a 1 con `guardarLimite(id, entrada)` de `frontend/src/shared/ux03.ts` (R1.1).
 * `PUT /api/v1/propietario/establecimientos/{id}/horarios-atencion?recursoId={entrada.recursoId}`.
 * Verifica igualdad de `recursoId` entre query y cuerpo y nunca envía este cuerpo como horario general.
 */
export async function guardarLimite(
  establecimientoId: string,
  entrada: Ux03EdicionLimite,
  signal?: AbortSignal,
): Promise<{ status: number; data: Ux03LimiteHorarioGuardado }> {
  const recursoId = entrada.recursoId.trim();
  if (!recursoId) {
    throw new ApiError(400, ["recursoId"], "recurso_invalido");
  }
  const body: Ux03EdicionLimite = {
    recursoId,
    revisionEsperada: entrada.revisionEsperada,
    revisionGeneralEsperada: entrada.revisionGeneralEsperada,
    vigenteDesde: entrada.vigenteDesde,
    dias: entrada.dias,
  };
  const response = await callRaw(individualSchedulePath(establecimientoId, recursoId), {
    method: "PUT",
    credentials: "include",
    redirect: "error",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
    signal: withTimeout(signal),
  });
  if (response.status !== 200 && response.status !== 201) {
    const errBody = await response.json().catch(() => null);
    const code =
      errBody && typeof errBody === "object" && "error" in errBody && typeof errBody.error === "string"
        ? errBody.error
        : undefined;
    const mensaje =
      errBody && typeof errBody === "object" && "mensaje" in errBody && typeof errBody.mensaje === "string"
        ? errBody.mensaje
        : undefined;
    if (response.status === 409 && code === "horario_incompatible") {
      throw new M04ScheduleConflictError(
        response.status,
        code,
        mensaje,
        extraerDetalleConflictos(errBody),
      );
    }
    throw new ApiError(response.status, [], code);
  }
  const data = (await response.json()) as Ux03LimiteHorarioGuardado;
  return { status: response.status, data };
}

export type ModoHorarioCanchaIndividual = "heredar" | "personalizar" | "cerrada";

/**
 * Distingue herencia (`dias === null`), cancha cerrada explícita (`7` días con `intervalos: []`, que NO equivale a herencia)
 * y horario personalizado con intervalos propios.
 */
export function clasificarModoLimiteCancha(dias: M04Dia[] | null | undefined): ModoHorarioCanchaIndividual {
  if (dias === null || dias === undefined) return "heredar";
  const tieneAlgunIntervalo = dias.some((d) => d.intervalos.length > 0);
  return tieneAlgunIntervalo ? "personalizar" : "cerrada";
}

function weekHourBitset(dias: readonly M04Dia[]): boolean[] {
  // 168 horas de la semana [0..167] (lunes 00:00 = 0 .. domingo 23:00 = 167)
  const active = new Array<boolean>(168).fill(false);
  for (const d of dias) {
    const base = (d.diaSemana - 1) * 24;
    for (const it of d.intervalos) {
      const hIni = Number.parseInt(it.horaApertura.slice(0, 2), 10);
      const hFin = Number.parseInt(it.horaCierre.slice(0, 2), 10);
      if (!Number.isFinite(hIni) || !Number.isFinite(hFin)) continue;
      const start = base + hIni;
      const end = base + (it.diaSiguiente ? 24 + hFin : hFin);
      for (let h = start; h < end; h++) {
        active[((h % 168) + 168) % 168] = true;
      }
    }
  }
  return active;
}

function formatDayBitsetRanges(bits24: readonly boolean[]): string {
  const ranges: string[] = [];
  let i = 0;
  while (i < 24) {
    if (!bits24[i]) {
      i++;
      continue;
    }
    const start = i;
    while (i < 24 && bits24[i]) i++;
    const end = i;
    const iniStr = `${String(start).padStart(2, "0")}:00`;
    const finStr = end === 24 ? "00:00" : `${String(end).padStart(2, "0")}:00`;
    ranges.push(
      end === 24
        ? `${formatearHora(iniStr)} – ${formatearHora(finStr)} (medianoche)`
        : `${formatearHora(iniStr)} – ${formatearHora(finStr)}`,
    );
  }
  return ranges.length > 0 ? ranges.join(", ") : "Sin atención efectiva";
}

export interface ComparacionInterseccionDia {
  diaSemana: M04DiaSemana;
  nombreDia: string;
  tieneHorasFueraDeGeneral: boolean;
  resumenGeneral: string;
  resumenSolicitado: string;
  resumenInterseccionEfectiva: string;
}

/**
 * Mandato §14 y R1.1: si el propietario introduce en una cancha horas fuera del horario general,
 * NO recorta silenciosamente las horas solicitadas. Calcula qué días exceden el horario general
 * y muestra tanto el horario general como el intervalo efectivo resultante por intersección.
 */
export function calcularInterseccionHorarioRecurso(
  semanaGeneral: readonly M04Dia[],
  semanaRecurso: readonly M04Dia[] | null,
): {
  hayExcesoFueraDeGeneral: boolean;
  diasConExceso: ComparacionInterseccionDia[];
  porDia: ComparacionInterseccionDia[];
} {
  if (!semanaRecurso) {
    return { hayExcesoFueraDeGeneral: false, diasConExceso: [], porDia: [] };
  }
  const bitsGen = weekHourBitset(semanaGeneral);
  const bitsRec = weekHourBitset(semanaRecurso);
  const bitsEff = bitsGen.map((g, idx) => g && bitsRec[idx]);

  const porDia: ComparacionInterseccionDia[] = ISO_DAY_LABELS.map(({ dia, nombre }) => {
    const offset = (dia - 1) * 24;
    const sliceGen = bitsGen.slice(offset, offset + 24);
    const sliceRec = bitsRec.slice(offset, offset + 24);
    const sliceEff = bitsEff.slice(offset, offset + 24);
    const tieneHorasFueraDeGeneral = sliceRec.some((r, h) => r && !sliceGen[h]);
    return {
      diaSemana: dia,
      nombreDia: nombre,
      tieneHorasFueraDeGeneral,
      resumenGeneral: formatDayBitsetRanges(sliceGen),
      resumenSolicitado: formatDayBitsetRanges(sliceRec),
      resumenInterseccionEfectiva: formatDayBitsetRanges(sliceEff),
    };
  });

  const diasConExceso = porDia.filter((d) => d.tieneHorasFueraDeGeneral);
  return {
    hayExcesoFueraDeGeneral: diasConExceso.length > 0,
    diasConExceso,
    porDia,
  };
}

/* ============================================================================
 * Cola secuencial para aplicación compartida de horarios y tarifas (D-UX03-05)
 * Resultado local `{ recursoId, seccion, estado }` con estados exactos del contrato:
 * `guardado | omitido | conflicto | fallido | incierto`.
 * ============================================================================ */

export type SeccionAplicacionCompartida = "horario" | "tarifa";
export type EstadoResultadoCompartido = "guardado" | "omitido" | "conflicto" | "fallido" | "incierto";

export interface ResultadoOperacionCompartida {
  recursoId: string;
  recursoNombre: string;
  seccion: SeccionAplicacionCompartida;
  estado: EstadoResultadoCompartido;
  detalle: string;
}

export interface TareaAplicacionCompartida {
  recursoId: string;
  recursoNombre: string;
  seccion: SeccionAplicacionCompartida;
  teniaPersonalizacion: boolean;
  yaCoincideConObjetivo?: boolean;
  ejecutarPut: () => Promise<void>;
}

/**
 * Ejecuta secuencialmente las escrituras individuales seleccionadas sin prometer atomicidad global.
 * - Si una cancha ya coincide con el objetivo o no fue autorizada su sustitución, se registra `omitido`.
 * - Si una escritura guarda horario y falla tarifa en la misma cancha, conserva el horario exitoso.
 * - Corta inmediatamente la cola si cambia la identidad o la sesión (`isSessionActive() === false`).
 */
export async function ejecutarColaCompartidaCanchas(params: {
  tareas: readonly TareaAplicacionCompartida[];
  autorizarSustitucionPersonalizadas: boolean;
  isSessionActive: () => boolean;
  onProgress?: (parciales: ResultadoOperacionCompartida[]) => void;
}): Promise<{
  resultados: ResultadoOperacionCompartida[];
  interrumpidoPorSesion: boolean;
}> {
  const resultados: ResultadoOperacionCompartida[] = [];
  let interrumpidoPorSesion = false;

  for (const tarea of params.tareas) {
    if (!params.isSessionActive()) {
      interrumpidoPorSesion = true;
      break;
    }

    if (tarea.yaCoincideConObjetivo) {
      resultados.push({
        recursoId: tarea.recursoId,
        recursoNombre: tarea.recursoNombre,
        seccion: tarea.seccion,
        estado: "omitido",
        detalle: "Ya tenía aplicada esta misma configuración.",
      });
      params.onProgress?.([...resultados]);
      continue;
    }

    if (tarea.teniaPersonalizacion && !params.autorizarSustitucionPersonalizadas) {
      resultados.push({
        recursoId: tarea.recursoId,
        recursoNombre: tarea.recursoNombre,
        seccion: tarea.seccion,
        estado: "omitido",
        detalle: "Conservó su configuración personalizada.",
      });
      params.onProgress?.([...resultados]);
      continue;
    }

    try {
      await tarea.ejecutarPut();
      resultados.push({
        recursoId: tarea.recursoId,
        recursoNombre: tarea.recursoNombre,
        seccion: tarea.seccion,
        estado: "guardado",
        detalle:
          tarea.seccion === "horario"
            ? "Horario aplicado correctamente."
            : "Tarifas aplicadas correctamente.",
      });
    } catch (err) {
      if (!params.isSessionActive()) {
        interrumpidoPorSesion = true;
        break;
      }
      if (isUncertainM04Error(err)) {
        resultados.push({
          recursoId: tarea.recursoId,
          recursoNombre: tarea.recursoNombre,
          seccion: tarea.seccion,
          estado: "incierto",
          detalle:
            "Respuesta interrumpida. Reconcilia el estado actual en el servidor antes de reintentar.",
        });
      } else if (err instanceof ApiError && err.status === 409) {
        const msg =
          err instanceof M04ScheduleConflictError && err.mensaje
            ? err.mensaje
            : err.code === "horario_incompatible"
              ? "Existen reservas u ocupaciones que impiden este horario en la fecha elegida."
              : "La configuración de esta cancha cambió en paralelo. Recarga su estado antes de reintentar.";
        resultados.push({
          recursoId: tarea.recursoId,
          recursoNombre: tarea.recursoNombre,
          seccion: tarea.seccion,
          estado: "conflicto",
          detalle: msg,
        });
      } else {
        resultados.push({
          recursoId: tarea.recursoId,
          recursoNombre: tarea.recursoNombre,
          seccion: tarea.seccion,
          estado: "fallido",
          detalle: "No se pudo guardar esta sección. Revisa los datos e inténtalo individualmente.",
        });
      }
    }
    params.onProgress?.([...resultados]);
  }

  return { resultados, interrumpidoPorSesion };
}
