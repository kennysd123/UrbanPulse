import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export { inboxPath, ownerRequestDetailRoute, ownerRequestsRoute } from "./api/solicitudes.api";
export type { OwnerInbox, OwnerRequestSummary } from "./types/solicitud";

export const EventRequestPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/EventRequestPage").then((m) => ({ default: m.EventRequestPage })))
  : () => null;
export const RequestDetailPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/RequestDetailPage").then((m) => ({ default: m.RequestDetailPage })))
  : () => null;
export const OwnerRequestDetailPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerRequestsPage").then((m) => ({ default: m.OwnerRequestDetailPage })))
  : () => null;
export const OwnerRequestsInboxPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerRequestsPage").then((m) => ({ default: m.OwnerRequestsInboxPage })))
  : () => null;
