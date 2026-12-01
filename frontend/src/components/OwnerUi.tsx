import { useEffect, type MouseEvent, type ReactNode } from "react";
import { ApiError } from "../api/client";
import { ReadError } from "./States";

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
