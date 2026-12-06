import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import {
  clearPendingOperation,
  createIdempotencyKey,
  isUncertainOutcome,
  loadPendingOperation,
  savePendingOperation,
  type PendingIdempotentOp,
} from "../../../shared/api/idempotency";
import {
  formatAdelantoResumen,
  formatCentimosSoles,
  formatModalidadPagoLabel,
} from "../../establecimientos";
import { loginRoute, useUserSession } from "../../usuarios";
import {
  buildClaveBloque,
  getCondicionesGrasHttps,
  isContiguousGrasSelection,
  parseClaveBloque,
  postIniciarOperacionGrasHttps,
  type CondicionesGrasRespuesta,
  type IniciarOperacionGrasPayload,
  type OpcionPagoGras,
} from "../api/operacionesGras.https.api";
import type { AgendaGrasRespuesta } from "../types/agendaPublica.https";

const SCOPE_INICIO = "operaciones-gras:iniciar";

export function ComercialGrasSelectorPanel({
  establishmentId,
  resourceId,
  agenda,
  onNavigate,
}: {
  establishmentId: string;
  resourceId: string;
  agenda: AgendaGrasRespuesta;
  onNavigate: (to: string) => void;
}) {
  const { status: authStatus, principal } = useUserSession();
  const actorKey = authStatus === "authenticated" && principal ? principal.usuarioId : "anonimo";

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [opcion, setOpcion] = useState<OpcionPagoGras>("adelanto");
  const [condiciones, setCondiciones] = useState<CondicionesGrasRespuesta | null>(null);
  const [condLoading, setCondLoading] = useState(false);
  const [condError, setCondError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingOp, setPendingOp] = useState<PendingIdempotentOp<IniciarOperacionGrasPayload> | null>(null);

  const condGenRef = useRef(0);
  const condAbortRef = useRef<AbortController | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    setSelectedKeys([]);
    setCondiciones(null);
    setCondError(null);
    setSubmitError(null);
    condAbortRef.current?.abort();
  }, [establishmentId, resourceId, agenda.fecha]);

  useEffect(() => {
    if (authStatus === "authenticated" && principal?.roles.includes("cliente")) {
      setPendingOp(loadPendingOperation<IniciarOperacionGrasPayload>(actorKey, resourceId, SCOPE_INICIO));
    } else {
      setPendingOp(null);
    }
  }, [actorKey, resourceId, authStatus, principal]);

  const bloquesDisponibles = useMemo(() => {
    if (agenda.estadoConfiguracion !== "generada") return [];
    return agenda.bloques.map((b) => {
      const hora = Number.parseInt(b.inicio.hora.slice(0, 2), 10);
      return {
        ...b,
        clave: buildClaveBloque(resourceId, b.inicio.fecha, hora),
        hora,
      };
    });
  }, [agenda, resourceId]);

  const invalidateQuote = useCallback(() => {
    condAbortRef.current?.abort();
    condGenRef.current += 1;
    setCondiciones(null);
    setCondError(null);
    setSubmitError(null);
  }, []);

  function toggleBloque(clave: string) {
    invalidateQuote();
    setSelectedKeys((prev) => {
      if (prev.includes(clave)) {
        const next = prev.filter((k) => k !== clave);
        if (next.length === 0 || isContiguousGrasSelection(next)) {
          return next;
        }
        return [clave];
      }
      const next = [...prev, clave].sort((a, b) => {
        const pa = parseClaveBloque(a);
        const pb = parseClaveBloque(b);
        if (!pa || !pb) return a.localeCompare(b);
        if (pa.fecha !== pb.fecha) return pa.fecha.localeCompare(pb.fecha);
        return pa.hora - pb.hora;
      });
      if (next.length > 24) {
        setCondError("Puedes seleccionar como máximo 24 bloques consecutivos por operación.");
        return prev;
      }
      if (!isContiguousGrasSelection(next)) {
        return [clave];
      }
      return next;
    });
  }

  async function consultarCondiciones() {
    if (selectedKeys.length === 0 || !isContiguousGrasSelection(selectedKeys)) {
      setCondError("Selecciona entre 1 y 24 bloques consecutivos para consultar condiciones.");
      return;
    }
    condAbortRef.current?.abort();
    const ctrl = new AbortController();
    condAbortRef.current = ctrl;
    const gen = ++condGenRef.current;

    setCondLoading(true);
    setCondError(null);
    setSubmitError(null);

    try {
      const res = await getCondicionesGrasHttps(resourceId, agenda.fecha, selectedKeys, undefined, ctrl.signal);
      if (gen !== condGenRef.current) return;
      setCondiciones(res);
      if (res.modalidadPago === "total") setOpcion("total");
      else if (res.modalidadPago === "adelanto") setOpcion("adelanto");
    } catch (err) {
      if (gen !== condGenRef.current) return;
      if (err instanceof Error && err.name === "AbortError") return;
      if (err instanceof ApiError && err.status === 400) {
        setCondError("La selección no cumple las reglas de consulta (fecha dentro de 30 días, horas futuras y bloques consecutivos).");
      } else if (err instanceof ApiError && err.status === 404) {
        setCondError("El recurso comercial no está disponible para consulta.");
      } else {
        setCondError("No se pudieron consultar las condiciones comerciales en este momento.");
      }
    } finally {
      if (gen === condGenRef.current) setCondLoading(false);
    }
  }

  async function ejecutarInicio(payload: IniciarOperacionGrasPayload, idempotencyKey: string) {
    if (submitLockRef.current || submitting) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await postIniciarOperacionGrasHttps(payload, idempotencyKey);
      clearPendingOperation(actorKey, resourceId, SCOPE_INICIO);
      setPendingOp(null);
      onNavigate(`/operaciones-gras/${encodeURIComponent(res.procesoId)}`);
    } catch (err) {
      if (isUncertainOutcome(err)) {
        const op: PendingIdempotentOp<IniciarOperacionGrasPayload> = {
          idempotencyKey,
          actorKey,
          establecimientoId: resourceId,
          scope: SCOPE_INICIO,
          payload,
          createdAt: new Date().toISOString(),
          uncertainReason: err instanceof ApiError ? `HTTP ${err.status}` : "Tiempo de espera o red",
        };
        savePendingOperation(op);
        setPendingOp(op);
        setSubmitError(
          "La respuesta fue incierta tras enviar la solicitud. Conservamos tu clave de verificación para reintentar sin duplicar la operación.",
        );
      } else if (err instanceof ApiError && err.status === 401) {
        setSubmitError("Tu sesión ha expirado o no has iniciado sesión como cliente.");
      } else if (err instanceof ApiError && err.status === 403) {
        setSubmitError("Esta operación requiere una cuenta con rol cliente autorizado.");
      } else if (err instanceof ApiError && err.status === 409) {
        clearPendingOperation(actorKey, resourceId, SCOPE_INICIO);
        setPendingOp(null);
        setCondiciones(null);
        setSubmitError(
          err.code === "retencion_activa"
            ? "Ya existe una retención activa sobre alguno de los bloques seleccionados."
            : "Las condiciones o la cobertura cambiaron antes de confirmar la retención. Vuelve a consultar condiciones para revisar el resumen actualizado.",
        );
      } else if (err instanceof ApiError && err.status === 429) {
        const wait = err.retryAfterSeconds ? ` Espera ${err.retryAfterSeconds} s antes de reintentar.` : "";
        setSubmitError(`Demasiadas solicitudes concurrentes.${wait}`);
      } else {
        setSubmitError("No se pudo iniciar la retención temporal. Revisa tu selección y vuelve a intentarlo.");
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  function handleIniciarClick() {
    if (!condiciones || condiciones.cobertura !== "Libre" || !condiciones.condicionesVersion) return;
    if (pendingOp) return;

    const payload: IniciarOperacionGrasPayload = {
      establecimientoId: establishmentId,
      recursoId: resourceId,
      clavesDeBloque: selectedKeys,
      condicionesVersion: condiciones.condicionesVersion,
      ...(condiciones.modalidadPago === "eleccion" ? { opcion } : {}),
    };
    const key = createIdempotencyKey();
    void ejecutarInicio(payload, key);
  }

  if (agenda.estadoConfiguracion !== "generada") return null;

  const esClienteAutenticado = Boolean(authStatus === "authenticated" && principal?.roles.includes("cliente"));
  const puedeIniciar =
    Boolean(condiciones && condiciones.cobertura === "Libre" && condiciones.condicionesVersion) &&
    esClienteAutenticado &&
    !submitting &&
    !pendingOp;

  const coberturaBadge =
    condiciones?.cobertura === "Libre"
      ? "m02-badge is-ok"
      : condiciones?.cobertura === "No disponible"
        ? "m02-badge is-danger"
        : condiciones?.cobertura === "Por verificar"
          ? "m02-badge is-warn"
          : "m02-badge is-neutral";

  return (
    <section
      id="seleccion-comercial-gras"
      className="m02-glass-card"
      aria-labelledby="cf02-comercial-title"
      data-testid="comercial-gras-selector"
      style={{ display: "grid", gap: 16, marginTop: 18, borderColor: "var(--brand)", minWidth: 0 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <span className="m02-badge is-neutral">Consulta comercial y retención temporal</span>
          <h2 id="cf02-comercial-title" style={{ margin: "6px 0 4px", fontSize: "1.18rem" }}>
            Selección de bloques y tarifas
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            Elige hasta 24 bloques consecutivos para consultar cobertura acreditada y precios vigentes.
          </p>
        </div>
        <span className={coberturaBadge}>
          {condiciones ? condiciones.cobertura : `${selectedKeys.length} seleccionados`}
        </span>
      </div>

      {pendingOp && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 10 }}>
          <div>
            <strong>Operación pendiente de confirmación</strong> ({pendingOp.uncertainReason}). Puedes verificar o reintentar con la misma solicitud sin duplicarla.
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={submitting}
              onClick={() => void ejecutarInicio(pendingOp.payload, pendingOp.idempotencyKey)}
            >
              {submitting ? "Verificando..." : "Reintentar verificación"}
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={submitting}
              onClick={() => {
                clearPendingOperation(actorKey, resourceId, SCOPE_INICIO);
                setPendingOp(null);
              }}
            >
              Descartar aviso local
            </button>
          </div>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gap: 16,
          gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))",
          alignItems: "start",
        }}
      >
        <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
          <div
            style={{
              display: "grid",
              gap: 6,
              gridTemplateColumns: "repeat(auto-fill, minmax(92px, 1fr))",
            }}
          >
            {bloquesDisponibles.map((b) => {
              const selected = selectedKeys.includes(b.clave);
              const disabledBlock =
                b.estadoDisponibilidad === "reservado" ||
                b.estadoDisponibilidad === "bloqueado" ||
                b.estadoDisponibilidad === "impedido";
              const isIndeterminado = b.estadoDisponibilidad === "indeterminado";
              return (
                <button
                  key={b.clave}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabledBlock || submitting}
                  onClick={() => toggleBloque(b.clave)}
                  style={{
                    minHeight: 44,
                    padding: "8px 10px",
                    borderRadius: 10,
                    border: selected ? "2px solid var(--brand-dark)" : "1px solid var(--line)",
                    background: selected
                      ? "var(--brand)"
                      : disabledBlock
                        ? "#f1f5f9"
                        : isIndeterminado
                          ? "#fffbeb"
                          : "var(--surface)",
                    color: selected ? "#ffffff" : disabledBlock ? "#94a3b8" : "var(--ink)",
                    textDecoration: disabledBlock ? "line-through" : "none",
                    fontWeight: 600,
                    fontSize: ".88rem",
                  }}
                >
                  {b.inicio.hora}–{b.fin.hora}
                </button>
              );
            })}
          </div>

          <p className="m02-hint" style={{ margin: 0 }}>
            Blanco: horario candidato · Morado: seleccionado · Tachado: no disponible · Ámbar: referencia por verificar.
          </p>

          {condError && (
            <div className="m02-alert m02-alert-danger" role="alert">
              {condError}
            </div>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={selectedKeys.length === 0 || condLoading || submitting}
              onClick={() => void consultarCondiciones()}
            >
              {condLoading ? "Consultando condiciones..." : "Consultar condiciones"}
            </button>
            {selectedKeys.length > 0 && (
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                disabled={condLoading || submitting}
                onClick={() => {
                  setSelectedKeys([]);
                  invalidateQuote();
                }}
              >
                Limpiar selección
              </button>
            )}
          </div>
        </div>

        <aside
          aria-label="Resumen comercial"
          style={{
            padding: 16,
            borderRadius: 14,
            border: "1px solid var(--line)",
            background: "var(--surface)",
            display: "grid",
            gap: 12,
            minWidth: 0,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <strong style={{ fontSize: "1.02rem" }}>Resumen comercial</strong>
            <span className={coberturaBadge}>{condiciones ? condiciones.cobertura : "Sin consultar"}</span>
          </div>

          <div style={{ display: "grid", gap: 6, fontSize: ".92rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span className="m02-hint">Bloques seleccionados</span>
              <strong>{selectedKeys.length}</strong>
            </div>

            {condiciones?.totalCentimos !== undefined && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span className="m02-hint">Total informado</span>
                <strong>{formatCentimosSoles(condiciones.totalCentimos)}</strong>
              </div>
            )}

            {condiciones?.modalidadPago && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span className="m02-hint">Modalidad</span>
                <strong style={{ textAlign: "right" }}>{formatModalidadPagoLabel(condiciones.modalidadPago)}</strong>
              </div>
            )}

            {condiciones?.adelanto && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span className="m02-hint">Adelanto configurado</span>
                <strong>{formatAdelantoResumen(condiciones.adelanto)}</strong>
              </div>
            )}
          </div>

          {condiciones?.desglose && condiciones.desglose.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: ".86rem", color: "var(--muted)" }}>
              {condiciones.desglose.map((d) => (
                <li key={d.claveDeBloque}>
                  {d.claveDeBloque.slice(-2)}:00 ({d.franja}) — {formatCentimosSoles(d.tarifaCentimos)}
                </li>
              ))}
            </ul>
          )}

          {condiciones?.cobertura === "Libre" && condiciones.modalidadPago === "eleccion" && (
            <fieldset style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10, display: "grid", gap: 8, minWidth: 0 }}>
              <legend style={{ fontSize: ".85rem", fontWeight: 600, paddingInline: 4 }}>Elige cómo iniciar</legend>
              <label
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: opcion === "adelanto" ? "1.5px solid var(--brand)" : "1px solid var(--line)",
                  background: opcion === "adelanto" ? "var(--lavender)" : "var(--surface)",
                  fontSize: ".9rem",
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name="opcion-pago-gras"
                  value="adelanto"
                  checked={opcion === "adelanto"}
                  onChange={() => setOpcion("adelanto")}
                />
                <span>Adelanto ({formatAdelantoResumen(condiciones.adelanto ?? null)})</span>
              </label>
              <label
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: opcion === "total" ? "1.5px solid var(--brand)" : "1px solid var(--line)",
                  background: opcion === "total" ? "var(--lavender)" : "var(--surface)",
                  fontSize: ".9rem",
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name="opcion-pago-gras"
                  value="total"
                  checked={opcion === "total"}
                  onChange={() => setOpcion("total")}
                />
                <span>Importe total ({formatCentimosSoles(condiciones.totalCentimos ?? 0)})</span>
              </label>
            </fieldset>
          )}

          {condiciones && condiciones.cobertura !== "Libre" && (
            <div className="m02-alert m02-alert-warn" role="status" style={{ margin: 0 }}>
              {condiciones.cobertura === "Por verificar"
                ? "El periodo está marcado como Por verificar. No es posible iniciar una retención hasta que se acredite la cobertura."
                : "Los bloques seleccionados no están disponibles para iniciar una retención."}
            </div>
          )}

          {submitError && (
            <div className="m02-alert m02-alert-danger" role="alert" style={{ margin: 0 }}>
              {submitError}
            </div>
          )}

          <div
            style={{
              padding: 10,
              borderRadius: 10,
              background: "var(--lavender)",
              color: "var(--brand-dark)",
              fontSize: ".85rem",
            }}
          >
            La consulta no crea una retención. Iniciar la operación genera una retención temporal y una obligación pendiente; no realiza cobros ni confirma una reserva.
          </div>

          {!esClienteAutenticado && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="m02-hint" style={{ margin: 0 }}>Inicia sesión como cliente para iniciar la retención.</span>
              <a
                href={loginRoute}
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(loginRoute);
                }}
              >
                Iniciar sesión
              </a>
            </div>
          )}

          <button
            type="button"
            className="m02-btn m02-btn-primary"
            disabled={!puedeIniciar}
            onClick={handleIniciarClick}
          >
            {submitting ? "Iniciando retención..." : "Iniciar operación temporal"}
          </button>
        </aside>
      </div>
    </section>
  );
}
