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
