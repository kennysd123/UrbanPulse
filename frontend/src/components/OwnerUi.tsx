import { useEffect, useRef, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { ApiError } from "../api/client";
import { ownerPath, type DraftList } from "../api/owner";
import { useRead } from "../api/use-read";
import { categories, districts } from "../api/contracts";
import { Loading, ReadError } from "./States";

export type Navigate = (to: string, notice?: string) => void;
export type OwnerSession = { bearer: string; expired: () => void; navigate: Navigate };

export function OwnerLink({ to, navigate, children, className, active }: {
  to: string; navigate: Navigate; children: ReactNode; className?: string; active?: boolean;
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={follow} className={className} aria-current={active ? "page" : undefined}>{children}</a>;
}

export function PrivateError({ error, retry, session, missing }: {
  error: unknown; retry: () => void; session: OwnerSession; missing?: string;
}) {
  const status = error instanceof ApiError ? error.status : 0;
  const expired = session.expired;
  useEffect(() => { if (status === 401) expired(); }, [status, expired]);

  if (status === 401) return null;
  if (status === 403) return <div className="state state-error" role="alert">Acceso denegado para esta operación.</div>;
  if (status === 503) return <div className="state state-error" role="alert">
    <p>El servicio del propietario no está disponible.</p>
    <button className="button secondary" onClick={retry}>Reintentar consulta</button>
  </div>;
  return <ReadError error={error} retry={retry} missing={missing} />;
}

export function OwnerHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="owner-heading"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}

export function EstablishmentSelector({
  session,
  onSelect,
  selectedId,
  title,
  description,
}: {
  session: OwnerSession;
  onSelect: (id: string) => void;
  selectedId?: string;
  title: string;
  description: string;
}) {
  const { result, retry } = useRead<DraftList>(ownerPath + "?limite=50", session.bearer);
  const inputRef = useRef<HTMLInputElement>(null);

  function submitId(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = inputRef.current?.value.trim();
    if (!value || /\s/.test(value)) return;
    onSelect(value);
  }

  return (
    <section className="panel owner-selector" aria-label={title}>
      <h2>{title}</h2>
      <p className="muted">{description}</p>
      <form className="owner-selector-form" onSubmit={submitId}>
        <label htmlFor="selector-est-id">
          Identificador de establecimiento propio (borrador o publicado)
          <input
            id="selector-est-id"
            ref={inputRef}
            defaultValue={selectedId ?? ""}
            placeholder="Ej. demo-est-cancha-01"
            required
            pattern="\S+"
          />
        </label>
        <button type="submit" className="button primary">Consultar establecimiento</button>
      </form>
      <div className="owner-selector-drafts">
        <h3>Borradores propios</h3>
        {result.status === "loading" && <Loading text="Cargando borradores…" />}
        {result.status === "error" && <PrivateError error={result.error} retry={retry} session={session} />}
        {result.status === "ready" && (result.data.establecimientos.length ? (
          <div className="owner-chip-list">
            {result.data.establecimientos.map((draft) => (
              <button
                key={draft.establecimientoId}
                type="button"
                className={`button ${selectedId === draft.establecimientoId ? "primary" : "secondary"}`}
                onClick={() => onSelect(draft.establecimientoId)}
              >
                {draft.nombrePublico} · {categories[draft.categoria].singular} ({districts[draft.ubicacion.distrito]})
              </button>
            ))}
          </div>
        ) : (
          <p className="muted">No hay borradores registrados; usa un identificador explícito si ya tienes un establecimiento publicado.</p>
        ))}
      </div>
    </section>
  );
}
