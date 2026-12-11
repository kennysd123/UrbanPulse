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

export type GrupoDiagrama = {
  /** Recurso que da nombre al grupo (cancha completa o independiente); `null` si el espacio no está asignado. */
  recursoId: string | null;
  tipo: "divisible" | "independiente" | "sin_asignar";
  unidades: string[];
};

/**
 * C1 (solo presentación): una superficie por cancha. Cada cancha completa agrupa los espacios de sus divisiones;
 * cada cancha independiente tiene su propia superficie; un espacio sin cancha se muestra aparte. No altera el modelo.
 */
export function agruparCanchasDiagrama(unidades: string[], asignaciones: CF01Asignacion[]): GrupoDiagrama[] {
  const usadas = new Set<string>();
  const grupos: GrupoDiagrama[] = [];
  for (const a of asignaciones) {
    if (a.unidades.length < 2) continue;
    const propias = a.unidades.filter((u) => !usadas.has(u));
    if (!propias.length) continue;
    propias.forEach((u) => usadas.add(u));
    grupos.push({ recursoId: a.recursoId, tipo: "divisible", unidades: propias });
  }
  for (const u of unidades) {
    if (usadas.has(u)) continue;
    usadas.add(u);
    const duena = asignaciones.find((a) => a.unidades.length === 1 && a.unidades[0] === u);
    grupos.push({ recursoId: duena?.recursoId ?? null, tipo: duena ? "independiente" : "sin_asignar", unidades: [u] });
  }
  return grupos;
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

  const activeId =
    selectedResourceId && asignaciones.some((a) => a.recursoId === selectedResourceId)
      ? selectedResourceId
      : (asignaciones[0]?.recursoId ?? null);
  const activeAssignment = asignaciones.find((a) => a.recursoId === activeId) ?? null;

  const labelForUnit = (u: string, idx: number) => unitLabels?.[u] ?? `Espacio ${idx + 1}`;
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
            <h2 id="spatial-diagram-title" className="cf01-card-title">Distribución de tus canchas</h2>
            <p className="cf01-card-subtitle">
              Cada cancha independiente aparece por separado; las divisiones se muestran dentro de su cancha completa.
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
          <p>Aún no hay canchas en la distribución.</p>
          <p className="m02-muted">
            Añade una cancha o configura una cancha divisible para ver aquí su esquema.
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
                  <span className="cf01-pill-count">
                    {a.unidades.length === 1 ? "1 espacio" : `${a.unidades.length} espacios`}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}
            data-testid="diagrama-canchas"
          >
            {agruparCanchasDiagrama(unidades, asignaciones).map((grupo) => {
              const titulo = grupo.recursoId
                ? (resourceNames[grupo.recursoId] ?? grupo.recursoId)
                : "Espacio sin cancha asignada";
              const subtitulo = grupo.tipo === "divisible"
                ? "Cancha completa · divisible"
                : grupo.tipo === "independiente" ? "Cancha independiente" : "Sin asignar";
              return (
                <div key={grupo.recursoId ?? grupo.unidades[0]} style={{ display: "grid", gap: 6, minWidth: 0 }} data-grupo={grupo.tipo}>
                  <div style={{ display: "grid", gap: 2 }}>
                    <strong>{titulo}</strong>
                    <span className="m02-hint" style={{ margin: 0 }}>{subtitulo}</span>
                  </div>
                  <div
                    className={isCancha && grupo.tipo !== "sin_asignar" ? "cf01-pitch-board" : "cf01-neutral-board"}
                    role="region"
                    aria-label={`Esquema de ${titulo}`}
                  >
                    {isCancha && grupo.tipo !== "sin_asignar" && (
                      <svg className="cf01-pitch-lines" viewBox="0 0 600 280" preserveAspectRatio="none" aria-hidden="true">
                        <rect x="10" y="10" width="580" height="260" rx="10" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="3" />
                        <line x1="300" y1="10" x2="300" y2="270" stroke="rgba(255,255,255,0.75)" strokeWidth="2.5" strokeDasharray={grupo.tipo === "divisible" ? "7 6" : undefined} />
                        <circle cx="300" cy="140" r="38" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" />
                        <rect x="10" y="70" width="66" height="140" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2.5" />
                        <rect x="524" y="70" width="66" height="140" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2.5" />
                      </svg>
                    )}
                    <div className="cf01-units-grid" style={{ gridTemplateColumns: `repeat(${grupo.unidades.length}, minmax(0, 1fr))` }}>
                      {grupo.unidades.map((u) => {
                        const idx = unidades.indexOf(u);
                        const belongsToActive = activeUnits.has(u);
                        const sharedResources = asignaciones.filter((a) => a.unidades.includes(u));
                        const isUnitSelected = selectedUnitId === u;
                        const unitLabel = labelForUnit(u, idx);
                        const singleOwner = sharedResources.find((a) => a.unidades.length === 1);
                        const unitDisplay = singleOwner ? (resourceNames[singleOwner.recursoId] ?? unitLabel) : unitLabel;
                        return (
                          <button
                            key={u}
                            type="button"
                            aria-pressed={isUnitSelected}
                            onClick={() => handleSelectUnit(u)}
                            className={["cf01-unit-node", belongsToActive ? "is-active" : "", isUnitSelected ? "is-focused" : ""]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <span className="cf01-unit-name">{unitDisplay}</span>
                            <span className="cf01-unit-meta">
                              {grupo.tipo === "divisible" ? "División" : unitLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {compositeAssignments.length > 0 && (
            <div className="cf01-composite-brackets" aria-label="Canchas completas divisibles">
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
                <strong>Cancha seleccionada:</strong>{" "}
                {resourceNames[activeAssignment.recursoId] ?? activeAssignment.recursoId} (
                {activeAssignment.unidades.map(labelForUnitId).join(", ")})
              </p>
              <p>
                <strong>Se puede reservar al mismo tiempo que:</strong>{" "}
                {compatibleResources.length ? compatibleResources.join(", ") : "Ninguno"}
              </p>
              <p>
                <strong>No se puede reservar al mismo tiempo que:</strong>{" "}
                {incompatibleResources.length ? incompatibleResources.join(", ") : "Ninguno"}
              </p>
            </div>
          )}
        </>
      )}

      <p className="cf01-disclaimer">
        Este esquema es una ayuda visual de cómo se relacionan tus canchas. No representa medidas reales ni indica disponibilidad.
      </p>
    </section>
  );
}
