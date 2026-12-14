import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export { catalogPath, ownerPath, ownerRoute } from "./api/establecimientos.api";
export type { DraftList, PlaceDetail, PlaceResource, PlaceResponse } from "./types/establecimiento";
export { EstablishmentSelector } from "./components/EstablishmentSelector";
export { OwnerEstablishmentSelector } from "./components/OwnerEstablishmentSelector";
export {
  OwnerEstablishmentProvider,
  useOptionalOwnerEstablishmentContext,
  useOwnerEstablishmentContext,
  type OwnerEstablishmentContextValue,
} from "./context/OwnerEstablishmentContext";
export {
  ConfirmModal,
  M02Icon,
} from "./components/M02Ui";
export { useIdentityIsolation } from "./hooks/useIdentityIsolation";
export {
  getAdminEstablishmentHttps,
  getOwnerEstablishmentHttps,
  getPublicEstablishmentHttps,
  isUncertainM02MutationError,
  listAdminEstablishmentsHttps,
  listOwnerEstablishmentsHttps,
  M02HttpError,
  patchAdminEstablishmentAdminStateHttps,
  patchOwnerEstablishmentHttps,
  postAdminEstablishmentObservationHttps,
  transitionAdminEstablishmentHttps,
} from "./api/establecimientos.https.api";
export {
  centimosToSolesInput,
  formatAdelantoResumen,
  formatCentimosSoles,
  formatLimaReadable,
  formatModalidadPagoLabel,
  pbToPorcentajeInput,
  porcentajeInputToPb,
  solesInputToCentimos,
  type AdelantoConfigGras,
  type FranjaTarifaGras,
  type ModalidadPagoGras,
} from "./api/politicaComercialGras.https.api";
export {
  formatM02Categoria,
  formatM02Distrito,
  M02_ESTADOS,
  isValidEstablishmentId,
  type M02AdministracionDetalle,
  type M02AdminRevisionQuery,
  type M02CambioEstadoAdministrativo,
  type M02Categoria,
  type M02ColeccionPropia,
  type M02ColeccionRevision,
  type M02Distrito,
  type M02EstadoAdministrativo,
  type M02EstadoPublicacion,
  type M02Ficha,
  type M02HorarioAtencion,
  type M02Navegacion,
  type M02Observacion,
  type M02Propia,
  type M02RecursoPublico,
  type M02ResultadoEstadoAdministrativo,
  type M02Resumen,
  type M02Revision,
  type M02TitularResumen,
} from "./types/establecimiento.https";
export {
  limitesGaleriaPorDefecto,
  MultimediaHttpError,
  type DraftPhotoItem,
  type DraftPhotoStatus,
  type M02EntidadGaleria,
  type M02Fotografia,
  type M02FotografiaGaleria,
  type M02Galeria,
  type M02LimitesGaleria,
  type M02OrganizarGaleriaInput,
  type M02ReferenciaGaleria,
  type M02ResultadoCargaFotografia,
} from "./types/multimedia.https";
export {
  buildOwnerGalleryPath,
  classifyMultimediaError,
  deleteOwnerPhotoHttps,
  getOwnerGalleryHttps,
  organizeOwnerGalleryHttps,
  replaceOwnerPhotoHttps,
  uploadOwnerPhotoHttps,
  type MultimediaErrorClassification,
  type UploadPhotoOptions,
} from "./api/multimedia.https.api";
export {
  ejecutarColaFotografiasBorrador,
  eliminarArchivoBorrador,
  formatBytesNatural,
  mapearFotosPorRecursosCreados,
  marcarPortadaBorrador,
  prepararArchivosBorrador,
  reordenarArchivosBorrador,
  revocarUrlsBorrador,
  validarArchivoFotografiaCliente,
  type BatchDraftUploadResult,
  type MultimediaQueuePorts,
} from "./utils/multimediaQueue";
export { PhotoDraftSelector } from "./components/PhotoDraftSelector";
export { PhotoLightboxModal } from "./components/PhotoLightboxModal";
export { ServerPhotoGallerySection } from "./components/ServerPhotoGallerySection";

export const HomePage = lazy(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage })),
);
export const CatalogPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/CatalogPage").then((m) => ({ default: m.CatalogPage })))
  : () => null;
export const PlaceDetailPage = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/PlaceDetailPage").then((m) => ({ default: m.PlaceDetailPage })))
  : () => null;
export const DraftCards = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerDraftsPage").then((m) => ({ default: m.DraftCards })))
  : () => null;
export const DraftEntry = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./pages/OwnerDraftsPage").then((m) => ({ default: m.DraftEntry })))
  : () => null;
export const PublicCatalogPage = lazy(() =>
  import("./pages/PublicCatalogPage").then((m) => ({ default: m.PublicCatalogPage })),
);
export const PublicPlaceDetailPage = lazy(() =>
  import("./pages/PublicPlaceDetailPage").then((m) => ({ default: m.PublicPlaceDetailPage })),
);
export const OwnerHttpsListPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerHttpsListPage").then((m) => ({ default: m.OwnerHttpsListPage })),
);
export const OwnerHttpsFormPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerHttpsFormPage").then((m) => ({ default: m.OwnerHttpsFormPage })),
);
export const OwnerHttpsDetailPage = /* @__PURE__ */ lazy(() =>
  import("./pages/OwnerHttpsDetailPage").then((m) => ({ default: m.OwnerHttpsDetailPage })),
);
export const AdminEstablishmentsPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminEstablishmentsPage").then((m) => ({ default: m.AdminEstablishmentsPage })),
);
export const AdminReviewDetailPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminReviewDetailPage").then((m) => ({ default: m.AdminReviewDetailPage })),
);

export { PublicLocationSection } from "./components/PublicLocationSection";
export { leerFichaPublicaUx03Https } from "./utils/ux03EstablecimientosAdapter";
