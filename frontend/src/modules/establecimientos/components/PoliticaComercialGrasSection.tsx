import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { formatearFechaHora, formatearHora } from "../../../shared/format/fechaHora";
import {
  centimosToSolesInput,
  formatAdelantoResumen,
  formatCentimosSoles,
  getPoliticaComercialGrasHttps,
  pbToPorcentajeInput,
  porcentajeInputToPb,
  putPoliticaComercialGrasHttps,
  solesInputToCentimos,
  type AdelantoConfigGras,
  type FranjaTarifaGras,
  type ModalidadPagoGras,
  type PoliticaComercialGras,
} from "../api/politicaComercialGras.https.api";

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

const DEFAULT_FRANJAS_DRAFT: FranjaDraft[] = [
  { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaSoles: "50.00" },
  { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaSoles: "70.00" },
];

function toDraft(franjas: FranjaTarifaGras[]): FranjaDraft[] {
  return franjas.map((f) => ({
    tipo: f.tipo,
    inicioHora: f.inicioHora,
    finHora: f.finHora,
    cruceMedianoche: f.cruceMedianoche,
    tarifaSoles: centimosToSolesInput(f.tarifaCentimos),
  }));
}

export function PoliticaComercialGrasSection({
  establecimientoId,
  disabled,
  onAuthError,
}: {
  establecimientoId: string;
  disabled: boolean;
  onAuthError: (err: unknown, isCurrent: () => boolean) => boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [policy, setPolicy] = useState<PoliticaComercialGras | null>(null);
  const [modalidadPago, setModalidadPago] = useState<ModalidadPagoGras>("eleccion");
  const [adelantoTipo, setAdelantoTipo] = useState<"fijo" | "porcentaje_pb">("fijo");
  const [adelantoValor, setAdelantoValor] = useState("30.00");
  const [franjas, setFranjas] = useState<FranjaDraft[]>(DEFAULT_FRANJAS_DRAFT);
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

    getPoliticaComercialGrasHttps(establecimientoId, ctrl.signal)
      .then((res) => {
        if (gen !== genRef.current) return;
        setPolicy(res);
        if (res) {
          setModalidadPago(res.modalidadPago);
          if (res.adelanto) {
            setAdelantoTipo(res.adelanto.tipo);
            setAdelantoValor(
              res.adelanto.tipo === "fijo"
                ? centimosToSolesInput(res.adelanto.valor)
                : pbToPorcentajeInput(res.adelanto.valor),
            );
          }
          setFranjas(res.franjas.length > 0 ? toDraft(res.franjas) : DEFAULT_FRANJAS_DRAFT);
        } else {
          setModalidadPago("eleccion");
          setAdelantoTipo("fijo");
          setAdelantoValor("30.00");
          setFranjas(DEFAULT_FRANJAS_DRAFT);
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
        setFeedback({
          kind: "error",
          text:
            err instanceof ApiError && err.status === 403
              ? "No tienes permisos para consultar la política comercial de este establecimiento."
              : "No se pudo cargar la política comercial.",
        });
      });

    return () => ctrl.abort();
  }, [establecimientoId, onAuthError]);

  useEffect(() => {
    return cargar();
  }, [cargar]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving || disabled || conflict) return;

    let adelanto: AdelantoConfigGras | null = null;
    if (modalidadPago !== "total") {
      const parsed =
        adelantoTipo === "fijo" ? solesInputToCentimos(adelantoValor) : porcentajeInputToPb(adelantoValor);
      if (parsed === null) {
        setFeedback({
          kind: "error",
          text:
            adelantoTipo === "fijo"
              ? "Ingresa un importe de adelanto válido en soles (ej. 30.00)."
              : "Ingresa un porcentaje de adelanto válido entre 0.01 y 100.",
        });
        return;
      }
      adelanto = { tipo: adelantoTipo, valor: parsed };
    }

    const franjasApi: FranjaTarifaGras[] = [];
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

    const vigenteDesde = `${vigenciaFecha}T${vigenciaHora}:00`;
    const gen = ++genRef.current;
    setSaving(true);
    setFeedback(undefined);

    try {
      const saved = await putPoliticaComercialGrasHttps(establecimientoId, {
        revisionEsperada: policy ? policy.revision : null,
        vigenteDesde,
        modalidadPago,
        adelanto,
        franjas: franjasApi,
      });
      if (gen !== genRef.current) return;
      setPolicy(saved);
      setModalidadPago(saved.modalidadPago);
      if (saved.adelanto) {
        setAdelantoTipo(saved.adelanto.tipo);
        setAdelantoValor(
          saved.adelanto.tipo === "fijo"
            ? centimosToSolesInput(saved.adelanto.valor)
            : pbToPorcentajeInput(saved.adelanto.valor),
        );
      }
      setFranjas(toDraft(saved.franjas));
      const def = defaultVigentePartsLima();
      setVigenciaFecha(def.fecha);
      setVigenciaHora(def.hora);
      setFeedback({
        kind: "ok",
        text: `Política comercial guardada correctamente (revisión ${saved.revision}, vigente desde ${formatearFechaHora(saved.vigenteDesde)}, hora de Lima).`,
      });
    } catch (err) {
      if (gen !== genRef.current) return;
      if (onAuthError(err, () => gen === genRef.current)) return;
      if (err instanceof ApiError && err.status === 409) {
        setConflict(true);
        setFeedback({
          kind: "warn",
          text:
            err.code === "vigencia_invalida"
              ? "La fecha y hora de vigencia debe ser futura y posterior a la última revisión registrada."
              : "Conflicto de revisión detectado: otro cambio modificó la política. Recarga la revisión actual antes de guardar.",
        });
      } else if (err instanceof ApiError && err.status === 400) {
        setFeedback({
          kind: "error",
          text: "Revisa la modalidad, el adelanto o las franjas horarias (las franjas deben cubrir las 24 horas sin solapes).",
        });
      } else {
        setFeedback({ kind: "error", text: "No se pudo guardar la política comercial." });
      }
    } finally {
      if (gen === genRef.current) setSaving(false);
    }
  }

  function updateFranja(index: number, patch: Partial<FranjaDraft>) {
    setFranjas((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  return (
    <section
      className="m02-glass-card"
      aria-labelledby="m02-politica-gras-title"
      data-testid="politica-comercial-gras-section"
      style={{ display: "grid", gap: 16, marginTop: 20, minWidth: 0 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Configuración del establecimiento</span>
          <h2 id="m02-politica-gras-title" style={{ margin: "6px 0 4px", fontSize: "1.18rem" }}>
            Política comercial de canchas
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            Los cambios crean revisiones nuevas sin alterar operaciones históricas ni importes fijados.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="m02-badge is-neutral">
            {policy ? "Registrada" : "Sin política registrada"}
          </span>
          <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar} disabled={loading || saving}>
            Recargar política
          </button>
        </div>
      </div>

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
        <p className="m02-hint" style={{ margin: 0 }}>Cargando política comercial...</p>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))" }}>
            <div className="m02-field" style={{ minWidth: 0 }}>
              <label htmlFor="m02-gras-modalidad">Modalidad de pago</label>
              <select
                id="m02-gras-modalidad"
                className="m02-input"
                style={{ width: "100%" }}
                value={modalidadPago}
                onChange={(e) => setModalidadPago(e.target.value as ModalidadPagoGras)}
                disabled={saving || disabled}
              >
                <option value="eleccion">Adelanto o pago total</option>
                <option value="adelanto">Solo adelanto requerido</option>
                <option value="total">Solo pago total</option>
              </select>
            </div>

            {modalidadPago !== "total" && (
              <>
                <div className="m02-field" style={{ minWidth: 0 }}>
                  <label htmlFor="m02-gras-adelanto-tipo">Tipo de adelanto</label>
                  <select
                    id="m02-gras-adelanto-tipo"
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
                </div>

                <div className="m02-field" style={{ minWidth: 0 }}>
                  <label htmlFor="m02-gras-adelanto-valor">
                    {adelantoTipo === "fijo" ? "Adelanto en soles (S/)" : "Porcentaje de adelanto (%)"}
                  </label>
                  <input
                    id="m02-gras-adelanto-valor"
                    type="text"
                    inputMode="decimal"
                    className="m02-input"
                    value={adelantoValor}
                    onChange={(e) => setAdelantoValor(e.target.value)}
                    disabled={saving || disabled}
                  />
                  <span className="m02-hint">
                    Equivalente:{" "}
                    {(() => {
                      const v =
                        adelantoTipo === "fijo" ? solesInputToCentimos(adelantoValor) : porcentajeInputToPb(adelantoValor);
                      return v !== null ? formatAdelantoResumen({ tipo: adelantoTipo, valor: v }) : "Importe inválido";
                    })()}
                  </span>
                </div>
              </>
            )}

            <div className="m02-field" style={{ minWidth: 0 }}>
              <label htmlFor="m02-gras-vigencia-fecha">Vigente desde (hora de Lima)</label>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 8 }}>
                <input
                  id="m02-gras-vigencia-fecha"
                  type="date"
                  className="m02-input"
                  value={vigenciaFecha}
                  onChange={(e) => setVigenciaFecha(e.target.value)}
                  required
                  disabled={saving || disabled}
                />
                <select
                  aria-label="Hora de inicio de vigencia (hora de Lima)"
                  className="m02-input"
                  value={vigenciaHora}
                  onChange={(e) => setVigenciaHora(e.target.value)}
                  disabled={saving || disabled}
                >
                  {HORAS_DIA.map((h) => (
                    <option key={h} value={h}>
                      {formatearHora(h)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <strong style={{ fontSize: ".95rem" }}>Franjas horarias y tarifas por hora (S/)</strong>
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() =>
                  setFranjas((prev) => [
                    ...prev,
                    { tipo: "diurna", inicioHora: "08:00", finHora: "18:00", cruceMedianoche: false, tarifaSoles: "50.00" },
                  ])
                }
                disabled={saving || disabled}
              >
                + Añadir franja
              </button>
            </div>

            {franjas.map((f, idx) => {
              const cent = solesInputToCentimos(f.tarifaSoles);
              return (
                <div
                  key={idx}
                  style={{
                    display: "grid",
                    gap: 10,
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(130px, 100%), 1fr))",
                    padding: 12,
                    borderRadius: 12,
                    border: "1px solid var(--line)",
                    background: "var(--surface)",
                    alignItems: "end",
                  }}
                >
                  <div className="m02-field" style={{ margin: 0, minWidth: 0 }}>
                    <label htmlFor={`franja-tipo-${idx}`}>Franja</label>
                    <select
                      id={`franja-tipo-${idx}`}
                      className="m02-input"
                      style={{ width: "100%" }}
                      value={f.tipo}
                      onChange={(e) => updateFranja(idx, { tipo: e.target.value as "diurna" | "nocturna" })}
                      disabled={saving || disabled}
                    >
                      <option value="diurna">Diurna</option>
                      <option value="nocturna">Nocturna</option>
                    </select>
                  </div>
                  <div className="m02-field" style={{ margin: 0, minWidth: 0 }}>
                    <label htmlFor={`franja-ini-${idx}`}>Desde</label>
                    <select
                      id={`franja-ini-${idx}`}
                      className="m02-input"
                      style={{ width: "100%" }}
                      value={f.inicioHora}
                      onChange={(e) => updateFranja(idx, { inicioHora: e.target.value })}
                      disabled={saving || disabled}
                    >
                      {HORAS_DIA.map((h) => (
                        <option key={h} value={h}>{formatearHora(h)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="m02-field" style={{ margin: 0, minWidth: 0 }}>
                    <label htmlFor={`franja-fin-${idx}`}>Hasta</label>
                    <select
                      id={`franja-fin-${idx}`}
                      className="m02-input"
                      style={{ width: "100%" }}
                      value={f.finHora}
                      onChange={(e) => updateFranja(idx, { finHora: e.target.value })}
                      disabled={saving || disabled}
                    >
                      {HORAS_DIA.map((h) => (
                        <option key={h} value={h}>{formatearHora(h)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="m02-field" style={{ margin: 0, minWidth: 0 }}>
                    <label htmlFor={`franja-tarifa-${idx}`}>
                      Tarifa por hora ({cent !== null ? formatCentimosSoles(cent) : "inválida"})
                    </label>
                    <input
                      id={`franja-tarifa-${idx}`}
                      type="text"
                      inputMode="decimal"
                      className="m02-input"
                      value={f.tarifaSoles}
                      onChange={(e) => updateFranja(idx, { tarifaSoles: e.target.value })}
                      disabled={saving || disabled}
                    />
                  </div>
                  <label className="up-check-label" style={{ fontSize: ".88rem", fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={f.cruceMedianoche}
                      onChange={(e) => updateFranja(idx, { cruceMedianoche: e.target.checked })}
                      disabled={saving || disabled}
                    />
                    <span>Cruza medianoche</span>
                  </label>
                  {franjas.length > 1 && (
                    <button
                      type="button"
                      className="m02-btn m02-btn-secondary"
                      onClick={() => setFranjas((prev) => prev.filter((_, i) => i !== idx))}
                      disabled={saving || disabled}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button type="submit" className="m02-btn m02-btn-primary" disabled={saving || disabled || conflict}>
              {saving ? "Guardando..." : policy ? "Guardar nueva revisión" : "Registrar política inicial"}
            </button>
            {conflict && (
              <button type="button" className="m02-btn m02-btn-secondary" onClick={cargar}>
                Recargar y revisar conflicto
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
