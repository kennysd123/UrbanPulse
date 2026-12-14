import type { M02Ficha } from "../../establecimientos";
import type { IdentificacionReservaGras } from "../types/reservasGras.https";
import { coordenadasReserva } from "./identificacionReserva";

// M05 devuelve datos actuales, pero solo M02 publica el par confirmado.
export function destinoReserva(
  id: string,
  ident: IdentificacionReservaGras | null | undefined,
  ficha?: Pick<M02Ficha, "establecimientoId" | "ubicacion">,
) {
  const est = ident?.establecimiento;
  const punto = est?.coordenadas;
  if (!id || ident?.fuente !== "datos_actuales" || !est || !punto || !coordenadasReserva(ident)
    || ficha?.establecimientoId !== id) return undefined;
  const actual = ficha.ubicacion;
  if (actual?.distrito !== est.distrito || actual.direccionCivil !== est.direccion
    || (actual.referencia ?? "") !== (est.referencia ?? "")
    || actual.coordenadas?.latitud !== punto.latitud || actual.coordenadas.longitud !== punto.longitud) {
    return undefined;
  }
  return punto;
}
