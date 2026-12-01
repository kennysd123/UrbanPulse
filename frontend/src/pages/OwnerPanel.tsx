import { useEffect, useRef, useState, type FormEvent } from "react";
import { OwnerHeading, OwnerLink, PrivateError, type Navigate, type OwnerSession } from "../components/OwnerUi";
import { inboxPath, ownerPath, ownerRoute, type DraftList, type OwnerInbox } from "../api/owner";
import { useRead } from "../api/use-read";
import logo from "../assets/brand/logo-horizontal.png";
import symbol from "../assets/brand/simbolo.png";
import accessArt from "../assets/states/inicio-sesion.webp";
import { EmptyState, Loading, ReadError } from "../components/States";
import { DraftCards, DraftEntry } from "./OwnerDrafts";
import "./owner.css";

type ApiDocument = { paths?: Record<string, Record<string, { responses?: Record<string, object> }>> };

export function OwnerPanel() {
  const [url, setUrl] = useState(() => location.pathname + location.search);
  const [session, setSession] = useState<{ bearer: string; generation: number }>();
  const [expired, setExpired] = useState(false);
  const [notice, setNotice] = useState<string>();
  const generation = useRef(0);
  const bodyRef = useRef<HTMLElement>(null);
  const secret = useRef<HTMLInputElement>(null);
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

  function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const bearer = secret.current?.value.trim();
    if (!bearer || !secret.current || /\s/.test(bearer)) return;
    secret.current.value = "";
    setExpired(false);
    setNotice(undefined);
    setSession({ bearer, generation: ++generation.current });
  }

  function clearSession(reason: boolean, currentGeneration: number) {
    if (currentGeneration !== generation.current) return;
    generation.current++;
    setSession(undefined);
    setNotice(undefined);
    setExpired(reason);
  }

  const path = url.split("?")[0].replace(/\/$/, "") || "/";
  const published = contract.status === "ready" ? contract.data?.paths : undefined;
  const collections = published?.["/api" + ownerPath];
  const item = published?.["/api" + ownerPath + "/{establecimientoId}"];
  const canUseOwner = Boolean(collections?.get?.responses?.["200"] && collections.post?.responses?.["201"] &&
    item?.get?.responses?.["200"] && item.patch?.responses?.["200"]);
  const showInbox = Boolean(published?.["/api" + inboxPath]?.get?.responses?.["200"]);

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
            <OwnerLink to={ownerRoute} navigate={navigate} active={path.startsWith(ownerRoute)}>Establecimientos</OwnerLink>
            <a href="/">Portal público ↗</a>
          </nav>
          {session && <button className="button secondary owner-logout" onClick={() => clearSession(false, session.generation)}>Cerrar acceso</button>}
        </aside>

        <main id="contenido" className="owner-main" tabIndex={-1} ref={bodyRef}>
          {contract.status === "loading" && <Loading text="Comprobando la API del propietario…" />}
          {contract.status === "error" && <ReadError error={contract.error} retry={retry} />}
          {contract.status === "ready" && !canUseOwner && <EmptyState title="El panel no está habilitado en este entorno." />}
          {canUseOwner && !session && (
            <section className="panel owner-access">
              <img src={accessArt} alt="" width="88" height="88" />
              <h1>Acceso del propietario</h1>
              <p>Usa una credencial temporal de la demostración.</p>
              {expired && <p role="alert">La credencial es inválida o ha caducado.</p>}
              <form onSubmit={enter}>
                <label htmlFor="owner-access">Credencial temporal</label>
                <input id="owner-access" ref={secret} type="password" autoComplete="off" required pattern={"\\S+"} />
                <button className="button primary">Entrar al panel</button>
              </form>
            </section>
          )}
          {canUseOwner && session && (
            <OwnerSessionGate
              key={session.generation}
              session={{ bearer: session.bearer, navigate, expired: () => clearSession(true, session.generation) }}
              path={path}
              search={url.includes("?") ? url.slice(url.indexOf("?")) : ""}
              notice={notice}
              showInbox={showInbox}
            />
          )}
        </main>
      </div>
    </>
  );
}

function OwnerSessionGate({ session, path, search, notice, showInbox }: {
  session: OwnerSession; path: string; search: string; notice?: string; showInbox: boolean;
}) {
  const access = useRead<DraftList>(ownerPath + "?limite=1", session.bearer);
  if (access.result.status === "loading") return <Loading text="Verificando credencial…" />;
  if (access.result.status === "error") return <PrivateError error={access.result.error} retry={access.retry} session={session} />;

  if (path === "/propietario") return <Dashboard session={session} showInbox={showInbox} />;
  if (path === ownerRoute) return <DraftIndex session={session} search={search} />;
  if (path === ownerRoute + "/nuevo") return <DraftEntry key="new" session={session} />;
  const item = path.slice(ownerRoute.length).match(/^\/([A-Za-z0-9_-]{1,64})(\/editar)?$/);
  if (path.startsWith(ownerRoute + "/") && item) {
    return <DraftEntry key={path} session={session} id={item[1]} edit={Boolean(item[2])} notice={notice} />;
  }
  return <EmptyState title="Página del propietario no encontrada." />;
}

function Dashboard({ session, showInbox }: { session: OwnerSession; showInbox: boolean }) {
  return (
    <>
      <OwnerHeading title="Centro de gestión del propietario">Consulta tus borradores y solicitudes de evento.</OwnerHeading>
      <div className="owner-actions">
        <OwnerLink to={ownerRoute + "/nuevo"} navigate={session.navigate} className="button primary">Nuevo establecimiento</OwnerLink>
        <OwnerLink to={ownerRoute} navigate={session.navigate} className="button secondary">Mis establecimientos</OwnerLink>
      </div>
      <div className="owner-dashboard">
        <section aria-labelledby="dashboard-drafts">
          <h2 id="dashboard-drafts">Mis borradores</h2>
          <DraftListSection session={session} path={ownerPath + "?limite=3"} />
        </section>
        {showInbox && <InboxPreview session={session} />}
      </div>
    </>
  );
}

function InboxPreview({ session }: { session: OwnerSession }) {
  const { result, retry } = useRead<OwnerInbox>(inboxPath + "?limite=3", session.bearer);
  return (
    <section aria-labelledby="dashboard-inbox">
      <h2 id="dashboard-inbox">Solicitudes propias</h2>
      {result.status === "loading" && <Loading text="Cargando solicitudes propias…" />}
      {result.status === "error" && <PrivateError error={result.error} retry={retry} session={session} />}
      {result.status === "ready" && (result.data.solicitudes.length
        ? <ul className="panel plain-list">{result.data.solicitudes.map((request) => (
          <li key={request.solicitudId}>
            <strong>{request.modalidad === "salon" ? "Salón" : "Recreo"} · Registrada</strong>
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
