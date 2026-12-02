import { useRef, useState, type FormEvent } from "react";
import { ApiError, read } from "../../../shared/api/httpClient";
import { createRequest, requestPath, requestRoute } from "../api/solicitudes.api";
import { eventDemo, type EventRequest as RequestPayload, type RequestResponse } from "../types/solicitud";

type Notice = { tone: "error" | "info"; text: string };
const fields: Record<string, string> = {
  fechaEvento: "fecha del evento",
  cantidadPersonas: "número de asistentes",
  modalidad: "modalidad",
  serviciosSolicitados: "servicios solicitados",
};

function buildRequest(form: HTMLFormElement): RequestPayload | undefined {
  const data = new FormData(form);
  const mode = data.get("modalidad");
  const people = Number(data.get("cantidadPersonas"));
  const date = String(data.get("fechaEvento") ?? "");
  if ((mode !== "salon" && mode !== "recreo") || !Number.isSafeInteger(people) ||
      people < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;

  const [anio, mes, dia] = date.split("-").map(Number);
  return {
    solicitudId: crypto.randomUUID(),
    ...eventDemo,
    modalidad: mode,
    fechaEvento: { anio, mes, dia },
    cantidadPersonas: people,
    serviciosSolicitados: String(data.get("serviciosSolicitados") ?? "").split("\n")
      .map((line) => line.trim()).filter(Boolean),
  };
}

function matchesRequest(actual: RequestPayload, expected: RequestPayload) {
  return actual.solicitudId === expected.solicitudId && actual.clienteId === expected.clienteId &&
    actual.unidadId === expected.unidadId && actual.modalidad === expected.modalidad &&
    actual.cantidadPersonas === expected.cantidadPersonas &&
    actual.fechaEvento.anio === expected.fechaEvento.anio &&
    actual.fechaEvento.mes === expected.fechaEvento.mes &&
    actual.fechaEvento.dia === expected.fechaEvento.dia &&
    actual.serviciosSolicitados.length === expected.serviciosSolicitados.length &&
    actual.serviciosSolicitados.every((service, index) => service === expected.serviciosSolicitados[index]);
}

export function EventRequestPage() {
  const lock = useRef(false);
  const [busy, setBusy] = useState<"sending" | "checking">();
  const [notice, setNotice] = useState<Notice>();
  const [uncertain, setUncertain] = useState<RequestPayload>();
  const [retryAllowed, setRetryAllowed] = useState(false);

  async function send(body: RequestPayload) {
    if (lock.current) return;
    lock.current = true;
    setBusy("sending");
    setNotice(undefined);
    setRetryAllowed(false);

    try {
      const response = await createRequest(body);
      if (response.estado !== "registrada" || response.solicitud?.solicitudId !== body.solicitudId) {
        throw new Error("Respuesta de registro inesperada");
      }
      location.assign(requestRoute(response.solicitud.solicitudId));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && uncertain) {
        setNotice({ tone: "info", text: "El identificador ya está registrado. Consulta el estado para recuperar la solicitud." });
      } else if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        setUncertain(undefined);
        if (error.status === 409) {
          setNotice({ tone: "error", text: "La API ya recibió una solicitud con ese identificador. Revisa tus datos antes de volver a enviar." });
        } else if (error.status === 400) {
          const names = error.fields.flatMap((field) => Object.hasOwn(fields, field) ? [fields[field]] : []);
          setNotice({
            tone: "error",
            text: names.length ? "La API rechazó estos campos: " + names.join(", ") + "." : "La API rechazó la solicitud. Revisa los datos.",
          });
        } else {
          setNotice({ tone: "error", text: "La API rechazó el envío (HTTP " + error.status + ")." });
        }
      } else {
        setUncertain(body);
        setNotice({ tone: "info", text: "No pudimos confirmar si se registró. Consulta el estado antes de volver a enviar." });
      }
      lock.current = false;
      setBusy(undefined);
    }
  }

  async function checkRequest() {
    if (!uncertain || lock.current) return;
    lock.current = true;
    setBusy("checking");
    setRetryAllowed(false);
    setNotice(undefined);
    try {
      const response = await read<RequestResponse>(requestPath(uncertain.solicitudId));
      if (matchesRequest(response.solicitud, uncertain)) {
        location.assign(requestRoute(response.solicitud.solicitudId));
      } else {
        setNotice({ tone: "error", text: "El identificador corresponde a una solicitud distinta." });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setRetryAllowed(true);
        setNotice({ tone: "info", text: "La consulta aún no encuentra el registro. Puedes reintentar con el mismo identificador." });
      } else {
        setNotice({ tone: "error", text: "No pudimos consultar el registro. Intenta consultar nuevamente." });
      }
    } finally {
      lock.current = false;
      setBusy(undefined);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const body = buildRequest(event.currentTarget);
    if (!body) {
      setNotice({ tone: "error", text: "Revisa la modalidad, la fecha y el número de asistentes." });
      return;
    }
    void send(body);
  }

  return (
    <div className="narrow">
      <header className="page-heading">
        <p className="eyebrow">Demostración con datos sintéticos</p>
        <h1>Solicita un evento</h1>
        <p>Registra una solicitud inicial para un salón o recreo.</p>
      </header>
      <div className="form-layout">
        <form className="panel event-form" onSubmit={submit}>
          <fieldset disabled={Boolean(busy || uncertain)}>
            <legend>Datos del evento</legend>
            <label>Modalidad
              <select name="modalidad" required defaultValue="">
                <option value="" disabled>Selecciona una modalidad</option>
                <option value="salon">Salón</option>
                <option value="recreo">Recreo</option>
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>Fecha del evento
                <input name="fechaEvento" type="date" min="0001-01-01" max="9999-12-31" required />
              </label>
              <label>Número de asistentes
                <input name="cantidadPersonas" type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" required placeholder="Ej. 25" />
              </label>
            </div>
            <label>Servicios solicitados <span className="muted">(opcional)</span>
              <textarea name="serviciosSolicitados" rows={3} placeholder={"Mobiliario\nEquipo de sonido"} aria-describedby="services-help" />
              <small id="services-help">Escribe un servicio por línea. Usa solo información sintética.</small>
            </label>
            <button className="button primary" type="submit">{busy === "sending" ? "Enviando…" : "Registrar solicitud"} <span aria-hidden="true">→</span></button>
          </fieldset>
          {busy && <p className="form-status" role="status">{busy === "sending" ? "Registrando solicitud…" : "Consultando solicitud…"}</p>}
          {notice && <p className={"form-status notice-" + notice.tone} role={notice.tone === "error" ? "alert" : "status"}>{notice.text}</p>}
          {uncertain && (
            <div className="form-actions recovery">
              <button type="button" className="button secondary" disabled={Boolean(busy)} onClick={() => void checkRequest()}>
                Consultar estado
              </button>
              {retryAllowed && <button type="button" className="button primary" disabled={Boolean(busy)} onClick={() => void send(uncertain)}>Reintentar envío</button>}
            </div>
          )}
        </form>
        <aside className="panel demo-notice">
          <h2>Sobre esta solicitud</h2>
          <p>El registro usa la unidad sintética <strong>ambiente-demo</strong>. Después del envío podrás consultar la solicitud con su identificador.</p>
          <p>Este trámite solo registra la solicitud inicial. La reserva requiere su propio proceso de confirmación.</p>
        </aside>
      </div>
    </div>
  );
}
