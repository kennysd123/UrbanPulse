import { lazy } from "react";

export type {
  AuthStatus,
  OwnerSession,
  OwnerSessionState,
  RegistrationAvailability,
  SessionNoticeReason,
  UserPrincipal,
  UserRole,
} from "./types/session";
export type {
  Adm01Distrito,
  CambioEstadoUsuarioEntrada,
  DecisionSolicitudEntrada,
  EstadoAcreditacionTecnica,
  EstadoCuentaAdmin,
  EstadoSolicitudPropietario,
  ResumenAdmin,
  SolicitudAdmin,
  SolicitudesAdminLista,
  SolicitudesAdminQuery,
  SolicitudPropietario,
  SolicitudPropietarioEntrada,
  UsuarioAdmin,
  UsuarioAdminDetalle,
  UsuarioEstablecimientoTitular,
  UsuarioEventoAdmin,
  UsuariosAdminLista,
  UsuariosAdminQuery,
} from "./types/adm01.https";
export { ADM01_DISTRITOS, Adm01HttpError, formatAdm01Distrito } from "./types/adm01.https";
export { accountRoute, loginRoute, registerRoute } from "./api/usuarios.api";
export {
  adminHomeRoute,
  adminOwnerRequestDetailRoute,
  adminOwnerRequestsRoute,
  adminUserDetailRoute,
  adminUsersRoute,
  decideAdminOwnerRequestHttps,
  describeAdm01HttpError,
  getAdminOwnerRequestHttps,
  getAdminSummaryHttps,
  getAdminUserHttps,
  isUncertainAdm01Error,
  isValidAdm01Id,
  listAdminOwnerRequestsHttps,
  listAdminUsersHttps,
  listMyOwnerRoleRequestsHttps,
  patchAdminUserStateHttps,
  postOwnerRoleRequestHttps,
} from "./api/adm01Usuarios.https.api";
export { useOwnerSession } from "./hooks/useOwnerSession";
export { AuthProvider, useUserSession } from "./hooks/useUserSession";
export { AdminActionModal } from "./components/AdminActionModal";
export { OwnerRoleRequestSection, validateOwnerRoleRequestDraft } from "./components/OwnerRoleRequestSection";
export { PrivateError } from "./components/PrivateError";
export { SessionStatusBanner } from "./components/SessionStatusBanner";

export const OwnerLoginView = /* @__PURE__ */ lazy(() =>
  import("./components/OwnerLoginView").then((m) => ({ default: m.OwnerLoginView })),
);
export const LoginPage = /* @__PURE__ */ lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
export const RegisterPage = /* @__PURE__ */ lazy(() =>
  import("./pages/RegisterPage").then((m) => ({ default: m.RegisterPage })),
);
export const AccountPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AccountPage").then((m) => ({ default: m.AccountPage })),
);
export const AdminSummaryPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminSummaryPage").then((m) => ({ default: m.AdminSummaryPage })),
);
export const AdminUsersPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage })),
);
export const AdminUserDetailPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminUserDetailPage").then((m) => ({ default: m.AdminUserDetailPage })),
);
export const AdminOwnerRequestsPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminOwnerRequestsPage").then((m) => ({ default: m.AdminOwnerRequestsPage })),
);
export const AdminOwnerRequestDetailPage = /* @__PURE__ */ lazy(() =>
  import("./pages/AdminOwnerRequestDetailPage").then((m) => ({ default: m.AdminOwnerRequestDetailPage })),
);
