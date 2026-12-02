import { useEffect } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { ReadError } from "../../../shared/components/States";
import type { OwnerSession } from "../types/session";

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
