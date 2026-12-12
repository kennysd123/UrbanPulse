import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { formatearFechaHora, formatearHora } from "../../../shared/format/fechaHora";
import {
  centimosToSolesInput,
  formatAdelantoResumen,
  formatCentimosSoles,
  formatModalidadPagoLabel,
  pbToPorcentajeInput,
  porcentajeInputToPb,
  solesInputToCentimos,
  type AdelantoConfigGras,
  type FranjaTarifaGras,
  type ModalidadPagoGras,
} from "../../establecimientos";
import {
  getConfiguracionComercialGrasHttps,
  putConfiguracionComercialGrasHttps,
  type ConfiguracionComercialGras,
} from "../api/configuracionComercialGras.https.api";

function defaultVigentePartsLima(): { fecha: string; hora: string } {
  const dt = new Date(Date.now() + 3_600_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hh = get("hour") === "24" ? "00" : get("hour");
  return { fecha: `${get("year")}-${get("month")}-${get("day")}`, hora: `${hh}:00` };
}

const HORAS_DIA = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}:00`);

type FranjaDraft = {
  tipo: "diurna" | "nocturna";
  inicioHora: string;
  finHora: string;
  cruceMedianoche: boolean;
  tarifaSoles: string;
};

function toDraft(franjas: FranjaTarifaGras[]): FranjaDraft[] {
  return franjas.map((f) => ({
    tipo: f.tipo,
    inicioHora: f.inicioHora,
    finHora: f.finHora,
    cruceMedianoche: f.cruceMedianoche,
    tarifaSoles: centimosToSolesInput(f.tarifaCentimos),
  }));
}

export function ConfiguracionComercialGrasSection({
  recursoId,
  disabled,
  onAuthError,
}: {
  recursoId: string;
  disabled: boolean;
  onAuthError: (err: unknown, isCurrent: () => boolean) => boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<ConfiguracionComercialGras | null>(null);
  const [heredarModalidad, setHeredarModalidad] = useState(true);
  const [modalidadPago, setModalidadPago] = useState<ModalidadPagoGras>("eleccion");
  const [heredarAdelanto, setHeredarAdelanto] = useState(true);
  const [adelantoTipo, setAdelantoTipo] = useState<"fijo" | "porcentaje_pb">("fijo");
  const [adelantoValor, setAdelantoValor] = useState("30.00");
  const [heredarFranjas, setHeredarFranjas] = useState(true);
  const [franjas, setFranjas] = useState<FranjaDraft[]>([
    { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaSoles: "50.00" },
    { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaSoles: "70.00" },
  ]);
  const [vigenciaFecha, setVigenciaFecha] = useState<string>(() => defaultVigentePartsLima().fecha);
  const [vigenciaHora, setVigenciaHora] = useState<string>(() => defaultVigentePartsLima().hora);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string }>();
  const genRef = useRef(0);

  const cargar = useCallback(() => {
    const gen = ++genRef.current;
    const ctrl = new AbortController();
    setLoading(true);
    setConflict(false);
    setFeedback(undefined);

    getConfiguracionComercialGrasHttps(recursoId, ctrl.signal)
      .then((res) => {
        if (gen !== genRef.current) return;
        setConfig(res);
        if (res) {
          setHeredarModalidad(res.especifico.modalidadPago === null);
          setModalidadPago(res.especifico.modalidadPago ?? res.heredado.modalidadPago);
          setHeredarAdelanto(res.especifico.adelanto === null);
          const ad = res.especifico.adelanto ?? res.heredado.adelanto;
          if (ad) {
            setAdelantoTipo(ad.tipo);
            setAdelantoValor(
              ad.tipo === "fijo" ? centimosToSolesInput(ad.valor) : pbToPorcentajeInput(ad.valor),
            );
          }
          setHeredarFranjas(res.especifico.franjas === null);
          setFranjas(toDraft(res.especifico.franjas ?? res.heredado.franjas));
        }
        const def = defaultVigentePartsLima();
        setVigenciaFecha(def.fecha);
        setVigenciaHora(def.hora);
        setLoading(false);
      })
      .catch((err) => {
        if (gen !== genRef.current) return;
        setLoading(false);
        if (onAuthError(err, () => gen === genRef.current)) return;
        setFeedback({ kind: "error", text: "No se pudo cargar la personalización comercial de la cancha." });
      });

    return () => ctrl.abort();
  }, [recursoId, onAuthError]);

  useEffect(() => {
    return cargar();
  }, [cargar]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving || disabled || conflict) return;

    let adelanto: AdelantoConfigGras | null = null;
    if (!heredarAdelanto) {
      const parsed =
        adelantoTipo === "fijo" ? solesInputToCentimos(adelantoValor) : porcentajeInputToPb(adelantoValor);
      if (parsed === null) {
        setFeedback({
          kind: "error",
          text:
            adelantoTipo === "fijo"
              ? "Ingresa un importe personalizado válido en soles (ej. 30.00)."
              : "Ingresa un porcentaje personalizado válido entre 0.01 y 100.",
        });
        return;
      }
      adelanto = { tipo: adelantoTipo, valor: parsed };
    }

    let franjasApi: FranjaTarifaGras[] | null = null;
    if (!heredarFranjas) {
      franjasApi = [];
      for (const f of franjas) {
        const tarifaCentimos = solesInputToCentimos(f.tarifaSoles);
        if (tarifaCentimos === null) {
          setFeedback({
            kind: "error",
            text: `Ingresa una tarifa válida en soles para la franja ${formatearHora(f.inicioHora)} – ${formatearHora(f.finHora)}.`,
          });
          return;
        }
        franjasApi.push({
          tipo: f.tipo,
          inicioHora: f.inicioHora,
          finHora: f.finHora,
          cruceMedianoche: f.cruceMedianoche,
          tarifaCentimos,
        });
      }
    }

    const vigenteDesde = `${vigenciaFecha}T${vigenciaHora}:00`;
    const gen = ++genRef.current;
    setSaving(true);
    setFeedback(undefined);

    try {
      const saved = await putConfiguracionComercialGrasHttps(recursoId, {
        revisionEsperada: config ? config.revision : null,
        vigenteDesde,
        modalidadPago: heredarModalidad ? null : modalidadPago,
        adelanto,
        franjas: franjasApi,
      });
      if (gen !== genRef.current) return;
      setConfig(saved);
      const def = defaultVigentePartsLima();
      setVigenciaFecha(def.fecha);
      setVigenciaHora(def.hora);
      setFeedback({
        kind: "ok",
        text: `Personalización comercial guardada (revisión ${saved.revision}, vigente desde ${formatearFechaHora(saved.vigenteDesde)}, hora de Lima).`,
      });
    } catch (err) {
      if (gen !== genRef.current) return;
      if (onAuthError(err, () => gen === genRef.current)) return;
      if (err instanceof ApiError && err.status === 409) {
        if (err.code === "politica_no_registrada") {
          setFeedback({
            kind: "warn",
            text: "El establecimiento aún no tiene una política comercial registrada. Configúrala primero en el detalle del establecimiento.",
          });
        } else {
          setConflict(true);
          setFeedback({
            kind: "warn",
            text: "Conflicto de revisión o vigencia detectado. Recarga la configuración actual antes de guardar.",
          });
        }
      } else {
        setFeedback({ kind: "error", text: "No se pudo guardar la personalización comercial de la cancha." });
      }
    } finally {
      if (gen === genRef.current) setSaving(false);
    }
  }

  return (
    <section
      className="m02-glass-card"
      aria-labelledby="m03-config-gras-title"
      data-testid="configuracion-comercial-gras-section"
      style={{ display: "grid", gap: 16, marginTop: 20, minWidth: 0 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Personalización comercial</span>
          <h2 id="m03-config-gras-title" style={{ margin: "6px 0 4px", fontSize: "1.18rem" }}>
            Condiciones comerciales de esta cancha
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            Cada campo puede heredarse de la política del establecimiento o personalizarse solo para esta cancha.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="m02-badge is-neutral">
            {config ? "Configuración propia" : "Heredando política general"}
          </span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar} disabled={loading || saving}>
            Recargar
          </button>
        </div>
      </div>

      {config && (
        <div
          style={{
            display: "grid",
            gap: 8,
            padding: 12,
            borderRadius: 12,
            background: "var(--lavender)",
            border: "1px solid var(--line)",
            fontSize: ".9rem",
          }}
        >
          <strong>Política base del establecimiento</strong>
          <div>
            Modalidad: <strong>{formatModalidadPagoLabel(config.heredado.modalidadPago)}</strong> · Adelanto:{" "}
            <strong>{formatAdelantoResumen(config.heredado.adelanto)}</strong> · Franjas:{" "}
            <strong>
              {config.heredado.franjas
                .map((f) => `${f.tipo} ${formatearHora(f.inicioHora)} – ${formatearHora(f.finHora)} (${formatCentimosSoles(f.tarifaCentimos)})`)
                .join(", ")}
            </strong>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`m02-alert ${
            feedback.kind === "ok" ? "m02-alert-ok" : feedback.kind === "warn" ? "m02-alert-warn" : "m02-alert-danger"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="m02-hint" style={{ margin: 0 }}>Cargando personalización comercial...</p>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)", display: "grid", gap: 6, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600 }}>Modalidad de pago</span>
                <label className="up-check-label" style={{ fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={heredarModalidad}
                    onChange={(e) => setHeredarModalidad(e.target.checked)}
                    disabled={saving || disabled}
                  />
                  <span>Heredar</span>
                </label>
              </div>
              <span className="m02-hint" style={{ margin: 0 }}>
                Valor efectivo: <strong>{heredarModalidad ? (config ? formatModalidadPagoLabel(config.heredado.modalidadPago) : "Política base") : formatModalidadPagoLabel(modalidadPago)}</strong>
              </span>
              {!heredarModalidad && (
                <select
                  aria-label="Modalidad personalizada"
                  className="m02-input"
                  style={{ width: "100%", marginTop: 4 }}
                  value={modalidadPago}
                  onChange={(e) => setModalidadPago(e.target.value as ModalidadPagoGras)}
                  disabled={saving || disabled}
                >
                  <option value="eleccion">Adelanto o pago total</option>
                  <option value="adelanto">Solo adelanto requerido</option>
                  <option value="total">Solo pago total</option>
                </select>
              )}
            </div>

            <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)", display: "grid", gap: 6, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600 }}>Adelanto</span>
                <label className="up-check-label" style={{ fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={heredarAdelanto}
                    onChange={(e) => setHeredarAdelanto(e.target.checked)}
                    disabled={saving || disabled}
                  />
                  <span>Heredar</span>
                </label>
              </div>
              <span className="m02-hint" style={{ margin: 0 }}>
                Valor efectivo: <strong>{heredarAdelanto ? (config ? formatAdelantoResumen(config.heredado.adelanto) : "Política base") : "Personalizado"}</strong>
              </span>
              {!heredarAdelanto && (
                <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, 100%), 1fr))", marginTop: 4 }}>
                  <select
                    aria-label="Tipo de adelanto personalizado"
                    className="m02-input"
                    style={{ width: "100%" }}
                    value={adelantoTipo}
                    onChange={(e) => {
                      const nextTipo = e.target.value as "fijo" | "porcentaje_pb";
                      setAdelantoTipo(nextTipo);
                      setAdelantoValor(nextTipo === "fijo" ? "30.00" : "50");
                    }}
                    disabled={saving || disabled}
                  >
                    <option value="fijo">Monto fijo (S/)</option>
                    <option value="porcentaje_pb">Porcentaje (%)</option>
                  </select>
                  <input
                    aria-label={adelantoTipo === "fijo" ? "Adelanto personalizado en soles" : "Porcentaje personalizado"}
                    type="text"
                    inputMode="decimal"
                    className="m02-input"
                    value={adelantoValor}
                    onChange={(e) => setAdelantoValor(e.target.value)}
                    disabled={saving || disabled}
                  />
                </div>
              )}
            </div>

            <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)", display: "grid", gap: 6, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600 }}>Tarifas por horario</span>
                <label className="up-check-label" style={{ fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={heredarFranjas}
                    onChange={(e) => setHeredarFranjas(e.target.checked)}
                    disabled={saving || disabled}
                  />
                  <span>Heredar</span>
                </label>
              </div>
              <span className="m02-hint" style={{ margin: 0 }}>
                {heredarFranjas
                  ? config
                    ? config.heredado.franjas.map((f) => `${f.tipo} ${formatearHora(f.inicioHora)} – ${formatearHora(f.finHora)} (${formatCentimosSoles(f.tarifaCentimos)})`).join(" · ")
                    : "Heredado del establecimiento"
                  : `Personalizado (${franjas.length} franjas horarias)`}
              </span>
            </div>
          </div>

          {!heredarFranjas && (
            <div style={{ display: "grid", gap: 8 }}>
              {franjas.map((f, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "grid",
                    gap: 8,
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(120px, 100%), 1fr))",
                    padding: 10,
                    borderRadius: 10,
                    border: "1px solid var(--line)",
                    background: "var(--surface)",
                  }}
                >
                  <select
                    aria-label={`Tipo franja personalizada ${idx + 1}`}
                    className="m02-input"
                    style={{ width: "100%" }}
                    value={f.tipo}
                    onChange={(e) =>
                      setFranjas((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, tipo: e.target.value as "diurna" | "nocturna" } : item)),
                      )
                    }
                    disabled={saving || disabled}
                  >
                    <option value="diurna">Diurna</option>
                    <option value="nocturna">Nocturna</option>
                  </select>
                  <select
                    aria-label={`Inicio franja personalizada ${idx + 1}`}
                    className="m02-input"
                    style={{ width: "100%" }}
                    value={f.inicioHora}
                    onChange={(e) =>
                      setFranjas((prev) => prev.map((item, i) => (i === idx ? { ...item, inicioHora: e.target.value } : item)))
                    }
                    disabled={saving || disabled}
                  >
                    {HORAS_DIA.map((h) => (
                      <option key={h} value={h}>{formatearHora(h)}</option>
                    ))}
                  </select>
                  <select
                    aria-label={`Fin franja personalizada ${idx + 1}`}
                    className="m02-input"
                    style={{ width: "100%" }}
                    value={f.finHora}
                    onChange={(e) =>
                      setFranjas((prev) => prev.map((item, i) => (i === idx ? { ...item, finHora: e.target.value } : item)))
                    }
                    disabled={saving || disabled}
                  >
                    {HORAS_DIA.map((h) => (
                      <option key={h} value={h}>{formatearHora(h)}</option>
                    ))}
                  </select>
                  <input
                    aria-label={`Tarifa en soles franja personalizada ${idx + 1}`}
                    type="text"
                    inputMode="decimal"
                    className="m02-input"
                    value={f.tarifaSoles}
                    onChange={(e) =>
                      setFranjas((prev) => prev.map((item, i) => (i === idx ? { ...item, tarifaSoles: e.target.value } : item)))
                    }
                    disabled={saving || disabled}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="m02-field" style={{ maxWidth: 340, minWidth: 0 }}>
            <label htmlFor="m03-gras-vigencia-fecha">Vigente desde (hora de Lima)</label>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 8 }}>
              <input
                id="m03-gras-vigencia-fecha"
                type="date"
                className="m02-input"
                value={vigenciaFecha}
                onChange={(e) => setVigenciaFecha(e.target.value)}
                required
                disabled={saving || disabled}
              />
              <select
                aria-label="Hora de vigencia personalizada"
                className="m02-input"
                value={vigenciaHora}
                onChange={(e) => setVigenciaHora(e.target.value)}
                disabled={saving || disabled}
              >
                {HORAS_DIA.map((h) => (
                  <option key={h} value={h}>{formatearHora(h)}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="submit" className="m02-btn m02-btn-primary" disabled={saving || disabled || conflict}>
              {saving ? "Guardando..." : "Guardar personalización comercial"}
            </button>
            {conflict && (
              <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar}>
                Recargar configuración actual
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
