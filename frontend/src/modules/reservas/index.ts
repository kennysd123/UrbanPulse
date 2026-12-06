import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export {
  detalleReservaGrasRoute,
  misReservasGrasRoute,
  ownerReservasGrasEntryRoute,
  ownerReservasGrasRoute,
} from "./api/reservasGras.https.api";

export const MisReservasGrasHttpsPage = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./pages/MisReservasGrasHttpsPage").then((m) => ({ default: m.MisReservasGrasHttpsPage })))
  : () => null;

export const DetalleReservaGrasHttpsPage = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./pages/DetalleReservaGrasHttpsPage").then((m) => ({ default: m.DetalleReservaGrasHttpsPage })))
  : () => null;

export const OwnerReservasGrasEntryPage = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./pages/OwnerReservasGrasEntryPage").then((m) => ({ default: m.OwnerReservasGrasEntryPage })))
  : () => null;

export const OwnerReservasGrasHttpsPage = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./pages/OwnerReservasGrasHttpsPage").then((m) => ({ default: m.OwnerReservasGrasHttpsPage })))
  : () => null;
