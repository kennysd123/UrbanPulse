import { useEffect, useMemo, useRef, useState } from "react";
import arcoImg from "../../../assets/auth/arco-del-triunfo-transparente.webp";
import { ApiError } from "../../../shared/api/httpClient";
import { EmptyState, Loading } from "../../../shared/components/States";
import {
  ConfirmModal,
  ejecutarColaFotografiasBorrador,
  formatM02Categoria,
  getOwnerEstablishmentHttps,
  isValidEstablishmentId,
  limitesGaleriaPorDefecto,
  M02_ESTADOS,
  M02Icon,
  PhotoDraftSelector,
  revocarUrlsBorrador,
  ServerPhotoGallerySection,
  useIdentityIsolation,
  type BatchDraftUploadResult,
  type DraftPhotoItem,
  type M02EstadoPublicacion,
  type M02Propia,
} from "../../establecimientos";

function formatM02Estado(estado: M02EstadoPublicacion): string {
  return M02_ESTADOS.find((e) => e.value === estado)?.label ?? estado;
}
import { loginRoute } from "../../usuarios";
import {
  createOwnerResourceHttps,
  describeM03ApiError,
  getOwnerResourceHttps,
  isUncertainMutationError,
  ownerResourceDetailHttpsRoute,
  ownerResourcesHttpsRoute,
  patchOwnerResourceHttps,
} from "../api/recursos.https.api";
import {
  centimosToDecimalInput,
  deriveModalityFromCategory,
  formatM03Modalidad,
  isValidResourceId,
  M03_CRITERIOS,
  parseDecimalPenToCentimos,
  type M03AltaRecurso,
  type M03CriterioTarifa,
  type M03EdicionRecurso,
  type M03Recurso,
  type M03TarifaReferencial,
} from "../types/recurso.https";

interface ResourceFormState {
  nombre: string;
  capacidad: string;
  incluirTarifa: boolean;
  tarifaConcepto: string;
  tarifaMontoPen: string;
  tarifaCriterio: M03CriterioTarifa;
}

function emptyForm(): ResourceFormState {
  return {
    nombre: "",
    capacidad: "",
    incluirTarifa: false,
    tarifaConcepto: "",
    tarifaMontoPen: "",
    tarifaCriterio: "por_hora",
  };
}

function fromResource(r: M03Recurso): ResourceFormState {
  return {
    nombre: r.nombre,
    capacidad: r.capacidadReferencial !== undefined ? String(r.capacidadReferencial) : "",
    incluirTarifa: Boolean(r.tarifaReferencial),
    tarifaConcepto: r.tarifaReferencial?.concepto ?? "",
    tarifaMontoPen: r.tarifaReferencial ? centimosToDecimalInput(r.tarifaReferencial.montoCentimos) : "",
    tarifaCriterio: r.tarifaReferencial?.criterio ?? "por_hora",
  };
}

function validateAndParseForm(form: ResourceFormState): {
  error?: string;
  nombre?: string;
  capacidad?: number;
  tarifa?: M03TarifaReferencial;
} {
  const cleanName = form.nombre.trim();
  if (!cleanName) return { error: "El nombre del recurso es obligatorio." };

  let capacidad: number | undefined;
  const capRaw = form.capacidad.trim();
  if (capRaw) {
    if (!/^\d+$/.test(capRaw)) {
      return { error: "La capacidad referencial debe ser un número entero positivo." };
    }
    const capNum = Number.parseInt(capRaw, 10);
    if (!Number.isSafeInteger(capNum) || capNum < 1) {
      return { error: "La capacidad referencial debe ser mayor o igual a 1." };
    }
    capacidad = capNum;
  }

  let tarifa: M03TarifaReferencial | undefined;
  if (form.incluirTarifa) {
    const concepto = form.tarifaConcepto.trim();
    if (!concepto) {
      return { error: "Ingresa el concepto de la tarifa referencial o desactívala." };
    }
    const montoCentimos = parseDecimalPenToCentimos(form.tarifaMontoPen);
    if (montoCentimos === undefined) {
      return { error: "El importe referencial debe ser un número decimal no negativo con hasta 2 decimales (ej. 70.00)." };
    }
    tarifa = {
      concepto,
      montoCentimos,
      moneda: "PEN",
      criterio: form.tarifaCriterio,
    };
  }

  return { nombre: cleanName, capacidad, tarifa };
}

function tariffsEqual(a?: M03TarifaReferencial, b?: M03TarifaReferencial): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.concepto === b.concepto &&
    a.montoCentimos === b.montoCentimos &&
    a.moneda === b.moneda &&
    a.criterio === b.criterio
  );
}

export function OwnerResourceHttpsFormPage({
  mode,
  establecimientoId,
  recursoId,
  onNavigate,
}: {
  mode: "create" | "edit";
  establecimientoId: string;
  recursoId?: string;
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

  const [establishment, setEstablishment] = useState<M02Propia | null>(null);
  const [initialResource, setInitialResource] = useState<M03Recurso | null>(null);
  const [form, setForm] = useState<ResourceFormState>(() => emptyForm());
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [uncertainMsg, setUncertainMsg] = useState<string>();
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [draftPhotos, setDraftPhotos] = useState<DraftPhotoItem[]>([]);
  const [createdResource, setCreatedResource] = useState<M03Recurso | null>(null);
  const [uploadSummary, setUploadSummary] = useState<BatchDraftUploadResult | null>(null);
  const draftPhotosRef = useRef<DraftPhotoItem[]>([]);
  draftPhotosRef.current = draftPhotos;
  const limitesRecurso = limitesGaleriaPorDefecto("recurso");

  const loadRef = useRef<AbortController | null>(null);
  const submitRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      revocarUrlsBorrador(draftPhotosRef.current);
    };
  }, []);

  useEffect(() => {
    revocarUrlsBorrador(draftPhotosRef.current);
    setDraftPhotos([]);
    setCreatedResource(null);
    setUploadSummary(null);
  }, [identityKey, mode, establecimientoId, recursoId]);

  useEffect(() => {
    if (!isAuthorized || operationsSuspended) {
      loadRef.current?.abort();
      submitRef.current?.abort();
      setEstablishment(null);
      setInitialResource(null);
      setForm(emptyForm());
      setLoading(false);
      return;
    }
    if (!isValidEstablishmentId(establecimientoId) || (mode === "edit" && !isValidResourceId(recursoId))) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const guard = beginRequest();
    const ctrl = new AbortController();
    loadRef.current?.abort();
    loadRef.current = ctrl;
    setLoading(true);
    setErrorMsg(undefined);
    setUncertainMsg(undefined);
    setForbidden(false);
    setNotFound(false);

    const estPromise = getOwnerEstablishmentHttps(establecimientoId, ctrl.signal);
    const resPromise =
      mode === "edit" && recursoId
        ? getOwnerResourceHttps(establecimientoId, recursoId, ctrl.signal)
        : Promise.resolve(null);

    Promise.all([estPromise, resPromise])
      .then(([estData, resData]) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        setEstablishment(estData);
        if (resData) {
          setInitialResource(resData);
          setForm(fromResource(resData));
        } else {
          setInitialResource(null);
          setForm(emptyForm());
        }
      })
      .catch((err) => {
        if (ctrl.signal.aborted || !guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          return;
        }
        setErrorMsg(describeM03ApiError(err));
      })
      .finally(() => {
        if (!ctrl.signal.aborted && guard.isCurrent()) setLoading(false);
      });

    return () => ctrl.abort();
  }, [
    status,
    isAuthorized,
    operationsSuspended,
    identityKey,
    mode,
    establecimientoId,
    recursoId,
    beginRequest,
    handleAuthError,
  ]);

  const isDirty = useMemo(() => {
    if (createdResource) return false;
    const baseline = initialResource ? fromResource(initialResource) : emptyForm();
    const hasPhotos = mode === "create" && draftPhotos.some((i) => !i.clientError);
    return JSON.stringify(form) !== JSON.stringify(baseline) || hasPhotos;
  }, [form, initialResource, createdResource, mode, draftPhotos]);

  const handleRequestCancel = () => {
    if (createdResource) {
      onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, createdResource.recursoId));
      return;
    }
    if (isDirty) {
      setLeaveModalOpen(true);
    } else {
      const target =
        mode === "edit" && recursoId
          ? ownerResourceDetailHttpsRoute(establecimientoId, recursoId)
          : ownerResourcesHttpsRoute(establecimientoId);
      onNavigate(target);
    }
  };

  const handleRetryResourcePhoto = async (targetLocalId?: string) => {
    if (!createdResource || saving || operationsSuspended || !isAuthorized) return;
    const guard = beginRequest();
    const ctrl = new AbortController();
    submitRef.current = ctrl;
    setSaving(true);
    setErrorMsg(undefined);
    try {
      const batch = await ejecutarColaFotografiasBorrador({
        ref: { entidad: "recurso", establecimientoId, recursoId: createdResource.recursoId },
        items: draftPhotosRef.current,
        targetLocalId,
        onUpdateItems: setDraftPhotos,
        signal: ctrl.signal,
      });
      if (!guard.isCurrent()) return;
      setUploadSummary(batch);
      if (batch.pendientesORechazadas === 0) {
        onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, createdResource.recursoId));
      }
    } finally {
      if (guard.isCurrent()) setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || operationsSuspended || !isAuthorized) return;
    if (mode === "create" && createdResource) {
      await handleRetryResourcePhoto();
      return;
    }
    if (establishment?.estadoPublicacion === "retirado") {
      setErrorMsg("El establecimiento está retirado: no admite altas ni ediciones de recursos.");
      return;
    }

    const parsed = validateAndParseForm(form);
    if (parsed.error || !parsed.nombre) {
      setErrorMsg(parsed.error);
      return;
    }

    setErrorMsg(undefined);
    setUncertainMsg(undefined);

    if (mode === "create") {
      const payload: M03AltaRecurso = {
        nombre: parsed.nombre,
        ...(parsed.capacidad !== undefined ? { capacidadReferencial: parsed.capacidad } : {}),
        ...(parsed.tarifa !== undefined ? { tarifaReferencial: parsed.tarifa } : {}),
      };
      const guard = beginRequest();
      const ctrl = new AbortController();
      submitRef.current = ctrl;
      setSaving(true);
      let createdTarget: M03Recurso | null = null;
      try {
        // Regla obligatoria: el recurso se crea una sola vez y permanece inactivo; un fallo en fotos no recrea el recurso.
        const created = await createOwnerResourceHttps(establecimientoId, payload, ctrl.signal);
        if (!guard.isCurrent()) return;
        createdTarget = created;
        setCreatedResource(created);

        const toUpload = draftPhotosRef.current.filter((item) => !item.clientError);
        if (toUpload.length === 0) {
          onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, created.recursoId));
          return;
        }

        const batch = await ejecutarColaFotografiasBorrador({
          ref: { entidad: "recurso", establecimientoId, recursoId: created.recursoId },
          items: draftPhotosRef.current,
          onUpdateItems: setDraftPhotos,
          signal: ctrl.signal,
        });
        if (!guard.isCurrent()) return;
        setUploadSummary(batch);
        if (batch.pendientesORechazadas === 0) {
          onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, created.recursoId));
        }
      } catch (err) {
        if (!guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        if (createdTarget) {
          setErrorMsg(
            "El recurso ya fue registrado en estado inactivo, pero algunas fotografías no pudieron cargarse. Puedes reintentarlas aquí o continuar hacia el detalle.",
          );
        } else if (isUncertainMutationError(err)) {
          setUncertainMsg(
            "No pudimos confirmar si el registro se completó en el servidor. No reenviamos la solicitud automáticamente para evitar duplicados. Consulta el inventario del establecimiento para verificar el estado actual.",
          );
        } else {
          setErrorMsg(describeM03ApiError(err));
        }
      } finally {
        if (guard.isCurrent()) setSaving(false);
      }
      return;
    }

    if (mode === "edit" && initialResource && recursoId) {
      const patch: M03EdicionRecurso = {};
      if (parsed.nombre !== initialResource.nombre) patch.nombre = parsed.nombre;
      if (parsed.capacidad !== initialResource.capacidadReferencial) {
        patch.capacidadReferencial = parsed.capacidad ?? null;
      }
      if (!tariffsEqual(parsed.tarifa, initialResource.tarifaReferencial)) {
        patch.tarifaReferencial = parsed.tarifa ?? null;
      }

      if (Object.keys(patch).length === 0) {
        setErrorMsg("No hay cambios respecto al recurso cargado. Modifica al menos un campo antes de guardar.");
        return;
      }

      const guard = beginRequest();
      const ctrl = new AbortController();
      submitRef.current = ctrl;
      setSaving(true);
      try {
        const updated = await patchOwnerResourceHttps(establecimientoId, recursoId, patch, ctrl.signal);
        if (!guard.isCurrent()) return;
        setInitialResource(updated);
        setForm(fromResource(updated));
        setSavedModalOpen(true);
      } catch (err) {
        if (!guard.isCurrent()) return;
        if (err instanceof ApiError && err.status === 401) {
          handleAuthError(err, guard.isCurrent);
          return;
        }
        if (isUncertainMutationError(err)) {
          try {
            const latest = await getOwnerResourceHttps(establecimientoId, recursoId);
            if (!guard.isCurrent()) return;
            setInitialResource(latest);
            setForm(fromResource(latest));
            setUncertainMsg(
              "La respuesta de edición fue incierta. Reconsultamos el detalle y mostramos el estado observado actualmente en el servidor (sin acreditar autoría automática de la petición interrumpida).",
            );
          } catch {
            if (!guard.isCurrent()) return;
            setUncertainMsg(
              "La respuesta de edición fue incierta y no pudimos reconsultar el detalle en este momento. No emitimos nuevas mutaciones automáticas.",
            );
          }
        } else {
          setErrorMsg(describeM03ApiError(err));
        }
      } finally {
        if (guard.isCurrent()) setSaving(false);
      }
    }
  };

  if (status === "loading" || loading) {
    return <Loading text={mode === "create" ? "Preparando registro de recurso…" : "Cargando detalle del recurso…"} />;
  }

  if (status === "anonymous" || status === "ended" || status === "logout_uncertain" || status === "unavailable") {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Sesión requerida">
          <p style={{ margin: "0 0 12px" }}>Inicia sesión con tu cuenta de propietario para operar recursos.</p>
          <a
            href={loginRoute}
            className="m02-btn m02-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(loginRoute);
            }}
          >
            Ir a iniciar sesión
          </a>
        </EmptyState>
      </div>
    );
  }

  if (!isAuthorized || forbidden) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Acceso restringido">
          <p style={{ margin: "0 0 12px" }}>No cuentas con permisos de propietario titular para esta operación.</p>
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
        </EmptyState>
      </div>
    );
  }

  if (notFound || !establishment) {
    return (
      <div className="m02-glass-card">
        <EmptyState title="Recurso o establecimiento no encontrado">
          <p style={{ margin: "0 0 12px" }}>No encontramos el recurso o establecimiento en tu titularidad.</p>
          <a
            href={ownerResourcesHttpsRoute(establecimientoId)}
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ownerResourcesHttpsRoute(establecimientoId));
            }}
          >
            Volver al inventario
          </a>
        </EmptyState>
      </div>
    );
  }

  const isRetired = establishment.estadoPublicacion === "retirado";
  const modalityCode = initialResource
    ? initialResource.modalidad
    : deriveModalityFromCategory(establishment.categoria);

  return (
    <section aria-labelledby="res-form-title" style={{ display: "grid", gap: 18 }}>
      {mode === "create" ? (
        <div
          className="m02-hero-banner"
          style={{
            padding: "20px 24px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            color: "#ffffff",
            background: "linear-gradient(120deg, #4C1D95 0%, #5B21B6 55%, #6D28D9 100%)",
          }}
        >
          <div style={{ display: "grid", gap: 6, zIndex: 1 }}>
            <span style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: "#EDE9FE" }}>
              Nuevo recurso del establecimiento
            </span>
            <h1 id="res-form-title" style={{ margin: 0, fontSize: "clamp(1.35rem, 2.4vw, 1.85rem)", fontWeight: 800, color: "#ffffff" }}>
              Registrar recurso
            </h1>
            <p style={{ margin: 0, fontSize: "0.95rem", color: "#F5F3FF" }}>
              Estás creando una nueva unidad operativa para <strong>{establishment.nombrePublico}</strong>.
            </p>
          </div>
          <img
            src={arcoImg}
            alt=""
            aria-hidden="true"
            style={{ height: 96, width: "auto", objectFit: "contain", opacity: 0.94, pointerEvents: "none" }}
          />
        </div>
      ) : (
        <div className="m02-page-head">
          <div>
            <h1 id="res-form-title" className="m02-page-title">Editar recurso</h1>
            <p className="m02-page-subtitle">
              Actualiza únicamente nombre, capacidad referencial o tarifa referencial del recurso seleccionado.
            </p>
          </div>
          <span className={`m02-badge ${initialResource?.activo ? "is-published" : "is-draft"}`}>
            {initialResource?.activo ? "Activo" : "Inactivo"}
          </span>
        </div>
      )}

      {isRetired && (
        <div className="m02-alert m02-alert-warn" role="status">
          El establecimiento se encuentra <strong>retirado</strong>. No es posible registrar ni editar recursos.
        </div>
      )}

      {errorMsg && <div className="m02-alert m02-alert-error" role="alert">{errorMsg}</div>}

      {uncertainMsg && (
        <div className="m02-alert m02-alert-warn" role="alert" style={{ display: "grid", gap: 10 }}>
          <span>{uncertainMsg}</span>
          <div>
            <a
              href={ownerResourcesHttpsRoute(establecimientoId)}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(ownerResourcesHttpsRoute(establecimientoId));
              }}
            >
              Consultar inventario del establecimiento
            </a>
          </div>
        </div>
      )}

      {mode === "create" && establishment.categoria === "cancha" ? (
        <div
          className="m02-glass-card"
          style={{ display: "grid", gap: 14 }}
          data-testid="ux03-cancha-single-path-card"
        >
          <span className="m02-badge is-review">Camino unificado para canchas</span>
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
            Registra una o varias canchas desde el asistente simplificado
          </h2>
          <p style={{ margin: 0, color: "var(--m02-muted)" }}>
            Para evitar pasos duplicados y dejar cada cancha lista con su espacio, capacidad, fotografías, horarios y precios en soles, utilizamos un único asistente guiado de canchas.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <a
              href={`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`}
              className="m02-btn m02-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/cuenta/establecimientos/${encodeURIComponent(establecimientoId)}/espacio`);
              }}
            >
              Abrir asistente de canchas →
            </a>
            <a
              href={ownerResourcesHttpsRoute(establecimientoId)}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(ownerResourcesHttpsRoute(establecimientoId));
              }}
            >
              Volver a mis recursos
            </a>
          </div>
        </div>
      ) : (
      <form className="m02-glass-card" onSubmit={(e) => void handleSubmit(e)} style={{ display: "grid", gap: 16 }}>
        {/* Bloque de solo lectura: establecimiento, modalidad derivada y estado */}
        <div className="m02-form-grid">
          <div className="m02-field">
            <label className="m02-label" htmlFor="rf-est">Establecimiento asociado (solo lectura)</label>
            <input
              id="rf-est"
              className="m02-input"
              readOnly
              value={`${establishment.nombrePublico} (${formatM02Categoria(establishment.categoria)} · ${formatM02Estado(establishment.estadoPublicacion)})`}
            />
          </div>
          <div className="m02-field">
            <label className="m02-label" htmlFor="rf-mod">Modalidad derivada (no editable)</label>
            <input id="rf-mod" className="m02-input" readOnly value={formatM03Modalidad(modalityCode)} />
          </div>
          <div className="m02-field">
            <label className="m02-label" htmlFor="rf-estado">
              {mode === "create" ? "Estado inicial (no editable)" : "Estado de actividad (solo lectura)"}
            </label>
            <input
              id="rf-estado"
              className="m02-input"
              readOnly
              value={mode === "create" ? "Inactivo" : initialResource?.activo ? "Activo" : "Inactivo"}
            />
            <span className="m02-hint">
              {mode === "create"
                ? "Todo recurso inicia en estado inactivo y solo podrá activarse después desde su detalle."
                : "La actividad del recurso se gestiona explícitamente desde el detalle del recurso."}
            </span>
          </div>
        </div>

        {/* Campos editables contractuales */}
        <div className="m02-form-grid">
          <div className="m02-field">
            <label className="m02-label" htmlFor="rf-nombre">Nombre del recurso *</label>
            <input
              id="rf-nombre"
              className="m02-input"
              disabled={isRetired || saving || Boolean(createdResource)}
              placeholder="Ej. Cancha Principal, Sala VIP 2..."
              value={form.nombre}
              onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
            />
          </div>

          <div className="m02-field">
            <label className="m02-label" htmlFor="rf-capacidad">Capacidad referencial (opcional)</label>
            <input
              id="rf-capacidad"
              className="m02-input"
              inputMode="numeric"
              disabled={isRetired || saving || Boolean(createdResource)}
              placeholder="Ej. 14"
              value={form.capacidad}
              onChange={(e) => setForm((f) => ({ ...f, capacidad: e.target.value }))}
            />
            <span className="m02-hint">
              {mode === "edit"
                ? "Entero positivo (≥ 1). Déjalo vacío para limpiar la capacidad referencial."
                : "Entero positivo opcional (≥ 1)."}
            </span>
          </div>
        </div>

        {/* Tarifa referencial opcional */}
        <div style={{ display: "grid", gap: 12, padding: 14, borderRadius: 12, background: "rgba(124, 58, 237, 0.04)", border: "1px solid var(--m02-glass-border)" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, cursor: isRetired ? "default" : "pointer" }}>
            <input
              type="checkbox"
              disabled={isRetired || saving}
              checked={form.incluirTarifa}
              style={{ width: 18, height: 18, flex: "0 0 auto", accentColor: "#7C3AED" }}
              onChange={(e) => setForm((f) => ({ ...f, incluirTarifa: e.target.checked }))}
            />
            <span>Incluir tarifa referencial en S/ (PEN) — opcional</span>
          </label>
          <span className="m02-hint">
            La tarifa referencial es meramente informativa; no define precios finales ni condiciones definitivas de reserva.
            {mode === "edit" ? " Desmarca esta casilla para eliminar la tarifa referencial." : ""}
          </span>

          {form.incluirTarifa && (
            <div className="m02-form-grid">
              <div className="m02-field">
                <label className="m02-label" htmlFor="rf-tarifa-concepto">Concepto *</label>
                <input
                  id="rf-tarifa-concepto"
                  className="m02-input"
                  disabled={isRetired || saving}
                  placeholder="Ej. Alquiler por hora diurna"
                  value={form.tarifaConcepto}
                  onChange={(e) => setForm((f) => ({ ...f, tarifaConcepto: e.target.value }))}
                />
              </div>
              <div className="m02-field">
                <label className="m02-label" htmlFor="rf-tarifa-monto">Importe referencial (S/) *</label>
                <input
                  id="rf-tarifa-monto"
                  className="m02-input"
                  inputMode="decimal"
                  disabled={isRetired || saving}
                  placeholder="Ej. 70.00"
                  value={form.tarifaMontoPen}
                  onChange={(e) => setForm((f) => ({ ...f, tarifaMontoPen: e.target.value }))}
                />
                <span className="m02-hint">Convertido exactamente a céntimos enteros en moneda PEN.</span>
              </div>
              <div className="m02-field">
                <label className="m02-label" htmlFor="rf-tarifa-criterio">Criterio contractual *</label>
                <select
                  id="rf-tarifa-criterio"
                  className="m02-select"
                  disabled={isRetired || saving}
                  value={form.tarifaCriterio}
                  onChange={(e) => setForm((f) => ({ ...f, tarifaCriterio: e.target.value as M03CriterioTarifa }))}
                >
                  {M03_CRITERIOS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {mode === "create" && (
          <div style={{ display: "grid", gap: 12 }}>
            {createdResource && (
              <div className="m02-alert m02-alert-warn" role="status" style={{ display: "grid", gap: 6 }} data-testid="resource-created-photo-recovery">
                <strong>
                  Recurso registrado (inactivo) · {uploadSummary?.cargadas ?? draftPhotos.filter((i) => i.status === "cargada").length} de{" "}
                  {uploadSummary?.totalValidas ?? draftPhotos.filter((i) => !i.clientError).length} fotografías cargadas
                </strong>
                <span>
                  El recurso <strong>{createdResource.nombre}</strong> ya quedó registrado en estado inactivo.
                  {uploadSummary?.avisoGeneral
                    ? ` ${uploadSummary.avisoGeneral}`
                    : " Puedes reintentar las fotografías pendientes aquí sin duplicar el recurso o continuar hacia su detalle."}
                </span>
              </div>
            )}

            <PhotoDraftSelector
              titulo="Fotografías del recurso (opcional)"
              subtitulo="Muestra este ambiente o espacio con hasta 5 fotografías propias. Si prefieres, regístralo ahora y agrégalas más adelante."
              items={draftPhotos}
              limites={limitesRecurso}
              disabled={isRetired || saving || Boolean(createdResource)}
              onChange={setDraftPhotos}
              onRetryItem={createdResource ? (localId) => void handleRetryResourcePhoto(localId) : undefined}
            />
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <button type="button" className="m02-btn m02-btn-secondary" disabled={saving} onClick={handleRequestCancel}>
            {createdResource ? "Ir al detalle del recurso" : "Cancelar"}
          </button>
          {(!createdResource || draftPhotos.some((i) => !i.clientError && i.status !== "cargada" && i.retryable)) && (
            <button
              type="submit"
              className="m02-btn m02-btn-primary"
              disabled={isRetired || saving || operationsSuspended}
            >
              <M02Icon kind="check" size={16} />
              <span>
                {saving
                  ? mode === "create" && draftPhotos.some((i) => !i.clientError)
                    ? "Guardando y cargando fotografías…"
                    : "Guardando…"
                  : createdResource
                    ? "Reintentar fotografías pendientes"
                    : mode === "create"
                      ? "Registrar recurso"
                      : "Guardar cambios"}
              </span>
            </button>
          )}
        </div>
      </form>
      )}

      {mode === "edit" && initialResource && recursoId && (
        <ServerPhotoGallerySection
          refGaleria={{ entidad: "recurso", establecimientoId, recursoId }}
          nombreEntidad={form.nombre || initialResource.nombre}
          titulo="Fotografías del recurso"
          soloLectura={isRetired || operationsSuspended}
          onAuthError={handleAuthError}
        />
      )}

      <ConfirmModal open={leaveModalOpen} title="Cambios sin guardar" onClose={() => setLeaveModalOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Tienes cambios sin guardar. ¿Deseas descartar los cambios y salir del formulario?
        </p>
        <div className="m02-modal-actions">
          <button type="button" className="m02-btn m02-btn-secondary" onClick={() => setLeaveModalOpen(false)}>
            Permanecer aquí
          </button>
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => {
              setLeaveModalOpen(false);
              const target =
                mode === "edit" && recursoId
                  ? ownerResourceDetailHttpsRoute(establecimientoId, recursoId)
                  : ownerResourcesHttpsRoute(establecimientoId);
              onNavigate(target);
            }}
          >
            Descartar cambios
          </button>
        </div>
      </ConfirmModal>

      <ConfirmModal open={savedModalOpen} title="Cambios guardados" onClose={() => setSavedModalOpen(false)}>
        <p style={{ margin: 0, color: "var(--m02-muted)" }}>
          Los datos referenciales del recurso se actualizaron correctamente en el servidor.
        </p>
        <div className="m02-modal-actions">
          <button
            type="button"
            className="m02-btn m02-btn-primary"
            onClick={() => {
              setSavedModalOpen(false);
              if (recursoId) onNavigate(ownerResourceDetailHttpsRoute(establecimientoId, recursoId));
            }}
          >
            Ver detalle
          </button>
        </div>
      </ConfirmModal>
    </section>
  );
}
