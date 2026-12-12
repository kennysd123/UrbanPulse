import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { Loading } from "../../../shared/components/States";
import { formatearFechaHora } from "../../../shared/format/fechaHora";
import { loginRoute } from "../../usuarios";
import {
  createOwnerEstablishmentHttps,
  getOwnerEstablishmentHttps,
  patchOwnerEstablishmentHttps,
} from "../api/establecimientos.https.api";
import {
  CategoryPlaceholderArt,
  ConfirmModal,
  EstablishmentFormStepper,
  EstablishmentStatusBadge,
  M02Icon,
} from "../components/M02Ui";
import { PhotoDraftSelector } from "../components/PhotoDraftSelector";
import { ServerPhotoGallerySection } from "../components/ServerPhotoGallerySection";
import { useOptionalOwnerEstablishmentContext } from "../context/OwnerEstablishmentContext";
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
import {
  limitesGaleriaPorDefecto,
  type DraftPhotoItem,
} from "../types/multimedia.https";
import {
  ejecutarColaFotografiasBorrador,
  revocarUrlsBorrador,
  type BatchDraftUploadResult,
} from "../utils/multimediaQueue";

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

function validateForm(form: FormDraftState, isPublishedEdit: boolean): string | undefined {
  if (!form.nombrePublico.trim()) return "El nombre del establecimiento es obligatorio.";
  if (isPublishedEdit) {
    return undefined;
  }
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

export function buildOwnerEditDiff(initial: M02Propia, form: FormDraftState): M02Edicion {
  const patch: M02Edicion = {};
  const cleanName = form.nombrePublico.trim();
  if (cleanName !== initial.nombrePublico) patch.nombrePublico = cleanName;

  const cleanDesc = form.descripcionPublica.trim();
  const prevDesc = initial.descripcionPublica ?? "";
  if (cleanDesc !== prevDesc) {
    patch.descripcionPublica = cleanDesc ? cleanDesc : null;
  }

  const cleanRef = form.referencia.trim();
  const prevRef = initial.ubicacion.referencia ?? "";

  // D-12 (ADM01): en una ficha publicada solo se admiten nombrePublico, descripcionPublica y ubicacion.referencia.
  if (initial.estadoPublicacion === "publicado") {
    if (cleanRef !== prevRef) {
      patch.ubicacion = { referencia: cleanRef ? cleanRef : null };
    }
    return patch;
  }

  const ubicPatch: NonNullable<M02Edicion["ubicacion"]> = {};
  if (form.distrito !== initial.ubicacion.distrito) ubicPatch.distrito = form.distrito;
  const cleanDir = form.direccionCivil.trim();
  if (cleanDir !== initial.ubicacion.direccionCivil) ubicPatch.direccionCivil = cleanDir;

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
  const ownerCtx = useOptionalOwnerEstablishmentContext();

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
  const [reloadTick, setReloadTick] = useState(0);
  const [draftPhotos, setDraftPhotos] = useState<DraftPhotoItem[]>([]);
  const [createdDraft, setCreatedDraft] = useState<M02Propia | null>(null);
  const [uploadSummary, setUploadSummary] = useState<BatchDraftUploadResult | null>(null);
  const draftPhotosRef = useRef<DraftPhotoItem[]>([]);
  draftPhotosRef.current = draftPhotos;
  const lockRef = useRef(false);
  const limitesEstablecimiento = limitesGaleriaPorDefecto("establecimiento");

  useEffect(() => {
    return () => {
      revocarUrlsBorrador(draftPhotosRef.current);
    };
  }, []);

  useEffect(() => {
    revocarUrlsBorrador(draftPhotosRef.current);
    setDraftPhotos([]);
    setCreatedDraft(null);
    setUploadSummary(null);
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
          setErrorMsg("No se pudo cargar la ficha del establecimiento.");
        }
      })
      .finally(() => req.finish());
  }, [mode, establecimientoId, status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  if (status === "loading" || loading) return <Loading text="Cargando formulario…" />;

  if (operationsSuspended || status !== "authenticated") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">{mode === "create" ? "Registrar establecimiento" : "Editar establecimiento"}</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Inicia sesión con tu cuenta de propietario para continuar.
        </p>
        <div>
          <a
            href={loginRoute}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            Iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="m02-alert m02-alert-error" role="alert">
        Acceso denegado: se requiere rol de propietario.
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <h1 className="m02-page-title">Recurso no disponible</h1>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>El establecimiento solicitado no está disponible para tu cuenta.</p>
        <div>
          <a
            href="/cuenta/establecimientos"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/cuenta/establecimientos");
            }}
          >
            Volver a mis establecimientos
          </a>
        </div>
      </div>
    );
  }

  if (mode === "edit" && initial && initial.estadoPublicacion === "retirado") {
    return (
      <div className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <h1 className="m02-page-title">Edición no disponible</h1>
          <EstablishmentStatusBadge estado={initial.estadoPublicacion} />
        </div>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Este establecimiento se encuentra <strong>retirado</strong> y solo admite consulta privada.
        </p>
        <div>
          <a
            href={`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`);
            }}
          >
            Ir al detalle del establecimiento
          </a>
        </div>
      </div>
    );
  }

  const isPublishedEdit = mode === "edit" && initial?.estadoPublicacion === "publicado";
  const openObservations = (initial?.observaciones ?? []).filter((o) => o.estado === "abierta");
  const validDraftPhotos = draftPhotos.filter((item) => !item.clientError);
  const coverDraftPhoto = validDraftPhotos.find((item) => item.portada) ?? validDraftPhotos[0];

  async function handleRetryDraftPhoto(targetLocalId?: string) {
    if (!createdDraft || lockRef.current || saving || operationsSuspended) return;
    const req = beginRequest();
    lockRef.current = true;
    setSaving(true);
    setErrorMsg(undefined);
    try {
      const batch = await ejecutarColaFotografiasBorrador({
        ref: { entidad: "establecimiento", establecimientoId: createdDraft.establecimientoId },
        items: draftPhotosRef.current,
        targetLocalId,
        onUpdateItems: setDraftPhotos,
        signal: req.signal,
      });
      if (!req.isCurrent()) return;
      setUploadSummary(batch);
      if (batch.pendientesORechazadas === 0) {
        onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`);
      }
    } finally {
      req.finish();
      lockRef.current = false;
      setSaving(false);
    }
  }

  async function handleSubmit() {
    if (lockRef.current || saving || operationsSuspended) return;
    if (mode === "create" && createdDraft) {
      await handleRetryDraftPhoto();
      return;
    }
    const validationError = validateForm(form, isPublishedEdit);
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
      let draftTarget: M02Propia | null = null;
      try {
        // Regla obligatoria: el borrador se crea una sola vez; un fallo en fotografías nunca recrea el borrador.
        const created = await createOwnerEstablishmentHttps(payload, req.signal);
        if (!req.isCurrent()) return;
        draftTarget = created;
        setCreatedDraft(created);
        ownerCtx?.upsertEstablishment(created, true);

        const toUpload = draftPhotosRef.current.filter((item) => !item.clientError);
        if (toUpload.length === 0) {
          onNavigate(`/cuenta/establecimientos/${encodeURIComponent(created.establecimientoId)}`);
          return;
        }

        const batch = await ejecutarColaFotografiasBorrador({
          ref: { entidad: "establecimiento", establecimientoId: created.establecimientoId },
          items: draftPhotosRef.current,
          onUpdateItems: setDraftPhotos,
          signal: req.signal,
        });
        if (!req.isCurrent()) return;
        setUploadSummary(batch);

        if (batch.pendientesORechazadas === 0) {
          onNavigate(`/cuenta/establecimientos/${encodeURIComponent(created.establecimientoId)}`);
        }
      } catch (err) {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) return;
        if (draftTarget) {
          setErrorMsg(
            "El borrador ya fue creado, pero ocurrió un inconveniente al transferir algunas fotografías. Puedes reintentarlas aquí o continuar en la edición.",
          );
        } else if (err instanceof ApiError && [400, 403, 413, 415].includes(err.status)) {
          setErrorMsg(
            err.status === 400
              ? "Datos inválidos: revisa los campos ingresados."
              : "No se pudo registrar el establecimiento con los datos enviados.",
          );
        } else {
          setUncertainMsg(
            "No pudimos confirmar si el establecimiento fue creado por el servidor. Para evitar duplicados, no reenviamos la solicitud automáticamente. Consulta tu listado antes de intentar nuevamente.",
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
    const diff = buildOwnerEditDiff(initial, form);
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
      const fresh = await getOwnerEstablishmentHttps(initial.establecimientoId, req.signal).catch(() => null);
      if (!req.isCurrent()) return;
      const effective = fresh ?? updated;
      setInitial(effective);
      setForm(fromPropia(effective));
      ownerCtx?.upsertEstablishment(effective, false);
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
            `El estado del establecimiento cambió a «${fresh.estadoPublicacion}» o alguno de los campos ya no es editable. Se actualizó la vista vigente.`,
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg("No pudimos confirmar el estado actual del establecimiento tras el conflicto.");
        }
      } else if (err instanceof ApiError && [400, 403, 404, 413, 415].includes(err.status)) {
        setErrorMsg("No se pudieron guardar los cambios. Revisa que los datos ingresados sean válidos.");
      } else {
        try {
          const observed = await getOwnerEstablishmentHttps(initial.establecimientoId, req.signal);
          if (!req.isCurrent()) return;
          setInitial(observed);
          setForm(fromPropia(observed));
          setUncertainMsg(
            "No pudimos confirmar la respuesta de guardado. Mostramos los datos observados actualmente en el servidor para que verifiques si el cambio se aplicó.",
          );
        } catch {
          if (!req.isCurrent()) return;
          setUncertainMsg(
            "No pudimos confirmar el resultado del guardado ni volver a consultar la ficha. No reenviamos automáticamente.",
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
            {mode === "create"
              ? "Registrar establecimiento"
              : isPublishedEdit
                ? "Editar información pública"
                : "Editar establecimiento"}
          </h1>
          <p className="m02-page-subtitle">
            {mode === "create"
              ? "Completa los pasos para registrar tu establecimiento."
              : isPublishedEdit
                ? "Actualiza el nombre público, la descripción y la referencia de ubicación sin afectar tus reservas existentes."
                : "Actualiza los datos permitidos de tu borrador. La categoría no se puede cambiar."}
          </p>
        </div>
        {initial && <EstablishmentStatusBadge estado={initial.estadoPublicacion} />}
      </div>

      {isPublishedEdit && (
        <div className="m02-alert m02-alert-info" role="note" data-testid="owner-published-edit-notice">
          <strong>Edición de establecimiento publicado:</strong> puedes actualizar el nombre, la descripción pública y
          la referencia de llegada. El distrito, la dirección, las coordenadas y el número de WhatsApp permanecen
          protegidos.
        </div>
      )}

      {openObservations.length > 0 && (
        <div className="m02-alert m02-alert-warn" role="note" style={{ display: "grid", gap: 6 }}>
          <strong>Observaciones abiertas del administrador:</strong>
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
            {openObservations.map((obs) => (
              <li key={obs.observacionId}>
                {obs.texto} <span style={{ fontWeight: 400 }}>({formatearFechaHora(obs.creadaEn)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isPublishedEdit && <EstablishmentFormStepper currentStep={step} onSelectStep={setStep} />}

      {errorMsg && (
        <div className="m02-alert m02-alert-error" role="alert">
          {errorMsg}
        </div>
      )}
      {uncertainMsg && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 10 }}>
          <span>{uncertainMsg}</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {mode === "edit" ? (
              <button
                type="button"
                className="m02-btn m02-btn-secondary"
                onClick={() => {
                  setUncertainMsg(undefined);
                  setReloadTick((t) => t + 1);
                }}
              >
                Volver a consultar ficha
              </button>
            ) : (
              <a
                href="/cuenta/establecimientos"
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/cuenta/establecimientos");
                }}
              >
                Consultar mis establecimientos
              </a>
            )}
          </div>
        </div>
      )}

      <div className="m02-two-col">
        <div className="m02-glass-card" style={{ display: "grid", gap: 16 }}>
          {isPublishedEdit ? (
            <div className="m02-form-grid">
              <div className="m02-field is-full">
                <label className="m02-label" htmlFor="f-nombre">
                  Nombre público del establecimiento *
                </label>
                <input
                  id="f-nombre"
                  className="m02-input"
                  value={form.nombrePublico}
                  onChange={(e) => setForm((f) => ({ ...f, nombrePublico: e.target.value }))}
                />
              </div>

              <div className="m02-field is-full">
                <label className="m02-label" htmlFor="f-desc">
                  Descripción pública (opcional)
                </label>
                <textarea
                  id="f-desc"
                  rows={4}
                  className="m02-textarea"
                  value={form.descripcionPublica}
                  onChange={(e) => setForm((f) => ({ ...f, descripcionPublica: e.target.value }))}
                />
              </div>

              <div className="m02-field is-full">
                <label className="m02-label" htmlFor="f-ref">
                  Referencia de ubicación (opcional)
                </label>
                <input
                  id="f-ref"
                  className="m02-input"
                  value={form.referencia}
                  onChange={(e) => setForm((f) => ({ ...f, referencia: e.target.value }))}
                />
              </div>

              <div className="m02-field">
                <label className="m02-label" htmlFor="f-distrito-locked">
                  Distrito (bloqueado en ficha publicada)
                </label>
                <input
                  id="f-distrito-locked"
                  className="m02-input"
                  disabled
                  value={formatM02Distrito(form.distrito)}
                />
              </div>

              <div className="m02-field">
                <label className="m02-label" htmlFor="f-dir-locked">
                  Dirección (bloqueada en ficha publicada)
                </label>
                <input
                  id="f-dir-locked"
                  className="m02-input"
                  disabled
                  value={form.direccionCivil}
                />
              </div>
            </div>
          ) : (
            <>
              {step === 0 && (
                <div className="m02-form-grid">
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-nombre">
                      Nombre del establecimiento *
                    </label>
                    <input
                      id="f-nombre"
                      className="m02-input"
                      value={form.nombrePublico}
                      onChange={(e) => setForm((f) => ({ ...f, nombrePublico: e.target.value }))}
                    />
                  </div>
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-categoria">
                      Categoría *
                    </label>
                    <select
                      id="f-categoria"
                      className="m02-select"
                      disabled={mode === "edit"}
                      value={form.categoria}
                      onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value as M02Categoria }))}
                    >
                      {M02_CATEGORIAS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    {mode === "edit" && <span className="m02-hint">La categoría no cambia durante la edición.</span>}
                  </div>
                  <div className="m02-field is-full">
                    <label className="m02-label" htmlFor="f-desc">
                      Descripción pública (opcional)
                    </label>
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
                        Quitar descripción
                      </button>
                    )}
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="m02-form-grid">
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-distrito">
                      Distrito *
                    </label>
                    <select
                      id="f-distrito"
                      className="m02-select"
                      value={form.distrito}
                      onChange={(e) => setForm((f) => ({ ...f, distrito: e.target.value as M02Distrito }))}
                    >
                      {M02_DISTRITOS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-dir">
                      Dirección *
                    </label>
                    <input
                      id="f-dir"
                      className="m02-input"
                      value={form.direccionCivil}
                      onChange={(e) => setForm((f) => ({ ...f, direccionCivil: e.target.value }))}
                    />
                  </div>
                  <div className="m02-field is-full">
                    <label className="m02-label" htmlFor="f-ref">
                      Referencia (opcional)
                    </label>
                    <input
                      id="f-ref"
                      className="m02-input"
                      value={form.referencia}
                      onChange={(e) => setForm((f) => ({ ...f, referencia: e.target.value }))}
                    />
                  </div>
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-lat">
                      Latitud (opcional, en par)
                    </label>
                    <input
                      id="f-lat"
                      className="m02-input"
                      placeholder="-13.1631"
                      value={form.latitud}
                      onChange={(e) => setForm((f) => ({ ...f, latitud: e.target.value }))}
                    />
                  </div>
                  <div className="m02-field">
                    <label className="m02-label" htmlFor="f-lng">
                      Longitud (opcional, en par)
                    </label>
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
                    <label className="m02-label" htmlFor="f-wa">
                      Número de WhatsApp (opcional, formato +51…)
                    </label>
                    <input
                      id="f-wa"
                      className="m02-input"
                      placeholder="+51987654321"
                      value={form.numeroWhatsApp}
                      onChange={(e) => setForm((f) => ({ ...f, numeroWhatsApp: e.target.value }))}
                    />
                    <span className="m02-hint">Incluye el código de país, por ejemplo +51 966 123 456.</span>
                  </div>
                  <div className="m02-field is-full">
                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={form.autorizarPublicacion}
                        onChange={(e) => setForm((f) => ({ ...f, autorizarPublicacion: e.target.checked }))}
                      />
                      <span>Autorizar mostrar el enlace de WhatsApp cuando el establecimiento esté publicado</span>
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
                        Quitar contacto del borrador
                      </button>
                    </div>
                  )}
                </div>
              )}

              {step === 3 && (
                <div style={{ display: "grid", gap: 12 }}>
                  {mode === "create" ? (
                    <PhotoDraftSelector
                      titulo="Fotografías del establecimiento (opcional)"
                      subtitulo="Elige hasta 10 fotografías para la galería de tu establecimiento y define cuál será la portada. Si prefieres, puedes omitir este paso y agregarlas más adelante."
                      items={draftPhotos}
                      limites={limitesEstablecimiento}
                      disabled={saving || Boolean(createdDraft)}
                      onChange={setDraftPhotos}
                      onRetryItem={createdDraft ? (localId) => void handleRetryDraftPhoto(localId) : undefined}
                      onSkip={!createdDraft ? () => setStep(4) : undefined}
                    />
                  ) : initial ? (
                    <ServerPhotoGallerySection
                      refGaleria={{ entidad: "establecimiento", establecimientoId: initial.establecimientoId }}
                      nombreEntidad={form.nombrePublico || initial.nombrePublico}
                      titulo="Fotografías del establecimiento"
                      onAuthError={handleAuthError}
                    />
                  ) : null}
                </div>
              )}

              {step === 4 && (
                <div style={{ display: "grid", gap: 12 }}>
                  <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Vista previa</h2>
                  {mode === "create" && (
                    <div style={{ display: "grid", gap: 10 }}>
                      {coverDraftPhoto?.previewUrl ? (
                        <div
                          style={{
                            position: "relative",
                            borderRadius: 16,
                            overflow: "hidden",
                            border: "1px solid rgba(124, 58, 237, 0.2)",
                            aspectRatio: "16 / 9",
                            maxHeight: 240,
                            background: "#f8fafc",
                          }}
                        >
                          <img
                            src={coverDraftPhoto.previewUrl}
                            alt={`Foto de ${form.nombrePublico || "establecimiento"}`}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                          <span
                            className="m02-badge is-publicado"
                            style={{ position: "absolute", top: 10, left: 10, boxShadow: "0 2px 8px rgba(15,23,42,0.22)" }}
                          >
                            Portada seleccionada ({validDraftPhotos.length}/{limitesEstablecimiento.maximoFotografias})
                          </span>
                        </div>
                      ) : (
                        <CategoryPlaceholderArt categoria={form.categoria} />
                      )}

                      {validDraftPhotos.length > 1 && (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} aria-label="Miniaturas seleccionadas">
                          {validDraftPhotos.map((photo, idx) => (
                            <div
                              key={photo.localId}
                              style={{
                                width: 68,
                                height: 52,
                                borderRadius: 10,
                                overflow: "hidden",
                                border: photo.portada
                                  ? "2px solid var(--m02-violet)"
                                  : "1px solid rgba(124, 58, 237, 0.2)",
                              }}
                            >
                              <img
                                src={photo.previewUrl}
                                alt={`Vista previa ${idx + 1}`}
                                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <p style={{ margin: 0 }}>
                    <strong>Nombre:</strong> {form.nombrePublico || "—"}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Categoría:</strong> {formatM02Categoria(form.categoria)}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Descripción:</strong> {form.descripcionPublica || "Sin descripción"}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Ubicación:</strong> {form.direccionCivil || "—"} · {formatM02Distrito(form.distrito)}
                    {form.referencia ? ` (${form.referencia})` : ""}
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Contacto:</strong>{" "}
                    {form.numeroWhatsApp
                      ? `${form.numeroWhatsApp} (${
                          form.autorizarPublicacion ? "autorizado al publicar" : "no visible públicamente"
                        })`
                      : "Sin contacto"}
                  </p>
                  {mode === "create" && (
                    <p style={{ margin: 0 }}>
                      <strong>Fotografías:</strong>{" "}
                      {validDraftPhotos.length > 0
                        ? `${validDraftPhotos.length} seleccionada${validDraftPhotos.length === 1 ? "" : "s"}`
                        : "Sin fotografías por ahora (opcional)"}
                    </p>
                  )}
                </div>
              )}

              {step === 5 && (
                <div style={{ display: "grid", gap: 12 }}>
                  <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Confirmación de guardado</h2>
                  {mode === "create" && createdDraft ? (
                    <div style={{ display: "grid", gap: 12 }} data-testid="draft-created-photo-recovery">
                      <div className="m02-alert m02-alert-warn" role="status" style={{ display: "grid", gap: 6 }}>
                        <strong>
                          Borrador creado · {uploadSummary?.cargadas ?? draftPhotos.filter((i) => i.status === "cargada").length} de{" "}
                          {uploadSummary?.totalValidas ?? validDraftPhotos.length} fotografías cargadas
                        </strong>
                        <span>
                          Tu establecimiento <strong>{createdDraft.nombrePublico}</strong> ya quedó registrado en borrador.
                          {uploadSummary?.avisoGeneral
                            ? ` ${uploadSummary.avisoGeneral}`
                            : " Algunas fotografías no pudieron completarse. Puedes reintentarlas aquí sin duplicar el borrador o continuar hacia la ficha del establecimiento."}
                        </span>
                      </div>

                      <PhotoDraftSelector
                        titulo="Estado de carga de fotografías"
                        subtitulo="Reintenta las fotografías pendientes o continúa hacia la edición del establecimiento."
                        items={draftPhotos}
                        limites={limitesEstablecimiento}
                        disabled={saving}
                        onChange={setDraftPhotos}
                        onRetryItem={(localId) => void handleRetryDraftPhoto(localId)}
                      />

                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <a
                          href={`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}/editar`}
                          className="m02-btn m02-btn-secondary"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}/editar`);
                          }}
                        >
                          Continuar en edición del establecimiento
                        </a>
                        <a
                          href={`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`}
                          className="m02-btn m02-btn-primary"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`);
                          }}
                        >
                          Ir al detalle del establecimiento
                        </a>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p style={{ margin: 0, color: "var(--m02-muted)" }}>
                        {mode === "create"
                          ? validDraftPhotos.length > 0
                            ? `Al confirmar se registrará tu establecimiento en estado borrador y se cargarán ${validDraftPhotos.length} fotografía${validDraftPhotos.length === 1 ? "" : "s"} respetando tu portada y orden elegidos.`
                            : "Al confirmar se registrará tu establecimiento en estado borrador para su revisión."
                          : "Al confirmar se guardarán los cambios realizados en tu borrador."}
                      </p>
                      {mode === "create" && saving && validDraftPhotos.length > 0 && (
                        <PhotoDraftSelector
                          titulo="Cargando fotografías del borrador…"
                          subtitulo="Espera mientras transferimos cada fotografía seleccionada."
                          items={draftPhotos}
                          limites={limitesEstablecimiento}
                          disabled
                          compact
                          onChange={setDraftPhotos}
                        />
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              paddingTop: 10,
              borderTop: "1px solid var(--m02-glass-border)",
            }}
          >
            <button
              type="button"
              className="m02-btn m02-btn-secondary"
              disabled={saving}
              onClick={() => {
                if (createdDraft) {
                  onNavigate(`/cuenta/establecimientos/${encodeURIComponent(createdDraft.establecimientoId)}`);
                  return;
                }
                setLeaveModalOpen(true);
              }}
            >
              {createdDraft ? "Ir al borrador creado" : "Cancelar"}
            </button>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {!isPublishedEdit && step > 0 && !createdDraft && (
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary"
                  disabled={saving}
                  onClick={() => setStep((s) => s - 1)}
                >
                  ← Anterior
                </button>
              )}
              {!isPublishedEdit && step < 5 ? (
                <button
                  type="button"
                  className="m02-btn m02-btn-primary"
                  disabled={saving}
                  onClick={() => setStep((s) => s + 1)}
                >
                  Siguiente →
                </button>
              ) : (
                (!createdDraft || draftPhotos.some((i) => !i.clientError && i.status !== "cargada" && i.retryable)) && (
                  <button
                    type="button"
                    className="m02-btn m02-btn-primary"
                    disabled={saving || operationsSuspended}
                    onClick={() => void handleSubmit()}
                  >
                    <M02Icon kind="check" size={16} />
                    <span>
                      {saving
                        ? mode === "create" && validDraftPhotos.length > 0
                          ? "Guardando y cargando fotografías…"
                          : "Guardando…"
                        : createdDraft
                          ? "Reintentar fotografías pendientes"
                          : mode === "create"
                            ? "Guardar borrador"
                            : "Guardar cambios"}
                    </span>
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        <aside className="m02-glass-card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.06rem", color: "var(--m02-violet-deep)" }}>
            {mode === "create"
              ? "Registro en borrador"
              : isPublishedEdit
                ? "Edición en ficha publicada"
                : "Resumen del borrador"}
          </h2>
          <p className="m02-hint" style={{ margin: 0 }}>
            {mode === "create"
              ? "Revisa cada paso con calma; el registro se guardará al confirmar el último paso."
              : isPublishedEdit
                ? "Los cambios permitidos se reflejan de inmediato sin alterar horarios, canchas ni reservas confirmadas."
                : "Puedes navegar entre los pasos para actualizar los datos antes de guardar."}
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", color: "var(--m02-muted)", display: "grid", gap: 6 }}>
            {isPublishedEdit ? (
              <>
                <li>Campos editables: nombre público, descripción y referencia.</li>
                <li>Para ocultar tu WhatsApp publicado, usa «Revocar contacto» en el detalle.</li>
                <li>Las reservas existentes no se ven afectadas.</li>
              </>
            ) : (
              <>
                <li>Estado inicial: borrador (no visible en el portal público).</li>
                <li>La publicación requiere revisión administrativa posterior.</li>
                {mode === "edit" && <li>Los campos que no modifiques conservarán su valor actual.</li>}
              </>
            )}
          </ul>
        </aside>
      </div>

      {isPublishedEdit && initial && (
        <ServerPhotoGallerySection
          refGaleria={{ entidad: "establecimiento", establecimientoId: initial.establecimientoId }}
          nombreEntidad={form.nombrePublico || initial.nombrePublico}
          titulo="Fotografías publicadas del establecimiento"
          onAuthError={handleAuthError}
        />
      )}

      <ConfirmModal open={leaveModalOpen} title="Cambios sin guardar" onClose={() => setLeaveModalOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          ¿Deseas salir del formulario? Los cambios no guardados se descartarán.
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
              onNavigate(
                initial
                  ? `/cuenta/establecimientos/${encodeURIComponent(initial.establecimientoId)}`
                  : "/cuenta/establecimientos",
              );
            }}
          >
            Salir sin guardar
          </button>
        </div>
      </ConfirmModal>

      <ConfirmModal open={savedModalOpen} title="Cambios guardados" onClose={() => setSavedModalOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          La información del establecimiento se actualizó correctamente.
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
