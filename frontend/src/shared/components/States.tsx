import type { ReactNode } from "react";
import { ApiError } from "../api/httpClient";

import noResults from "../../assets/states/sin-resultados.webp";
import connectionError from "../../assets/states/error-conexion.webp";

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="state" role="status">
    <img className="state-art" src={noResults} alt="" width="64" height="64" />
    <strong>{title}</strong>{children}
  </div>;
}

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
      {!invalid && <img className="state-art" src={connectionError} alt="" width="64" height="64" />}
      <p>{invalid ? "La API rechazó los parámetros de la consulta." : "No pudimos obtener la información."}</p>
      <button className="button secondary" onClick={retry}>Reintentar consulta</button>
    </div>
  );
}
