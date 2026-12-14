import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { M02Coordenadas } from "../types/establecimiento.https";
import {
  cargarLeafletCliente,
  montarMapaLeaflet,
  type CargadorLeaflet,
  type ControladorMapaLeaflet,
} from "../utils/ux03LeafletRuntime";
import {
  GEOAPIFY_ATTRIBUTION_LINKS,
  HUAMANGA_DEFAULT_CENTER,
  esParCoordenadasValido,
  leerConfiguracionMapas,
  redondearCoordenada,
  sanitizarMensajeCartografico,
  type Ux03ConfiguracionMapas,
} from "../utils/ux03MapConfig";
import { M02Icon } from "./M02Ui";

export interface EstadoUbicacionSeleccionada {
  coordenadas: M02Coordenadas | null;
  ubicacionConfirmada: boolean;
}

const MAX_ACCEPTABLE_ACCURACY_METERS = 150;
const MIN_BURST_INTERVAL_MS = 1200;

/**
 * Selector interactivo de entrada del establecimiento con Leaflet + Geoapify / GridLayer local (GEO01):
 * - Indicación principal: «Marca la entrada por donde llegarán tus clientes.»
 * - Carga bajo demanda sin recargas innecesarias y limpieza estricta al desmontar (`off()` + `remove()`).
 * - Centra la vista inicial en Huamanga sin guardar ni confirmar jamás el centro por defecto.
 * - Clic, toque, fin de arrastre (`dragend`) o ajuste por teclado capturan automáticamente el par candidato
 *   y revocan cualquier confirmación previa hasta que el propietario pulse «Confirmar ubicación de entrada».
 * - Conserva geolocalización voluntaria («Usar mi ubicación») de lectura única, ajuste manual y degradación
 *   limpia ante entorno deshabilitado o fallo de teselas (`tileerror`), sin exponer `apiKey` ni bloquear el formulario.
 */
export function LocationMapPicker({
  coordenadas,
  ubicacionConfirmada,
  teniaParPrevioSinConfirmar = false,
  disabled = false,
  configOverride,
  simularFalloCarga = false,
  leafletLoaderOverride,
  onChange,
}: {
  coordenadas: M02Coordenadas | null;
  ubicacionConfirmada: boolean;
  teniaParPrevioSinConfirmar?: boolean;
  disabled?: boolean;
  configOverride?: Ux03ConfiguracionMapas;
  simularFalloCarga?: boolean;
  leafletLoaderOverride?: CargadorLeaflet;
  onChange: (next: EstadoUbicacionSeleccionada) => void;
}) {
  const effectiveConfig = configOverride ?? leerConfiguracionMapas();
  const [mapRequested, setMapRequested] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [mapState, setMapState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [mapErrorMsg, setMapErrorMsg] = useState<string>();
  const [tileErrorMsg, setTileErrorMsg] = useState<string>();
  const [zoom, setZoom] = useState(16);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualLat, setManualLat] = useState(coordenadas ? String(coordenadas.latitud) : "");
  const [manualLng, setManualLng] = useState(coordenadas ? String(coordenadas.longitud) : "");
  const [manualError, setManualError] = useState<string>();

  const [gpsStatus, setGpsStatus] = useState<"idle" | "reading" | "ok" | "low_accuracy" | "error">("idle");
  const [gpsMessage, setGpsMessage] = useState<string>();
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletControllerRef = useRef<ControladorMapaLeaflet | null>(null);
  const lastLoadAttemptRef = useRef(0);
  const unmountedRef = useRef(false);
  const latestCoordsRef = useRef<M02Coordenadas | null>(coordenadas);
  const latestConfirmedRef = useRef<boolean>(ubicacionConfirmada);
  latestCoordsRef.current = coordenadas;
  latestConfirmedRef.current = ubicacionConfirmada;

  function selectCandidatePoint(lat: number, lng: number) {
    if (disabled) return;
    const candidate: M02Coordenadas = {
      latitud: redondearCoordenada(Math.max(-90, Math.min(90, lat))),
      longitud: redondearCoordenada(Math.max(-180, Math.min(180, lng))),
    };
    setManualError(undefined);
    onChange({
      coordenadas: candidate,
      ubicacionConfirmada: false,
    });
  }

  const selectCandidateRef = useRef(selectCandidatePoint);
  selectCandidateRef.current = selectCandidatePoint;

  useEffect(() => {
    setManualLat(coordenadas ? String(coordenadas.latitud) : "");
    setManualLng(coordenadas ? String(coordenadas.longitud) : "");
  }, [coordenadas?.latitud, coordenadas?.longitud]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (leafletControllerRef.current) {
        leafletControllerRef.current.destruir();
        leafletControllerRef.current = null;
      }
    };
  }, []);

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

  // Montaje diferido bajo demanda de Leaflet (real con Geoapify osm-bright o simulado con GridLayer local)
  useEffect(() => {
    if (!mapRequested) return;

    if (simularFalloCarga) {
      setMapState("error");
      setMapErrorMsg(
        "No se pudo cargar el servicio cartográfico en este momento. Tus datos de dirección siguen intactos; puedes reintentar, usar tu ubicación o ajustar el punto manualmente.",
      );
      return;
    }

    if (!effectiveConfig.habilitado || effectiveConfig.modo === "deshabilitado") {
      setMapState("error");
      setMapErrorMsg(
        "El mapa interactivo no está habilitado en este entorno. Puedes registrar tu dirección con normalidad, usar la ubicación de tu dispositivo o declarar coordenadas manualmente.",
      );
      return;
    }

    const container = mapContainerRef.current;
    if (!container) return;

    let cancelado = false;
    setMapState("loading");
    setMapErrorMsg(undefined);
    setTileErrorMsg(undefined);

    const permitirCapturaEfectiva = Boolean(effectiveConfig.capturaHabilitada && !disabled);

    (async () => {
      try {
        const L = await cargarLeafletCliente(leafletLoaderOverride);
        if (cancelado || unmountedRef.current || !mapContainerRef.current) return;

        if (leafletControllerRef.current) {
          leafletControllerRef.current.destruir();
          leafletControllerRef.current = null;
        }

        const controller = montarMapaLeaflet({
          L,
          container: mapContainerRef.current,
          config: effectiveConfig,
          coordenadasIniciales: latestCoordsRef.current,
          confirmadoInicial: latestConfirmedRef.current,
          zoomInicial: zoom,
          permitirCaptura: permitirCapturaEfectiva,
          tituloMarcador: "Entrada del establecimiento",
          onSelectCandidate: (cand) => {
            selectCandidateRef.current(cand.latitud, cand.longitud);
          },
          onTileError: (mensaje) => {
            if (cancelado || unmountedRef.current) return;
            setTileErrorMsg(sanitizarMensajeCartografico(mensaje, effectiveConfig.apiKey));
          },
          onZoomChange: (nextZoom) => {
            if (cancelado || unmountedRef.current) return;
            setZoom(nextZoom);
          },
        });

        leafletControllerRef.current = controller;
        setMapState("ready");
      } catch (err) {
        if (cancelado || unmountedRef.current) return;
        const _seguro = sanitizarMensajeCartografico(err, effectiveConfig.apiKey);
        void _seguro;
        setMapState("error");
        setMapErrorMsg(
          "No se pudo inicializar el mapa interactivo en este momento. Tu formulario se conserva; puedes reintentar o continuar con tu dirección.",
        );
      }
    })();

    return () => {
      cancelado = true;
      if (leafletControllerRef.current) {
        leafletControllerRef.current.destruir();
        leafletControllerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mapRequested,
    reloadNonce,
    simularFalloCarga,
    effectiveConfig.modo,
    effectiveConfig.habilitado,
    effectiveConfig.apiKey,
    effectiveConfig.capturaHabilitada,
    disabled,
    leafletLoaderOverride,
  ]);

  // Sincronizar marcador sin recargar ni recrear el mapa ni solicitar nuevas teselas innecesariamente
  useEffect(() => {
    const ctrl = leafletControllerRef.current;
    if (!ctrl || mapState !== "ready") return;
    ctrl.sincronizarMarcador(
      esParCoordenadasValido(coordenadas) ? coordenadas : null,
      ubicacionConfirmada,
      Boolean(effectiveConfig.capturaHabilitada && !disabled),
    );
  }, [
    coordenadas,
    ubicacionConfirmada,
    effectiveConfig.capturaHabilitada,
    disabled,
    mapState,
  ]);

  function handleOpenMap() {
    const now = Date.now();
    if (now - lastLoadAttemptRef.current < MIN_BURST_INTERVAL_MS) return;
    lastLoadAttemptRef.current = now;
    setMapRequested(true);
  }

  function handleRetryMap() {
    const now = Date.now();
    if (now - lastLoadAttemptRef.current < MIN_BURST_INTERVAL_MS) return;
    lastLoadAttemptRef.current = now;
    setTileErrorMsg(undefined);
    setMapErrorMsg(undefined);
    setReloadNonce((n) => n + 1);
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

  function handleKeyboardNudge(e: KeyboardEvent<HTMLElement>) {
    if (disabled || !effectiveConfig.capturaHabilitada) return;
    const step = e.shiftKey ? 0.001 : 0.00025;
    const baseLat = coordenadas?.latitud ?? HUAMANGA_DEFAULT_CENTER.latitud;
    const baseLng = coordenadas?.longitud ?? HUAMANGA_DEFAULT_CENTER.longitud;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      selectCandidatePoint(baseLat + step, baseLng);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      selectCandidatePoint(baseLat - step, baseLng);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      selectCandidatePoint(baseLat, baseLng + step);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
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

      {!mapRequested && (
        <span className="m02-hint">
          {effectiveConfig.modo === "real"
            ? "El mapa interactivo se carga bajo demanda solo si pulsas «Abrir mapa para elegir entrada»."
            : effectiveConfig.modo === "simulado"
              ? "Modo de verificación local activo: el mapa abrirá una cuadrícula sintética de Leaflet sin tráfico externo."
              : "Si el mapa visual no está disponible en este entorno, puedes usar la ubicación de tu dispositivo o ingresar el punto manualmente."}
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

      {/* Superficie cartográfica Leaflet bajo demanda */}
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

          {tileErrorMsg && mapState === "ready" && (
            <div
              className="m02-alert m02-alert-warn"
              role="alert"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
              data-testid="ux03-tile-error-banner"
            >
              <span>{tileErrorMsg}</span>
              <button
                type="button"
                className="m02-btn m02-btn-secondary m02-btn-sm"
                onClick={handleRetryMap}
              >
                Reintentar carga de teselas
              </button>
            </div>
          )}

          {effectiveConfig.habilitado && !effectiveConfig.capturaHabilitada && mapState === "ready" && (
            <div className="m02-alert m02-alert-info" role="note" data-testid="ux03-capture-disabled-notice">
              Vista de referencia cartográfica activa. La captura por clic o arrastre sobre el mapa no está habilitada en esta configuración; utiliza «Usar mi ubicación» o ingresa el punto manualmente.
            </div>
          )}

          {mapState !== "error" && (
            <div className="ux03-leaflet-shell" data-testid="ux03-leaflet-shell">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  padding: "8px 12px",
                  background: "#ffffff",
                  borderBottom: "1px solid var(--m02-glass-border)",
                }}
              >
                <span className="m02-hint" style={{ fontWeight: 600, color: "var(--m02-ink)" }}>
                  {effectiveConfig.modo === "simulado"
                    ? "Vista simulada local (Leaflet GridLayer · sin red externa)"
                    : effectiveConfig.capturaHabilitada
                      ? "Haz clic, toca o arrastra el marcador para elegir la entrada"
                      : "Mapa de referencia en Huamanga"}
                </span>
                <div style={{ display: "inline-flex", gap: 6 }} role="group" aria-label="Zoom del mapa">
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    aria-label="Acercar mapa"
                    disabled={mapState !== "ready"}
                    onClick={() => leafletControllerRef.current?.ajustarZoom(1)}
                  >
                    + Acercar
                  </button>
                  <button
                    type="button"
                    className="m02-btn m02-btn-secondary m02-btn-sm"
                    aria-label="Alejar mapa"
                    disabled={mapState !== "ready"}
                    onClick={() => leafletControllerRef.current?.ajustarZoom(-1)}
                  >
                    − Alejar
                  </button>
                </div>
              </div>

              <div
                ref={mapContainerRef}
                role="application"
                tabIndex={disabled || !effectiveConfig.capturaHabilitada ? -1 : 0}
                onKeyDown={handleKeyboardNudge}
                className={`ux03-leaflet-viewport${
                  effectiveConfig.capturaHabilitada && !disabled ? " is-interactive" : ""
                }`}
                aria-label="Mapa interactivo de Huamanga para marcar la entrada del establecimiento. Haz clic, toca, arrastra el marcador o usa las flechas del teclado para ubicar el punto."
                data-testid="ux03-map-surface"
              />

              <div
                className="ux03-leaflet-attribution-bar leaflet-control-attribution"
                data-testid="ux03-map-attribution"
              >
                {effectiveConfig.modo === "real" ? (
                  <span>
                    {GEOAPIFY_ATTRIBUTION_LINKS.map((item) => (
                      <span key={item.href}>
                        {item.prefijo}
                        <a href={item.href} target="_blank" rel="noopener noreferrer">
                          {item.etiqueta}
                        </a>
                        {item.sufijo}
                      </span>
                    ))}
                  </span>
                ) : (
                  <span data-testid="ux03-simulated-grid-badge">
                    Cuadrícula sintética local Leaflet (zoom {zoom}x · sin tráfico cartográfico externo ni persistencia comercial)
                  </span>
                )}
              </div>
            </div>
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
