export { ownerResourcesRoute } from "./api/recursos.api";
export { listOwnerResourcesHttps, ownerResourcesEntryHttpsRoute, ownerResourcesHttpsRoute } from "./api/recursos.https.api";
export type { M03Recurso } from "./types/recurso.https";
export {
  ResourceDetailPage,
  ResourceFormPage,
  ResourceInventoryPage,
  ResourcesSelectorPage,
} from "./pages/OwnerResourcesPage";
export { OwnerResourcesEntryPage } from "./pages/OwnerResourcesEntryPage";
export { OwnerResourcesHttpsListPage } from "./pages/OwnerResourcesHttpsListPage";
export { OwnerResourceHttpsFormPage } from "./pages/OwnerResourceHttpsFormPage";
export { OwnerResourceHttpsDetailPage } from "./pages/OwnerResourceHttpsDetailPage";
