import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, writeOwner } from "../../../shared/api/httpClient";
import { OwnerHeading, OwnerLink } from "../../../shared/components/OwnerUi";
import { EmptyState, Loading } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import type { Tariff } from "../../../shared/types/common";
import { formatTariff } from "../../../shared/utils/formatters";
import { EstablishmentSelector } from "../../establecimientos";
import { PrivateError, type OwnerSession } from "../../usuarios";
import {
  ownerResourcesRoute,
  resourceActivateApiPath,
  resourceApiPath,
  resourceDetailRoute,
  resourceEditRoute,
  resourceNewRoute,
  resourcesApiPath,
  resourcesRoute,
} from "../api/recursos.api";
import {
  formatModality,
  type OwnerResource,
  type OwnerResourceChanges,
  type OwnerResourceEnvelope,
  type OwnerResourceInput,
  type OwnerResourceList,
  type ResourceActivationResult,
} from "../types/recurso";

const missingEstablishmentOrResource = "No se encontró el establecimiento o recurso solicitado en tu cuenta.";

export function ResourcesSelectorPage({ session }: { session: OwnerSession }) {
  return (
    <>
      <OwnerHeading title="Recursos propios">
        Selecciona un borrador o ingresa el identificador de un establecimiento publicado propio.
      </OwnerHeading>
      <EstablishmentSelector
        session={session}
        title="Seleccionar establecimiento"
        description="RF08 solo lista borradores propios. Para consultar o registrar recursos de un establecimiento publicado propio, ingresa su identificador y el backend validará la titularidad."
        onSelect={(id) => session.navigate(resourcesRoute(id))}
      />
    </>
  );
}

export function ResourceInventoryPage({
  session,
  establishmentId,
  search,
  notice,
}: {
  session: OwnerSession;
  establishmentId: string;
  search: string;
  notice?: string;
}) {
  const query = new URLSearchParams(search);
  const offset = query.get("desplazamiento") ?? "0";
  const limit = query.get("limite") ?? "6";
  const params = new URLSearchParams({ desplazamiento: offset, limite: limit });
  const { result, retry } = useRead<OwnerResourceList>(
    resourcesApiPath(establishmentId) + "?" + params.toString(),
    session.bearer,
  );

  return (
    <>
      <OwnerLink className="back-link" to={ownerResourcesRoute} navigate={session.navigate}>
        ← Cambiar establecimiento
      </OwnerLink>
      <OwnerHeading title="Inventario de recursos">
        Establecimiento: <code>{establishmentId}</code> · Activos e inactivos registrados.
      </OwnerHeading>
      {notice && <p className="owner-notice" role="status">{notice}</p>}
      <div className="owner-actions">
        <OwnerLink to={resourceNewRoute(establishmentId)} navigate={session.navigate} className="button primary">
          + Nuevo recurso
        </OwnerLink>
        <OwnerLink to={ownerResourcesRoute} navigate={session.navigate} className="button secondary">
          Cambiar establecimiento
        </OwnerLink>
      </div>
      {result.status === "loading" && <Loading text="Cargando recursos del establecimiento…" />}
      {result.status === "error" && (
        <PrivateError error={result.error} retry={retry} session={session} missing={missingEstablishmentOrResource} />
      )}
      {result.status === "ready" && (
        <ResourceInventoryList
          session={session}
          establishmentId={establishmentId}
          data={result.data}
        />
      )}
    </>
  );
}

function ResourceInventoryList({
  session,
  establishmentId,
  data,
}: {
  session: OwnerSession;
  establishmentId: string;
  data: OwnerResourceList;
}) {
  const { recursos, navegacion } = data;
  const next = navegacion.siguienteDesplazamiento;
  const baseRoute = resourcesRoute(establishmentId);
  const pagePath = (offset: number) => `${baseRoute}?limite=${navegacion.limite}&desplazamiento=${offset}`;

  if (!recursos.length && navegacion.desplazamiento === 0) {
    return (
      <EmptyState title="Este establecimiento aún no tiene recursos registrados.">
        <OwnerLink to={resourceNewRoute(establishmentId)} navigate={session.navigate} className="button primary">
          Registrar primer recurso
        </OwnerLink>
      </EmptyState>
    );
  }

  return (
    <>
      <div className="owner-card-grid">
        {recursos.map((resource) => (
          <article className="panel owner-draft-card" key={resource.recursoId}>
            <div className="owner-card-top">
              <span className="draft-badge">{formatModality(resource.modalidad)}</span>
              <span className={resource.activo ? "status-badge status-active" : "status-badge status-inactive"}>
                {resource.activo ? "Activo" : "Inactivo"}
              </span>
            </div>
            <h3>{resource.nombre}</h3>
            <p className="resource-id-line">ID: <code>{resource.recursoId}</code></p>
            {resource.capacidadReferencial !== undefined && (
              <p>Capacidad referencial: {resource.capacidadReferencial} personas</p>
            )}
            {resource.tarifaReferencial && (
              <p>Tarifa referencial: {formatTariff(resource.tarifaReferencial)}</p>
            )}
            <div className="owner-actions">
              <OwnerLink
                className="button secondary"
                to={resourceDetailRoute(establishmentId, resource.recursoId)}
                navigate={session.navigate}
              >
                Ver detalle
              </OwnerLink>
              <OwnerLink
                className="text-link"
                to={resourceEditRoute(establishmentId, resource.recursoId)}
                navigate={session.navigate}
              >
                Editar
              </OwnerLink>
            </div>
          </article>
        ))}
      </div>
      {(navegacion.desplazamiento > 0 || (navegacion.hayMas && next !== null)) && (
        <nav aria-label="Paginación de recursos" className="pagination">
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
        <p className="note" role="status">Se alcanzó el límite de navegación del inventario.</p>
      )}
    </>
  );
}

export function ResourceDetailPage({
  session,
  establishmentId,
  resourceId,
  notice,
}: {
  session: OwnerSession;
  establishmentId: string;
  resourceId: string;
  notice?: string;
}) {
  const { result, retry } = useRead<OwnerResourceEnvelope>(
    resourceApiPath(establishmentId, resourceId),
    session.bearer,
  );
  const [override, setOverride] = useState<OwnerResource>();
  const [actionNotice, setActionNotice] = useState<string | undefined>(notice);
  const [actionError, setActionError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController>(null);

  useEffect(() => () => controller.current?.abort(), []);

  if (result.status === "loading") return <Loading text="Cargando detalle del recurso…" />;
  if (result.status === "error") {
    return <PrivateError error={result.error} retry={retry} session={session} missing={missingEstablishmentOrResource} />;
  }

  const resource = override ?? result.data.recurso;

  async function activate() {
    if (controller.current) return;
    const pending = new AbortController();
    controller.current = pending;
    setBusy(true);
    setActionError(undefined);
    try {
      const response = await writeOwner<ResourceActivationResult>(
        resourceActivateApiPath(establishmentId, resourceId),
        "POST",
        200,
        session.bearer,
        pending.signal,
      );
      if (pending.signal.aborted) return;
      setOverride(response.recurso);
      setActionNotice(
        response.cambioAplicado
          ? "Recurso activado correctamente."
          : "El recurso ya se encontraba activo (cambioAplicado: false).",
      );
    } catch (error) {
      if (pending.signal.aborted) return;
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 401) {
        session.expired();
        return;
      }
      if (status === 403) setActionError("Acceso denegado para activar este recurso.");
      else if (status === 404) setActionError(missingEstablishmentOrResource);
      else if (status === 409) setActionError("Conflicto contractual (409) al activar. Relee el estado confirmado.");
      else if (status === 503) setActionError("Servicio no disponible (503). Relee el recurso antes de reintentar.");
      else setActionError("No se pudo confirmar la activación. Relee el recurso antes de reintentar.");
    } finally {
      controller.current = null;
      if (!pending.signal.aborted) setBusy(false);
    }
  }

  return (
    <>
      <OwnerLink className="back-link" to={resourcesRoute(establishmentId)} navigate={session.navigate}>
        ← Volver al inventario
      </OwnerLink>
      <OwnerHeading title="Detalle del recurso">
        {resource.nombre} · <code>{resource.establecimientoId}</code>
      </OwnerHeading>
      {actionNotice && <p className="owner-notice" role="status">{actionNotice}</p>}
      {actionError && (
        <div className="owner-notice owner-problem" role="alert">
          <p>{actionError}</p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setOverride(undefined);
              setActionError(undefined);
              retry();
            }}
          >
            Releer recurso
          </button>
        </div>
      )}
      <div className="owner-detail-grid">
        <section className="panel">
          <div className="owner-card-top">
            <span className="draft-badge">{formatModality(resource.modalidad)}</span>
            <span className={resource.activo ? "status-badge status-active" : "status-badge status-inactive"}>
              {resource.activo ? "Activo" : "Inactivo"}
            </span>
          </div>
          <h2>{resource.nombre}</h2>
          <dl className="detail-values">
            <div><dt>Identificador</dt><dd><code>{resource.recursoId}</code></dd></div>
            <div><dt>Establecimiento</dt><dd><code>{resource.establecimientoId}</code></dd></div>
            <div><dt>Modalidad derivada</dt><dd>{formatModality(resource.modalidad)}</dd></div>
            <div>
              <dt>Estado operativo</dt>
              <dd>{resource.activo ? "Activo" : "Inactivo"}</dd>
            </div>
          </dl>
          <p className="note">
            El estado <strong>{resource.activo ? "Activo" : "Inactivo"}</strong> indica si el recurso está habilitado en el establecimiento; no equivale a disponibilidad ni ocupación.
          </p>
        </section>

        <section className="panel">
          <h2>Valores referenciales y acciones</h2>
          <dl className="detail-values">
            <div>
              <dt>Capacidad referencial</dt>
              <dd>{resource.capacidadReferencial !== undefined ? `${resource.capacidadReferencial} personas` : "No registrada"}</dd>
            </div>
            <div className="full">
              <dt>Tarifa referencial</dt>
              <dd>{resource.tarifaReferencial ? formatTariff(resource.tarifaReferencial) : "No registrada"}</dd>
            </div>
          </dl>
          <div className="owner-actions">
            <OwnerLink
              className="button secondary"
              to={resourceEditRoute(establishmentId, resourceId)}
              navigate={session.navigate}
            >
              Editar recurso
            </OwnerLink>
            {!resource.activo && (
              <button type="button" className="button primary" disabled={busy} onClick={activate}>
                {busy ? "Activando…" : "Activar recurso"}
              </button>
            )}
          </div>
          {resource.activo && (
            <p className="note">
              Los recursos activos no cuentan con desactivación efectiva en esta versión.
            </p>
          )}
        </section>
      </div>
    </>
  );
}

export function ResourceFormPage({
  session,
  establishmentId,
  resourceId,
}: {
  session: OwnerSession;
  establishmentId: string;
  resourceId?: string;
}) {
  if (!resourceId) return <ResourceForm session={session} establishmentId={establishmentId} />;
  return <ExistingResourceForm session={session} establishmentId={establishmentId} resourceId={resourceId} />;
}

function ExistingResourceForm({
  session,
  establishmentId,
  resourceId,
}: {
  session: OwnerSession;
  establishmentId: string;
  resourceId: string;
}) {
  const { result, retry } = useRead<OwnerResourceEnvelope>(
    resourceApiPath(establishmentId, resourceId),
    session.bearer,
  );
  if (result.status === "loading") return <Loading text="Cargando datos del recurso…" />;
  if (result.status === "error") {
    return <PrivateError error={result.error} retry={retry} session={session} missing={missingEstablishmentOrResource} />;
  }
  return <ResourceForm session={session} establishmentId={establishmentId} existing={result.data.recurso} />;
}

function parseResourceForm(values: FormData, includeTariff: boolean): OwnerResourceInput | string {
  const nombre = String(values.get("nombre") ?? "").trim();
  if (!nombre) return "El nombre del recurso es obligatorio.";

  const capacityRaw = String(values.get("capacidad") ?? "").trim();
  let capacidadReferencial: number | undefined;
  if (capacityRaw) {
    const parsed = Number(capacityRaw);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return "La capacidad referencial debe ser un entero positivo (mínimo 1).";
    }
    capacidadReferencial = parsed;
  }

  let tarifaReferencial: Tariff | undefined;
  if (includeTariff) {
    const concepto = String(values.get("concepto") ?? "").trim();
    const montoRaw = String(values.get("monto") ?? "").trim();
    const criterio = String(values.get("criterio") ?? "");
    if (!concepto || !montoRaw || (criterio !== "por_hora" && criterio !== "por_evento" && criterio !== "por_persona")) {
      return "Completa todos los campos de la tarifa referencial (concepto, monto y criterio).";
    }
    const montoNumber = Number(montoRaw);
    if (!Number.isFinite(montoNumber) || montoNumber < 0) {
      return "El monto de la tarifa debe ser un número mayor o igual a 0.";
    }
    tarifaReferencial = {
      concepto,
      montoCentimos: Math.round(montoNumber * 100),
      moneda: "PEN",
      criterio,
    };
  }

  return {
    nombre,
    ...(capacidadReferencial !== undefined ? { capacidadReferencial } : {}),
    ...(tarifaReferencial ? { tarifaReferencial } : {}),
  };
}

function diffResource(previous: OwnerResource, next: OwnerResourceInput): OwnerResourceChanges {
  const changes: OwnerResourceChanges = {};
  if (previous.nombre !== next.nombre) changes.nombre = next.nombre;
  if (previous.capacidadReferencial !== next.capacidadReferencial) {
    changes.capacidadReferencial = next.capacidadReferencial ?? null;
  }
  const prevT = previous.tarifaReferencial;
  const nextT = next.tarifaReferencial;
  const tariffChanged =
    Boolean(prevT) !== Boolean(nextT) ||
    (prevT &&
      nextT &&
      (prevT.concepto !== nextT.concepto ||
        prevT.montoCentimos !== nextT.montoCentimos ||
        prevT.moneda !== nextT.moneda ||
        prevT.criterio !== nextT.criterio));
  if (tariffChanged) {
    changes.tarifaReferencial = nextT ?? null;
  }
  return changes;
}

function ResourceForm({
  session,
  establishmentId,
  existing,
}: {
  session: OwnerSession;
  establishmentId: string;
  existing?: OwnerResource;
}) {
  const [includeTariff, setIncludeTariff] = useState(Boolean(existing?.tarifaReferencial));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const controller = useRef<AbortController>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controller.current) return;

    const parsed = parseResourceForm(new FormData(event.currentTarget), includeTariff);
    if (typeof parsed === "string") {
      setMessage(parsed);
      return;
    }

    const body = existing ? diffResource(existing, parsed) : parsed;
    if (!Object.keys(body).length) {
      setMessage("Aún no hay cambios para guardar.");
      return;
    }

    const pending = new AbortController();
    controller.current = pending;
    setBusy(true);
    setMessage(undefined);
    try {
      const savedEnvelope = await writeOwner<OwnerResourceEnvelope>(
        existing ? resourceApiPath(establishmentId, existing.recursoId) : resourcesApiPath(establishmentId),
        existing ? "PATCH" : "POST",
        existing ? 200 : 201,
        session.bearer,
        pending.signal,
        body,
      );
      if (pending.signal.aborted) return;
      const saved = savedEnvelope.recurso;
      const notice = existing
        ? "Cambios del recurso guardados."
        : `Recurso registrado como Inactivo (ID: ${saved.recursoId}, modalidad: ${formatModality(saved.modalidad)}).`;
      session.navigate(resourceDetailRoute(establishmentId, saved.recursoId), notice);
    } catch (error) {
      if (pending.signal.aborted) return;
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 401) {
        session.expired();
        return;
      }
      if (status === 403) setMessage("Acceso denegado para esta operación.");
      else if (status === 404) setMessage(missingEstablishmentOrResource);
      else if (status === 409) setMessage("Conflicto contractual (409). Verifica el estado del recurso en su detalle.");
      else if (status === 400 || status === 413 || status === 415) {
        setMessage("La API rechazó los datos. Revisa los campos ingresados.");
      } else if (status === 503) {
        setMessage("Servicio no disponible (503). Consulta el inventario antes de repetir el envío.");
      } else {
        setMessage("No se pudo confirmar el guardado. Consulta el inventario antes de repetir el envío.");
      }
    } finally {
      controller.current = null;
      if (!pending.signal.aborted) setBusy(false);
    }
  }

  const backRoute = existing
    ? resourceDetailRoute(establishmentId, existing.recursoId)
    : resourcesRoute(establishmentId);

  return (
    <>
      <OwnerLink className="back-link" to={backRoute} navigate={session.navigate}>
        ← {existing ? "Volver al detalle" : "Volver al inventario"}
      </OwnerLink>
      <OwnerHeading title={existing ? "Editar recurso" : "Registrar recurso"}>
        Establecimiento: <code>{establishmentId}</code>
        {existing ? ` · Modalidad derivada: ${formatModality(existing.modalidad)}` : " · Alta inicial inactiva; modalidad derivada por backend."}
      </OwnerHeading>
      <form className="panel owner-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="owner-detail-grid">
            <section>
              <h2>Información del recurso</h2>
              <label>
                Nombre del recurso
                <input name="nombre" required defaultValue={existing?.nombre ?? ""} placeholder="Ej. Cancha principal" />
              </label>
              <label>
                Capacidad referencial (personas) <span className="muted">(opcional)</span>
                <input
                  name="capacidad"
                  type="number"
                  min={1}
                  step={1}
                  defaultValue={existing?.capacidadReferencial ?? ""}
                  placeholder="Ej. 10"
                />
              </label>
              <p className="note">
                {existing
                  ? `Estado actual: ${existing.activo ? "Activo" : "Inactivo"}. Para activar un recurso inactivo usa su pantalla de detalle.`
                  : "Todo recurso nuevo se registra en estado Inactivo y hereda la modalidad del establecimiento."}
              </p>
            </section>

            <section>
              <h2>Tarifa referencial</h2>
              <label className="owner-checkbox">
                <input
                  type="checkbox"
                  checked={includeTariff}
                  onChange={(e) => setIncludeTariff(e.target.checked)}
                />
                <span>Incluir tarifa referencial (PEN)</span>
              </label>
              {includeTariff && (
                <>
                  <label>
                    Concepto
                    <input
                      name="concepto"
                      required
                      defaultValue={existing?.tarifaReferencial?.concepto ?? ""}
                      placeholder="Ej. Alquiler por hora"
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label>
                      Monto (S/)
                      <input
                        name="monto"
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        defaultValue={
                          existing?.tarifaReferencial
                            ? (existing.tarifaReferencial.montoCentimos / 100).toFixed(2)
                            : ""
                        }
                        placeholder="50.00"
                      />
                    </label>
                    <label htmlFor="resource-criteria">
                      Criterio
                      <select
                        id="resource-criteria"
                        name="criterio"
                        required
                        defaultValue={existing?.tarifaReferencial?.criterio ?? "por_hora"}
                      >
                        <option value="por_hora">Por hora</option>
                        <option value="por_evento">Por evento</option>
                        <option value="por_persona">Por persona</option>
                      </select>
                    </label>
                  </div>
                </>
              )}
            </section>
          </div>
          {message && <p className="owner-notice owner-problem" role="alert">{message}</p>}
          <div className="owner-actions">
            <button type="submit" className="button primary">
              {busy ? "Guardando…" : existing ? "Guardar cambios" : "Registrar recurso"}
            </button>
            <OwnerLink to={backRoute} navigate={session.navigate} className="button secondary">
              Cancelar
            </OwnerLink>
          </div>
        </fieldset>
      </form>
    </>
  );
}
