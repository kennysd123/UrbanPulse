import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export { courtAgendaRoute, ownerCalendarRoute } from "./api/disponibilidad.api";
export {
  availabilityEntryHttpsRoute,
  describeM04ApiError,
  getOwnerScheduleHttps,
  isUncertainM04Error,
  M04ScheduleConflictError,
  ownerBlocksPreviewHttpsRoute,
  ownerScheduleHttpsRoute,
  putOwnerScheduleHttps,
} from "./api/disponibilidad.https.api";
export {
  occupationsEntryHttpsRoute,
  ownerOccupationsHttpsRoute,
} from "./api/ocupaciones.https.api";
export { CourtAgendaPage } from "./pages/CourtAgendaDemoLazy";

export const CourtAvailabilityPanel = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./components/CourtAvailabilityPanel").then((m) => ({ default: m.CourtAvailabilityPanel })))
  : () => null;
export const CourtAgendaHttpsPage = lazy(() =>
  import("./pages/CourtAgendaHttpsPage").then((m) => ({ default: m.CourtAgendaHttpsPage })),
);
export const OwnerCalendarPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerCalendarPage").then((m) => ({ default: m.OwnerCalendarPage })))
  : () => null;
export const OwnerAvailabilityEntryPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerAvailabilityEntryPage").then((m) => ({ default: m.OwnerAvailabilityEntryPage })),
);
export const OwnerScheduleHttpsPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerScheduleHttpsPage").then((m) => ({ default: m.OwnerScheduleHttpsPage })),
);
export const OwnerBlocksPreviewHttpsPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerBlocksPreviewHttpsPage").then((m) => ({ default: m.OwnerBlocksPreviewHttpsPage })),
);
export const OwnerOccupationsEntryPage = lazy(() =>
  import("./pages/OwnerOccupationsEntryPage").then((m) => ({ default: m.OwnerOccupationsEntryPage })),
);
export const OwnerOccupationsHttpsPage = lazy(() =>
  import("./pages/OwnerOccupationsHttpsPage").then((m) => ({ default: m.OwnerOccupationsHttpsPage })),
);
export const OperacionGrasHttpsPage = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./pages/OperacionGrasHttpsPage").then((m) => ({ default: m.OperacionGrasHttpsPage })))
  : () => null;
