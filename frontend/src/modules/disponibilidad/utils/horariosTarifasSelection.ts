import { formatearRangoHoras } from "../../../shared/format/fechaHora";
import type { CondicionesGrasRespuesta, OpcionPagoGras } from "../api/operacionesGras.https.api";
import { isContiguousGrasSelection, parseClaveBloque } from "../api/operacionesGras.https.api";

export const MAX_BLOQUES_SELECCION = 24;

export type ToggleResultado = {
  selectedKeys: string[];
  error: string | null;
};

export function toggleBloqueConsecutivo(currentKeys: string[], clave: string): ToggleResultado {
  if (currentKeys.includes(clave)) {
    const next = currentKeys.filter((k) => k !== clave);
    if (next.length === 0 || isContiguousGrasSelection(next)) {
      return { selectedKeys: next, error: null };
    }
    // Si quitar un bloque intermedio rompe la contigüidad, reiniciar en el bloque pulsado.
    return { selectedKeys: [clave], error: null };
  }

  const next = [...currentKeys, clave].sort((a, b) => {
    const pa = parseClaveBloque(a);
    const pb = parseClaveBloque(b);
    if (!pa || !pb) return a.localeCompare(b);
    if (pa.fecha !== pb.fecha) return pa.fecha.localeCompare(pb.fecha);
    return pa.hora - pb.hora;
  });

  if (next.length > MAX_BLOQUES_SELECCION) {
    return {
      selectedKeys: currentKeys,
      error: `Puedes seleccionar como máximo ${MAX_BLOQUES_SELECCION} bloques consecutivos por reserva.`,
    };
  }

  if (!isContiguousGrasSelection(next)) {
    return { selectedKeys: [clave], error: null };
  }

  return { selectedKeys: next, error: null };
}

export function calcularImportesCondiciones(
  condiciones: CondicionesGrasRespuesta | null,
  opcion: OpcionPagoGras,
): {
  totalCentimos: number | null;
  importeAPagarCentimos: number | null;
  saldoRestanteCentimos: number | null;
} {
  if (!condiciones || condiciones.totalCentimos === undefined) {
    return { totalCentimos: null, importeAPagarCentimos: null, saldoRestanteCentimos: null };
  }
  const total = condiciones.totalCentimos;
  const elegida: OpcionPagoGras =
    condiciones.modalidadPago === "total"
      ? "total"
      : condiciones.modalidadPago === "adelanto"
        ? "adelanto"
        : opcion;

  if (elegida === "total") {
    return { totalCentimos: total, importeAPagarCentimos: total, saldoRestanteCentimos: 0 };
  }

  const adelanto = condiciones.adelanto;
  if (!adelanto) {
    return { totalCentimos: total, importeAPagarCentimos: null, saldoRestanteCentimos: null };
  }

  let importeAdelanto = 0;
  if (adelanto.tipo === "fijo") {
    importeAdelanto = Math.min(total, Math.max(0, adelanto.valor));
  } else {
    importeAdelanto = Math.min(total, Math.max(0, Math.round((total * adelanto.valor) / 10000)));
  }

  return {
    totalCentimos: total,
    importeAPagarCentimos: importeAdelanto,
    saldoRestanteCentimos: Math.max(0, total - importeAdelanto),
  };
}

export function resumirRangoSeleccionado(
  bloques: Array<{ clave: string; inicio: { fecha: string; hora: string }; fin: { fecha: string; hora: string } }>,
  selectedKeys: string[],
): {
  inicioLabel: string;
  finLabel: string;
  rangoLabel: string;
  duracionLabel: string;
} | null {
  if (selectedKeys.length === 0) return null;
  const selectedSet = new Set(selectedKeys);
  const elegidos = bloques.filter((b) => selectedSet.has(b.clave));
  if (elegidos.length === 0) return null;

  const primero = elegidos[0];
  const ultimo = elegidos[elegidos.length - 1];
  const rangoLabel = formatearRangoHoras(
    `${primero.inicio.fecha}T${primero.inicio.hora}:00`,
    `${ultimo.fin.fecha}T${ultimo.fin.hora}:00`,
  );
  const horas = elegidos.length;
  return {
    inicioLabel: primero.inicio.hora,
    finLabel: ultimo.fin.hora,
    rangoLabel,
    duracionLabel: horas === 1 ? "1 hora" : `${horas} horas`,
  };
}
