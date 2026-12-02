import { useEffect } from "react";
import { OwnerHeading, OwnerLink } from "../../../shared/components/OwnerUi";
import { EmptyState, Loading } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import { PrivateError, type OwnerSession } from "../../usuarios";
import { inboxPath, ownerRequestDetailRoute, ownerRequestsRoute } from "../api/solicitudes.api";
import type { OwnerInbox, OwnerRequestSummary } from "../types/solicitud";

function formatCivilDate(d: OwnerRequestSummary["fechaEvento"]) {
  return `${String(d.dia).padStart(2, "0")}/${String(d.mes).padStart(2, "0")}/${d.anio}`;
}

export function OwnerRequestsInboxPage({
  session,
  search,
  onLoaded,
}: {
  session: OwnerSession;
  search: string;
  onLoaded: (items: OwnerRequestSummary[]) => void;
}) {
  const query = new URLSearchParams(search);
  const offset = query.get("desplazamiento") ?? "0";
  const limit = query.get("limite") ?? "6";
  const params = new URLSearchParams({ desplazamiento: offset, limite: limit });
  const { result, retry } = useRead<OwnerInbox>(inboxPath + "?" + params.toString(), session.bearer);

  useEffect(() => {
    if (result.status === "ready") {
      onLoaded(result.data.solicitudes);
    }
  }, [result, onLoaded]);

  return (
    <>
      <OwnerHeading title="Solicitudes de evento">
        Bandeja privada por titular (solo lectura). Las solicitudes iniciales no equivalen a reservas confirmadas.
      </OwnerHeading>
      {result.status === "loading" && <Loading text="Cargando bandeja de solicitudes…" />}
      {result.status === "error" && <PrivateError error={result.error} retry={retry} session={session} />}
      {result.status === "ready" && (
        <RequestsList session={session} data={result.data} />
      )}
    </>
  );
}

function RequestsList({ session, data }: { session: OwnerSession; data: OwnerInbox }) {
  const { solicitudes, navegacion } = data;
  const next = navegacion.siguienteDesplazamiento;
  const pagePath = (offset: number) => `${ownerRequestsRoute}?limite=${navegacion.limite}&desplazamiento=${offset}`;

  if (!solicitudes.length && navegacion.desplazamiento === 0) {
    return <EmptyState title="Aún no hay solicitudes propias en tu bandeja." />;
  }

  return (
    <>
      <div className="owner-request-list">
        {solicitudes.map((req) => (
          <article className="panel owner-request-card" key={req.solicitudId}>
            <div className="owner-card-top">
              <span className="draft-badge">{req.modalidad === "salon" ? "Salón" : "Recreo"}</span>
              <span className="status-badge status-registered">Registrada</span>
            </div>
            <h3>Solicitud <code>{req.solicitudId}</code></h3>
            <dl className="detail-values">
              <div><dt>Establecimiento</dt><dd><code>{req.establecimientoId}</code></dd></div>
              <div><dt>Recurso / unidad</dt><dd><code>{req.unidadId}</code></dd></div>
              <div><dt>Fecha del evento</dt><dd>{formatCivilDate(req.fechaEvento)}</dd></div>
              <div><dt>Asistentes</dt><dd>{req.cantidadPersonas} personas</dd></div>
            </dl>
            {req.serviciosSolicitados.length > 0 && (
              <p className="note">Servicios: {req.serviciosSolicitados.join(", ")}</p>
            )}
            <div className="owner-actions">
              <OwnerLink
                className="button secondary"
                to={ownerRequestDetailRoute(req.solicitudId)}
                navigate={session.navigate}
              >
                Ver detalle
              </OwnerLink>
            </div>
          </article>
        ))}
      </div>
      {(navegacion.desplazamiento > 0 || (navegacion.hayMas && next !== null)) && (
        <nav aria-label="Paginación de solicitudes" className="pagination">
          {navegacion.desplazamiento > 0 && (
            <OwnerLink
              to={pagePath(Math.max(0, navegacion.desplazamiento - navegacion.limite))}
              navigate={session.navigate}
              className="button secondary"
            >
              ← Anterior
            </OwnerLink>
          )}
          {navegacion.hayMas && next !== null && (
            <OwnerLink to={pagePath(next)} navigate={session.navigate} className="button secondary">
              Siguiente →
            </OwnerLink>
          )}
        </nav>
      )}
      {navegacion.limiteNavegacionAlcanzado && (
        <p className="note" role="status">Se alcanzó el límite de navegación de la bandeja.</p>
      )}
    </>
  );
}

export function OwnerRequestDetailPage({
  session,
  solicitudId,
  request,
}: {
  session: OwnerSession;
  solicitudId: string;
  request?: OwnerRequestSummary;
}) {
  if (!request) {
    return (
      <>
        <OwnerLink className="back-link" to={ownerRequestsRoute} navigate={session.navigate}>
          ← Volver a la bandeja de solicitudes
        </OwnerLink>
        <OwnerHeading title="Detalle de solicitud">
          Recuperación requerida desde la bandeja autenticada.
        </OwnerHeading>
        <EmptyState title="La proyección de esta solicitud no está disponible tras recargar o cambiar de sesión.">
          <p className="muted">
            Por contrato, el detalle privado se proyecta desde la bandeja paginada del titular. Vuelve a la bandeja para seleccionar la solicitud <code>{solicitudId}</code>.
          </p>
          <OwnerLink to={ownerRequestsRoute} navigate={session.navigate} className="button primary">
            Ir a la bandeja de solicitudes
          </OwnerLink>
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <OwnerLink className="back-link" to={ownerRequestsRoute} navigate={session.navigate}>
        ← Volver a la bandeja de solicitudes
      </OwnerLink>
      <OwnerHeading title="Detalle de solicitud">
        Solicitud <code>{request.solicitudId}</code> · Solo lectura
      </OwnerHeading>
      <div className="owner-detail-grid">
        <section className="panel">
          <div className="owner-card-top">
            <span className="draft-badge">{request.modalidad === "salon" ? "Salón" : "Recreo"}</span>
            <span className="status-badge status-registered">Registrada</span>
          </div>
          <h2>Datos de la solicitud</h2>
          <dl className="detail-values">
            <div><dt>Identificador</dt><dd><code>{request.solicitudId}</code></dd></div>
            <div><dt>Estado</dt><dd>Registrada</dd></div>
            <div><dt>Modalidad</dt><dd>{request.modalidad === "salon" ? "Salón" : "Recreo"}</dd></div>
            <div><dt>Fecha del evento</dt><dd>{formatCivilDate(request.fechaEvento)}</dd></div>
            <div><dt>Cantidad de asistentes</dt><dd>{request.cantidadPersonas} personas</dd></div>
            <div><dt>Establecimiento</dt><dd><code>{request.establecimientoId}</code></dd></div>
            <div className="full"><dt>Recurso / unidad solicitada</dt><dd><code>{request.unidadId}</code></dd></div>
          </dl>
        </section>

        <section className="panel">
          <h2>Servicios solicitados y alcance</h2>
          {request.serviciosSolicitados.length ? (
            <ul className="plain-list">
              {request.serviciosSolicitados.map((service) => (
                <li key={service}>{service}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">Sin servicios adicionales declarados.</p>
          )}
          <p className="note">
            Esta vista es exclusivamente informativa (solo lectura). Una solicitud en estado <strong>Registrada</strong> es distinta de una reserva confirmada; las acciones de cotización, aceptación o rechazo no están habilitadas en esta versión.
          </p>
        </section>
      </div>
    </>
  );
}
