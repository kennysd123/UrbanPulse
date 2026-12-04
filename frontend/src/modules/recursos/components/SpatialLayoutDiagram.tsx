import { useState } from "react";
import type { CF01Asignacion } from "../types/espacio.https";

export type SpatialRelationKind = "independiente" | "divisible" | "mixta";

export function classifySpatialConfiguration(asignaciones: CF01Asignacion[]): SpatialRelationKind {
  if (asignaciones.length <= 1) return "independiente";
  const unitToResources = new Map<string, string[]>();
  for (const a of asignaciones) {
    for (const u of a.unidades) {
      const list = unitToResources.get(u) ?? [];
      list.push(a.recursoId);
      unitToResources.set(u, list);
    }
  }
  const hasSharedUnits = [...unitToResources.values()].some((r) => r.length > 1);
  if (!hasSharedUnits) return "independiente";
  const hasComposite = asignaciones.some((a) => a.unidades.length > 1);
  const hasSingle = asignaciones.some((a) => a.unidades.length === 1);
  return hasComposite && hasSingle ? "mixta" : "divisible";
}

/**
 * Representación visual conceptual basada estrictamente en las asignaciones reales.
 * No constituye autoridad de disponibilidad ni sustituye la evaluación del backend.
 */
export function SpatialLayoutDiagram({
  unidades,
  asignaciones,
  resourceNames,
}: {
  unidades: string[];
  asignaciones: CF01Asignacion[];
  resourceNames: Record<string, string>;
}) {
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(
    asignaciones[0]?.recursoId ?? null,
  );
  const kind = classifySpatialConfiguration(asignaciones);
  const activeId =
    selectedResourceId && asignaciones.some((a) => a.recursoId === selectedResourceId)
      ? selectedResourceId
      : (asignaciones[0]?.recursoId ?? null);
  const activeAssignment = asignaciones.find((a) => a.recursoId === activeId) ?? null;

  const activeUnits = new Set(activeAssignment?.unidades ?? []);
  const incompatibleResources = activeAssignment
    ? asignaciones
        .filter((a) => a.recursoId !== activeAssignment.recursoId && a.unidades.some((u) => activeUnits.has(u)))
        .map((a) => resourceNames[a.recursoId] ?? a.recursoId)
    : [];
  const compatibleResources = activeAssignment
    ? asignaciones
        .filter((a) => a.recursoId !== activeAssignment.recursoId && !a.unidades.some((u) => activeUnits.has(u)))
        .map((a) => resourceNames[a.recursoId] ?? a.recursoId)
    : [];

  return (
    <section className="m02-glass-card" aria-labelledby="spatial-diagram-title">
      <div className="m02-row-between">
        <div>
          <h2 id="spatial-diagram-title">Relaciones espaciales (ayuda visual)</h2>
          <p className="m02-muted">
            Composición detectada: <strong>{kind}</strong> · {unidades.length} unidad(es) física(s),{" "}
            {asignaciones.length} recurso(s) asignado(s).
          </p>
        </div>
        <span className="m02-tag">{kind.toUpperCase()}</span>
      </div>

      {asignaciones.length === 0 ? (
        <p className="m02-muted">Aún no hay asignaciones espaciales registradas para representar.</p>
      ) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", margin: "12px 0" }}>
            {asignaciones.map((a) => {
              const isSelected = a.recursoId === activeId;
              return (
                <button
                  key={a.recursoId}
                  type="button"
                  className={isSelected ? "m02-btn m02-btn-primary" : "m02-btn m02-btn-secondary"}
                  onClick={() => setSelectedResourceId(a.recursoId)}
                >
                  {resourceNames[a.recursoId] ?? a.recursoId} ({a.unidades.length} u.)
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
              gap: "10px",
              padding: "14px",
              borderRadius: "12px",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
            }}
          >
            {unidades.map((u, idx) => {
              const belongsToActive = activeUnits.has(u);
              const sharedByCount = asignaciones.filter((a) => a.unidades.includes(u)).length;
              return (
                <div
                  key={u}
                  title={u}
                  style={{
                    padding: "12px 10px",
                    borderRadius: "10px",
                    background: belongsToActive ? "#7c3aed" : "#15803d",
                    color: "#ffffff",
                    textAlign: "center",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                  }}
                >
                  <div>Unidad {idx + 1}</div>
                  <div style={{ fontSize: "0.75rem", opacity: 0.9 }}>
                    {sharedByCount > 1 ? `Compartida (${sharedByCount})` : "Exclusiva"}
                  </div>
                </div>
              );
            })}
          </div>

          {activeAssignment && (
            <div style={{ marginTop: "12px", fontSize: "0.9rem" }}>
              <p>
                <strong>Recurso seleccionado:</strong>{" "}
                {resourceNames[activeAssignment.recursoId] ?? activeAssignment.recursoId} (unidades:{" "}
                {activeAssignment.unidades
                  .map((u) => {
                    const idx = unidades.indexOf(u);
                    return idx >= 0 ? `Unidad ${idx + 1}` : u;
                  })
                  .join(", ")})
              </p>
              <p>
                <strong>Compatible espacialmente con:</strong>{" "}
                {compatibleResources.length ? compatibleResources.join(", ") : "Ninguno"}
              </p>
              <p>
                <strong>Comparte unidad (incompatible simultáneamente) con:</strong>{" "}
                {incompatibleResources.length ? incompatibleResources.join(", ") : "Ninguno"}
              </p>
            </div>
          )}
        </>
      )}

      <p className="m02-note" style={{ marginTop: "12px" }}>
        Este diagrama es una ayuda visual derivada de las asignaciones reales. No acredita disponibilidad ni reemplaza la evaluación del backend.
      </p>
    </section>
  );
}
