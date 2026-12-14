import { useEffect, useRef, useState } from "react";
import { formatM02Distrito, type M02Ubicacion } from "../types/establecimiento.https";
import {
  cargarLeafletCliente,
  montarMapaLeaflet,
  type CargadorLeaflet,
  type ControladorMapaLeaflet,
} from "../utils/ux03LeafletRuntime";
import {
  GEOAPIFY_ATTRIBUTION_LINKS,
  construirUrlComoLlegar,
  esParCoordenadasValido,
  leerConfiguracionMapas,
  sanitizarMensajeCartografico,
  type Ux03ConfiguracionMapas,
} from "../utils/ux03MapConfig";
import { M02Icon } from "./M02Ui";

const MIN_PUBLIC_MAP_RETRY_MS = 1200;

/**
 * Sección pública de ubicación en la ficha del establecimiento con Leaflet + Geoapify / GridLayer local (GEO01):
 * - Muestra dirección, distrito y referencia siempre disponibles.
 * - Cuando existen coordenadas públicas confirmadas:
 *   - Presenta «Cómo llegar» mediante Google Maps URLs (`https://www.google.com/maps/dir/?api=1&destination=LAT%2CLON`)
 *     por acción explícita del usuario, con `rel="noopener noreferrer"`, sin origen, sin clave de API y disponible
 *     incluso cuando el mapa interactivo está deshabilitado o falla la carga de teselas.
 *   - Carga el mapa Leaflet únicamente bajo demanda («Ver mapa»), muestra atribución legal visible y
 *     enlazada (`Geoapify`, `OpenMapTiles`, `OpenStreetMap`) en modo real y libera recursos/listeners al desmontar.
 * - Cuando no existen coordenadas confirmadas:
 *   - Indica «Ubicación exacta sin configurar», no muestra un mapa ficticio y ofrece «Copiar dirección».
 */
export function PublicLocationSection({
  nombreEstablecimiento,
  ubicacion,
  rutaEnCabecera = false,
  reserva = false,
  configOverride,
  simularFalloMapa = false,
  leafletLoaderOverride,
}: {
  nombreEstablecimiento: string;
  ubicacion: M02Ubicacion;
  rutaEnCabecera?: boolean;
  reserva?: boolean;
  configOverride?: Ux03ConfiguracionMapas;
  simularFalloMapa?: boolean;
  leafletLoaderOverride?: CargadorLeaflet;
}) {
  const effectiveConfig = configOverride ?? leerConfiguracionMapas();
  const coordenadasConfirmadas = esParCoordenadasValido(ubicacion.coordenadas) ? ubicacion.coordenadas : null;
  const urlComoLlegar = construirUrlComoLlegar(coordenadasConfirmadas);

  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [estadoMapa, setEstadoMapa] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [mensajeErrorMapa, setMensajeErrorMapa] = useState<string>();
  const [mensajeErrorTeselas, setMensajeErrorTeselas] = useState<string>();
  const [direccionCopiada, setDireccionCopiada] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletControllerRef = useRef<ControladorMapaLeaflet | null>(null);
  const lastAttemptRef = useRef(0);
  const unmountedRef = useRef(false);

  const direccionTextoCompleto = [
    ubicacion.direccionCivil,
    formatM02Distrito(ubicacion.distrito),
    ubicacion.referencia ? `(${ubicacion.referencia})` : "",
    "Huamanga, Ayacucho",
  ]
    .filter(Boolean)
    .join(", ");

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

  useEffect(() => {
    setMostrarMapa(false);
    setEstadoMapa("idle");
    setMensajeErrorMapa(undefined);
    setMensajeErrorTeselas(undefined);
    setDireccionCopiada(false);
  }, [nombreEstablecimiento, ubicacion.direccionCivil, ubicacion.distrito]);

  useEffect(() => {
    if (!mostrarMapa || !coordenadasConfirmadas || mensajeErrorTeselas) return;

    if (simularFalloMapa) {
      setEstadoMapa("error");
      setMensajeErrorMapa(
        "No pudimos cargar la vista del mapa en este momento. La dirección y el botón «Cómo llegar» siguen disponibles.",
      );
      return;
    }

    if (!effectiveConfig.habilitado || effectiveConfig.modo === "deshabilitado") {
      setEstadoMapa("error");
      setMensajeErrorMapa(
        "La vista interactiva del mapa no está disponible en este momento. Utiliza «Cómo llegar» para abrir la ubicación exacta en Google Maps.",
      );
      return;
    }

    if (!containerRef.current) return;

    let cancelado = false;
    setEstadoMapa("loading");
    setMensajeErrorMapa(undefined);
    setMensajeErrorTeselas(undefined);

    (async () => {
      try {
        const L = await cargarLeafletCliente(leafletLoaderOverride);
        if (cancelado || unmountedRef.current || !containerRef.current) return;

        if (leafletControllerRef.current) {
          leafletControllerRef.current.destruir();
          leafletControllerRef.current = null;
        }

        const controller = montarMapaLeaflet({
          L,
          container: containerRef.current,
          config: effectiveConfig,
          coordenadasIniciales: coordenadasConfirmadas,
          confirmadoInicial: true,
          zoomInicial: 16,
          permitirCaptura: false,
          tituloMarcador: nombreEstablecimiento,
          onTileError: (mensaje) => {
            if (cancelado || unmountedRef.current) return;
            setMensajeErrorTeselas(sanitizarMensajeCartografico(mensaje, effectiveConfig.apiKey));
          },
        });

        leafletControllerRef.current = controller;
        setEstadoMapa("ready");
      } catch (err) {
        if (cancelado || unmountedRef.current) return;
        const _seguro = sanitizarMensajeCartografico(err, effectiveConfig.apiKey);
        void _seguro;
        setEstadoMapa("error");
        setMensajeErrorMapa(
          "No se pudo mostrar el mapa interactivo. Puedes reintentar o abrir directamente «Cómo llegar».",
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
  }, [
    mostrarMapa,
    mensajeErrorTeselas,
    reloadNonce,
    coordenadasConfirmadas?.latitud,
    coordenadasConfirmadas?.longitud,
    simularFalloMapa,
    effectiveConfig.modo,
    effectiveConfig.habilitado,
    effectiveConfig.apiKey,
    nombreEstablecimiento,
    leafletLoaderOverride,
  ]);

  function solicitarCargaMapa() {
    const ahora = Date.now();
    if (ahora - lastAttemptRef.current < MIN_PUBLIC_MAP_RETRY_MS) return;
    lastAttemptRef.current = ahora;
    if (!mostrarMapa) {
      setMostrarMapa(true);
    } else {
      setMensajeErrorMapa(undefined);
      setMensajeErrorTeselas(undefined);
      setReloadNonce((n) => n + 1);
    }
  }

  async function handleCopiarDireccion() {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(direccionTextoCompleto);
        setDireccionCopiada(true);
      }
    } catch {
      setDireccionCopiada(false);
    }
  }

  return (
    <section
      className={reserva ? undefined : "m02-glass-card"}
      aria-labelledby="ficha-ubicacion-title"
      style={{ display: "grid", gap: 12, minWidth: 0, overflowWrap: "anywhere" }}
      data-testid="public-location-section"
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 id="ficha-ubicacion-title" style={{ margin: 0, fontSize: "1.08rem" }}>
          {reserva ? "Ubicación de tu reserva" : "Ubicación y cómo llegar"}
        </h2>
        <span className={coordenadasConfirmadas ? "m02-badge is-ok" : "m02-badge is-neutral"}>
          {coordenadasConfirmadas ? "Ubicación confirmada" : reserva ? "Solo dirección" : "Ubicación exacta sin configurar"}
        </span>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <p style={{ margin: 0 }}>
          {reserva && <><strong>{nombreEstablecimiento}</strong><br /></>}
          <strong>Dirección:</strong> {ubicacion.direccionCivil}
        </p>
        <p style={{ margin: 0 }}>
          <strong>Distrito:</strong> {formatM02Distrito(ubicacion.distrito)}{reserva && ", Huamanga"}
        </p>
        {reserva && <small className="m02-hint">Datos actuales del establecimiento.</small>}
        {ubicacion.referencia && (
          <p style={{ margin: 0 }}>
            <strong>Referencia:</strong> {ubicacion.referencia}
          </p>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        {!rutaEnCabecera && urlComoLlegar && (
          <a
            href={urlComoLlegar}
            target="_blank"
            rel="noopener noreferrer"
            className="m02-btn m02-btn-primary"
            style={{ minHeight: 44 }}
            data-testid="btn-como-llegar"
          >
            <M02Icon kind="pin" size={17} />
            <span>Cómo llegar</span>
          </a>
        )}

        {coordenadasConfirmadas && !mostrarMapa && (
          <button
            type="button"
            className="m02-btn m02-btn-secondary"
            style={{ minHeight: 44 }}
            onClick={solicitarCargaMapa}
            data-testid="btn-ver-ubicacion-mapa"
          >
            Ver mapa
          </button>
        )}

        <button
          type="button"
          className="m02-btn m02-btn-secondary"
          style={{ minHeight: 44 }}
          onClick={() => void handleCopiarDireccion()}
          data-testid="btn-copiar-direccion"
        >
          {direccionCopiada ? "Dirección copiada" : "Copiar dirección"}
        </button>
      </div>

      {!coordenadasConfirmadas && (
        <p className="m02-hint" style={{ margin: 0 }} data-testid="ubicacion-sin-coordenadas-aviso">
          {reserva ? "No pudimos verificar la entrada. Usa la dirección y la referencia." :
            "El titular aún no ha marcado el punto exacto de entrada en el mapa. Usa la dirección y referencia anteriores para llegar."}
        </p>
      )}

      {coordenadasConfirmadas && !mostrarMapa && (
        <span className="m02-hint">
          Abre el mapa para ver la entrada.
        </span>
      )}

      {coordenadasConfirmadas && mostrarMapa && (
        <div style={{ display: "grid", gap: 8 }} data-testid="public-map-container">
          {estadoMapa === "loading" && (
            <div className="m02-alert m02-alert-info" role="status">
              Cargando mapa de ubicación…
            </div>
          )}

          {estadoMapa === "error" && (
            <div
              className="m02-alert m02-alert-warn"
              role="alert"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
              data-testid="public-map-error"
            >
              <span>{mensajeErrorMapa}</span>
              <button
                type="button"
                className="m02-btn m02-btn-secondary m02-btn-sm"
                onClick={solicitarCargaMapa}
              >
                Reintentar mapa
              </button>
            </div>
          )}

          {mensajeErrorTeselas && estadoMapa === "ready" && (
            <div
              className="m02-alert m02-alert-warn"
              role="alert"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
              data-testid="public-tile-error"
            >
              <span>
                No pudimos cargar el mapa. Puedes intentarlo nuevamente o usar «Cómo llegar».
              </span>
              <button
                type="button"
                className="m02-btn m02-btn-secondary m02-btn-sm"
                onClick={solicitarCargaMapa}
              >
                Reintentar mapa
              </button>
            </div>
          )}

          {effectiveConfig.habilitado && estadoMapa !== "error" && !mensajeErrorTeselas && (
            <div className="ux03-leaflet-shell" data-testid="public-leaflet-shell">
              <div
                ref={containerRef}
                className="ux03-leaflet-viewport is-public"
                aria-label={`Mapa de ubicación confirmada de ${nombreEstablecimiento}`}
                data-testid="public-map-surface"
              />
              <div
                className="ux03-leaflet-attribution-bar leaflet-control-attribution"
                data-testid="public-map-attribution"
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
                  <span data-testid="public-simulated-grid-badge">
                    Vista cartográfica simulada local (Leaflet GridLayer · sin solicitudes externas)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
