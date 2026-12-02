import { useRef, type FormEvent } from "react";
import { Loading } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import { PrivateError, type OwnerSession } from "../../usuarios";
import { ownerPath } from "../api/establecimientos.api";
import { categories, districts, type DraftList } from "../types/establecimiento";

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
