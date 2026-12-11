import { useEffect, type ReactNode } from "react";
import { Loading } from "../shared/components/States";
import { useOptionalOwnerEstablishmentContext } from "../modules/establecimientos";

/**
 * UX02 R3 (OBS-VP-12): si el panel ya tiene un establecimiento activo, la entrada de una sección abre directamente
 * esa sección del establecimiento. El activo procede del contexto del propietario, que solo lo resuelve entre los
 * establecimientos propios devueltos por el backend (no basta un identificador guardado en el navegador). Sin
 * establecimiento activo se muestra la selección de la sección. Reemplaza la entrada del historial para que «Atrás»
 * no vuelva a la entrada.
 */
export function EntradaEstablecimientoActivo({
  rutaDe,
  onReplace,
  children,
}: {
  rutaDe: (establecimientoId: string) => string;
  onReplace: (to: string) => void;
  children: ReactNode;
}) {
  const ctx = useOptionalOwnerEstablishmentContext();
  const activo = ctx && ctx.status === "authenticated" && ctx.isAuthorized && !ctx.operationsSuspended
    ? ctx.selectedEstablishment
    : null;
  const destino = activo ? rutaDe(activo.establecimientoId) : null;

  useEffect(() => {
    if (destino) onReplace(destino);
  }, [destino, onReplace]);

  if (destino || (ctx && ctx.loading && !ctx.selectedEstablishment)) {
    return <Loading text="Abriendo tu establecimiento activo…" />;
  }
  return <>{children}</>;
}
