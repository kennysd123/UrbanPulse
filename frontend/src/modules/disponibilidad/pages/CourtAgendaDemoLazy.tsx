import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

const LazyCourtAgendaPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./CourtAgendaPage").then((m) => ({ default: m.CourtAgendaPage })))
  : null;

/**
 * Wrapper diferido para aislar `CourtAgendaPage` (y su dependencia
 * `socket.io-client`) del barril de `disponibilidad` y del perfil `https`.
 */
export function CourtAgendaPage(props: { establishmentId: string; resourceId: string }) {
  return LazyCourtAgendaPage ? <LazyCourtAgendaPage {...props} /> : null;
}
