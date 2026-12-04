import { EmptyState } from "../../../shared/components/States";
import {
  ESTADO_DISPONIBILIDAD_META,
  formatCivilDateLong,
  formatConsultadaEnLima,
  type AgendaGrasRespuesta,
  type AgendaMotivoConfiguracion,
} from "../types/agendaPublica.https";

function describeIndeterminadaPublica(motivo: AgendaMotivoConfiguracion): {
  title: string;
  detail: string;
} {
  if (motivo === "horario_ausente") {
    return {
      title: "Horarios todavía no publicados",
      detail: "Este establecimiento aún no ha publicado sus horarios de atención para esta cancha.",
    };
  }
  if (motivo === "sin_revision_aplicable") {
    return {
      title: "No hay programación para esta fecha",
      detail: "No existe una programación de horarios aplicable para la fecha consultada.",
    };
  }
  return {
    title: "Horarios pendientes de validación",
    detail: "Los horarios de esta cancha están en proceso de validación para su consulta pública.",
  };
}

export function PublicAgendaBlocksGrid({ agenda }: { agenda: AgendaGrasRespuesta }) {
  if (agenda.estadoConfiguracion === "cerrada") {
    return (
      <div className="m02-glass-card" data-testid="agenda-cerrada">
        <EmptyState title="No hay horarios de atención para esta fecha">
          <p style={{ margin: "0 0 8px" }}>
            El establecimiento permanece cerrado durante toda la jornada del{" "}
            <strong>{formatCivilDateLong(agenda.fecha)}</strong>.
          </p>
          <p className="m02-hint" style={{ margin: 0 }}>
            Consulta otra fecha para revisar si existen horarios configurados.
          </p>
        </EmptyState>
      </div>
    );
  }

  if (agenda.estadoConfiguracion === "indeterminada") {
    const info = describeIndeterminadaPublica(agenda.motivoConfiguracion);
    return (
      <div className="m02-glass-card" data-testid={`agenda-indeterminada-${agenda.motivoConfiguracion}`}>
        <EmptyState title={info.title}>
          <p style={{ margin: "0 0 8px" }}>{info.detail}</p>
          <p className="m02-hint" style={{ margin: 0 }}>
            Consultado: {formatConsultadaEnLima(agenda.consultadaEn)} ({agenda.referenciaTemporal})
          </p>
        </EmptyState>
      </div>
    );
  }

  return (
    <section className="m02-glass-card" aria-labelledby="agenda-bloques-title" style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 id="agenda-bloques-title" style={{ margin: 0, fontSize: "1.08rem" }}>
            Programación diaria
          </h2>
          <p className="m02-hint" style={{ margin: "4px 0 0" }}>
            {formatCivilDateLong(agenda.fecha)} · Consultado: {formatConsultadaEnLima(agenda.consultadaEn)} ({agenda.referenciaTemporal})
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span className="m02-badge is-neutral">{agenda.bloques.length} bloques</span>
          <span className="m02-badge is-neutral">60 min</span>
        </div>
      </div>

      <div
        className="m02-alert m02-alert-info"
        role="note"
        style={{ margin: 0, fontWeight: 500 }}
      >
        Puedes consultar los horarios de esta cancha. La disponibilidad para reservar todavía no puede confirmarse en línea.
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))",
          gap: 10,
        }}
      >
        {agenda.bloques.map((b) => {
          const meta = ESTADO_DISPONIBILIDAD_META[b.estadoDisponibilidad];
          const isCarryover = b.inicio.fecha !== agenda.fecha;
          const crossesMidnight = b.fin.fecha !== b.inicio.fecha;
          return (
            <div
              key={b.bloqueId}
              data-bloque-id={b.bloqueId}
              aria-label={`Bloque ${b.inicio.hora} a ${b.fin.hora}: ${meta.label}`}
              style={{
                borderRadius: 12,
                border: "1px solid var(--m02-border)",
                background: meta.bg,
                color: meta.color,
                padding: "12px 14px",
                display: "grid",
                gap: 6,
                cursor: "default",
                userSelect: "none",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <strong style={{ fontSize: "0.98rem" }}>
                  {b.inicio.hora} – {b.fin.hora}
                </strong>
                <span aria-hidden="true" style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                  {meta.icon}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: "0.84rem", fontWeight: 600 }}>{meta.label}</span>
                {crossesMidnight && (
                  <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>Fin {b.fin.fecha}</span>
                )}
                {isCarryover && !crossesMidnight && (
                  <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>Turno víspera</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div
        aria-label="Leyenda de estados de bloques"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          paddingTop: 8,
          borderTop: "1px solid var(--m02-border)",
          fontSize: "0.85rem",
          color: "var(--m02-muted)",
        }}
      >
        {(["libre", "reservado", "bloqueado", "impedido", "indeterminado"] as const).map((k) => {
          const m = ESTADO_DISPONIBILIDAD_META[k];
          return (
            <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 4,
                  background: m.bg,
                  border: `1px solid ${m.color}`,
                  display: "inline-block",
                }}
              />
              <span>{m.label}</span>
            </span>
          );
        })}
      </div>
    </section>
  );
}
