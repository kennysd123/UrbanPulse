import { Loading, ReadError } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import type { CivilDate, CivilTime } from "../../../shared/types/common";
import { twoDigits } from "../../../shared/utils/formatters";
import { requestPath } from "../api/solicitudes.api";
import { eventDemo, type RequestResponse } from "../types/solicitud";

const formatDate = ({ dia, mes, anio }: CivilDate) => twoDigits(dia) + "/" + twoDigits(mes) + "/" + anio;
const formatTime = ({ hora, minuto }: CivilTime) => twoDigits(hora) + ":" + twoDigits(minuto);

export function RequestDetailPage({ id }: { id: string }) {
  const { result, retry } = useRead<RequestResponse>(requestPath(id));
  const back = <a className="back-link" href="/solicitudes/nueva">← Nueva solicitud</a>;
  if (result.status === "loading") return <div className="narrow">{back}<Loading text="Consultando solicitud…" /></div>;
  if (result.status === "error") return <div className="narrow">{back}<ReadError error={result.error} retry={retry} missing="Solicitud no encontrada." /></div>;

  const { solicitud } = result.data;
  if (solicitud.clienteId !== eventDemo.clienteId || solicitud.unidadId !== eventDemo.unidadId) {
    return <div className="narrow">{back}<div className="state" role="status">Solicitud de demostración no encontrada.</div></div>;
  }

  return (
    <div className="narrow">
      {back}
      <header className="page-heading">
        <p className="eyebrow">Demostración con datos sintéticos</p>
        <h1>Solicitud registrada</h1>
        <p>Consulta los datos devueltos por UrbanPulse para esta solicitud.</p>
      </header>
      <div className="panel request-detail">
        <p className="success-label" role="status"><span aria-hidden="true">✓</span> Registro inicial</p>
        <dl className="detail-values">
          <div className="full"><dt>Identificador de solicitud</dt><dd className="identifier">{solicitud.solicitudId}</dd></div>
          <div><dt>Modalidad</dt><dd>{solicitud.modalidad === "salon" ? "Salón" : "Recreo"}</dd></div>
          <div><dt>Unidad de demostración</dt><dd>{solicitud.unidadId}</dd></div>
          <div><dt>Fecha del evento</dt><dd>{formatDate(solicitud.fechaEvento)}</dd></div>
          <div><dt>Número de asistentes</dt><dd>{solicitud.cantidadPersonas}</dd></div>
          {solicitud.horaInicio && <div><dt>Hora de inicio</dt><dd>{formatTime(solicitud.horaInicio)}</dd></div>}
          {solicitud.horaFin && <div><dt>Hora de fin</dt><dd>{formatTime(solicitud.horaFin)}</dd></div>}
          {solicitud.fechaFin && <div><dt>Fecha final</dt><dd>{formatDate(solicitud.fechaFin)}</dd></div>}
          <div className="full"><dt>Servicios solicitados</dt><dd>
            {solicitud.serviciosSolicitados.length ? <ul className="chips">{solicitud.serviciosSolicitados.map((name, i) => <li key={i}>{name}</li>)}</ul> : "Sin servicios solicitados"}
          </dd></div>
        </dl>
      </div>
    </div>
  );
}
