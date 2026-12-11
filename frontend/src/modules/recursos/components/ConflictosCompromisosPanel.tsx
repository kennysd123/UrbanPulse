import { useState } from "react";
import {
  formatearFecha,
  formatearFechaCorta,
  formatearFechaHora,
  formatearHora,
  sumarDiasFechaCivil,
} from "../../../shared/format/fechaHora";
import { ConfirmModal } from "../../establecimientos";
import type {
  ADM01ConflictoCompromiso,
  ADM01ConflictoTipo,
  ADM01DetalleConflictos,
} from "../types/canchasUx02.https";

const TIPOS_VALIDOS: ReadonlySet<ADM01ConflictoTipo> = new Set([
  "reserva",
  "retencion",
  "compromiso_externo",
  "bloqueo_operativo",
]);

export function describirTipoConflicto(tipo: ADM01ConflictoTipo): string {
  switch (tipo) {
    case "reserva":
      return "Reserva confirmada";
    case "retencion":
      return "Reserva en proceso de pago";
    case "compromiso_externo":
      return "Compromiso externo";
    case "bloqueo_operativo":
      return "Bloqueo operativo";
  }
}

export function formatearConflictoCompromiso(conflicto: ADM01ConflictoCompromiso): {
  cancha: string;
  fechaLabel: string;
  inicioLabel: string;
  finLabel: string;
  tipoLabel: string;
  cruzaMedianoche: boolean;
  cruceMedianocheLabel: string | null;
} {
  const fechaFin = conflicto.diaSiguiente ? sumarDiasFechaCivil(conflicto.fecha, 1) : conflicto.fecha;
  return {
    cancha: conflicto.recursoNombre,
    fechaLabel: formatearFecha(conflicto.fecha),
    inicioLabel: formatearHora(conflicto.inicio),
    finLabel: formatearHora(conflicto.fin),
    tipoLabel: describirTipoConflicto(conflicto.tipo),
    cruzaMedianoche: conflicto.diaSiguiente,
    cruceMedianocheLabel: conflicto.diaSiguiente
      ? `Cruza medianoche (termina el ${formatearFechaCorta(fechaFin)})`
      : null,
  };
}

export function calcularConflictosAdicionales(
  detalle: Pick<ADM01DetalleConflictos, "conflictos" | "totalConflictos">,
): number {
  return Math.max(0, detalle.totalConflictos - detalle.conflictos.length);
}

/**
 * Extrae de forma segura la lista de conflictos de un cuerpo HTTP 409,
 * descartando cualquier propiedad desconocida y garantizando ausencia de datos personales.
 */
export function extraerDetalleConflictos(raw: unknown): ADM01DetalleConflictos | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.conflictos)) return undefined;

  const conflictos: ADM01ConflictoCompromiso[] = [];
  for (const item of obj.conflictos) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const c = item as Record<string, unknown>;
    const tipo = c.tipo as ADM01ConflictoTipo;
    if (
      typeof c.fecha === "string" &&
      typeof c.inicio === "string" &&
      typeof c.fin === "string" &&
      typeof c.diaSiguiente === "boolean" &&
      typeof c.recursoId === "string" &&
      typeof c.recursoNombre === "string" &&
      TIPOS_VALIDOS.has(tipo)
    ) {
      conflictos.push({
        fecha: c.fecha,
        inicio: c.inicio,
        fin: c.fin,
        diaSiguiente: c.diaSiguiente,
        recursoId: c.recursoId,
        recursoNombre: c.recursoNombre,
        tipo,
      });
    }
  }

  const totalConflictos =
    typeof obj.totalConflictos === "number" && Number.isFinite(obj.totalConflictos)
      ? Math.max(conflictos.length, obj.totalConflictos)
      : conflictos.length;
  const hayMasConflictos =
    typeof obj.hayMasConflictos === "boolean" ? obj.hayMasConflictos : totalConflictos > conflictos.length;
  const vigenciaSugerida =
    typeof obj.vigenciaSugerida === "string" && obj.vigenciaSugerida.trim()
      ? obj.vigenciaSugerida.trim()
      : undefined;

  return {
    conflictos,
    totalConflictos,
    hayMasConflictos,
    ...(vigenciaSugerida ? { vigenciaSugerida } : {}),
  };
}

export function ConflictosCompromisosPanel({
  titulo = "Compromisos que impiden aplicar el cambio en la fecha elegida",
  explicacion = "Existen reservas u ocupaciones registradas que quedarían afectadas. Tus cambios se conservan para que elijas otra fecha o confirmes la vigencia sugerida.",
  detalle,
  modoVigencia,
  aplicando = false,
  onConfirmarVigenciaSugerida,
}: {
  titulo?: string;
  explicacion?: string;
  detalle: ADM01DetalleConflictos;
  modoVigencia: "fecha" | "fecha_hora";
  aplicando?: boolean;
  onConfirmarVigenciaSugerida?: (vigenciaSugerida: string) => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const adicionales = calcularConflictosAdicionales(detalle);
  const vigenciaSugerida = detalle.vigenciaSugerida;
  const vigenciaLabel = vigenciaSugerida
    ? modoVigencia === "fecha"
      ? formatearFecha(vigenciaSugerida)
      : formatearFechaHora(vigenciaSugerida)
    : null;

  return (
    <section
      className="m02-glass-card"
      role="alert"
      aria-label={titulo}
      style={{
        display: "grid",
        gap: 14,
        minWidth: 0,
        maxWidth: "100%",
        boxSizing: "border-box",
        borderColor: "#fecdd3",
        background: "#fff8f9",
      }}
      data-testid="adm01-conflictos-panel"
    >
      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
        <h3 style={{ margin: 0, fontSize: "1.05rem", color: "#9f1239", overflowWrap: "anywhere" }}>{titulo}</h3>
        <p style={{ margin: 0, fontSize: "0.9rem", color: "#475569", overflowWrap: "anywhere" }}>{explicacion}</p>
      </div>

      {detalle.conflictos.length > 0 && (
        <>
          <div className="m02-table-wrap">
            <table className="m02-table" aria-label="Compromisos en conflicto">
              <thead>
                <tr>
                  <th>Cancha</th>
                  <th>Fecha</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Tipo de ocupación</th>
                </tr>
              </thead>
              <tbody>
                {detalle.conflictos.map((c, idx) => {
                  const fmt = formatearConflictoCompromiso(c);
                  return (
                    <tr key={`${c.recursoId}-${c.fecha}-${c.inicio}-${idx}`}>
                      <td>
                        <strong>{fmt.cancha}</strong>
                      </td>
                      <td>{fmt.fechaLabel}</td>
                      <td>{fmt.inicioLabel}</td>
                      <td>
                        <div>{fmt.finLabel}</div>
                        {fmt.cruceMedianocheLabel && (
                          <span className="m02-badge is-warn" style={{ marginTop: 4 }}>
                            {fmt.cruceMedianocheLabel}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="m02-badge is-neutral">{fmt.tipoLabel}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="m02-mobile-cards" aria-label="Compromisos en conflicto en vista móvil">
            {detalle.conflictos.map((c, idx) => {
              const fmt = formatearConflictoCompromiso(c);
              return (
                <article
                  key={`mob-${c.recursoId}-${c.fecha}-${c.inicio}-${idx}`}
                  className="m02-kpi-card"
                  style={{ gap: 6, minWidth: 0, background: "#ffffff" }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <strong>{fmt.cancha}</strong>
                    <span className="m02-badge is-neutral">{fmt.tipoLabel}</span>
                  </div>
                  <span className="m02-hint">{fmt.fechaLabel}</span>
                  <div style={{ fontSize: "0.92rem", fontWeight: 600 }}>
                    {fmt.inicioLabel} – {fmt.finLabel}
                  </div>
                  {fmt.cruceMedianocheLabel && (
                    <div>
                      <span className="m02-badge is-warn" style={{ whiteSpace: "normal" }}>
                        {fmt.cruceMedianocheLabel}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {(detalle.hayMasConflictos || adicionales > 0) && adicionales > 0 && (
        <p
          style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700, color: "#92400e", overflowWrap: "anywhere" }}
          data-testid="adm01-conflictos-adicionales"
        >
          y {adicionales} {adicionales === 1 ? "conflicto más" : "conflictos más"} (total: {detalle.totalConflictos}{" "}
          compromisos en el periodo evaluado).
        </p>
      )}

      {vigenciaSugerida && vigenciaLabel && (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: 14,
            background: "#ffffff",
            border: "1px solid var(--m02-glass-border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            minWidth: 0,
          }}
          data-testid="adm01-vigencia-sugerida"
        >
          <div style={{ display: "grid", gap: 2, minWidth: 0, flex: "1 1 220px" }}>
            <strong style={{ fontSize: "0.93rem", color: "#3b0764", overflowWrap: "anywhere" }}>
              Vigencia mínima sugerida: {vigenciaLabel}
            </strong>
            <span className="m02-hint" style={{ overflowWrap: "anywhere" }}>
              Calculada después de todos los compromisos afectados; se volverá a validar al confirmar.
            </span>
          </div>

          {onConfirmarVigenciaSugerida && (
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              style={{ maxWidth: "100%", whiteSpace: "normal", textAlign: "center" }}
              disabled={aplicando}
              onClick={() => setConfirmOpen(true)}
            >
              {aplicando ? "Aplicando…" : `Aplicar desde el ${vigenciaLabel}`}
            </button>
          )}
        </div>
      )}

      {vigenciaSugerida && vigenciaLabel && onConfirmarVigenciaSugerida && (
        <ConfirmModal
          open={confirmOpen}
          title="Confirmar aplicación con vigencia sugerida"
          onClose={() => {
            if (!aplicando) setConfirmOpen(false);
          }}
        >
          <p style={{ margin: 0, color: "var(--m02-muted)" }}>
            ¿Confirmas aplicar tu cambio a partir del <strong>{vigenciaLabel}</strong>? Las reservas y compromisos
            anteriores a esa fecha se mantendrán sin cambios, y el servidor verificará nuevamente que no existan nuevos
            conflictos.
          </p>
          <div className="m02-modal-actions">
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={aplicando}
              onClick={() => setConfirmOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={aplicando}
              onClick={() => {
                setConfirmOpen(false);
                onConfirmarVigenciaSugerida(vigenciaSugerida);
              }}
            >
              {aplicando ? "Aplicando…" : `Confirmar desde el ${vigenciaLabel}`}
            </button>
          </div>
        </ConfirmModal>
      )}
    </section>
  );
}
