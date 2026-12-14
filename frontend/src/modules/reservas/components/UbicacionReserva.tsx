import { type ReactNode, useState } from "react";
import type { IdentificacionReservaGras } from "../types/reservasGras.https";
import { coordenadasReserva, localidadReserva, type FormatoDistrito } from "../utils/identificacionReserva";
/**
 * UX02 R3 (OBS-VP-09): dónde acudir para usar la Reserva, con la dirección registrada del establecimiento.
 * Solo muestra lo que el backend devuelve: sin coordenadas no se ofrece copiarlas ni se infiere un punto.
 */
export function UbicacionReserva({
  identificacion,
  formatoDistrito,
  testId,
  children,
}: {
  identificacion: IdentificacionReservaGras | null | undefined;
  formatoDistrito: FormatoDistrito;
  children?: ReactNode;
  testId?: string;
}) {
  const [copiado, setCopiado] = useState<"si" | "error" | null>(null);
  const est = identificacion?.establecimiento ?? null;
  const coordenadas = coordenadasReserva(identificacion);

  if (!est) {
    return (
      <div className="m02-hint" role="status" data-testid={testId}>
        La ubicación del establecimiento no está disponible en este momento.
      </div>
    );
  }

  async function copiar() {
    if (!coordenadas) return;
    try {
      await navigator.clipboard.writeText(coordenadas);
      setCopiado("si");
    } catch {
      setCopiado("error");
    }
  }

  return (
    <div
      data-testid={testId}
      style={{ display: "grid", gap: 4, padding: 12, borderRadius: 12, background: "#f8f7ff", border: "1px solid #e4e0fb", fontSize: ".92rem", minWidth: 0 }}
    >
      {children ?? <>
        <strong>{est.nombre}</strong>
        <span style={{ overflowWrap: "anywhere" }}>{est.direccion}</span>
        {est.referencia && <span className="m02-hint" style={{ overflowWrap: "anywhere" }}>Referencia: {est.referencia}</span>}
        <span className="m02-hint">{localidadReserva(identificacion, formatoDistrito)}</span>
      </>}
      {coordenadas ? (
        <details>
          <summary style={{ cursor: "pointer" }}>Coordenadas para soporte</summary>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
            <span className="m02-hint">Coordenadas: {coordenadas}</span>
            <button type="button" className="m02-btn m02-btn-secondary" style={{ padding: "4px 10px", fontSize: ".82rem" }} onClick={() => void copiar()}>
              Copiar coordenadas
            </button>
            {copiado === "si" && <span className="m02-hint" role="status">Copiadas.</span>}
            {copiado === "error" && <span className="m02-hint" role="status">No se pudieron copiar; selecciónalas manualmente.</span>}
          </div>
        </details>
      ) : !children && (
        <span className="m02-hint">El establecimiento no registró coordenadas; guíate por la dirección y la referencia.</span>
      )}
    </div>
  );
}
