import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LocationMapPicker } from "../src/modules/establecimientos/components/LocationMapPicker";
import { PublicLocationSection } from "../src/modules/establecimientos/components/PublicLocationSection";
import {
  crearCapaCartograficaLeaflet,
  crearGridLayerSimuladoLocal,
  montarMapaLeaflet,
  type LeafletModulo,
} from "../src/modules/establecimientos/utils/ux03LeafletRuntime";
import {
  GEOAPIFY_ATTRIBUTION_HTML,
  GEOAPIFY_ATTRIBUTION_LINKS,
  GEOAPIFY_OSM_BRIGHT_TILE_URL_TEMPLATE,
  HUAMANGA_DEFAULT_CENTER,
  construirOpcionesCapaGeoapify,
  construirUrlComoLlegar,
  leerConfiguracionMapas,
  sanitizarMensajeCartografico,
} from "../src/modules/establecimientos/utils/ux03MapConfig";

declare const __UX03_FRONTEND_SRC_DIR__: string | undefined;
const srcDir =
  typeof __UX03_FRONTEND_SRC_DIR__ !== "undefined"
    ? __UX03_FRONTEND_SRC_DIR__
    : resolve(process.cwd(), "src");

type Handler = (...args: unknown[]) => void;

class FakeEmitter {
  public handlers = new Map<string, Set<Handler>>();
  public offCalls = 0;

  on(event: string, fn: Handler) {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(fn);
    return this;
  }

  off(event?: string, fn?: Handler) {
    this.offCalls += 1;
    if (!event) {
      this.handlers.clear();
      return this;
    }
    if (!fn) {
      this.handlers.delete(event);
      return this;
    }
    this.handlers.get(event)?.delete(fn);
    return this;
  }

  emit(event: string, payload?: unknown) {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      fn(payload);
    }
  }

  listenerCount() {
    let count = 0;
    for (const set of this.handlers.values()) {
      count += set.size;
    }
    return count;
  }
}

function crearDobleLeafletDeterminista() {
  const estado = {
    maps: [] as Array<
      FakeEmitter & {
        center: [number, number];
        zoom: number;
        options: Record<string, unknown>;
        removed: boolean;
        panCalls: Array<[number, number]>;
      }
    >,
    tileLayers: [] as Array<
      FakeEmitter & {
        url: string;
        options: Record<string, unknown>;
        added: boolean;
        removed: boolean;
      }
    >,
    gridLayers: [] as Array<
      FakeEmitter & {
        options: Record<string, unknown>;
        added: boolean;
        removed: boolean;
        createTile?: (coords: { x: number; y: number; z: number }) => HTMLElement;
      }
    >,
    markers: [] as Array<
      FakeEmitter & {
        latlng: { lat: number; lng: number };
        options: Record<string, unknown>;
        draggableEnabled: boolean;
        added: boolean;
        removed: boolean;
      }
    >,
  };

  class FakeGridLayer extends FakeEmitter {
    public options: Record<string, unknown>;
    public added = false;
    public removed = false;
    declare public createTile?: (coords: { x: number; y: number; z: number }) => HTMLElement;

    static extend(props: { createTile: (coords: { x: number; y: number; z: number }) => HTMLElement }) {
      return class ExtendedFakeGridLayer extends FakeGridLayer {
        constructor(options: Record<string, unknown> = {}) {
          super(options);
          this.createTile = props.createTile;
        }
      };
    }

    constructor(options: Record<string, unknown> = {}) {
      super();
      this.options = options;
      estado.gridLayers.push(this);
    }

    addTo() {
      this.added = true;
      return this;
    }

    remove() {
      this.removed = true;
      return this;
    }
  }

  const L = {
    GridLayer: FakeGridLayer,
    tileLayer(url: string, options: Record<string, unknown> = {}) {
      const layer = Object.assign(new FakeEmitter(), {
        url,
        options,
        added: false,
        removed: false,
        addTo() {
          layer.added = true;
          return layer;
        },
        remove() {
          layer.removed = true;
          return layer;
        },
      });
      estado.tileLayers.push(layer);
      return layer;
    },
    divIcon(options: Record<string, unknown>) {
      return { options };
    },
    marker(latlng: [number, number], options: Record<string, unknown> = {}) {
      const m = Object.assign(new FakeEmitter(), {
        latlng: { lat: latlng[0], lng: latlng[1] },
        options,
        draggableEnabled: Boolean(options.draggable),
        added: false,
        removed: false,
        dragging: {
          enable() {
            m.draggableEnabled = true;
          },
          disable() {
            m.draggableEnabled = false;
          },
        },
        getLatLng() {
          return { ...m.latlng };
        },
        setLatLng(next: [number, number]) {
          m.latlng = { lat: next[0], lng: next[1] };
          return m;
        },
        setIcon(icon: unknown) {
          m.options.icon = icon;
          return m;
        },
        addTo() {
          m.added = true;
          return m;
        },
        remove() {
          m.removed = true;
          return m;
        },
      });
      estado.markers.push(m);
      return m;
    },
    map(_container: HTMLElement, options: Record<string, unknown> = {}) {
      const centerRaw = (options.center as [number, number]) ?? [0, 0];
      const mapObj = Object.assign(new FakeEmitter(), {
        center: centerRaw,
        zoom: Number(options.zoom ?? 16),
        options,
        removed: false,
        panCalls: [] as Array<[number, number]>,
        getZoom() {
          return mapObj.zoom;
        },
        setZoom(z: number) {
          mapObj.zoom = z;
          mapObj.emit("zoomend");
          return mapObj;
        },
        panTo(latlng: [number, number]) {
          mapObj.center = latlng;
          mapObj.panCalls.push(latlng);
          return mapObj;
        },
        remove() {
          mapObj.removed = true;
          return mapObj;
        },
      });
      estado.maps.push(mapObj);
      return mapObj;
    },
  } as unknown as LeafletModulo;

  return { L, estado };
}

function crearDocumentoSintetico(): Document {
  const crearNodo = (tag: string) => {
    const atributos = new Map<string, string>();
    const hijos: unknown[] = [];
    return {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      children: hijos,
      setAttribute(k: string, v: string) {
        atributos.set(k, v);
      },
      getAttribute(k: string) {
        return atributos.get(k) ?? null;
      },
      appendChild(child: unknown) {
        hijos.push(child);
        return child;
      },
    };
  };
  return {
    createElement: (tag: string) => crearNodo(tag),
  } as unknown as Document;
}

function listarArchivosTs(dir: string): string[] {
  const salida: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      salida.push(...listarArchivosTs(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      salida.push(full);
    }
  }
  return salida;
}

test("GEO01 Modos de mapa: real, simulado aislado de producción, deshabilitado y captura independiente", () => {
  // 1) Modo deshabilitado por defecto o sin configuración válida
  const deshab = leerConfiguracionMapas({});
  assert.deepEqual(deshab, {
    modo: "deshabilitado",
    habilitado: false,
    capturaHabilitada: false,
    apiKey: "",
  });
  assert.equal(construirOpcionesCapaGeoapify(deshab), null);

  // 2) Simulado solo activo cuando MODE === 'test' y PROD !== true
  const simTest = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "simulado",
    VITE_MAPAS_CAPTURA_HABILITADA: "true",
    MODE: "test",
    PROD: false,
  });
  assert.equal(simTest.modo, "simulado");
  assert.equal(simTest.habilitado, true);
  assert.equal(simTest.capturaHabilitada, true);
  assert.equal(simTest.apiKey, "");
  assert.equal(construirOpcionesCapaGeoapify(simTest), null);

  const simEnProd = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "simulado",
    VITE_MAPAS_CAPTURA_HABILITADA: "true",
    MODE: "test",
    PROD: true,
  });
  assert.equal(simEnProd.modo, "deshabilitado");
  assert.equal(simEnProd.habilitado, false);
  assert.equal(simEnProd.capturaHabilitada, false);

  const simEnDev = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "simulado",
    VITE_MAPAS_CAPTURA_HABILITADA: "true",
    MODE: "development",
    PROD: false,
  });
  assert.equal(simEnDev.modo, "deshabilitado");

  // 3) Modo real con plantilla estricta osm-bright 256 px, sin retina ni subdominios
  const claveSintetica = "geoapify_key_sintetica_prueba_012345";
  const realSinCaptura = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "real",
    VITE_GEOAPIFY_API_KEY: claveSintetica,
    VITE_MAPAS_CAPTURA_HABILITADA: "false",
  });
  assert.equal(realSinCaptura.modo, "real");
  assert.equal(realSinCaptura.habilitado, true);
  assert.equal(realSinCaptura.capturaHabilitada, false);

  const opcionesTile = construirOpcionesCapaGeoapify(realSinCaptura);
  assert.ok(opcionesTile);
  assert.equal(
    opcionesTile.urlTemplate,
    "https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey={apiKey}",
  );
  assert.equal(opcionesTile.urlTemplate, GEOAPIFY_OSM_BRIGHT_TILE_URL_TEMPLATE);
  assert.ok(!opcionesTile.urlTemplate.includes("@2x"), "Prohibido usar teselas retina @2x");
  assert.equal(opcionesTile.tileSize, 256);
  assert.equal(opcionesTile.detectRetina, false);
  assert.deepEqual(opcionesTile.subdomains, []);
  assert.equal(opcionesTile.crossOrigin, "anonymous");
  assert.equal(opcionesTile.referrerPolicy, "strict-origin-when-cross-origin");
  assert.equal(opcionesTile.updateWhenIdle, true);
  assert.equal(opcionesTile.updateWhenZooming, false);
  assert.equal(opcionesTile.keepBuffer, 1);
});

test("GEO01 GridLayer simulado sin tráfico externo, cabeceras de teselas reales, fallo acotado de teselas y protección de apiKey", async () => {
  const originalFetch = globalThis.fetch;
  let llamadasRed = 0;
  globalThis.fetch = (async () => {
    llamadasRed += 1;
    throw new Error("Tráfico de red prohibido en pruebas cartográficas aisladas");
  }) as typeof fetch;

  try {
    const { L, estado } = crearDobleLeafletDeterminista();
    const doc = crearDocumentoSintetico();

    // 1) Modo simulado usa GridLayer local de 256 px sin crear <img> ni realizar peticiones externas
    const grid = crearGridLayerSimuladoLocal(L, doc);
    assert.equal(estado.gridLayers.length, 1);
    assert.equal(estado.tileLayers.length, 0);
    assert.equal(estado.gridLayers[0]!.options.tileSize, 256);

    const gridConCreateTile = grid as unknown as {
      createTile: (coords: { x: number; y: number; z: number }) => HTMLElement;
    };
    const celda = gridConCreateTile.createTile({ x: 9625, y: 17324, z: 15 }) as unknown as {
      tagName: string;
      className: string;
      getAttribute: (k: string) => string | null;
      children: Array<{ tagName: string; textContent: string }>;
    };
    assert.equal(celda.tagName, "DIV");
    assert.equal(celda.className, "ux03-leaflet-synthetic-tile");
    assert.equal(celda.getAttribute("data-synthetic-tile"), "15/9625/17324");
    assert.ok(celda.children.every((c) => c.tagName !== "IMG"));
    assert.equal(llamadasRed, 0);

    // 2) Modo real aplica crossOrigin y referrerPolicy en cada tesela y acota tileerror sin filtrar apiKey
    const secretSintetico = "prueba".repeat(5);
    const cfgReal = leerConfiguracionMapas({
      VITE_MAPAS_MODO: "real",
      VITE_GEOAPIFY_API_KEY: secretSintetico,
      VITE_MAPAS_CAPTURA_HABILITADA: "true",
    });

    const erroresReportados: string[] = [];
    const { limpiar } = crearCapaCartograficaLeaflet(L, cfgReal, {
      documentOverride: doc,
      onTileError: (msg) => erroresReportados.push(msg),
    });

    assert.equal(estado.tileLayers.length, 1);
    const realLayer = estado.tileLayers[0]!;
    assert.equal(realLayer.options.crossOrigin, "anonymous");
    assert.equal(realLayer.options.referrerPolicy, "strict-origin-when-cross-origin");
    assert.equal(realLayer.options.detectRetina, false);
    assert.deepEqual(realLayer.options.subdomains, []);

    const fakeImg = { crossOrigin: "", referrerPolicy: "" };
    realLayer.emit("tileloadstart", { tile: fakeImg });
    assert.equal(fakeImg.crossOrigin, "anonymous");
    assert.equal(fakeImg.referrerPolicy, "strict-origin-when-cross-origin");

    // Ráfaga de fallos de teselas: notifica una sola vez (sin bucle infinito) y jamás expone la clave
    realLayer.emit("tileerror", {
      error: new Error(
        `Failed loading https://maps.geoapify.com/v1/tile/osm-bright/16/19250/34648.png?apiKey=${secretSintetico}`,
      ),
    });
    realLayer.emit("tileerror", {
      error: new Error(`Retry failed with key ${secretSintetico}`),
    });

    assert.equal(erroresReportados.length, 1, "No debe disparar reintentos ni alertas ilimitadas");
    assert.ok(!erroresReportados[0]!.includes(secretSintetico), "Jamás expone apiKey en errores");
    assert.ok(!erroresReportados[0]!.includes("maps.geoapify.com"), "Jamás expone URL firmada");

    const textoSanitizado = sanitizarMensajeCartografico(
      `GET https://maps.geoapify.com/v1/tile/osm-bright/16/1/2.png?apiKey=${secretSintetico} -> 401 (${secretSintetico})`,
      secretSintetico,
    );
    assert.ok(!textoSanitizado.includes(secretSintetico));
    assert.ok(!textoSanitizado.includes("maps.geoapify.com"));

    limpiar();
    assert.equal(realLayer.listenerCount(), 0);
    assert.equal(llamadasRed, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("GEO01 Interacción Leaflet: centro Huamanga nunca persistido, clic/toque, dragend, bloqueo sin captura y limpieza al desmontar", () => {
  const { L, estado } = crearDobleLeafletDeterminista();
  const doc = crearDocumentoSintetico();
  const fakeContainer = doc.createElement("div");

  const cfgSimCaptura = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "simulado",
    VITE_MAPAS_CAPTURA_HABILITADA: "true",
    MODE: "test",
    PROD: false,
  });

  const candidatos: Array<{ latitud: number; longitud: number }> = [];
  let ultimoZoom = 16;

  // 1) Montaje sin coordenadas previas: centra en Huamanga sin crear marcador ni emitir candidato por defecto
  const ctrl = montarMapaLeaflet({
    L,
    container: fakeContainer,
    config: cfgSimCaptura,
    coordenadasIniciales: null,
    confirmadoInicial: false,
    permitirCaptura: true,
    documentOverride: doc,
    onSelectCandidate: (c) => candidatos.push(c),
    onZoomChange: (z) => {
      ultimoZoom = z;
    },
  });

  assert.equal(estado.maps.length, 1);
  assert.deepEqual(estado.maps[0]!.center, [
    HUAMANGA_DEFAULT_CENTER.latitud,
    HUAMANGA_DEFAULT_CENTER.longitud,
  ]);
  assert.equal(estado.markers.length, 0, "No crea marcador falso en el centro inicial");
  assert.equal(candidatos.length, 0, "Jamás persiste el centro inicial de Huamanga al abrir el mapa");

  // 2) Clic o toque táctil sobre el mapa captura candidato redondeado a 6 decimales
  estado.maps[0]!.emit("click", {
    latlng: { lat: -13.16234567, lng: -74.22498765 },
  });
  assert.equal(candidatos.length, 1);
  assert.deepEqual(candidatos[0], { latitud: -13.162346, longitud: -74.224988 });

  // El componente sincroniza el marcador candidato (arrastrable) sin recrear el mapa
  ctrl.sincronizarMarcador(candidatos[0]!, false, true);
  assert.equal(estado.maps.length, 1, "No recrea la instancia del mapa al mover el marcador");
  assert.equal(estado.markers.length, 1);
  assert.equal(estado.markers[0]!.draggableEnabled, true);

  // 3) Arrastre del marcador (dragend) produce nuevo candidato automático
  estado.markers[0]!.setLatLng([-13.1598764, -74.2212344]);
  estado.markers[0]!.emit("dragend");
  assert.equal(candidatos.length, 2);
  assert.deepEqual(candidatos[1], { latitud: -13.159876, longitud: -74.221234 });

  // 4) Zoom controlado entre límites 11..19
  ctrl.ajustarZoom(2);
  assert.equal(ultimoZoom, 18);

  // 5) Desmontaje limpia listeners, marcador, capa y contenedor sin fugas ni efectos tardíos
  ctrl.destruir();
  assert.equal(estado.markers[0]!.removed, true);
  assert.equal(estado.markers[0]!.listenerCount(), 0);
  assert.equal(estado.gridLayers[0]!.removed, true);
  assert.equal(estado.gridLayers[0]!.listenerCount(), 0);
  assert.equal(estado.maps[0]!.removed, true);
  assert.equal(estado.maps[0]!.listenerCount(), 0);

  // Eventos tardíos tras desmontar son ignorados
  estado.maps[0]!.emit("click", { latlng: { lat: -13.15, lng: -74.21 } });
  assert.equal(candidatos.length, 2);

  // 6) Cuando permitirCaptura es false (ficha pública o captura deshabilitada), clic y dragend no alteran coordenadas
  const candidatosSoloLectura: unknown[] = [];
  const ctrlPublico = montarMapaLeaflet({
    L,
    container: fakeContainer,
    config: cfgSimCaptura,
    coordenadasIniciales: { latitud: -13.161, longitud: -74.226 },
    confirmadoInicial: true,
    permitirCaptura: false,
    documentOverride: doc,
    onSelectCandidate: (c) => candidatosSoloLectura.push(c),
  });
  const mapPublico = estado.maps[1]!;
  const markerPublico = estado.markers[1]!;
  assert.equal(markerPublico.draggableEnabled, false);
  mapPublico.emit("click", { latlng: { lat: -13.17, lng: -74.23 } });
  markerPublico.emit("dragend");
  assert.equal(candidatosSoloLectura.length, 0);
  ctrlPublico.destruir();
});

test("GEO01 Atribución legal Geoapify/OpenMapTiles/OpenStreetMap, Cómo llegar preservado y retiro total de Google Maps JS SDK", () => {
  // 1) Atribución legal obligatoria visible y enlazada con rel="noopener noreferrer"
  assert.equal(GEOAPIFY_ATTRIBUTION_LINKS.length, 3);
  assert.deepEqual(
    GEOAPIFY_ATTRIBUTION_LINKS.map((l) => ({ etiqueta: l.etiqueta, href: l.href })),
    [
      { etiqueta: "Geoapify", href: "https://www.geoapify.com/" },
      { etiqueta: "OpenMapTiles", href: "https://openmaptiles.org/" },
      { etiqueta: "OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" },
    ],
  );
  assert.match(GEOAPIFY_ATTRIBUTION_HTML, /Powered by <a href="https:\/\/www\.geoapify\.com\/"/);
  assert.match(GEOAPIFY_ATTRIBUTION_HTML, /© <a href="https:\/\/openmaptiles\.org\/"/);
  assert.match(
    GEOAPIFY_ATTRIBUTION_HTML,
    /© <a href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>OpenStreetMap contributors<\/a>/,
  );

  // 2) SSR seguro sin acceso prematuro a window y preservación de Cómo llegar (Google Maps URLs)
  const cfgReal = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "real",
    VITE_GEOAPIFY_API_KEY: "prueba".repeat(5),
    VITE_MAPAS_CAPTURA_HABILITADA: "true",
  });

  const htmlPicker = renderToStaticMarkup(
    createElement(LocationMapPicker, {
      coordenadas: { latitud: -13.16058, longitud: -74.22568 },
      ubicacionConfirmada: false,
      configOverride: cfgReal,
      onChange: () => {},
    }),
  );
  assert.match(htmlPicker, /Ver mapa/);
  assert.match(htmlPicker, /Usar mi ubicación/);
  assert.match(htmlPicker, /Confirmar ubicación/);
  assert.ok(cfgReal.apiKey.length > 0);
  assert.ok(!htmlPicker.includes(cfgReal.apiKey));

  const htmlPublic = renderToStaticMarkup(
    createElement(PublicLocationSection, {
      nombreEstablecimiento: "Complejo Deportivo Huamanga",
      ubicacion: {
        distrito: "ayacucho",
        direccionCivil: "Av. Mariscal Cáceres 820",
        referencia: "A media cuadra del arco",
        coordenadas: { latitud: -13.16058, longitud: -74.22568 },
      },
      configOverride: cfgReal,
    }),
  );
  const expectedDirsUrl = construirUrlComoLlegar({ latitud: -13.16058, longitud: -74.22568 })!;
  const expectedHtmlHref = expectedDirsUrl.replace(/&/g, "&amp;");
  assert.ok(htmlPublic.includes(`href="${expectedHtmlHref}"`));
  assert.match(htmlPublic, /Ver mapa/);
  assert.match(htmlPublic, /Cómo llegar/);
  assert.ok(!htmlPublic.includes(cfgReal.apiKey));

  // 3) Auditoría estática de retiro completo de Google Maps JS SDK, Map ID y dobles obsoletos en frontend/src
  const archivosSrc = listarArchivosTs(srcDir);
  assert.ok(archivosSrc.length > 20);
  for (const archivo of archivosSrc) {
    const src = readFileSync(archivo, "utf8");
    assert.ok(!src.includes("@googlemaps/js-api-loader"), `${archivo} no debe importar @googlemaps/js-api-loader`);
    assert.ok(!src.includes("google.maps."), `${archivo} no debe usar google.maps SDK`);
    assert.ok(!src.includes("VITE_GOOGLE_MAPS"), `${archivo} no debe leer flags obsoletos VITE_GOOGLE_MAPS`);
    assert.ok(!src.includes("__UX03_ISOLATED_MAP_DOUBLE__"), `${archivo} no debe usar doble obsoleto`);
  }
});

test("UX-F02 ampliar, girar y cerrar reajusta una instancia sin cambiar el punto ni el zoom", () => {
  const { L, estado } = crearDobleLeafletDeterminista();
  const doc = crearDocumentoSintetico();
  const container = doc.createElement("div");
  Object.assign(container, { clientWidth: 360, clientHeight: 300 });
  let notificar = () => {};
  let ajustes = 0, escrituras = 0, desconectado = false;
  const anterior = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  class Observador {
    constructor(callback: () => void) { notificar = callback; }
    observe(elemento: HTMLElement) { assert.equal(elemento, container); }
    disconnect() { desconectado = true; }
  }
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, value: Observador });
  try {
    const ctrl = montarMapaLeaflet({
      L, container, documentOverride: doc,
      config: leerConfiguracionMapas({ VITE_MAPAS_MODO: "simulado", MODE: "test", PROD: false }),
      coordenadasIniciales: { latitud: -13.16, longitud: -74.22 },
      confirmadoInicial: true, permitirCaptura: true,
      onSelectCandidate: () => { escrituras++; },
    });
    const mapa = estado.maps[0]!;
    Object.assign(mapa, { invalidateSize(options: unknown) {
      assert.deepEqual(options, { animate: false, pan: true, debounceMoveend: true });
      ajustes++;
    } });
    ctrl.ajustarZoom(1);
    const zoom = ctrl.obtenerZoom();
    const centro = [...mapa.center];
    for (const ancho of [1120, 800, 360]) {
      Object.assign(container, { clientWidth: ancho });
      notificar();
    }
    assert.equal(estado.maps.length, 1);
    assert.equal(estado.markers.length, 1);
    assert.equal(ctrl.obtenerZoom(), zoom);
    assert.deepEqual(mapa.center, centro);
    assert.equal(escrituras, 0);
    ctrl.destruir();
    notificar();
    assert.equal(ajustes, 3);
    assert.equal(desconectado, true);
  } finally {
    if (anterior) Object.defineProperty(globalThis, "ResizeObserver", anterior);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
});
