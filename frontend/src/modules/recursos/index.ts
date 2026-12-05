import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export { ownerResourcesRoute } from "./api/recursos.api";
export { listOwnerResourcesHttps, ownerResourcesEntryHttpsRoute, ownerResourcesHttpsRoute } from "./api/recursos.https.api";
export {
  getSpatialConfigurationHttps,
  ownerSpatialHttpsRoute,
  spatialEntryHttpsRoute,
} from "./api/espacio.https.api";
export type { CF01Espacio } from "./types/espacio.https";
export type { M03Recurso } from "./types/recurso.https";

export const ResourceDetailPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerResourcesPage").then((m) => ({ default: m.ResourceDetailPage })))
  : () => null;
export const ResourceFormPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerResourcesPage").then((m) => ({ default: m.ResourceFormPage })))
  : () => null;
export const ResourceInventoryPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerResourcesPage").then((m) => ({ default: m.ResourceInventoryPage })))
  : () => null;
export const ResourcesSelectorPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerResourcesPage").then((m) => ({ default: m.ResourcesSelectorPage })))
  : () => null;
export const OwnerResourcesEntryPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerResourcesEntryPage").then((m) => ({ default: m.OwnerResourcesEntryPage })),
);
export const OwnerResourcesHttpsListPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerResourcesHttpsListPage").then((m) => ({ default: m.OwnerResourcesHttpsListPage })),
);
export const OwnerResourceHttpsFormPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerResourceHttpsFormPage").then((m) => ({ default: m.OwnerResourceHttpsFormPage })),
);
export const OwnerResourceHttpsDetailPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerResourceHttpsDetailPage").then((m) => ({ default: m.OwnerResourceHttpsDetailPage })),
);
export const OwnerSpatialEntryPage = lazy(() =>
  import("./pages/OwnerSpatialEntryPage").then((m) => ({ default: m.OwnerSpatialEntryPage })),
);
export const OwnerSpatialConfigHttpsPage = lazy(() =>
  import("./pages/OwnerSpatialConfigHttpsPage").then((m) => ({ default: m.OwnerSpatialConfigHttpsPage })),
);
