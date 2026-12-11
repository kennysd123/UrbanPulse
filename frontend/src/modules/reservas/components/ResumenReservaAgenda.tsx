import { useEffect, useState } from "react";
import { listEstablecimientoReservasGrasHttps, ownerReservaGrasEnfocadaRoute } from "../api/reservasGras.https.api";
import type { ReservaGrasPropietario } from "../types/reservasGras.https";
import { ReservaResumenFinanciero } from "./ReservaResumenFinanciero";

/**
 * UX02 R3 (OBS-VP-10): importes de una Reserva seleccionada en la agenda operativa, leídos con la consulta
 * autorizada del propietario (filtrada por fecha y cancha). Sin datos personales del cliente.
 */
export function ResumenReservaAgenda({
  establecimientoId,
  reservaId,
  recursoId,
  fecha,
  onNavigate,
}: {
  establecimientoId: string;
  reservaId: string;
  recursoId: string;
  fecha: string;
  onNavigate: (to: string) => void;
}) {
  const [estado, setEstado] = useState<{ reserva: ReservaGrasPropietario | null; error: boolean; cargando: boolean }>({
    reserva: null, error: false, cargando: true,
  });

  useEffect(() => {
    const control = new AbortController();
    setEstado({ reserva: null, error: false, cargando: true });
    listEstablecimientoReservasGrasHttps(establecimientoId, { desde: fecha, hasta: fecha, recursoId, limite: 50 }, control.signal)
      .then((pagina) => setEstado({ reserva: pagina.reservas.find((r) => r.reservaId === reservaId) ?? null, error: false, cargando: false }))
      .catch((err) => {
        if (!control.signal.aborted) setEstado({ reserva: null, error: true, cargando: false });
        void err;
      });
    return () => control.abort();
  }, [establecimientoId, reservaId, recursoId, fecha]);

  // §8: abre el listado autorizado del propietario filtrado por la fecha y la cancha, con esta Reserva resaltada.
  const ruta = ownerReservaGrasEnfocadaRoute(establecimientoId, { fecha, recursoId, reservaId });
  return (
    <div style={{ display: "grid", gap: 8 }} data-testid="agenda-detalle-reserva">
      {estado.cargando && <span className="m02-muted">Consultando importes…</span>}
      {!estado.cargando && estado.reserva && (
        <ReservaResumenFinanciero
          totalCentimos={estado.reserva.totalCentimos}
          requeridoCentimos={estado.reserva.requeridoCentimos}
          opcion={estado.reserva.opcion}
          modalidadPago={estado.reserva.modalidadPago}
          resumenFinanciero={estado.reserva.resumenFinanciero}
          compact
        />
      )}
      {!estado.cargando && !estado.reserva && (
        <span className="m02-muted">
          {estado.error ? "No pudimos consultar los importes ahora." : "Los importes de esta reserva no están disponibles en esta consulta."}
        </span>
      )}
      <a
        href={ruta}
        className="m02-btn m02-btn-secondary cf01-btn-sm"
        onClick={(e) => {
          e.preventDefault();
          onNavigate(ruta);
        }}
      >
        Ver esta reserva en Reservas
      </a>
    </div>
  );
}
