import { ApiError } from "../api/client";

export function Loading({ text }: { text: string }) {
  return <div className="state" role="status"><span className="spinner" aria-hidden="true" />{text}</div>;
}

export function ReadError({ error, retry, missing }: {
  error: unknown;
  retry: () => void;
  missing?: string;
}) {
  if (missing && error instanceof ApiError && error.status === 404) {
    return <div className="state" role="status">{missing}</div>;
  }
  const invalid = error instanceof ApiError && error.status === 400;
  return (
    <div className="state state-error" role="alert">
      <p>{invalid ? "La API rechazó los parámetros de la consulta." : "No pudimos obtener la información."}</p>
      <button className="button secondary" onClick={retry}>Reintentar consulta</button>
    </div>
  );
}
