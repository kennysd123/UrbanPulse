/// <reference types="google.maps" />
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { useEffect, useRef, useState } from "react";
import { formatM02Distrito, type M02Ubicacion } from "../types/establecimiento.https";
import {
  construirUrlComoLlegar,
  esOrigenLocalDesarrollo,
  esParCoordenadasValido,
  leerConfiguracionMapas,
  type Ux03ConfiguracionMapas,
} from "../utils/ux03MapConfig";
import { M02Icon } from "./M02Ui";

let publicMapsConfiguredKey: string | null = null;
const MIN_PUBLIC_MAP_RETRY_MS = 1200;

/**
 * Sección pública de ubicación en la ficha del establecimiento (Mandato §§23–24 y R1.1):
 * - Muestra dirección, distrito y referencia siempre disponibles.
 * - Cuando existen coordenadas públicas confirmadas:
 *   - Presenta «Cómo llegar» hacia `https://www.google.com/maps/dir/?api=1&destination=LAT%2CLON`
 *     con `rel="noopener noreferrer"`, sin origen, sin clave de API y disponible aunque el mapa interactivo falle.
 *   - Carga el mapa interactivo únicamente bajo demanda («Ver ubicación en mapa»), conservando atribución legal de Google
 *     y liberando recursos/listeners al desmontar.
 * - Cuando no existen coordenadas confirmadas:
 *   - Indica «Ubicación exacta sin configurar», no muestra un mapa ficticio y ofrece «Copiar dirección».
 */
export function PublicLocationSection({
  nombreEstablecimiento,
  ubicacion,
  configOverride,
  modoDobleControlado: modoDobleProp = false,
  simularFalloMapa = false,
}: {
  nombreEstablecimiento: string;
  ubicacion: M02Ubicacion;
  configOverride?: Ux03ConfiguracionMapas;
  modoDobleControlado?: boolean;
  simularFalloMapa?: boolean;
}) {
  const modoDobleControlado =
    modoDobleProp ||
    Boolean(
      typeof window !== "undefined" &&
        esOrigenLocalDesarrollo(window.location.origin) &&
        (window as unknown as { __UX03_ISOLATED_MAP_DOUBLE__?: boolean }).__UX03_ISOLATED_MAP_DOUBLE__ === true,
    );
  const effectiveConfig = configOverride ?? leerConfiguracionMapas();
  const coordenadasConfirmadas = esParCoordenadasValido(ubicacion.coordenadas) ? ubicacion.coordenadas : null;
  const urlComoLlegar = construirUrlComoLlegar(coordenadasConfirmadas);

  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [estadoMapa, setEstadoMapa] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [mensajeErrorMapa, setMensajeErrorMapa] = useState<string>();
  const [direccionCopiada, setDireccionCopiada] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const lastAttemptRef = useRef(0);

  const direccionTextoCompleto = [
    ubicacion.direccionCivil,
    formatM02Distrito(ubicacion.distrito),
    ubicacion.referencia ? `(${ubicacion.referencia})` : "",
    "Huamanga, Ayacucho",
  ]
    .filter(Boolean)
    .join(", ");

  useEffect(() => {
    setMostrarMapa(false);
    setEstadoMapa("idle");
    setMensajeErrorMapa(undefined);
    setDireccionCopiada(false);
  }, [nombreEstablecimiento, ubicacion.direccionCivil, ubicacion.distrito]);

  useEffect(() => {
    if (!mostrarMapa || !coordenadasConfirmadas || modoDobleControlado) return;

    if (simularFalloMapa) {
      setEstadoMapa("error");
      setMensajeErrorMapa(
        "No pudimos cargar la vista del mapa en este momento. La dirección y el botón «Cómo llegar» siguen disponibles.",
      );
      return;
    }

    if (!effectiveConfig.habilitado || !effectiveConfig.apiKey) {
      setEstadoMapa("error");
      setMensajeErrorMapa(
        "La vista interactiva del mapa no está disponible en este momento. Utiliza «Cómo llegar» para abrir la ubicación exacta en Google Maps.",
      );
      return;
    }

    let cancelado = false;
    setEstadoMapa("loading");
    setMensajeErrorMapa(undefined);

    (async () => {
      try {
        if (publicMapsConfiguredKey !== effectiveConfig.apiKey) {
          setOptions({
            key: effectiveConfig.apiKey,
            v: "weekly",
            language: "es",
            region: "PE",
          });
          publicMapsConfiguredKey = effectiveConfig.apiKey;
        }

        const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([
          importLibrary("maps") as Promise<google.maps.MapsLibrary>,
          importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
        ]);

        if (cancelado || !containerRef.current) return;

        const center = { lat: coordenadasConfirmadas.latitud, lng: coordenadasConfirmadas.longitud };
        const map = new Map(containerRef.current, {
          center,
          zoom: 16,
          ...(effectiveConfig.mapId ? { mapId: effectiveConfig.mapId } : {}),
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        });

        markerRef.current = new AdvancedMarkerElement({
          map,
          position: center,
          title: nombreEstablecimiento,
        });

        setEstadoMapa("ready");
      } catch {
        if (cancelado) return;
        setEstadoMapa("error");
        setMensajeErrorMapa(
          "No se pudo mostrar el mapa interactivo. Puedes reintentar o abrir directamente «Cómo llegar».",
        );
      }
    })();

    return () => {
      cancelado = true;
      if (markerRef.current) {
        markerRef.current.map = null;
        markerRef.current = null;
      }
    };
  }, [
    mostrarMapa,
    coordenadasConfirmadas,
    modoDobleControlado,
    simularFalloMapa,
    effectiveConfig.habilitado,
    effectiveConfig.apiKey,
    effectiveConfig.mapId,
    nombreEstablecimiento,
  ]);

  function solicitarCargaMapa() {
    const ahora = Date.now();
    if (ahora - lastAttemptRef.current < MIN_PUBLIC_MAP_RETRY_MS) return;
    lastAttemptRef.current = ahora;
    setMostrarMapa(true);
    if (modoDobleControlado) {
      if (simularFalloMapa) {
        setEstadoMapa("error");
        setMensajeErrorMapa(
          "No pudimos cargar la vista del mapa en este momento. La dirección y el botón «Cómo llegar» siguen disponibles.",
        );
      } else {
        setEstadoMapa("ready");
        setMensajeErrorMapa(undefined);
      }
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
      className="m02-glass-card"
      aria-labelledby="ficha-ubicacion-title"
      style={{ display: "grid", gap: 12 }}
      data-testid="public-location-section"
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 id="ficha-ubicacion-title" style={{ margin: 0, fontSize: "1.08rem" }}>
          Ubicación y cómo llegar
        </h2>
        <span className={coordenadasConfirmadas ? "m02-badge is-ok" : "m02-badge is-neutral"}>
          {coordenadasConfirmadas ? "Ubicación confirmada" : "Ubicación exacta sin configurar"}
        </span>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <p style={{ margin: 0 }}>
          <strong>Dirección:</strong> {ubicacion.direccionCivil}
        </p>
        <p style={{ margin: 0 }}>
          <strong>Distrito:</strong> {formatM02Distrito(ubicacion.distrito)}
        </p>
        {ubicacion.referencia && (
          <p style={{ margin: 0 }}>
            <strong>Referencia:</strong> {ubicacion.referencia}
          </p>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        {urlComoLlegar && (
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
            Ver ubicación en mapa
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
          El titular aún no ha marcado el punto exacto de entrada en el mapa. Usa la dirección y referencia anteriores para llegar.
        </p>
      )}

      {coordenadasConfirmadas && !mostrarMapa && (
        <span className="m02-hint">
          El mapa interactivo se carga bajo demanda desde Google Maps únicamente cuando pulsas «Ver ubicación en mapa».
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

          {modoDobleControlado && estadoMapa === "ready" && (
            <div
              style={{
                borderRadius: 14,
                border: "2px dashed rgba(124, 58, 237, 0.4)",
                background: "linear-gradient(135deg, #f5f3ff 0%, #eef2ff 100%)",
                padding: 14,
                display: "grid",
                gap: 10,
              }}
              data-testid="public-controlled-map-double"
            >
              <span className="m02-badge is-neutral" style={{ justifySelf: "start" }}>
                Vista cartográfica simulada (doble controlado de verificación)
              </span>
              <div
                role="img"
                aria-label={`Ubicación confirmada de ${nombreEstablecimiento} en ${ubicacion.direccionCivil}`}
                style={{
                  height: 200,
                  borderRadius: 12,
                  background:
                    "repeating-linear-gradient(0deg, rgba(124,58,237,0.08), rgba(124,58,237,0.08) 1px, transparent 1px, transparent 26px), repeating-linear-gradient(90deg, rgba(124,58,237,0.08), rgba(124,58,237,0.08) 1px, transparent 1px, transparent 26px), #ffffff",
                  border: "1px solid rgba(124, 58, 237, 0.25)",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <div
                  style={{
                    padding: "7px 14px",
                    borderRadius: 999,
                    background: "#7c3aed",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: "0.86rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    boxShadow: "0 6px 16px rgba(15, 23, 42, 0.24)",
                  }}
                >
                  <M02Icon kind="pin" size={16} />
                  <span>{nombreEstablecimiento}</span>
                </div>
              </div>
              <span className="m02-hint">
                Datos cartográficos © Google (atribución visible conservada en integración real con Google Maps).
              </span>
            </div>
          )}

          {!modoDobleControlado && (
            <div
              ref={containerRef}
              style={{
                display: estadoMapa === "error" ? "none" : "block",
                width: "100%",
                height: 240,
                borderRadius: 14,
                overflow: "hidden",
                border: "1px solid var(--m02-glass-border)",
              }}
              aria-label={`Mapa de ubicación de ${nombreEstablecimiento}`}
            />
          )}
        </div>
      )}
    </section>
  );
}
