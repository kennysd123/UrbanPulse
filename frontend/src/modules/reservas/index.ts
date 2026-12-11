import { lazy } from "react";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

export {
  detalleReservaGrasRoute,
  leerEnfoqueReservaPropietario,
  misReservasGrasRoute,
  ownerReservaGrasEnfocadaRoute,
  ownerReservasGrasEntryRoute,
  ownerReservasGrasRoute,
  type EnfoqueReservaPropietario,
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

/** UX02 R3: importes de una Reserva seleccionada en la agenda operativa (composición en la aplicación). */
export const ResumenReservaAgenda = __URBANPULSE_PROFILE__ === "https"
  ? lazy(() => import("./components/ResumenReservaAgenda").then((m) => ({ default: m.ResumenReservaAgenda })))
  : () => null;
