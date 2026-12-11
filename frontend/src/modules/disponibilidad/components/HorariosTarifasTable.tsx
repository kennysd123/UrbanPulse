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
import { formatearFechaLarga, formatearRangoHoras } from "../../../shared/format/fechaHora";
import {
  formatAdelantoResumen,
  formatCentimosSoles,
  formatModalidadPagoLabel,
} from "../../establecimientos";
import { loginRoute, useUserSession } from "../../usuarios";
import {
  getCondicionesGrasHttps,
  getOperacionGrasHttps,
  isContiguousGrasSelection,
  parseClaveBloque,
  postIniciarOperacionGrasHttps,
  type CondicionesGrasRespuesta,
  type IniciarOperacionGrasPayload,
  type OpcionPagoGras,
} from "../api/operacionesGras.https.api";
import type {
  UX02BloqueEstado,
  UX02BloqueMotivo,
  UX02HorariosTarifas,
} from "../types/horariosTarifas.https";
import {
  calcularImportesCondiciones,
  resumirRangoSeleccionado,
  toggleBloqueConsecutivo,
} from "../utils/horariosTarifasSelection";
import {
  cargarOperacionEnCurso,
  describirBloqueoInicio,
  guardarOperacionEnCurso,
  rutaOperacion,
  type AvisoOperacionEnCurso,
  type OperacionEnCurso,
} from "../utils/operacionEnCurso";
import "./HorariosTarifasTable.css";

const SCOPE_INICIO = "operaciones-gras:iniciar";

const MOTIVO_NO_DISPONIBLE: Record<UX02BloqueMotivo, string> = {
  en_proceso: "En proceso de reserva",
  ocupado: "Ocupado",
  // Contrato: el inicio ya pasó o está fuera del horizonte de reserva (no es el horario de atención).
  fuera_de_ventana: "Fuera del plazo de reserva",
};

function estadoLabelBloque(
  estado: UX02BloqueEstado,
  motivo: UX02BloqueMotivo | undefined,
  seleccionado: boolean,
  condiciones: CondicionesGrasRespuesta | null,
): { texto: string; badgeClass: string; seleccionable: boolean } {
  if (estado === "reservado") {
    return { texto: "Reservado", badgeClass: "m02-badge is-danger", seleccionable: false };
  }
  if (estado === "bloqueado") {
    return { texto: "Bloqueado", badgeClass: "m02-badge is-warn", seleccionable: false };
  }
  if (estado === "no_disponible") {
    const detalle = motivo ? `No disponible (${MOTIVO_NO_DISPONIBLE[motivo]})` : "No disponible";
    return { texto: detalle, badgeClass: "m02-badge is-danger", seleccionable: false };
  }
  if (estado === "por_verificar") {
    return { texto: "Por verificar", badgeClass: "m02-badge is-warn", seleccionable: false };
  }
  if (seleccionado && condiciones) {
    if (condiciones.cobertura === "Libre") {
      return { texto: "Disponible", badgeClass: "m02-badge is-ok", seleccionable: true };
    }
    if (condiciones.cobertura === "No disponible") {
      return { texto: "No disponible", badgeClass: "m02-badge is-danger", seleccionable: true };
    }
    return { texto: "Por verificar", badgeClass: "m02-badge is-warn", seleccionable: true };
  }
  return { texto: "Disponible", badgeClass: "m02-badge is-ok", seleccionable: true };
}

export function HorariosTarifasTable({
  establishmentId,
  establishmentName,
  resourceId,
  resourceName,
  agenda,
  onNavigate,
}: {
  establishmentId: string;
  establishmentName: string;
  resourceId: string;
  resourceName: string;
  agenda: UX02HorariosTarifas;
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
  // C2: aviso con acción segura ante RETENCION_ACTIVA_EXISTENTE y reserva temporal en curso de esta pestaña.
  const [avisoBloqueo, setAvisoBloqueo] = useState<AvisoOperacionEnCurso | null>(null);
  const [operacionActiva, setOperacionActiva] = useState<OperacionEnCurso | null>(null);

  const condGenRef = useRef(0);
  const condAbortRef = useRef<AbortController | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    setSelectedKeys([]);
    setCondiciones(null);
    setCondError(null);
    setSubmitError(null);
    condGenRef.current += 1;
    condAbortRef.current?.abort();
  }, [establishmentId, resourceId, agenda.fecha]);

  useEffect(() => {
    if (authStatus === "authenticated" && principal?.roles.includes("cliente")) {
      setPendingOp(loadPendingOperation<IniciarOperacionGrasPayload>(actorKey, resourceId, SCOPE_INICIO));
    } else {
      setPendingOp(null);
    }
  }, [actorKey, resourceId, authStatus, principal]);

  // Reserva temporal en curso iniciada en esta pestaña: se confirma su estado con el backend antes de mostrarla.
  useEffect(() => {
    setOperacionActiva(null);
    setAvisoBloqueo(null);
    if (authStatus !== "authenticated" || !principal?.roles.includes("cliente")) return;
    const op = cargarOperacionEnCurso(actorKey, Date.now());
    if (!op) return;
    const ctrl = new AbortController();
    getOperacionGrasHttps(op.procesoId, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted && res.estado === "retenida" && !res.reservaId) setOperacionActiva(op);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [actorKey, authStatus, principal]);

  const bloques = useMemo(() => {
    if (agenda.estadoConfiguracion !== "generada") return [];
    return agenda.bloques.map((b) => {
      const hora = Number.parseInt(b.inicio.hora.slice(0, 2), 10);
      return {
        ...b,
        clave: b.bloqueId,
        hora,
        horarioLabel: formatearRangoHoras(
          `${b.inicio.fecha}T${b.inicio.hora}:00`,
          `${b.fin.fecha}T${b.fin.hora}:00`,
        ),
      };
    });
  }, [agenda]);

  const tarifasPorBloque = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of bloques) {
      if (b.estado === "libre" && b.tarifaCentimos !== null) {
        map.set(b.clave, b.tarifaCentimos);
      }
    }
    if (condiciones?.desglose) {
      for (const item of condiciones.desglose) {
        map.set(item.claveDeBloque, item.tarifaCentimos);
      }
    }
    return map;
  }, [bloques, condiciones]);

  const consultarCondiciones = useCallback(
    async (keys: string[], conservarAviso = false) => {
      if (keys.length === 0 || !isContiguousGrasSelection(keys)) return;
      condAbortRef.current?.abort();
      const ctrl = new AbortController();
      condAbortRef.current = ctrl;
      const gen = ++condGenRef.current;

      setCondLoading(true);
      setCondError(null);
      // Tras un 409 se vuelve a consultar sin borrar el aviso que explica el rechazo.
      if (!conservarAviso) setSubmitError(null);

      try {
        const res = await getCondicionesGrasHttps(resourceId, agenda.fecha, keys, undefined, ctrl.signal);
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
          setCondError("Esta cancha no está disponible para consulta en este momento.");
        } else {
          setCondError("No pudimos consultar la disponibilidad ni las tarifas en este momento.");
        }
      } finally {
        if (gen === condGenRef.current) setCondLoading(false);
      }
    },
    [resourceId, agenda.fecha],
  );

  // Consultar automáticamente con debounce al cambiar los bloques seleccionados.
  useEffect(() => {
    if (selectedKeys.length === 0) {
      condAbortRef.current?.abort();
      condGenRef.current += 1;
      setCondiciones(null);
      setCondLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void consultarCondiciones(selectedKeys);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [selectedKeys, consultarCondiciones]);

  function handleToggleBloque(clave: string) {
    condAbortRef.current?.abort();
    condGenRef.current += 1;
    setCondiciones(null);
    setSubmitError(null);
    setAvisoBloqueo(null);

    const res = toggleBloqueConsecutivo(selectedKeys, clave);
    setSelectedKeys(res.selectedKeys);
    setCondError(res.error);
  }

  async function ejecutarInicio(payload: IniciarOperacionGrasPayload, idempotencyKey: string) {
    if (submitLockRef.current || submitting) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setAvisoBloqueo(null);

    try {
      const res = await postIniciarOperacionGrasHttps(payload, idempotencyKey);
      clearPendingOperation(actorKey, resourceId, SCOPE_INICIO);
      setPendingOp(null);
      const primero = parseClaveBloque(res.clavesDeBloque[0] ?? "");
      const ultimo = parseClaveBloque(res.clavesDeBloque[res.clavesDeBloque.length - 1] ?? "");
      if (primero && ultimo) {
        guardarOperacionEnCurso(actorKey, {
          procesoId: res.procesoId,
          recursoId: resourceId,
          recursoNombre: resourceName,
          fecha: primero.fecha,
          horaInicio: primero.hora,
          horaFin: ultimo.hora + 1,
          venceEn: res.venceEn,
        });
      }
      onNavigate(rutaOperacion(res.procesoId));
    } catch (err) {
      if (isUncertainOutcome(err)) {
        const op: PendingIdempotentOp<IniciarOperacionGrasPayload> = {
          idempotencyKey,
          actorKey,
          establecimientoId: resourceId,
          scope: SCOPE_INICIO,
          payload,
          createdAt: new Date().toISOString(),
          uncertainReason: err instanceof ApiError ? `HTTP ${err.status}` : "Tiempo de espera o conexión",
        };
        savePendingOperation(op);
        setPendingOp(op);
        setSubmitError(
          "No pudimos confirmar si se reservó el horario temporalmente. Puedes reintentar sin duplicar la solicitud.",
        );
      } else if (err instanceof ApiError && err.status === 401) {
        setSubmitError("Tu sesión expiró o no has iniciado sesión como cliente.");
      } else if (err instanceof ApiError && err.status === 403) {
        setSubmitError("Esta operación requiere una cuenta con perfil de cliente.");
      } else if (err instanceof ApiError && err.status === 409 && err.code === "RETENCION_ACTIVA_EXISTENTE") {
        // M05 admite una sola retención activa por cliente. La selección y su tarifa no cambian: se explica el
        // motivo y se ofrece la acción segura (volver a esa operación), sin reintentar ni liberar nada.
        clearPendingOperation(actorKey, resourceId, SCOPE_INICIO);
        setPendingOp(null);
        const op = cargarOperacionEnCurso(actorKey, Date.now());
        let consulta = null;
        if (op) {
          try {
            consulta = await getOperacionGrasHttps(op.procesoId);
          } catch {
            consulta = null;
          }
        }
        setAvisoBloqueo(describirBloqueoInicio(op, consulta));
      } else if (err instanceof ApiError && err.status === 409) {
        clearPendingOperation(actorKey, resourceId, SCOPE_INICIO);
        setPendingOp(null);
        setCondiciones(null);
        setSubmitError("La disponibilidad o tarifa cambió antes de continuar. Actualizamos la consulta para que revises.");
        void consultarCondiciones(selectedKeys, true);
      } else if (err instanceof ApiError && err.status === 429) {
        const wait = err.retryAfterSeconds ? ` Espera ${err.retryAfterSeconds} s antes de reintentar.` : "";
        setSubmitError(`Demasiadas solicitudes concurrentes.${wait}`);
      } else {
        setSubmitError("No pudimos continuar al pago. Revisa tu selección e inténtalo de nuevo.");
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  function handleContinuarAlPago() {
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

  if (agenda.estadoConfiguracion !== "generada") {
    const mensaje =
      agenda.estadoConfiguracion === "cerrada"
        ? "El establecimiento no atiende en esta fecha. Prueba seleccionando otro día."
        : agenda.motivoConfiguracion ||
          "No hay horarios disponibles para esta fecha en este momento. Prueba seleccionando otro día.";
    return (
      <section className="m02-glass-card" data-testid="horarios-tarifas-cerrada">
        <h2 style={{ margin: "0 0 6px" }}>Horarios y tarifas</h2>
        <p className="m02-muted" style={{ margin: 0 }}>
          {mensaje}
        </p>
      </section>
    );
  }

  const esClienteAutenticado = Boolean(authStatus === "authenticated" && principal?.roles.includes("cliente"));
  const puedeContinuar =
    Boolean(condiciones && condiciones.cobertura === "Libre" && condiciones.condicionesVersion) &&
    esClienteAutenticado &&
    !submitting &&
    !condLoading &&
    !pendingOp;

  const rangoResumen = resumirRangoSeleccionado(bloques, selectedKeys);
  const importes = calcularImportesCondiciones(condiciones, opcion);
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
      id="horarios-tarifas"
      className="m02-glass-card"
      aria-labelledby="horarios-tarifas-title"
      data-testid="horarios-tarifas-section"
      style={{ display: "grid", gap: 16, minWidth: 0 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <h2 id="horarios-tarifas-title" style={{ margin: "0 0 4px", fontSize: "1.2rem" }}>
            Horarios y tarifas
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            {formatearFechaLarga(agenda.fecha)} · Selecciona de 1 a 24 bloques consecutivos para ver tu tarifa exacta.
          </p>
        </div>
        {selectedKeys.length > 0 && (
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            disabled={submitting}
            onClick={() => {
              setSelectedKeys([]);
              setCondiciones(null);
              setCondError(null);
            }}
          >
            Limpiar selección
          </button>
        )}
      </div>

      {operacionActiva && !pendingOp && (
        <div
          className="m02-alert m02-alert-warn"
          role="status"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
          data-testid="reserva-temporal-en-curso"
        >
          <span>
            <strong>Tienes una reserva pendiente de pago</strong> ({operacionActiva.recursoNombre}). Complétala antes de
            iniciar otra.
          </span>
          <a
            href={rutaOperacion(operacionActiva.procesoId)}
            className="m02-btn m02-btn-primary m02-btn-sm"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(rutaOperacion(operacionActiva.procesoId));
            }}
          >
            Continuar con mi reserva
          </a>
        </div>
      )}

      {pendingOp && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 10 }}>
          <div>
            <strong>Solicitud pendiente de verificación</strong> ({pendingOp.uncertainReason}). Puedes reintentar sin duplicar la reserva temporal.
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              disabled={submitting}
              onClick={() => void ejecutarInicio(pendingOp.payload, pendingOp.idempotencyKey)}
            >
              {submitting ? "Verificando…" : "Reintentar"}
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
              Descartar
            </button>
          </div>
        </div>
      )}

      {condError && (
        <div className="m02-alert m02-alert-danger" role="alert">
          {condError}
        </div>
      )}

      <div className="ht-layout">
        <div style={{ minWidth: 0 }}>
          {/* Vista escritorio */}
          <div className="ht-table-wrap">
            <table className="ht-table" aria-label="Horarios disponibles y tarifas">
              <thead>
                <tr>
                  <th>Horario</th>
                  <th>Disponibilidad</th>
                  <th>Tarifa</th>
                  <th>Selección</th>
                </tr>
              </thead>
              <tbody>
                {bloques.map((b) => {
                  const selected = selectedKeys.includes(b.clave);
                  const estado = estadoLabelBloque(b.estado, b.motivo, selected, condiciones);
                  const tarifa = tarifasPorBloque.get(b.clave);
                  return (
                    <tr
                      key={b.clave}
                      className={selected ? "ht-row-selected" : !estado.seleccionable ? "ht-row-disabled" : undefined}
                    >
                      <td>
                        <strong>{b.horarioLabel}</strong>
                      </td>
                      <td>
                        <span className={estado.badgeClass}>{estado.texto}</span>
                      </td>
                      <td>{tarifa !== undefined ? <strong>{formatCentimosSoles(tarifa)}</strong> : "—"}</td>
                      <td>
                        <button
                          type="button"
                          className={`ht-select-btn${selected ? " is-selected" : ""}`}
                          aria-pressed={selected}
                          disabled={!estado.seleccionable || submitting}
                          onClick={() => handleToggleBloque(b.clave)}
                        >
                          {selected ? "Seleccionado" : estado.seleccionable ? "Elegir" : "No disponible"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista móvil */}
          <div className="ht-cards">
            {bloques.map((b) => {
              const selected = selectedKeys.includes(b.clave);
              const estado = estadoLabelBloque(b.estado, b.motivo, selected, condiciones);
              const tarifa = tarifasPorBloque.get(b.clave);
              return (
                <article
                  key={b.clave}
                  className={`ht-card${selected ? " is-selected" : !estado.seleccionable ? " is-disabled" : ""}`}
                >
                  <div className="ht-card-top">
                    <strong>{b.horarioLabel}</strong>
                    <span className={estado.badgeClass}>{estado.texto}</span>
                  </div>
                  <div className="ht-card-bottom">
                    <span>{tarifa !== undefined ? <strong>{formatCentimosSoles(tarifa)}</strong> : "—"}</span>
                    <button
                      type="button"
                      className={`ht-select-btn${selected ? " is-selected" : ""}`}
                      aria-pressed={selected}
                      disabled={!estado.seleccionable || submitting}
                      onClick={() => handleToggleBloque(b.clave)}
                    >
                      {selected ? "Seleccionado" : estado.seleccionable ? "Elegir" : "No disponible"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <aside
          aria-label="Resumen de reserva"
          data-testid="resumen-reserva-panel"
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
            <strong style={{ fontSize: "1.05rem" }}>Resumen de reserva</strong>
            <span className={coberturaBadge}>
              {condLoading
                ? "Consultando…"
                : condiciones
                  ? condiciones.cobertura === "Libre"
                    ? "Disponible"
                    : condiciones.cobertura
                  : selectedKeys.length > 0
                    ? "Consultando…"
                    : "Sin selección"}
            </span>
          </div>

          <dl style={{ display: "grid", gap: 8, margin: 0, fontSize: ".92rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <dt className="m02-hint">Establecimiento</dt>
              <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>{establishmentName}</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <dt className="m02-hint">Cancha</dt>
              <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>{resourceName}</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <dt className="m02-hint">Fecha</dt>
              <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>{formatearFechaLarga(agenda.fecha)}</dd>
            </div>
            {rangoResumen && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <dt className="m02-hint">Horario</dt>
                  <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>{rangoResumen.rangoLabel}</dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <dt className="m02-hint">Duración</dt>
                  <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>{rangoResumen.duracionLabel}</dd>
                </div>
              </>
            )}
            {importes.totalCentimos !== null && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <dt className="m02-hint">Total</dt>
                <dd style={{ margin: 0, fontWeight: 700, textAlign: "right" }}>
                  {formatCentimosSoles(importes.totalCentimos)}
                </dd>
              </div>
            )}
            {condiciones?.modalidadPago && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <dt className="m02-hint">Opciones de reserva</dt>
                <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>
                  {formatModalidadPagoLabel(condiciones.modalidadPago)}
                </dd>
              </div>
            )}
            {importes.importeAPagarCentimos !== null && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <dt className="m02-hint">Importe a pagar</dt>
                <dd style={{ margin: 0, fontWeight: 700, color: "var(--brand-dark)", textAlign: "right" }}>
                  {formatCentimosSoles(importes.importeAPagarCentimos)}
                </dd>
              </div>
            )}
            {importes.saldoRestanteCentimos !== null && importes.saldoRestanteCentimos > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <dt className="m02-hint">Saldo restante</dt>
                <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>
                  {formatCentimosSoles(importes.saldoRestanteCentimos)}
                </dd>
              </div>
            )}
          </dl>

          {condiciones?.cobertura === "Libre" && condiciones.modalidadPago === "eleccion" && (
            <fieldset style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10, display: "grid", gap: 8, minWidth: 0 }}>
              <legend style={{ fontSize: ".85rem", fontWeight: 600, paddingInline: 4 }}>Opciones de reserva</legend>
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
                <span>Pago total ({formatCentimosSoles(condiciones.totalCentimos ?? 0)})</span>
              </label>
            </fieldset>
          )}

          {condiciones && condiciones.cobertura !== "Libre" && (
            <div className="m02-alert m02-alert-warn" role="status" style={{ margin: 0 }}>
              {condiciones.cobertura === "Por verificar"
                ? "Este horario requiere verificación antes de poder reservarse. Prueba con otro bloque o fecha."
                : "Los horarios seleccionados no están disponibles. Elige otro rango."}
            </div>
          )}

          {submitError && (
            <div className="m02-alert m02-alert-danger" role="alert" style={{ margin: 0 }}>
              {submitError}
            </div>
          )}

          {avisoBloqueo && (
            <div className="m02-alert m02-alert-warn" role="alert" style={{ margin: 0, display: "grid", gap: 8 }} data-testid="aviso-retencion-activa">
              <span>{avisoBloqueo.mensaje}</span>
              {avisoBloqueo.accion && (
                <a
                  href={avisoBloqueo.accion.ruta}
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  style={{ justifySelf: "start" }}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(avisoBloqueo.accion!.ruta);
                  }}
                >
                  {avisoBloqueo.accion.etiqueta}
                </a>
              )}
            </div>
          )}

          {!esClienteAutenticado && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="m02-hint" style={{ margin: 0 }}>Inicia sesión como cliente para continuar al pago.</span>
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
            disabled={!puedeContinuar}
            onClick={handleContinuarAlPago}
          >
            {submitting ? "Preparando reserva…" : "Continuar al pago"}
          </button>
        </aside>
      </div>
    </section>
  );
}
