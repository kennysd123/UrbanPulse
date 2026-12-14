import { useEffect, useState } from "react";
import type { IdentificacionReservaGras } from "../types/reservasGras.https";
import { coordenadasReserva, type FormatoDistrito } from "../utils/identificacionReserva";
import { UbicacionReserva } from "./UbicacionReserva";
import { PublicLocationSection, leerFichaPublicaUx03Https, type M02Distrito, type M02Ficha } from "../../establecimientos";
import { destinoReserva } from "../utils/destinoReserva";

export function UbicacionDetalleReserva({
  establecimientoId, identificacion, formatoDistrito, testId,
}: {
  establecimientoId: string;
  identificacion: IdentificacionReservaGras | null | undefined;
  formatoDistrito: FormatoDistrito;
  testId?: string;
}) {
  const est = identificacion?.establecimiento;
  const coordenadas = coordenadasReserva(identificacion);
  const [ficha, setFicha] = useState<M02Ficha>();
  useEffect(() => {
    setFicha(undefined);
    if (!establecimientoId || !coordenadas) return;
    const controller = new AbortController();
    leerFichaPublicaUx03Https(establecimientoId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setFicha(res.establecimiento);
      })
      .catch(() => { /* Sin publicación verificable se conserva la dirección. */ });
    return () => controller.abort();
  }, [establecimientoId, coordenadas]);

  return (
    <UbicacionReserva identificacion={identificacion} formatoDistrito={formatoDistrito} testId={testId}>
      {est && (
        <PublicLocationSection
          reserva
          nombreEstablecimiento={est.nombre}
          ubicacion={{
            direccionCivil: est.direccion,
            referencia: est.referencia ?? undefined,
            distrito: est.distrito as M02Distrito,
            coordenadas: destinoReserva(establecimientoId, identificacion, ficha),
          }}
        />
      )}
    </UbicacionReserva>
  );
}
