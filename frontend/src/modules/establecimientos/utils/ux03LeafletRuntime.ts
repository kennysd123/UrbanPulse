import type * as LeafletNS from "leaflet";
import "leaflet/dist/leaflet.css";
import type { M02Coordenadas } from "../types/establecimiento.https";
import {
  HUAMANGA_DEFAULT_CENTER,
  construirOpcionesCapaGeoapify,
  redondearCoordenada,
  sanitizarMensajeCartografico,
  type Ux03ConfiguracionMapas,
} from "./ux03MapConfig";

export type LeafletModulo = typeof LeafletNS;
export type CargadorLeaflet = () => Promise<LeafletModulo>;

let promesaLeafletCache: Promise<LeafletModulo> | null = null;

/**
 * Carga diferida en cliente de Leaflet 1.x para evitar acceso a `window` durante SSR (`renderToStaticMarkup`).
 */
export async function cargarLeafletCliente(
  loaderOverride?: CargadorLeaflet,
): Promise<LeafletModulo> {
  if (loaderOverride) {
    return loaderOverride();
  }
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Leaflet requiere un entorno de navegador activo.");
  }
  if (!promesaLeafletCache) {
    promesaLeafletCache = import("leaflet").then((mod) => {
      const candidato = (mod as unknown as { default?: LeafletModulo }).default ?? mod;
      return candidato as LeafletModulo;
    });
  }
  return promesaLeafletCache;
}

/**
 * Crea la cuadrícula sintética local mediante `L.GridLayer` para `modo === "simulado"`:
 * - `256` px por celda.
 * - Cero solicitudes HTTP externas, cero consumo de créditos de Geoapify y sin `<img>` remotos.
 */
export function crearGridLayerSimuladoLocal(
  L: LeafletModulo,
  doc: Document = document,
): LeafletNS.GridLayer {
  const crearCelda = (coords: LeafletNS.Coords): HTMLElement => {
    const tile = doc.createElement("div");
    tile.className = "ux03-leaflet-synthetic-tile";
    tile.setAttribute("data-synthetic-tile", `${coords.z}/${coords.x}/${coords.y}`);

    const header = doc.createElement("span");
    header.textContent = `Huamanga (simulado) · z${coords.z}`;

    const footer = doc.createElement("span");
    footer.textContent = `Cuadrícula ${coords.x}, ${coords.y}`;

    tile.appendChild(header);
    tile.appendChild(footer);
    return tile;
  };

  const opciones: LeafletNS.GridLayerOptions = {
    tileSize: 256,
    minZoom: 11,
    maxZoom: 19,
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 1,
    attribution: "Modo simulado local (Leaflet GridLayer · sin tráfico cartográfico externo)",
  };

  const gridFactory = L.GridLayer as unknown as {
    new (opts?: LeafletNS.GridLayerOptions): LeafletNS.GridLayer;
    extend?: (props: {
      createTile: (coords: LeafletNS.Coords) => HTMLElement;
    }) => new (opts?: LeafletNS.GridLayerOptions) => LeafletNS.GridLayer;
  };

  if (typeof gridFactory.extend === "function") {
    const Subclase = gridFactory.extend({ createTile: crearCelda });
    return new Subclase(opciones);
  }

  const fallback = new gridFactory(opciones);
  (fallback as unknown as { createTile: (coords: LeafletNS.Coords) => HTMLElement }).createTile =
    crearCelda;
  return fallback;
}

/**
 * Crea la capa de teselas autorizada según el contrato compartido `leerConfiguracionMapas`:
 * - `modo === "simulado"`: `L.GridLayer` sintético local sin red.
 * - `modo === "real"`: `L.TileLayer` hacia `osm-bright` (`256` px, `detectRetina: false`, `subdomains: []`,
 *   `crossOrigin: "anonymous"`, `referrerPolicy: "strict-origin-when-cross-origin"`), con manejo acotado de `tileerror`
 *   y redacción estricta de `apiKey`.
 */
export function crearCapaCartograficaLeaflet(
  L: LeafletModulo,
  config: Ux03ConfiguracionMapas,
  opciones?: {
    onTileError?: (mensajeUsuario: string) => void;
    documentOverride?: Document;
  },
): {
  layer: LeafletNS.GridLayer | LeafletNS.TileLayer;
  limpiar: () => void;
} {
  if (config.modo === "simulado") {
    const grid = crearGridLayerSimuladoLocal(L, opciones?.documentOverride);
    return {
      layer: grid,
      limpiar: () => {
        grid.off();
      },
    };
  }

  const tileOpts = construirOpcionesCapaGeoapify(config);
  if (!tileOpts) {
    throw new Error("El servicio cartográfico no está habilitado en este entorno.");
  }

  const tileLayer = L.tileLayer(tileOpts.urlTemplate, {
    apiKey: tileOpts.apiKey,
    tileSize: tileOpts.tileSize,
    detectRetina: tileOpts.detectRetina,
    subdomains: tileOpts.subdomains,
    crossOrigin: tileOpts.crossOrigin,
    referrerPolicy: tileOpts.referrerPolicy,
    updateWhenIdle: tileOpts.updateWhenIdle,
    updateWhenZooming: tileOpts.updateWhenZooming,
    keepBuffer: tileOpts.keepBuffer,
    minZoom: tileOpts.minZoom,
    maxZoom: tileOpts.maxZoom,
    attribution: tileOpts.attribution,
  } as LeafletNS.TileLayerOptions & { apiKey: string });

  let errorNotificado = false;

  const onTileLoadStart = (ev: unknown) => {
    const tile = (ev as { tile?: HTMLImageElement | null })?.tile;
    if (tile) {
      tile.crossOrigin = "anonymous";
      tile.referrerPolicy = "strict-origin-when-cross-origin";
    }
  };

  const onTileError = (ev: unknown) => {
    if (errorNotificado) return;
    errorNotificado = true;
    const rawError = (ev as { error?: unknown })?.error;
    // Se redacta cualquier rastro de clave antes de notificar al estado visual
    const detalleSeguro = sanitizarMensajeCartografico(rawError, config.apiKey);
    void detalleSeguro;
    opciones?.onTileError?.(
      "No pudimos cargar el mapa. Puedes intentarlo nuevamente o continuar con tu dirección.",
    );
  };

  tileLayer.on("tileloadstart", onTileLoadStart as LeafletNS.LeafletEventHandlerFn);
  tileLayer.on("tileerror", onTileError as LeafletNS.LeafletEventHandlerFn);

  return {
    layer: tileLayer,
    limpiar: () => {
      tileLayer.off("tileloadstart", onTileLoadStart as LeafletNS.LeafletEventHandlerFn);
      tileLayer.off("tileerror", onTileError as LeafletNS.LeafletEventHandlerFn);
      tileLayer.off();
    },
  };
}

/**
 * Marcador SVG propio (`L.divIcon`) con identidad visual UrbanPulse:
 * evita depender de iconos PNG externos o rutas por defecto de bundlers.
 */
export function crearIconoEntradaUrbanPulse(
  L: LeafletModulo,
  confirmado: boolean,
): LeafletNS.DivIcon {
  const clasePin = confirmado ? "ux03-leaflet-pin is-confirmed" : "ux03-leaflet-pin";
  return L.divIcon({
    className: "ux03-leaflet-marker-icon",
    html: `<span class="${clasePin}" aria-hidden="true"><span class="ux03-leaflet-pin-dot"></span></span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 34],
  });
}

export interface ControladorMapaLeaflet {
  map: LeafletNS.Map;
  obtenerZoom: () => number;
  ajustarZoom: (delta: number) => void;
  sincronizarMarcador: (
    coordenadas: M02Coordenadas | null,
    confirmado: boolean,
    arrastrable: boolean,
  ) => void;
  destruir: () => void;
}

export interface OpcionesMontajeMapaLeaflet {
  L: LeafletModulo;
  container: HTMLElement;
  config: Ux03ConfiguracionMapas;
  coordenadasIniciales: M02Coordenadas | null;
  confirmadoInicial: boolean;
  zoomInicial?: number;
  permitirCaptura: boolean;
  tituloMarcador?: string;
  onSelectCandidate?: (coords: M02Coordenadas) => void;
  onTileError?: (mensajeUsuario: string) => void;
  onZoomChange?: (zoom: number) => void;
  documentOverride?: Document;
}

/**
 * Monta una instancia completa de Leaflet con limpieza garantizada al desmontar (`off()` + `remove()`).
 * - Nunca emite ni persiste `HUAMANGA_DEFAULT_CENTER` al inicializar cuando `coordenadasIniciales` es `null`.
 * - En modo de captura (`permitirCaptura === true`), tanto `click` (ratón y toque táctil) como `dragend` del marcador
 *   emiten automáticamente el nuevo par candidato redondeado a 6 decimales.
 */
export function montarMapaLeaflet(opts: OpcionesMontajeMapaLeaflet): ControladorMapaLeaflet {
  const {
    L,
    container,
    config,
    coordenadasIniciales,
    confirmadoInicial,
    zoomInicial = 16,
    permitirCaptura,
    tituloMarcador = "Entrada del establecimiento",
    onSelectCandidate,
    onTileError,
    onZoomChange,
    documentOverride,
  } = opts;

  const centro = coordenadasIniciales ?? HUAMANGA_DEFAULT_CENTER;
  const map = L.map(container, {
    center: [centro.latitud, centro.longitud],
    zoom: zoomInicial,
    minZoom: 11,
    maxZoom: 19,
    // El selector ya ofrece botones de zoom con etiquetas en español.
    zoomControl: !onSelectCandidate,
    attributionControl: false,
    keyboard: !permitirCaptura,
  });

  const { layer, limpiar: limpiarCapa } = crearCapaCartograficaLeaflet(L, config, {
    onTileError,
    documentOverride,
  });
  layer.addTo(map);

  let marker: LeafletNS.Marker | null = null;
  let destruido = false;
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
    if (!destruido && container.clientWidth && container.clientHeight) {
      map.invalidateSize({ animate: false, pan: true, debounceMoveend: true });
    }
  });
  observer?.observe(container);

  const emitirCandidato = (lat: number, lng: number) => {
    if (destruido || !permitirCaptura || !onSelectCandidate) return;
    onSelectCandidate({
      latitud: redondearCoordenada(Math.max(-90, Math.min(90, lat))),
      longitud: redondearCoordenada(Math.max(-180, Math.min(180, lng))),
    });
  };

  const handleMarkerDragEnd = () => {
    if (!marker || destruido || !permitirCaptura) return;
    const pos = marker.getLatLng();
    emitirCandidato(pos.lat, pos.lng);
  };

  const sincronizarMarcador = (
    coords: M02Coordenadas | null,
    confirmado: boolean,
    arrastrable: boolean,
  ) => {
    if (destruido) return;
    if (!coords) {
      if (marker) {
        marker.off("dragend", handleMarkerDragEnd);
        marker.off();
        marker.remove();
        marker = null;
      }
      return;
    }

    const latlng: LeafletNS.LatLngTuple = [coords.latitud, coords.longitud];
    const icono = crearIconoEntradaUrbanPulse(L, confirmado);

    if (!marker) {
      marker = L.marker(latlng, {
        draggable: arrastrable,
        icon: icono,
        title: tituloMarcador,
        alt: tituloMarcador,
      });
      marker.on("dragend", handleMarkerDragEnd);
      marker.addTo(map);
    } else {
      marker.setLatLng(latlng);
      marker.setIcon(icono);
      if (marker.dragging) {
        if (arrastrable) {
          marker.dragging.enable();
        } else {
          marker.dragging.disable();
        }
      }
    }

    map.panTo(latlng, { animate: false });
  };

  if (coordenadasIniciales) {
    sincronizarMarcador(coordenadasIniciales, confirmadoInicial, permitirCaptura);
  }

  const handleMapClick = (ev: LeafletNS.LeafletMouseEvent) => {
    if (!permitirCaptura || destruido) return;
    emitirCandidato(ev.latlng.lat, ev.latlng.lng);
  };

  const handleZoomEnd = () => {
    if (destruido) return;
    onZoomChange?.(map.getZoom());
  };

  if (permitirCaptura) {
    map.on("click", handleMapClick);
  }
  map.on("zoomend", handleZoomEnd);

  return {
    map,
    obtenerZoom: () => (destruido ? zoomInicial : map.getZoom()),
    ajustarZoom: (delta: number) => {
      if (destruido) return;
      map.setZoom(Math.max(11, Math.min(19, map.getZoom() + delta)));
    },
    sincronizarMarcador,
    destruir: () => {
      if (destruido) return;
      destruido = true;
      observer?.disconnect();
      if (marker) {
        marker.off("dragend", handleMarkerDragEnd);
        marker.off();
        marker.remove();
        marker = null;
      }
      limpiarCapa();
      layer.remove();
      map.off("click", handleMapClick);
      map.off("zoomend", handleZoomEnd);
      map.off();
      map.remove();
    },
  };
}
