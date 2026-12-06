import {
  formatCentimosSoles,
  formatModalidadPagoLabel,
  type ModalidadPagoGras,
} from "../../establecimientos/api/politicaComercialGras.https.api";
import type { ResumenFinancieroGras } from "../types/reservasGras.https";

function formatMontoONoDisponible(centimos: number | null): string {
  if (centimos === null || !Number.isInteger(centimos)) {
    return "No disponible";
  }
  return formatCentimosSoles(centimos);
}

export function ReservaResumenFinanciero({
  totalCentimos,
  requeridoCentimos,
  opcion,
  modalidadPago,
  resumenFinanciero,
  compact = false,
}: {
  totalCentimos: number;
  requeridoCentimos: number;
  opcion: "total" | "adelanto";
  modalidadPago: ModalidadPagoGras;
  resumenFinanciero: ResumenFinancieroGras;
  compact?: boolean;
}) {
  const esVerificado = resumenFinanciero.estado === "verificado";

  if (compact) {
    return (
      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
        <div>
          <span className="m02-hint">Total acordado: </span>
          <strong>{formatCentimosSoles(totalCentimos)}</strong>
        </div>
        {esVerificado ? (
          <div className="m02-hint" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <span style={{ whiteSpace: "nowrap" }}>
              Aplicado: <strong>{formatMontoONoDisponible(resumenFinanciero.aplicadoCentimos)}</strong>
            </span>
            <span style={{ whiteSpace: "nowrap" }}>
              Pendiente: <strong>{formatMontoONoDisponible(resumenFinanciero.pendienteCentimos)}</strong>
            </span>
          </div>
        ) : (
          <div>
            <span className="m02-badge is-warn" data-testid="resumen-no-verificable">
              Resumen financiero no verificable
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 12, minWidth: 0 }} data-testid="reserva-resumen-financiero">
      <div style={{ display: "grid", gap: 10 }}>
        <div style={{ padding: 12, borderRadius: 12, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <div className="m02-hint">Total de la Reserva</div>
          <strong style={{ fontSize: "1.2rem" }}>{formatCentimosSoles(totalCentimos)}</strong>
          <div className="m02-hint" style={{ marginTop: 2 }}>
            Modalidad: {formatModalidadPagoLabel(modalidadPago)} · Opción elegida:{" "}
            {opcion === "adelanto" ? "Adelanto" : "Pago total"} ({formatCentimosSoles(requeridoCentimos)} requerido)
          </div>
        </div>

        {esVerificado ? (
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, 100%), 1fr))" }}>
            <div style={{ padding: 12, borderRadius: 12, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div className="m02-hint">Importe aplicado</div>
              <strong style={{ fontSize: "1.15rem" }} data-testid="resumen-aplicado">
                {formatMontoONoDisponible(resumenFinanciero.aplicadoCentimos)}
              </strong>
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div className="m02-hint">Importe pendiente</div>
              <strong style={{ fontSize: "1.15rem" }} data-testid="resumen-pendiente">
                {formatMontoONoDisponible(resumenFinanciero.pendienteCentimos)}
              </strong>
            </div>
          </div>
        ) : (
          <div className="m02-alert m02-alert-warn" role="status" style={{ margin: 0 }} data-testid="resumen-no-verificable">
            <strong>Resumen financiero no verificable:</strong> No se pudo verificar el detalle de importes aplicados o pendientes en este corte. Los datos operativos de la reserva se conservan intactos.
          </div>
        )}
      </div>

      <p className="m02-hint" style={{ margin: 0 }}>
        El estado de la Reserva y su situación financiera son independientes; una reserva confirmada no implica pago total.
      </p>
    </div>
  );
}
