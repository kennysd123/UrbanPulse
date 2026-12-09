import type { Navigate } from "../../../shared/components/OwnerUi";

export type OwnerSession = {
  bearer: string;
  expired: () => void;
  navigate: Navigate;
};

export type OwnerSessionState = {
  bearer: string;
  generation: number;
};

export type UserRole = "cliente" | "propietario" | "administrador";

export type UserPrincipal = {
  usuarioId: string;
  roles: UserRole[];
  correo?: string;
};

export type AuthStatus =
  | "loading"
  | "authenticated"
  | "anonymous"
  | "ended"
  | "logout_uncertain"
  | "unavailable";

export type RegistrationAvailability =
  | "loading"
  | "enabled"
  | "disabled"
  | "indeterminate";

export type SessionNoticeReason = "ended" | "expired" | "logout_uncertain" | "none";
