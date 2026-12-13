/// <reference types="google.maps" />
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { M02Coordenadas } from "../types/establecimiento.https";
import {
  HUAMANGA_DEFAULT_CENTER,
  esOrigenLocalDesarrollo,
  esParCoordenadasValido,
  leerConfiguracionMapas,
  redondearCoordenada,
  type Ux03ConfiguracionMapas,
} from "../utils/ux03MapConfig";
import { M02Icon } from "./M02Ui";

let googleMapsOptionsConfiguredKey: string | null = null;

export interface EstadoUbicacionSeleccionada {
  coordenadas: M02Coordenadas | null;
  ubicacionConfirmada: boolean;
}

const MAX_ACCEPTABLE_ACCURACY_METERS = 150;
const MIN_BURST_INTERVAL_MS = 1200;

/**
 * Selector voluntario de entrada del establecimiento en mapa (Mandato §§18–21 y R1.1):
 * - Indicación principal: «Marca la entrada por donde llegarán tus clientes.»
 * - Carga voluntaria con aviso de privacidad de tercero y control de ráfagas.
 * - Centra la vista inicial en Huamanga sin crear ni guardar un marcador confirmado por defecto.
 * - Clic, toque, fin de arrastre o ajuste con flechas del teclado actualizan el par candidato local
 *   y revocan cualquier confirmación anterior hasta que el propietario confirme explícitamente la entrada.
 * - Incluye geolocalización voluntaria («Usar mi ubicación») de lectura única con información de precisión.
 * - Ofrece alternativa manual accesible y degradación limpia cuando no hay proveedor o falla la red.
 * - Admite `modoDobleControlado` únicamente para desarrollo y pruebas aisladas (claramente identificado).
 */
export function LocationMapPicker({
  coordenadas,
  ubicacionConfirmada,
  teniaParPrevioSinConfirmar = false,
  disabled = false,
  configOverride,
  modoDobleControlado: modoDobleProp = false,
  simularFalloCarga = false,
  onChange,
}: {
  coordenadas: M02Coordenadas | null;
  ubicacionConfirmada: boolean;
  teniaParPrevioSinConfirmar?: boolean;
  disabled?: boolean;
  configOverride?: Ux03ConfiguracionMapas;
  modoDobleControlado?: boolean;
  simularFalloCarga?: boolean;
  onChange: (next: EstadoUbicacionSeleccionada) => void;
}) {
  const modoDobleControlado =
    modoDobleProp ||
    Boolean(
      typeof window !== "undefined" &&
        esOrigenLocalDesarrollo(window.location.origin) &&
        (window as unknown as { __UX03_ISOLATED_MAP_DOUBLE__?: boolean }).__UX03_ISOLATED_MAP_DOUBLE__ === true,
    );
  const effectiveConfig = configOverride ?? leerConfiguracionMapas();
  const [mapRequested, setMapRequested] = useState(false);
  const [mapState, setMapState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [mapErrorMsg, setMapErrorMsg] = useState<string>();
  const [zoom, setZoom] = useState(16);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLat, setManualLat] = useState(coordenadas ? String(coordenadas.latitud) : "");
  const [manualLng, setManualLng] = useState(coordenadas ? String(coordenadas.longitud) : "");
  const [manualError, setManualError] = useState<string>();

  const [gpsStatus, setGpsStatus] = useState<"idle" | "reading" | "ok" | "low_accuracy" | "error">("idle");
  const [gpsMessage, setGpsMessage] = useState<string>();
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const googleMapInstanceRef = useRef<google.maps.Map | null>(null);
  const googleMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const googleListenersRef = useRef<Array<{ remove: () => void }>>([]);
  const lastLoadAttemptRef = useRef(0);
  const unmountedRef = useRef(false);

  // Sincronizar campos manuales cuando cambian coordenadas externas
  useEffect(() => {
    setManualLat(coordenadas ? String(coordenadas.latitud) : "");
    setManualLng(coordenadas ? String(coordenadas.longitud) : "");
  }, [coordenadas?.latitud, coordenadas?.longitud]);

  // Limpiar estado transitorio de GPS y listeners cartográficos al desmontar
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      for (const listener of googleListenersRef.current) {
        try {
          listener.remove();
        } catch {
          // noop
        }
      }
      googleListenersRef.current = [];
      if (googleMarkerRef.current) {
        googleMarkerRef.current.map = null;
        googleMarkerRef.current = null;
      }
      googleMapInstanceRef.current = null;
    };
  }, []);

  function selectCandidatePoint(lat: number, lng: number) {
    if (disabled) return;
    const candidate: M02Coordenadas = {
      latitud: redondearCoordenada(Math.max(-90, Math.min(90, lat))),
      longitud: redondearCoordenada(Math.max(-180, Math.min(180, lng))),
    };
    setManualError(undefined);
    // R1.1: cualquier selección o desplazamiento revoca la confirmación previa hasta reconfirmar explícitamente.
    onChange({
      coordenadas: candidate,
      ubicacionConfirmada: false,
    });
  }

  function handleConfirmEntrance() {
    if (disabled || !esParCoordenadasValido(coordenadas)) return;
    onChange({
      coordenadas,
      ubicacionConfirmada: true,
    });
  }

  function handleClearCoordinates() {
    if (disabled) return;
    setManualLat("");
    setManualLng("");
    setManualError(undefined);
    setGpsStatus("idle");
    setGpsMessage(undefined);
    setGpsAccuracyMeters(null);
    onChange({
      coordenadas: null,
      ubicacionConfirmada: false,
    });
  }

  // Inicialización diferida de Google Maps JavaScript API cuando está habilitado y solicitado
  useEffect(() => {
    if (!mapRequested || modoDobleControlado) return;

    if (simularFalloCarga) {
      setMapState("error");
      setMapErrorMsg(
        "No se pudo conectar con el servicio de mapas en este momento. Tus datos de dirección siguen intactos; puedes reintentar o usar tu ubicación / coordenadas manuales.",
      );
      return;
    }

    if (!effectiveConfig.habilitado || !effectiveConfig.apiKey) {
      setMapState("error");
      setMapErrorMsg(
        "El mapa interactivo no está habilitado en este entorno. Puedes registrar tu dirección con normalidad, usar la ubicación de tu dispositivo o declarar coordenadas manualmente.",
      );
      return;
    }

    const container = mapContainerRef.current;
    if (!container) return;

    let cancelled = false;
    setMapState("loading");
    setMapErrorMsg(undefined);

    (async () => {
      try {
        if (googleMapsOptionsConfiguredKey !== effectiveConfig.apiKey) {
          setOptions({
            key: effectiveConfig.apiKey,
            v: "weekly",
            language: "es",
            region: "PE",
          });
          googleMapsOptionsConfiguredKey = effectiveConfig.apiKey;
        }

        const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([
          importLibrary("maps") as Promise<google.maps.MapsLibrary>,
          importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
        ]);

        if (cancelled || unmountedRef.current || !mapContainerRef.current) return;

        const center = coordenadas
          ? { lat: coordenadas.latitud, lng: coordenadas.longitud }
          : { lat: HUAMANGA_DEFAULT_CENTER.latitud, lng: HUAMANGA_DEFAULT_CENTER.longitud };

        const map = new Map(mapContainerRef.current, {
          center,
          zoom,
          ...(effectiveConfig.mapId ? { mapId: effectiveConfig.mapId } : {}),
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        googleMapInstanceRef.current = map;

        if (coordenadas) {
          const marker = new AdvancedMarkerElement({
            map,
            position: { lat: coordenadas.latitud, lng: coordenadas.longitud },
            gmpDraggable: Boolean(effectiveConfig.capturaHabilitada && !disabled),
            title: "Entrada del establecimiento",
          });
          googleMarkerRef.current = marker;

          if (effectiveConfig.capturaHabilitada && !disabled) {
            const dragListener = marker.addListener("dragend", () => {
              const pos = marker.position;
              if (!pos) return;
              const rawPos = pos as unknown as { lat: number | (() => number); lng: number | (() => number) };
              const lat = typeof rawPos.lat === "function" ? rawPos.lat() : rawPos.lat;
              const lng = typeof rawPos.lng === "function" ? rawPos.lng() : rawPos.lng;
              selectCandidatePoint(lat, lng);
            });
            googleListenersRef.current.push(dragListener);
          }
        }

        if (effectiveConfig.capturaHabilitada && !disabled) {
          const clickListener = map.addListener("click", (ev: google.maps.MapMouseEvent) => {
            if (!ev.latLng) return;
            selectCandidatePoint(ev.latLng.lat(), ev.latLng.lng());
          });
          googleListenersRef.current.push(clickListener);
        }

        setMapState("ready");
      } catch {
        if (cancelled || unmountedRef.current) return;
        setMapState("error");
        setMapErrorMsg(
          "El proveedor de mapas no respondió o rechazó la solicitud. Tu formulario se conserva; puedes reintentar o continuar con tu dirección.",
        );
      }
    })();

    return () => {
      cancelled = true;
      for (const listener of googleListenersRef.current) {
        try {
          listener.remove();
        } catch {
          // noop
        }
      }
      googleListenersRef.current = [];
      if (googleMarkerRef.current) {
        googleMarkerRef.current.map = null;
        googleMarkerRef.current = null;
      }
      googleMapInstanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapRequested, modoDobleControlado, simularFalloCarga, effectiveConfig.habilitado, effectiveConfig.apiKey, effectiveConfig.mapId, effectiveConfig.capturaHabilitada]);

  // Actualizar posición del marcador en Google Maps cuando cambian las coordenadas
  useEffect(() => {
    const map = googleMapInstanceRef.current;
    if (!map || mapState !== "ready") return;
    if (coordenadas) {
      const nextPos = { lat: coordenadas.latitud, lng: coordenadas.longitud };
      map.panTo(nextPos);
      if (googleMarkerRef.current) {
        googleMarkerRef.current.position = nextPos;
      }
    }
  }, [coordenadas, mapState]);

  function handleOpenMap() {
    const now = Date.now();
    if (now - lastLoadAttemptRef.current < MIN_BURST_INTERVAL_MS) return;
    lastLoadAttemptRef.current = now;
    setMapRequested(true);
    if (modoDobleControlado) {
      if (simularFalloCarga) {
        setMapState("error");
        setMapErrorMsg(
          "Fallo simulado de carga cartográfica. La dirección, las fotos y el resto del formulario se conservan.",
        );
      } else {
        setMapState("ready");
        setMapErrorMsg(undefined);
      }
    }
  }

  function handleRetryMap() {
    const now = Date.now();
    if (now - lastLoadAttemptRef.current < MIN_BURST_INTERVAL_MS) return;
    lastLoadAttemptRef.current = now;
    setMapState("idle");
    setMapRequested(false);
    queueMicrotask(() => {
      setMapRequested(true);
      if (modoDobleControlado && !simularFalloCarga) {
        setMapState("ready");
        setMapErrorMsg(undefined);
      }
    });
  }

  function handleUseMyLocation() {
    if (disabled) return;
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setGpsStatus("error");
      setGpsMessage("La ubicación del dispositivo requiere una conexión segura HTTPS. Puedes indicar tu ubicación manualmente.");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("error");
      setGpsMessage("Tu navegador no ofrece geolocalización. Puedes seleccionar la ubicación manualmente.");
      return;
    }

    setGpsStatus("reading");
    setGpsMessage("Detectando tu ubicación actual (lectura única)…");
    setGpsAccuracyMeters(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (unmountedRef.current) return;
        const { latitude, longitude, accuracy } = pos.coords;
        const roundedAcc = Number.isFinite(accuracy) ? Math.round(accuracy) : null;
        setGpsAccuracyMeters(roundedAcc);
        selectCandidatePoint(latitude, longitude);
        if (roundedAcc !== null && roundedAcc > MAX_ACCEPTABLE_ACCURACY_METERS) {
          setGpsStatus("low_accuracy");
          setGpsMessage(
            `Ubicación candidata detectada con precisión aproximada (±${roundedAcc} m). Ajusta el marcador o repite la lectura antes de confirmar la entrada.`,
          );
        } else {
          setGpsStatus("ok");
          setGpsMessage(
            roundedAcc !== null
              ? `Punto candidato detectado (±${roundedAcc} m). Revisa la posición y pulsa «Confirmar ubicación de entrada» para guardarla.`
              : "Punto candidato detectado. Revisa la posición y pulsa «Confirmar ubicación de entrada» para guardarla.",
          );
        }
      },
      (err) => {
        if (unmountedRef.current) return;
        setGpsStatus("error");
        if (err.code === 1) {
          setGpsMessage(
            "No diste permiso para usar tu ubicación. No te preocupes: tu dirección y formulario siguen disponibles y puedes continuar sin GPS.",
          );
        } else if (err.code === 3) {
          setGpsMessage(
            "La lectura de ubicación tardó demasiado. Puedes intentarlo de nuevo o continuar con tu dirección.",
          );
        } else {
          setGpsMessage(
            "No pudimos determinar tu ubicación actual. Puedes reintentar o continuar con tu dirección.",
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 0,
      },
    );
  }

  function handleDoubleSurfaceClick(e: MouseEvent<HTMLDivElement>) {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
    const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    const span = 0.018 / Math.max(1, zoom - 12);
    const baseLat = coordenadas?.latitud ?? HUAMANGA_DEFAULT_CENTER.latitud;
    const baseLng = coordenadas?.longitud ?? HUAMANGA_DEFAULT_CENTER.longitud;
    const nextLat = baseLat + (0.5 - relY) * span;
    const nextLng = baseLng + (relX - 0.5) * span;
    selectCandidatePoint(nextLat, nextLng);
  }

  function handleKeyboardNudge(e: KeyboardEvent<HTMLElement>) {
    if (disabled) return;
    const step = e.shiftKey ? 0.001 : 0.00025;
    const baseLat = coordenadas?.latitud ?? HUAMANGA_DEFAULT_CENTER.latitud;
    const baseLng = coordenadas?.longitud ?? HUAMANGA_DEFAULT_CENTER.longitud;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      selectCandidatePoint(baseLat + step, baseLng);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      selectCandidatePoint(baseLat - step, baseLng);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      selectCandidatePoint(baseLat, baseLng + step);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectCandidatePoint(baseLat, baseLng - step);
    }
  }

  function handleApplyManualCoords() {
    if (disabled) return;
    const latTrim = manualLat.trim();
    const lngTrim = manualLng.trim();
    if (!latTrim && !lngTrim) {
      handleClearCoordinates();
      return;
    }
    const lat = Number(latTrim);
    const lng = Number(lngTrim);
    if (!esParCoordenadasValido({ latitud: lat, longitud: lng })) {
      setManualError("Ingresa una latitud (-90 a 90) y una longitud (-180 a 180) válidas.");
      return;
    }
    setManualError(undefined);
    selectCandidatePoint(lat, lng);
  }

  const tieneCoordenadas = esParCoordenadasValido(coordenadas);

  return (
    <div
      style={{
        padding: 16,
        borderRadius: 16,
        border: "1px solid var(--m02-glass-border)",
        background: "rgba(124, 58, 237, 0.03)",
        display: "grid",
        gap: 12,
        minWidth: 0,
      }}
      data-testid="ux03-location-map-picker"
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "grid", gap: 4 }}>
          <strong style={{ fontSize: "1rem", color: "var(--m02-ink)" }}>
            Marca la entrada por donde llegarán tus clientes.
          </strong>
          <span className="m02-hint">
            Opcional · Si confirmas el punto exacto de ingreso, tus clientes podrán ver el mapa y abrir «Cómo llegar» en su celular.
          </span>
        </div>

        <span
          className={
            tieneCoordenadas && ubicacionConfirmada
              ? "m02-badge is-ok"
              : tieneCoordenadas
                ? "m02-badge is-warn"
                : "m02-badge is-neutral"
          }
          data-testid="ux03-location-confirmation-badge"
        >
          {tieneCoordenadas && ubicacionConfirmada
            ? "Entrada confirmada"
            : tieneCoordenadas
              ? "Falta confirmar entrada"
              : "Sin punto en mapa (opcional)"}
        </span>
      </div>

      {teniaParPrevioSinConfirmar && tieneCoordenadas && !ubicacionConfirmada && (
        <div className="m02-alert m02-alert-info" role="status" data-testid="ux03-historical-unconfirmed-notice">
          Tienes una ubicación previa registrada sin confirmación expresa. Revisa que corresponda a la entrada de tus clientes y confírmala para habilitar el marcador público.
        </div>
      )}

      {/* Acciones principales voluntarias */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {!mapRequested && (
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            style={{ minHeight: 44 }}
            disabled={disabled}
            onClick={handleOpenMap}
            data-testid="ux03-btn-open-map"
          >
            <M02Icon kind="pin" size={16} />
            <span>Abrir mapa para elegir entrada</span>
          </button>
        )}

        <button
          type="button"
          className="m02-btn m02-btn-secondary"
          style={{ minHeight: 44 }}
          disabled={disabled || gpsStatus === "reading"}
          onClick={handleUseMyLocation}
          data-testid="ux03-btn-use-my-location"
        >
          <M02Icon kind="pin" size={16} />
          <span>{gpsStatus === "reading" ? "Detectando ubicación…" : "Usar mi ubicación"}</span>
        </button>

        <button
          type="button"
          className="m02-btn m02-btn-secondary"
          style={{ minHeight: 44 }}
          disabled={disabled}
          aria-expanded={manualOpen}
          onClick={() => setManualOpen((v) => !v)}
          data-testid="ux03-btn-toggle-manual-coords"
        >
          {manualOpen ? "Ocultar ajuste manual" : "Ingresar o ajustar punto manualmente"}
        </button>

        {tieneCoordenadas && (
          <button
            type="button"
            className="m02-btn m02-btn-danger"
            style={{ minHeight: 44 }}
            disabled={disabled}
            onClick={handleClearCoordinates}
            data-testid="ux03-btn-clear-coords"
          >
            Quitar punto del mapa
          </button>
        )}
      </div>

      {!mapRequested && !modoDobleControlado && (
        <span className="m02-hint">
          Aviso de privacidad: el mapa de Google Maps solo se carga si pulsas «Abrir mapa para elegir entrada».
        </span>
      )}

      {gpsMessage && (
        <div
          className={`m02-alert ${
            gpsStatus === "ok"
              ? "m02-alert-info"
              : gpsStatus === "low_accuracy" || gpsStatus === "error"
                ? "m02-alert-warn"
                : "m02-alert-info"
          }`}
          role="status"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
          data-testid="ux03-gps-feedback"
        >
          <span>
            {gpsMessage}
            {gpsAccuracyMeters !== null ? ` (precisión reportada: ±${gpsAccuracyMeters} m)` : ""}
          </span>
          {(gpsStatus === "low_accuracy" || gpsStatus === "error") && !disabled && (
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              onClick={handleUseMyLocation}
            >
              Reintentar lectura
            </button>
          )}
        </div>
      )}

      {/* Superficie cartográfica (Google Maps real diferido o doble controlado de desarrollo) */}
      {mapRequested && (
        <div style={{ display: "grid", gap: 8 }}>
          {mapState === "loading" && (
            <div className="m02-alert m02-alert-info" role="status">
              Cargando mapa interactivo de Huamanga…
            </div>
          )}

          {mapState === "error" && (
            <div
              className="m02-alert m02-alert-warn"
              role="alert"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
              data-testid="ux03-map-error-fallback"
            >
              <span>{mapErrorMsg}</span>
              <button
                type="button"
                className="m02-btn m02-btn-secondary m02-btn-sm"
                onClick={handleRetryMap}
              >
                Reintentar mapa
              </button>
            </div>
          )}

          {modoDobleControlado && mapState === "ready" && (
            <div
              style={{
                borderRadius: 14,
                border: "2px dashed rgba(124, 58, 237, 0.45)",
                background: "linear-gradient(135deg, #f5f3ff 0%, #eef2ff 100%)",
                padding: 14,
                display: "grid",
                gap: 10,
              }}
              data-testid="ux03-controlled-map-double"
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="m02-badge is-neutral" style={{ whiteSpace: "normal", lineHeight: 1.3 }}>
                  Vista cartográfica simulada de desarrollo (doble local controlado, sin proveedor externo)
                </span>
                <div style={{ display: "flex", gap: 6 }} role="group" aria-label="Zoom del mapa">
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    aria-label="Acercar mapa"
                    onClick={() => setZoom((z) => Math.min(20, z + 1))}
                  >
                    + Acercar
                  </button>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    aria-label="Alejar mapa"
                    onClick={() => setZoom((z) => Math.max(12, z - 1))}
                  >
                    − Alejar
                  </button>
                </div>
              </div>

              <div
                role="application"
                tabIndex={disabled ? -1 : 0}
                aria-label="Área interactiva para marcar la entrada del establecimiento. Haz clic, toca o usa las flechas del teclado para ubicar el marcador."
                onClick={handleDoubleSurfaceClick}
                onKeyDown={handleKeyboardNudge}
                data-testid="ux03-map-surface"
                style={{
                  position: "relative",
                  height: 230,
                  borderRadius: 12,
                  background:
                    "repeating-linear-gradient(0deg, rgba(124,58,237,0.08), rgba(124,58,237,0.08) 1px, transparent 1px, transparent 28px), repeating-linear-gradient(90deg, rgba(124,58,237,0.08), rgba(124,58,237,0.08) 1px, transparent 1px, transparent 28px), #ffffff",
                  border: "1px solid rgba(124, 58, 237, 0.25)",
                  cursor: disabled ? "default" : "crosshair",
                  display: "grid",
                  placeItems: "center",
                  overflow: "hidden",
                }}
              >
                <span className="m02-hint" style={{ pointerEvents: "none", textAlign: "center", padding: "0 12px" }}>
                  Referencia Huamanga (zoom {zoom}x) · Haz clic o toca donde está la entrada, o usa las flechas del teclado.
                </span>

                {tieneCoordenadas && coordenadas && (
                  <button
                    type="button"
                    draggable={!disabled}
                    onDragEnd={(e) => {
                      const parent = e.currentTarget.parentElement;
                      if (!parent || disabled) return;
                      const rect = parent.getBoundingClientRect();
                      const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
                      const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
                      const span = 0.018 / Math.max(1, zoom - 12);
                      selectCandidatePoint(
                        HUAMANGA_DEFAULT_CENTER.latitud + (0.5 - relY) * span,
                        HUAMANGA_DEFAULT_CENTER.longitud + (relX - 0.5) * span,
                      );
                    }}
                    onKeyDown={handleKeyboardNudge}
                    aria-label="Marcador de entrada seleccionado. Usa las flechas del teclado o arrástralo para ajustar la posición."
                    data-testid="ux03-map-marker"
                    style={{
                      position: "absolute",
                      top: "44%",
                      left: "50%",
                      transform: "translate(-50%, -50%)",
                      padding: "6px 12px",
                      borderRadius: 999,
                      border: "2px solid #ffffff",
                      background: ubicacionConfirmada ? "#166534" : "#7c3aed",
                      color: "#ffffff",
                      fontWeight: 700,
                      fontSize: "0.82rem",
                      boxShadow: "0 6px 16px rgba(15, 23, 42, 0.28)",
                      cursor: disabled ? "default" : "grab",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <M02Icon kind="pin" size={15} />
                    <span>{ubicacionConfirmada ? "Entrada confirmada" : "Entrada candidata"}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!modoDobleControlado && (
            <>
              {effectiveConfig.habilitado && !effectiveConfig.capturaHabilitada && mapState === "ready" && (
                <div className="m02-alert m02-alert-info" role="note" data-testid="ux03-google-capture-disabled-notice">
                  Vista de referencia Google Maps activa. La captura directa por clic sobre la cartografía de Google permanece deshabilitada hasta completar la validación normativa de almacenamiento; utiliza «Usar mi ubicación» o ingresa el punto manualmente.
                </div>
              )}
              <div
                ref={mapContainerRef}
                style={{
                  display: mapState === "error" ? "none" : "block",
                  width: "100%",
                  height: 260,
                  borderRadius: 14,
                  overflow: "hidden",
                  border: "1px solid var(--m02-glass-border)",
                }}
                aria-label="Mapa de ubicación en Huamanga"
              />
            </>
          )}
        </div>
      )}

      {/* Ajuste accesible por teclado / declaración manual sin exigir al propietario conocer coordenadas en el flujo habitual */}
      {manualOpen && (
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: "#ffffff",
            border: "1px solid var(--m02-glass-border)",
            display: "grid",
            gap: 10,
          }}
          data-testid="ux03-manual-coords-panel"
        >
          <strong style={{ fontSize: "0.9rem" }}>Ajuste manual o por teclado de la posición</strong>
          <span className="m02-hint">
            Si ya tienes las coordenadas de tu local o prefieres ajustarlas con precisión sin usar el mapa, ingrésalas aquí:
          </span>
          <div className="m02-form-grid">
            <div className="m02-field">
              <label className="m02-label" htmlFor="ux03-manual-lat">
                Latitud
              </label>
              <input
                id="ux03-manual-lat"
                className="m02-input"
                inputMode="decimal"
                placeholder="-13.16058"
                disabled={disabled}
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
              />
            </div>
            <div className="m02-field">
              <label className="m02-label" htmlFor="ux03-manual-lng">
                Longitud
              </label>
              <input
                id="ux03-manual-lng"
                className="m02-input"
                inputMode="decimal"
                placeholder="-74.22568"
                disabled={disabled}
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
              />
            </div>
          </div>
          {manualError && (
            <div className="m02-alert m02-alert-error" role="alert">
              {manualError}
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              disabled={disabled}
              onClick={handleApplyManualCoords}
            >
              Aplicar punto candidato
            </button>
            {tieneCoordenadas && (
              <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label="Ajustar posición con botones">
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  disabled={disabled}
                  onClick={() => coordenadas && selectCandidatePoint(coordenadas.latitud + 0.00025, coordenadas.longitud)}
                >
                  Mover al norte ↑
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  disabled={disabled}
                  onClick={() => coordenadas && selectCandidatePoint(coordenadas.latitud - 0.00025, coordenadas.longitud)}
                >
                  Mover al sur ↓
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  disabled={disabled}
                  onClick={() => coordenadas && selectCandidatePoint(coordenadas.latitud, coordenadas.longitud - 0.00025)}
                >
                  Mover al oeste ←
                </button>
                <button
                  type="button"
                  className="m02-btn m02-btn-secondary m02-btn-sm"
                  disabled={disabled}
                  onClick={() => coordenadas && selectCandidatePoint(coordenadas.latitud, coordenadas.longitud + 0.00025)}
                >
                  Mover al este →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmación explícita obligatoria antes de persistir un par de coordenadas */}
      {tieneCoordenadas && (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: 12,
            background: ubicacionConfirmada ? "#f0fdf4" : "#fffbeb",
            border: ubicacionConfirmada ? "1px solid #bbf7d0" : "1px solid #fde68a",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
          data-testid="ux03-confirm-entrance-box"
        >
          <div style={{ display: "grid", gap: 2 }}>
            <strong style={{ fontSize: "0.92rem", color: ubicacionConfirmada ? "#166534" : "#92400e" }}>
              {ubicacionConfirmada
                ? "Ubicación de entrada confirmada para mostrar a tus clientes."
                : "Confirma que este punto marca la entrada por donde llegarán tus clientes."}
            </strong>
            <span className="m02-hint">
              {ubicacionConfirmada
                ? "Si mueves el marcador o cambias la dirección o el distrito, deberás volver a confirmar."
                : "El punto seleccionado no se publicará ni guardará mientras no lo confirmes."}
            </span>
          </div>

          {!ubicacionConfirmada && !disabled && (
            <button
              type="button"
              className="m02-btn m02-btn-primary"
              style={{ minHeight: 44 }}
              onClick={handleConfirmEntrance}
              data-testid="ux03-btn-confirm-entrance"
            >
              <M02Icon kind="check" size={16} />
              <span>Confirmar ubicación de entrada</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
