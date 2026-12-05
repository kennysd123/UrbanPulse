import { useState } from "react";
import { Cf01Icon } from "../../../shared/components/Cf01Ui";
import type { M02Categoria } from "../../establecimientos";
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
 * Representación visual esquemática basada estrictamente en unidades y asignaciones reales.
 * No infiere dimensiones físicas, no inventa recursos ni sustituye la evaluación del backend.
 */
export function SpatialLayoutDiagram({
  unidades,
  asignaciones,
  resourceNames,
  categoria,
  unitLabels,
  onEditDistribution,
}: {
  unidades: string[];
  asignaciones: CF01Asignacion[];
  resourceNames: Record<string, string>;
  categoria?: M02Categoria;
  unitLabels?: Record<string, string>;
  onEditDistribution?: () => void;
}) {
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(
    asignaciones[0]?.recursoId ?? null,
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  const kind = classifySpatialConfiguration(asignaciones);
  const activeId =
    selectedResourceId && asignaciones.some((a) => a.recursoId === selectedResourceId)
      ? selectedResourceId
      : (asignaciones[0]?.recursoId ?? null);
  const activeAssignment = asignaciones.find((a) => a.recursoId === activeId) ?? null;

  const labelForUnit = (u: string, idx: number) => unitLabels?.[u] ?? `Unidad ${idx + 1}`;
  const labelForUnitId = (u: string) => {
    const idx = unidades.indexOf(u);
    return idx >= 0 ? labelForUnit(u, idx) : u;
  };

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

  const compositeAssignments = asignaciones.filter((a) => a.unidades.length > 1);
  const isCancha = categoria === "cancha";

  function handleSelectUnit(unitId: string) {
    setSelectedUnitId((prev) => (prev === unitId ? null : unitId));
    const matchingResource = asignaciones.find((a) => a.unidades.includes(unitId));
    if (matchingResource) {
      setSelectedResourceId(matchingResource.recursoId);
    }
  }

  return (
    <section className="m02-glass-card cf01-card" aria-labelledby="spatial-diagram-title">
      <div className="cf01-card-header">
        <div className="cf01-card-title-group">
          <span className="cf01-card-icon" aria-hidden="true">
            <Cf01Icon kind="space" size={20} />
          </span>
          <div>
            <h2 id="spatial-diagram-title" className="cf01-card-title">Editor del espacio</h2>
            <p className="cf01-card-subtitle">
              Visualiza las unidades físicas reales y los recursos asignados ({kind}).
            </p>
          </div>
        </div>
        {onEditDistribution && (
          <button
            type="button"
            className="m02-btn m02-btn-secondary cf01-btn-sm"
            onClick={onEditDistribution}
          >
            <Cf01Icon kind="edit" size={15} />
            <span>Editar distribución</span>
          </button>
        )}
      </div>

      {asignaciones.length === 0 ? (
        <div className="cf01-empty-box" role="status">
          <p>Aún no hay asignaciones espaciales registradas para representar.</p>
          <p className="m02-muted">
            Asigna unidades físicas a tus recursos en el panel de propuesta para generar el esquema real.
          </p>
        </div>
      ) : (
        <>
          <div className="cf01-resource-pills" role="group" aria-label="Seleccionar recurso en el esquema">
            {asignaciones.map((a) => {
              const isSelected = a.recursoId === activeId;
              const name = resourceNames[a.recursoId] ?? a.recursoId;
              return (
                <button
                  key={a.recursoId}
                  type="button"
                  aria-pressed={isSelected}
                  className={isSelected ? "cf01-pill-btn is-selected" : "cf01-pill-btn"}
                  onClick={() => {
                    setSelectedUnitId(null);
                    setSelectedResourceId(a.recursoId);
                  }}
                >
                  <span>{name}</span>
                  <span className="cf01-pill-count">{a.unidades.length} u.</span>
                </button>
              );
            })}
          </div>

          <div
            className={isCancha ? "cf01-pitch-board" : "cf01-neutral-board"}
            role="region"
            aria-label={isCancha ? "Esquema ilustrativo de cancha" : "Esquema ilustrativo de unidades"}
          >
            {isCancha && (
              <svg
                className="cf01-pitch-lines"
                viewBox="0 0 600 280"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <rect x="10" y="10" width="580" height="260" rx="10" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="3" />
                <line x1="300" y1="10" x2="300" y2="270" stroke="rgba(255,255,255,0.75)" strokeWidth="2.5" strokeDasharray="7 6" />
                <circle cx="300" cy="140" r="38" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" />
                <rect x="10" y="70" width="66" height="140" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2.5" />
                <rect x="524" y="70" width="66" height="140" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2.5" />
                <rect x="10" y="105" width="26" height="70" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2" />
                <rect x="564" y="105" width="26" height="70" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2" />
              </svg>
            )}

            <div className="cf01-units-grid">
              {unidades.map((u, idx) => {
                const belongsToActive = activeUnits.has(u);
                const sharedResources = asignaciones.filter((a) => a.unidades.includes(u));
                const isUnitSelected = selectedUnitId === u;
                const unitLabel = labelForUnit(u, idx);
                const singleOwner = sharedResources.find((a) => a.unidades.length === 1);
                const unitDisplay = singleOwner
                  ? (resourceNames[singleOwner.recursoId] ?? unitLabel)
                  : unitLabel;
                return (
                  <button
                    key={u}
                    type="button"
                    title={`ID técnico: ${u}`}
                    aria-pressed={isUnitSelected}
                    onClick={() => handleSelectUnit(u)}
                    className={[
                      "cf01-unit-node",
                      belongsToActive ? "is-active" : "",
                      isUnitSelected ? "is-focused" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className="cf01-unit-name">{unitDisplay}</span>
                    <span className="cf01-unit-meta">
                      {unitLabel} · {sharedResources.length > 1 ? `Compartida (${sharedResources.length})` : "Exclusiva"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {compositeAssignments.length > 0 && (
            <div className="cf01-composite-brackets" aria-label="Recursos compuestos">
              {compositeAssignments.map((comp) => {
                const isSelected = comp.recursoId === activeId;
                const name = resourceNames[comp.recursoId] ?? comp.recursoId;
                return (
                  <button
                    key={comp.recursoId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedUnitId(null);
                      setSelectedResourceId(comp.recursoId);
                    }}
                    className={isSelected ? "cf01-composite-chip is-selected" : "cf01-composite-chip"}
                  >
                    <span>
                      {name} ({comp.unidades.map(labelForUnitId).join(" + ")})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeAssignment && (
            <div className="cf01-diagram-summary">
              <p>
                <strong>Recurso seleccionado:</strong>{" "}
                {resourceNames[activeAssignment.recursoId] ?? activeAssignment.recursoId} (
                {activeAssignment.unidades.map(labelForUnitId).join(", ")})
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

      <p className="cf01-disclaimer">
        Este diagrama es una ayuda visual derivada de las asignaciones reales. No infiere dimensiones físicas, no acredita disponibilidad ni reemplaza la evaluación del backend.
      </p>
    </section>
  );
}
