import { useCallback, useEffect, useRef, useState } from "react";
import logo from "../../assets/brand/logo-horizontal.png";
import symbol from "../../assets/brand/simbolo.png";
import type { ApiDocument } from "../../shared/api/httpClient";
import { ChunkErrorBoundary } from "../../shared/components/ChunkErrorBoundary";
import { OwnerHeading, OwnerLink, type Navigate } from "../../shared/components/OwnerUi";
import { EmptyState, Loading, ReadError } from "../../shared/components/States";
import { useRead } from "../../shared/hooks/useRead";
import { OwnerCalendarPage, ownerCalendarRoute } from "../../modules/disponibilidad";
import { DraftCards, DraftEntry, ownerPath, ownerRoute, type DraftList } from "../../modules/establecimientos";
import {
  ownerResourcesRoute,
  ResourceDetailPage,
  ResourceFormPage,
  ResourceInventoryPage,
  ResourcesSelectorPage,
} from "../../modules/recursos";
import {
  inboxPath,
  OwnerRequestDetailPage,
  OwnerRequestsInboxPage,
  ownerRequestDetailRoute,
  ownerRequestsRoute,
  type OwnerInbox,
  type OwnerRequestSummary,
} from "../../modules/solicitudes";
import { OwnerLoginView, PrivateError, useOwnerSession, type OwnerSession } from "../../modules/usuarios";
import "./owner.css";

export function OwnerLayout() {
  const [url, setUrl] = useState(() => location.pathname + location.search);
  const { session, expired, startSession, clearSession } = useOwnerSession();
  const [notice, setNotice] = useState<string>();
  const bodyRef = useRef<HTMLElement>(null);
  const focusOnNavigate = useRef(false);
  const { result: contract, retry } = useRead<ApiDocument>("/openapi.json");

  useEffect(() => {
    const onPop = () => {
      setNotice(undefined);
      setUrl(location.pathname + location.search);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (focusOnNavigate.current) {
      bodyRef.current?.focus();
      focusOnNavigate.current = false;
    }
  }, [url]);

  const navigate: Navigate = (to, nextNotice) => {
    focusOnNavigate.current = true;
    if (to !== url) history.pushState(null, "", to);
    setUrl(to);
    setNotice(nextNotice);
  };

  function handleEnter(bearer: string): boolean {
    if (!startSession(bearer)) return false;
    setNotice(undefined);
    return true;
  }

  function handleClearSession(reason: boolean, currentGeneration: number) {
    setNotice(undefined);
    clearSession(reason, currentGeneration);
  }

  const path = url.split("?")[0].replace(/\/$/, "") || "/";
  const published = contract.status === "ready" ? contract.data?.paths : undefined;
  const collections = published?.["/api" + ownerPath];
  const item = published?.["/api" + ownerPath + "/{establecimientoId}"];
  const canUseOwner = Boolean(collections?.get?.responses?.["200"] && collections.post?.responses?.["201"] &&
    item?.get?.responses?.["200"] && item.patch?.responses?.["200"]);
  const resourcesCol = published?.["/api" + ownerPath + "/{establecimientoId}/recursos"];
  const resourceItem = published?.["/api" + ownerPath + "/{establecimientoId}/recursos/{recursoId}"];
  const resourceActivate = published?.["/api" + ownerPath + "/{establecimientoId}/recursos/{recursoId}/activar"];
  const showResources = Boolean(
    resourcesCol?.get?.responses?.["200"] &&
    resourcesCol?.post?.responses?.["201"] &&
    resourceItem?.get?.responses?.["200"] &&
    resourceItem?.patch?.responses?.["200"] &&
    resourceActivate?.post?.responses?.["200"],
  );
  const showInbox = Boolean(published?.["/api" + inboxPath]?.get?.responses?.["200"]);
  const showCalendar = Boolean(
    published?.["/api" + ownerPath + "/{establecimientoId}/horarios-atencion"]?.get?.responses?.["200"] &&
    published?.["/api" + ownerPath + "/{establecimientoId}/recursos/{recursoId}/bloques"]?.get?.responses?.["200"],
  );
  const canEditBlocks = Boolean(
    published?.["/api" + ownerPath + "/{establecimientoId}/recursos/{recursoId}/revisiones-bloques"]?.post?.responses?.["201"],
  );
  const inResources = path === ownerResourcesRoute || /^\/propietario\/establecimientos\/[^/]+\/recursos(?:\/|$)/.test(path);
  const inEstablishments = path.startsWith(ownerRoute) && !inResources;

  return (
    <>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <div className="owner-layout">
        <aside className="owner-sidebar">
          <OwnerLink to="/propietario" navigate={navigate} className="owner-brand">
            <picture><source media="(max-width: 600px)" srcSet={symbol} /><img src={logo} alt="UrbanPulse" width="152" /></picture>
          </OwnerLink>
          <nav aria-label="Navegación del propietario">
            <OwnerLink to="/propietario" navigate={navigate} active={path === "/propietario"}>Panel</OwnerLink>
            <OwnerLink to={ownerRoute} navigate={navigate} active={inEstablishments}>Establecimientos</OwnerLink>
            {showResources && (
              <OwnerLink to={ownerResourcesRoute} navigate={navigate} active={inResources}>Recursos</OwnerLink>
            )}
            {showInbox && (
              <OwnerLink to={ownerRequestsRoute} navigate={navigate} active={path.startsWith(ownerRequestsRoute)}>Solicitudes</OwnerLink>
            )}
            {showCalendar && (
              <OwnerLink to={ownerCalendarRoute} navigate={navigate} active={path === ownerCalendarRoute}>Calendario</OwnerLink>
            )}
            <a href="/">Portal público ↗</a>
          </nav>
          {session && <button className="button secondary owner-logout" onClick={() => handleClearSession(false, session.generation)}>Cerrar acceso</button>}
        </aside>

        <main id="contenido" className="owner-main" tabIndex={-1} ref={bodyRef}>
          <ChunkErrorBoundary resetKey={url}>
            {contract.status === "loading" && <Loading text="Comprobando la API del propietario…" />}
            {contract.status === "error" && <ReadError error={contract.error} retry={retry} />}
            {contract.status === "ready" && !canUseOwner && <EmptyState title="El panel no está habilitado en este entorno." />}
            {canUseOwner && !session && <OwnerLoginView expired={expired} onEnter={handleEnter} />}
            {canUseOwner && session && (
              <OwnerSessionGate
                key={session.generation}
                session={{ bearer: session.bearer, navigate, expired: () => handleClearSession(true, session.generation) }}
                path={path}
                search={url.includes("?") ? url.slice(url.indexOf("?")) : ""}
                notice={notice}
                showResources={showResources}
                showInbox={showInbox}
                showCalendar={showCalendar}
                canEditBlocks={canEditBlocks}
              />
            )}
          </ChunkErrorBoundary>
        </main>
      </div>
    </>
  );
}

function OwnerSessionGate({
  session,
  path,
  search,
  notice,
  showResources,
  showInbox,
  showCalendar,
  canEditBlocks,
}: {
  session: OwnerSession;
  path: string;
  search: string;
  notice?: string;
  showResources: boolean;
  showInbox: boolean;
  showCalendar: boolean;
  canEditBlocks: boolean;
}) {
  const [requestsCache, setRequestsCache] = useState<Record<string, OwnerRequestSummary>>({});
  const cacheRequests = useCallback((items: OwnerRequestSummary[]) => {
    setRequestsCache((prev) => {
      const next = { ...prev };
      for (const item of items) next[item.solicitudId] = item;
      return next;
    });
  }, []);

  const access = useRead<DraftList>(ownerPath + "?limite=1", session.bearer);
  if (access.result.status === "loading") return <Loading text="Verificando credencial…" />;
  if (access.result.status === "error") return <PrivateError error={access.result.error} retry={access.retry} session={session} />;

  if (path === "/propietario") {
    return (
      <Dashboard
        session={session}
        showResources={showResources}
        showInbox={showInbox}
        showCalendar={showCalendar}
        onRequestsLoaded={cacheRequests}
      />
    );
  }
  if (path === ownerRoute) return <DraftIndex session={session} search={search} />;
  if (path === ownerRoute + "/nuevo") return <DraftEntry key="new" session={session} />;

  if (showResources) {
    if (path === ownerResourcesRoute) return <ResourcesSelectorPage session={session} />;
    const resourceBase = path.match(/^\/propietario\/establecimientos\/([A-Za-z0-9_-]{1,64})\/recursos$/);
    if (resourceBase) {
      return <ResourceInventoryPage key={path + search} session={session} establishmentId={resourceBase[1]} search={search} notice={notice} />;
    }
    const resourceNew = path.match(/^\/propietario\/establecimientos\/([A-Za-z0-9_-]{1,64})\/recursos\/nuevo$/);
    if (resourceNew) {
      return <ResourceFormPage key={path} session={session} establishmentId={resourceNew[1]} />;
    }
    const resourceDetail = path.match(/^\/propietario\/establecimientos\/([A-Za-z0-9_-]{1,64})\/recursos\/([A-Za-z0-9_-]{1,64})(\/editar)?$/);
    if (resourceDetail) {
      if (resourceDetail[3]) {
        return <ResourceFormPage key={path} session={session} establishmentId={resourceDetail[1]} resourceId={resourceDetail[2]} />;
      }
      return <ResourceDetailPage key={path} session={session} establishmentId={resourceDetail[1]} resourceId={resourceDetail[2]} notice={notice} />;
    }
  }

  if (showInbox) {
    if (path === ownerRequestsRoute) {
      return <OwnerRequestsInboxPage key={path + search} session={session} search={search} onLoaded={cacheRequests} />;
    }
    const reqDetail = path.match(/^\/propietario\/solicitudes\/([^/]+)$/);
    if (reqDetail) {
      const solicitudId = decodeURIComponent(reqDetail[1]);
      return <OwnerRequestDetailPage session={session} solicitudId={solicitudId} request={requestsCache[solicitudId]} />;
    }
  }

  if (showCalendar && path === ownerCalendarRoute) {
    return <OwnerCalendarPage session={session} search={search} canEditBlocks={canEditBlocks} />;
  }

  const item = path.slice(ownerRoute.length).match(/^\/([A-Za-z0-9_-]{1,64})(\/editar)?$/);
  if (path.startsWith(ownerRoute + "/") && item) {
    return <DraftEntry key={path} session={session} id={item[1]} edit={Boolean(item[2])} notice={notice} />;
  }
  return <EmptyState title="Página del propietario no encontrada." />;
}

function Dashboard({
  session,
  showResources,
  showInbox,
  showCalendar,
  onRequestsLoaded,
}: {
  session: OwnerSession;
  showResources: boolean;
  showInbox: boolean;
  showCalendar: boolean;
  onRequestsLoaded: (items: OwnerRequestSummary[]) => void;
}) {
  return (
    <>
      <OwnerHeading title="Centro de gestión del propietario">Consulta tus borradores, recursos propios, solicitudes de evento y calendario.</OwnerHeading>
      <div className="owner-actions">
        <OwnerLink to={ownerRoute + "/nuevo"} navigate={session.navigate} className="button primary">Nuevo establecimiento</OwnerLink>
        <OwnerLink to={ownerRoute} navigate={session.navigate} className="button secondary">Mis establecimientos</OwnerLink>
        {showResources && <OwnerLink to={ownerResourcesRoute} navigate={session.navigate} className="button secondary">Recursos propios</OwnerLink>}
        {showInbox && <OwnerLink to={ownerRequestsRoute} navigate={session.navigate} className="button secondary">Solicitudes</OwnerLink>}
        {showCalendar && <OwnerLink to={ownerCalendarRoute} navigate={session.navigate} className="button secondary">Calendario</OwnerLink>}
      </div>
      <div className="owner-dashboard">
        <section aria-labelledby="dashboard-drafts">
          <h2 id="dashboard-drafts">Mis borradores</h2>
          <DraftListSection session={session} path={ownerPath + "?limite=3"} />
        </section>
        {showInbox && <InboxPreview session={session} onLoaded={onRequestsLoaded} />}
      </div>
    </>
  );
}

function InboxPreview({
  session,
  onLoaded,
}: {
  session: OwnerSession;
  onLoaded: (items: OwnerRequestSummary[]) => void;
}) {
  const { result, retry } = useRead<OwnerInbox>(inboxPath + "?limite=3", session.bearer);
  useEffect(() => {
    if (result.status === "ready") onLoaded(result.data.solicitudes);
  }, [result, onLoaded]);

  return (
    <section aria-labelledby="dashboard-inbox">
      <div className="section-heading">
        <h2 id="dashboard-inbox">Solicitudes propias</h2>
        <OwnerLink to={ownerRequestsRoute} navigate={session.navigate} className="text-link">Ver bandeja →</OwnerLink>
      </div>
      {result.status === "loading" && <Loading text="Cargando solicitudes propias…" />}
      {result.status === "error" && <PrivateError error={result.error} retry={retry} session={session} />}
      {result.status === "ready" && (result.data.solicitudes.length
        ? <ul className="panel plain-list">{result.data.solicitudes.map((request) => (
          <li key={request.solicitudId}>
            <div className="owner-card-top">
              <strong>{request.modalidad === "salon" ? "Salón" : "Recreo"} · Registrada</strong>
              <OwnerLink to={ownerRequestDetailRoute(request.solicitudId)} navigate={session.navigate} className="text-link">Ver</OwnerLink>
            </div>
            <p>{request.fechaEvento.dia}/{request.fechaEvento.mes}/{request.fechaEvento.anio} · {request.cantidadPersonas} asistentes</p>
          </li>
        ))}</ul>
        : <EmptyState title="Aún no hay solicitudes propias." />)}
    </section>
  );
}

function DraftIndex({ session, search }: { session: OwnerSession; search: string }) {
  const query = new URLSearchParams(search);
  const offset = query.get("desplazamiento") ?? "0";
  const limit = query.get("limite") ?? "6";
  const params = new URLSearchParams({ desplazamiento: offset, limite: limit });
  return (
    <>
      <OwnerHeading title="Mis establecimientos">Consulta y edita tus borradores.</OwnerHeading>
      <div className="owner-actions">
        <OwnerLink to={ownerRoute + "/nuevo"} navigate={session.navigate} className="button primary">Nuevo establecimiento</OwnerLink>
      </div>
      <DraftListSection session={session} path={ownerPath + "?" + params.toString()} paging />
    </>
  );
}

function DraftListSection({ session, path, paging }: { session: OwnerSession; path: string; paging?: boolean }) {
  const { result, retry } = useRead<DraftList>(path, session.bearer);
  if (result.status === "loading") return <Loading text="Cargando borradores…" />;
  if (result.status === "error") return <PrivateError error={result.error} retry={retry} session={session} />;
  const navigation = result.data.navegacion;
  const next = navigation.siguienteDesplazamiento;
  const pagePath = (offset: number) => ownerRoute + "?limite=" + navigation.limite + "&desplazamiento=" + offset;
  return <>
    <DraftCards drafts={result.data.establecimientos} navigate={session.navigate} />
    {paging && (navigation.desplazamiento > 0 || (navigation.hayMas && next !== null)) && (
      <nav aria-label="Paginación de borradores" className="pagination">
        {navigation.desplazamiento > 0 && <OwnerLink to={pagePath(Math.max(0, navigation.desplazamiento - navigation.limite))} navigate={session.navigate} className="button secondary">← Anterior</OwnerLink>}
        {navigation.hayMas && next !== null && <OwnerLink to={pagePath(next)} navigate={session.navigate} className="button secondary">Siguiente →</OwnerLink>}
      </nav>
    )}
    {paging && navigation.limiteNavegacionAlcanzado && <p className="note" role="status">Se alcanzó el límite del listado.</p>}
  </>;
}
