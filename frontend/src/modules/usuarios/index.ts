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
export { accountRoute, loginRoute, registerRoute } from "./api/usuarios.api";
export { useOwnerSession } from "./hooks/useOwnerSession";
export { AuthProvider, useUserSession } from "./hooks/useUserSession";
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
