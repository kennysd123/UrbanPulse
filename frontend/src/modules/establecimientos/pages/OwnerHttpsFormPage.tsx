import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { loginRoute } from "../../usuarios";
import {
  createOwnerEstablishmentHttps,
  getOwnerEstablishmentHttps,
  patchOwnerEstablishmentHttps,
} from "../api/establecimientos.https.api";
import {
  ConfirmModal,
  EstablishmentFormStepper,
  EstablishmentStatusBadge,
  M02Icon,
} from "../components/M02Ui";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  M02_CATEGORIAS,
  M02_DISTRITOS,
  type M02Alta,
  type M02Categoria,
  type M02Distrito,
  type M02Edicion,
  type M02Propia,
} from "../types/establecimiento.https";

interface FormDraftState {
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica: string;
  distrito: M02Distrito;
  direccionCivil: string;
  referencia: string;
  latitud: string;
  longitud: string;
  numeroWhatsApp: string;
  autorizarPublicacion: boolean;
}

function emptyDraft(): FormDraftState {
  return {
    nombrePublico: "",
    categoria: "cancha",
    descripcionPublica: "",
    distrito: "ayacucho",
    direccionCivil: "",
    referencia: "",
    latitud: "",
    longitud: "",
    numeroWhatsApp: "",
    autorizarPublicacion: false,
  };
}

function fromPropia(p: M02Propia): FormDraftState {
  return {
    nombrePublico: p.nombrePublico,
    categoria: p.categoria,
    descripcionPublica: p.descripcionPublica ?? "",
    distrito: p.ubicacion.distrito,
    direccionCivil: p.ubicacion.direccionCivil,
    referencia: p.ubicacion.referencia ?? "",
    latitud: p.ubicacion.coordenadas ? String(p.ubicacion.coordenadas.latitud) : "",
    longitud: p.ubicacion.coordenadas ? String(p.ubicacion.coordenadas.longitud) : "",
    numeroWhatsApp: p.contactoWhatsApp?.numero ?? "",
    autorizarPublicacion: p.contactoWhatsApp?.autorizarPublicacion ?? false,
  };
}

function validateForm(form: FormDraftState): string | undefined {
  if (!form.nombrePublico.trim()) return "El nombre del establecimiento es obligatorio.";
  if (!form.direccionCivil.trim()) return "La dirección civil es obligatoria.";
  const hasLat = form.latitud.trim() !== "";
  const hasLng = form.longitud.trim() !== "";
  if (hasLat !== hasLng) {
    return "Las coordenadas deben ingresarse como par completo (latitud y longitud) o dejarse vacías.";
  }
  if (hasLat && hasLng) {
    const lat = Number(form.latitud);
    const lng = Number(form.longitud);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) return "Latitud inválida (-90 a 90).";
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) return "Longitud inválida (-180 a 180).";
  }
  const phone = form.numeroWhatsApp.trim();
  if (phone) {
    if (!/^\+[0-9 ()-]+$/.test(phone)) {
      return "El número de WhatsApp debe iniciar con + seguido de dígitos.";
    }
    const normalized = "+" + phone.slice(1).replace(/[ ()-]/g, "");
    if (!/^\+[1-9][0-9]{7,14}$/.test(normalized)) {
      return "El número normalizado debe tener entre 8 y 15 dígitos y no empezar con 0 tras el +.";
    }
  } else if (form.autorizarPublicacion) {
    return "Ingresa un número de WhatsApp válido para autorizar su publicación.";
  }
  return undefined;
}

function buildEditDiff(initial: M02Propia, form: FormDraftState): M02Edicion {
  const patch: M02Edicion = {};
  const cleanName = form.nombrePublico.trim();
  if (cleanName !== initial.nombrePublico) patch.nombrePublico = cleanName;

  const cleanDesc = form.descripcionPublica.trim();
  const prevDesc = initial.descripcionPublica ?? "";
  if (cleanDesc !== prevDesc) {
    patch.descripcionPublica = cleanDesc ? cleanDesc : null;
  }

  const ubicPatch: NonNullable<M02Edicion["ubicacion"]> = {};
  if (form.distrito !== initial.ubicacion.distrito) ubicPatch.distrito = form.distrito;
  const cleanDir = form.direccionCivil.trim();
  if (cleanDir !== initial.ubicacion.direccionCivil) ubicPatch.direccionCivil = cleanDir;

  const cleanRef = form.referencia.trim();
  const prevRef = initial.ubicacion.referencia ?? "";
  if (cleanRef !== prevRef) {
    ubicPatch.referencia = cleanRef ? cleanRef : null;
  }

  const hasCoords = form.latitud.trim() !== "" && form.longitud.trim() !== "";
  const prevLat = initial.ubicacion.coordenadas?.latitud;
  const prevLng = initial.ubicacion.coordenadas?.longitud;
  if (hasCoords) {
    const lat = Number(form.latitud);
    const lng = Number(form.longitud);
    if (lat !== prevLat || lng !== prevLng) {
      ubicPatch.coordenadas = { latitud: lat, longitud: lng };
    }
  } else if (initial.ubicacion.coordenadas) {
    ubicPatch.coordenadas = null;
  }

  if (Object.keys(ubicPatch).length > 0) patch.ubicacion = ubicPatch;

  const cleanPhone = form.numeroWhatsApp.trim();
  const prevPhone = initial.contactoWhatsApp?.numero ?? "";
  const prevAuth = initial.contactoWhatsApp?.autorizarPublicacion ?? false;
  if (cleanPhone) {
    if (cleanPhone !== prevPhone || form.autorizarPublicacion !== prevAuth) {
      patch.contactoWhatsApp = { numero: cleanPhone, autorizarPublicacion: form.autorizarPublicacion };
    }
  } else if (initial.contactoWhatsApp) {
    patch.contactoWhatsApp = null;
  }

  return patch;
}

export function OwnerHttpsFormPage({
  mode,
  establecimientoId,
  onNavigate,
}: {
  mode: "create" | "edit";
  establecimientoId?: string;
  onNavigate: (to: string) => void;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormDraftState>(() => emptyDraft());
  const [initial, setInitial] = useState<M02Propia | null>(null);
  const [loading, setLoading] = useState(mode === "edit");
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    setForm(emptyDraft());
    setInitial(null);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setNotFound(false);
    setStep(0);
  }, [identityKey, mode, establecimientoId]);

  useEffect(() => {
    if (mode !== "edit" || !establecimientoId) {
      setLoading(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId)) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    if (status === "loading") {
      setLoading(true);
      return;
    }
    if (!isAuthorized || operationsSuspended) {
      setLoading(false);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setErrorMsg(undefined);
    setNotFound(false);

    getOwnerEstablishmentHttps(establecimientoId, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setInitial(res);
        setForm(fromPropia(res));
        setLoading(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setNotFound(true);
        } else {
          setErrorMsg("No se pudo cargar el borrador.");
        }
      })
      .finally(() => req.finish());
  }, [mode, establecimientoId, status, isAuthorized, operationsSuspended, identityKey, beginRequest, handleAuthError]);

  if (status === "loading" || loading) return <Loading text="Cargando formulario…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">{mode === "create" ? "Registrar establecimiento" : "Editar establecimiento"}</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con tu cuenta de propietario para continuar.
        </p>
        <div>
          <a href={loginRoute} className="m02-btn m02-btn-primary" onClick={(e) => { e.preventDefault(); onNavigate(loginRoute); }}>
            Iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return <div className="m02-alert m02-alert-error" role="alert">Acceso denegado: se requiere rol de propietario.</div>;
  }

  if (notFound) {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Recurso no disponible</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>El establecimiento solicitado no está disponible para tu cuenta.</p>
        <div>
          <a href="/cuenta/establecimientos" className="m02-btn m02-btn-secondary" onClick={(e) => { e.preventDefault(); onNavigate("/cuenta/establecimientos"); }}>
            Volver a mis establecimientos
          </a>
        </div>
      </div>
    );
  }

  if (mode === "edit" && initial && initial.estadoPublicacion !== "borrador") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <h1 className="m02-page-title">Edición no disponible</h1>
          <EstablishmentStatusBadge estado={initial.estadoPublicacion} />
        </div>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Solo los establecimientos en estado <strong>borrador</strong> admiten edición general.
        </p>
        <div>
          <a
            href={`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`}
            className="m02-btn m02-btn-primary"
            onClick={(e) => { e.preventDefault(); onNavigate(`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`); }}
          >
            Ir al detalle del establecimiento
          </a>
        </div>
      </div>
    );
  }

  async function handleSubmit() {
    if (lockRef.current || saving || operationsSuspended) return;
    const validationError = validateForm(form);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setErrorMsg(undefined);
    setUncertainMsg(undefined);

    if (mode === "create") {
      const payload: M02Alta = {
        nombrePublico: form.nombrePublico.trim(),
        categoria: form.categoria,
        ubicacion: {
          distrito: form.distrito,
          direccionCivil: form.direccionCivil.trim(),
          ...(form.referencia.trim() ? { referencia: form.referencia.trim() } : {}),
          ...(form.latitud.trim() && form.longitud.trim()
            ? { coordenadas: { latitud: Number(form.latitud), longitud: Number(form.longitud) } }
            : {}),
        },
        ...(form.descripcionPublica.trim() ? { descripcionPublica: form.descripcionPublica.trim() } : {}),
        ...(form.numeroWhatsApp.trim()
          ? { contactoWhatsApp: { numero: form.numeroWhatsApp.trim(), autorizarPublicacion: form.autorizarPublicacion } }
          : {}),
      };

      const req = beginRequest();
      lockRef.current = true;
      setSaving(true);
      try {
        const created = await createOwnerEstablishmentHttps(payload, req.signal);
        if (!req.isCurrent()) return;
        onNavigate(`/cuenta/establecimientos/${encodeURIComponent(created.establecimientoId)}`);
      } catch (err) {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && [400, 403, 413, 415].includes(err.status)) {
          setErrorMsg(err.status === 400 ? "Datos inválidos: revisa los campos ingresados." : `Error HTTP ${err.status} al registrar el borrador.`);
        } else {
          setUncertainMsg(
            "No pudimos confirmar si el borrador fue creado por el servidor. Para evitar duplicados, no reenviamos la solicitud automáticamente. Consulta tu listado antes de intentar nuevamente.",
          );
        }
      } finally {
        req.finish();
        lockRef.current = false;
        setSaving(false);
      }
      return;
    }

    if (!initial) return;
    const diff = buildEditDiff(initial, form);
    if (Object.keys(diff).length === 0) {
      setErrorMsg("No hay cambios pendientes para guardar.");
      return;
    }

    const req = beginRequest();
    lockRef.current = true;
    setSaving(true);
    try {
      const updated = await patchOwnerEstablishmentHttps(initial.establecimientoId, diff, req.signal);
      if (!req.isCurrent()) return;
      setInitial(updated);
      setForm(fromPropia(updated));
      setSavedModalOpen(true);
    } catch (err) {
      if (!req.isCurrent()) return;
      if (handleAuthError(err, req.isCurrent)) return;
      if (err instanceof ApiError && err.status === 409) {
        try {
          const fresh = await getOwnerEstablishmentHttps(initial.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setInitial(fresh);
          setForm(fromPropia(fresh));
          setErrorMsg(
            `El estado del establecimiento cambió a "${fresh.estadoPublicacion}" (409). Se actualizó la vista vigente.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("Ocurrió un conflicto 409 y no se pudo reconsultar el estado vigente.");
        }
      } else if (err instanceof ApiError && [400, 403, 404, 413, 415].includes(err.status)) {
        setErrorMsg(`No se pudo guardar (HTTP ${err.status}). Revisa los datos o permisos.`);
      } else {
        try {
          const observed = await getOwnerEstablishmentHttps(initial.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setInitial(observed);
          setForm(fromPropia(observed));
          setUncertainMsg(
            `La respuesta de guardado se perdió. Estado observado actualmente en el servidor: "${observed.estadoPublicacion}". Verifica los campos mostrados antes de decidir una nueva edición.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "La respuesta de guardado se perdió y la reconsulta falló. El resultado permanece incierto; no reenviamos automáticamente.",
          );
        }
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="form-page-title" style={{ display: "grid", gap: 18 }}>
      <div className="m02-page-head">
        <div>
          <h1 id="form-page-title" className="m02-page-title">
            {mode === "create" ? "Registrar establecimiento" : "Editar establecimiento"}
          </h1>
          <p className="m02-page-subtitle">
            {mode === "create"
              ? "Completa los pasos para registrar tu establecimiento."
              : "Actualiza los datos permitidos de tu borrador. La categoría no se puede cambiar."}
          </p>
        </div>
        {initial && <EstablishmentStatusBadge estado={initial.estadoPublicacion} />}
      </div>

      <EstablishmentFormStepper currentStep={step} onSelectStep={setStep} />

      {errorMsg && <div className="m02-alert m02-alert-error" role="alert">{errorMsg}</div>}
      {uncertainMsg && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 10 }}>
          <span>{uncertainMsg}</span>
          <div>
            <a
              href="/cuenta/establecimientos"
              className="m02-btn m02-btn-secondary"
              onClick={(e) => { e.preventDefault(); onNavigate("/cuenta/establecimientos"); }}
            >
              Consultar mis establecimientos
            </a>
          </div>
        </div>
      )}

      <div className="m02-two-col">
        <div className="m02-glass-card" style={{ display: "grid", gap: 16 }}>
          {step === 0 && (
            <div className="m02-form-grid">
              <div className="m02-field">
                <label className="m02-label" htmlFor="f-nombre">Nombre del establecimiento *</label>
                <input
                  id="f-nombre"
                  className="m02-input"
                  value={form.nombrePublico}
                  onChange={(e) => setForm((f) => ({ ...f, nombrePublico: e.target.value }))}
                />
              </div>
              <div className="m02-field">
                <label className="m02-label" htmlFor="f-categoria">Categoría *</label>
                <select
                  id="f-categoria"
                  className="m02-select"
                  disabled={mode === "edit"}
                  value={form.categoria}
                  onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value as M02Categoria }))}
                >
                  {M02_CATEGORIAS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
                {mode === "edit" && <span className="m02-hint">La categoría es inmutable durante edición.</span>}
              </div>
              <div className="m02-field is-full">
                <label className="m02-label" htmlFor="f-desc">Descripción pública (opcional)</label>
                <textarea
                  id="f-desc"
                  rows={4}
                  className="m02-textarea"
                  value={form.descripcionPublica}
                  onChange={(e) => setForm((f) => ({ ...f, descripcionPublica: e.target.value }))}
                />
                {mode === "edit" && form.descripcionPublica && (
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    style={{ justifySelf: "start" }}
                    onClick={() => setForm((f) => ({ ...f, descripcionPublica: "" }))}
                  >
                    Limpiar descripción (enviar null)
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="m02-form-grid">
              <div className="m02-field">
                <label className="m02-label" htmlFor="f-distrito">Distrito *</label>
                <select
                  id="f-distrito"
                  className="m02-select"
                  value={form.distrito}
                  onChange={(e) => setForm((f) => ({ ...f, distrito: e.target.value as M02Distrito }))}
                >
                  {M02_DISTRITOS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div className="m02-field">
                <label className="m02-label" htmlFor="f-dir">Dirección *</label>
                <input
                  id="f-dir"
                  className="m02-input"
                  value={form.direccionCivil}
                  onChange={(e) => setForm((f) => ({ ...f, direccionCivil: e.target.value }))}
                />
              </div>
              <div className="m02-field is-full">
                <label className="m02-label" htmlFor="f-ref">Referencia (opcional)</label>
                <input
                  id="f-ref"
                  className="m02-input"
                  value={form.referencia}
                  onChange={(e) => setForm((f) => ({ ...f, referencia: e.target.value }))}
                />
              </div>
              <div className="m02-field">
                <label className="m02-label" htmlFor="f-lat">Latitud (opcional, par)</label>
                <input
                  id="f-lat"
                  className="m02-input"
                  placeholder="-13.1631"
                  value={form.latitud}
                  onChange={(e) => setForm((f) => ({ ...f, latitud: e.target.value }))}
                />
              </div>
              <div className="m02-field">
                <label className="m02-label" htmlFor="f-lng">Longitud (opcional, par)</label>
                <input
                  id="f-lng"
                  className="m02-input"
                  placeholder="-74.2236"
                  value={form.longitud}
                  onChange={(e) => setForm((f) => ({ ...f, longitud: e.target.value }))}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="m02-form-grid">
              <div className="m02-field is-full">
                <label className="m02-label" htmlFor="f-wa">Número de WhatsApp (opcional, formato +51...)</label>
                <input
                  id="f-wa"
                  className="m02-input"
                  placeholder="+51987654321"
                  value={form.numeroWhatsApp}
                  onChange={(e) => setForm((f) => ({ ...f, numeroWhatsApp: e.target.value }))}
                />
                <span className="m02-hint">Tras normalizar: prefijo +, 8 a 15 dígitos, primera cifra distinta de cero.</span>
              </div>
              <div className="m02-field is-full">
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={form.autorizarPublicacion}
                    onChange={(e) => setForm((f) => ({ ...f, autorizarPublicacion: e.target.checked }))}
                  />
                  <span>Autorizar exposición pública del enlace WhatsApp cuando el establecimiento esté publicado</span>
                </label>
              </div>
              {mode === "edit" && form.numeroWhatsApp && (
                <div className="m02-field is-full">
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary"
                    style={{ justifySelf: "start" }}
                    onClick={() => setForm((f) => ({ ...f, numeroWhatsApp: "", autorizarPublicacion: false }))}
                  >
                    Eliminar contacto del borrador (enviar null)
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div style={{ display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Vista previa en memoria (borrador)</h2>
              <p style={{ margin: 0 }}><strong>Nombre:</strong> {form.nombrePublico || "—"}</p>
              <p style={{ margin: 0 }}><strong>Categoría:</strong> {formatM02Categoria(form.categoria)}</p>
              <p style={{ margin: 0 }}><strong>Descripción:</strong> {form.descripcionPublica || "Sin descripción"}</p>
              <p style={{ margin: 0 }}>
                <strong>Ubicación:</strong> {form.direccionCivil || "—"} · {formatM02Distrito(form.distrito)}
                {form.referencia ? ` (${form.referencia})` : ""}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Contacto:</strong>{" "}
                {form.numeroWhatsApp
                  ? `${form.numeroWhatsApp} (${form.autorizarPublicacion ? "autorizado al publicar" : "no autorizado públicamente"})`
                  : "Sin contacto"}
              </p>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Confirmación de envío</h2>
              <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                {mode === "create"
                  ? "Al confirmar se enviará una única petición POST y el establecimiento quedará en estado borrador."
                  : "Al confirmar se enviará una única petición PATCH con los campos modificados de tu borrador."}
              </p>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, paddingTop: 10, borderTop: "1px solid var(--m02-glass-border)" }}>
            <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setLeaveModalOpen(true)}>
              Cancelar
            </button>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {step > 0 && (
                <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setStep((s) => s - 1)}>
                  ← Anterior
                </button>
              )}
              {step < 4 ? (
                <button type="button" className="m02-btn m02-btn-primary" onClick={() => setStep((s) => s + 1)}>
                  Siguiente →
                </button>
              ) : (
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  disabled={saving || operationsSuspended}
                  onClick={() => void handleSubmit()}
                >
                  <M02Icon kind="check" size={16} />
                  <span>{saving ? "Enviando…" : mode === "create" ? "Guardar borrador" : "Guardar cambios"}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <aside className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.06rem", color: "var(--m02-violet-deep)" }}>
            {mode === "create" ? "Registro en borrador" : "Resumen del borrador"}
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            {mode === "create"
              ? "Revisa cada paso con calma; el registro se enviará al confirmar el último paso."
              : "Puedes navegar entre los pasos para actualizar los datos antes de guardar."}
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", color: "var(--m02-muted)", display: "grid", gap: 6 }}>
            <li>Estado inicial: borrador (no visible en el portal público).</li>
            <li>La publicación requiere revisión administrativa posterior.</li>
            {mode === "edit" && <li>Los campos que no modifiques conservarán su valor actual.</li>}
          </ul>
        </aside>
      </div>

      <ConfirmModal open={leaveModalOpen} title="Cambios sin guardar" onClose={() => setLeaveModalOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Deseas salir del formulario? Los cambios no confirmados en el servidor se descartarán.
        </p>
        <div className="m02-modal-actions">
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setLeaveModalOpen(false)}>
            Seguir editando
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => {
              setLeaveModalOpen(false);
              onNavigate(initial ? `/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}` : "/cuenta/establecimientos");
            }}
          >
            Salir sin guardar
          </button>
        </div>
      </ConfirmModal>

      <ConfirmModal open={savedModalOpen} title="Cambios guardados" onClose={() => setSavedModalOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          La información del borrador se actualizó correctamente en el servidor.
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => {
              setSavedModalOpen(false);
              if (initial) onNavigate(`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`);
            }}
          >
            Aceptar
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
