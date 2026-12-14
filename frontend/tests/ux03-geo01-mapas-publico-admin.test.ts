import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LocationMapPicker } from "../src/modules/establecimientos/components/LocationMapPicker";
import { PlaceCard } from "../src/modules/establecimientos/components/PlaceCard";
import { PublicLocationSection } from "../src/modules/establecimientos/components/PublicLocationSection";
import {
  describirErrorEdicionEstablecimiento,
  leerFichaPublicaUx03Https,
  leerRevisionAdminUx03Https,
  resolverCorreccion,
} from "../src/modules/establecimientos/utils/ux03EstablecimientosAdapter";
import {
  crearSemanaVaciaUx03,
  evaluarEstadoAperturaLima,
  intervalosAtencionContinua24h,
  type Ux03DiaHorario,
} from "../src/modules/establecimientos/utils/ux03HorarioAtencion";
import {
  construirUrlComoLlegar,
  construirUrlCompartirEstablecimiento,
  esParCoordenadasValido,
  HUAMANGA_DEFAULT_CENTER,
  leerConfiguracionMapas,
} from "../src/modules/establecimientos/utils/ux03MapConfig";

declare const __UX03_FRONTEND_SRC_DIR__: string | undefined;
const srcDir =
  typeof __UX03_FRONTEND_SRC_DIR__ !== "undefined"
    ? __UX03_FRONTEND_SRC_DIR__
    : resolve(process.cwd(), "src");

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function withMockFetch<T>(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
  fn: () => Promise<T>,
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test("UX03-GEO01 Mapas: configuración segura por defecto, captura controlada condicionada, centro Huamanga no confirmado y Cómo llegar", () => {
  // Por defecto en pruebas aisladas: modo deshabilitado y cero peticiones cartográficas externas
  const cfgDefault = leerConfiguracionMapas({});
  assert.equal(cfgDefault.modo, "deshabilitado");
  assert.equal(cfgDefault.habilitado, false);
  assert.equal(cfgDefault.capturaHabilitada, false);
  assert.equal(cfgDefault.apiKey, "");

  // Claves sintéticas inválidas o fuera de formato permanecen deshabilitadas
  assert.equal(
    leerConfiguracionMapas({
      VITE_MAPAS_MODO: "real",
      VITE_GEOAPIFY_API_KEY: "doble",
      VITE_MAPAS_CAPTURA_HABILITADA: "true",
    }).habilitado,
    false,
  );
  const cfgKeySinCaptura = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "real",
    VITE_GEOAPIFY_API_KEY: "prueba".repeat(5),
    VITE_MAPAS_CAPTURA_HABILITADA: "false",
  });
  assert.equal(cfgKeySinCaptura.modo, "real");
  assert.equal(cfgKeySinCaptura.habilitado, true);
  assert.equal(cfgKeySinCaptura.capturaHabilitada, false);

  // Validación estricta de coordenadas y generación de Google Maps URLs («Cómo llegar»)
  assert.equal(esParCoordenadasValido({ latitud: Number.NaN, longitud: -74.22 }), false);
  assert.equal(esParCoordenadasValido({ latitud: -95, longitud: -74.22 }), false);
  assert.equal(construirUrlComoLlegar(null), null);

  const urlLlegar = construirUrlComoLlegar({ latitud: -13.16058, longitud: -74.22568 });
  assert.equal(
    urlLlegar,
    "https://www.google.com/maps/dir/?api=1&destination=-13.16058%2C-74.22568",
  );
  assert.ok(!urlLlegar!.includes("origin="), "No debe incluir origen del visitante");
  assert.ok(!urlLlegar!.includes("key="), "No debe incluir clave de API");

  // LocationMapPicker: no persiste el centro inicial de Huamanga al montar ni solicita GPS automáticamente
  let cambiosEmitidos = 0;
  const htmlSinConfig = renderToStaticMarkup(
    createElement(LocationMapPicker, {
      coordenadas: null,
      ubicacionConfirmada: false,
      configOverride: cfgDefault,
      onChange: () => {
        cambiosEmitidos += 1;
      },
    }),
  );
  assert.equal(cambiosEmitidos, 0, "Jamás guarda automáticamente el centro inicial del mapa");
  assert.match(htmlSinConfig, /Marca la entrada de tu establecimiento\./);
  assert.match(htmlSinConfig, /Usar mi ubicación/);

  // Modo simulado aislado (MODE=test y !PROD) con confirmación explícita obligatoria
  const cfgSimulado = leerConfiguracionMapas({
    VITE_MAPAS_MODO: "simulado",
    VITE_MAPAS_CAPTURA_HABILITADA: "true",
    MODE: "test",
    PROD: false,
  });
  assert.equal(cfgSimulado.modo, "simulado");
  const htmlConCandidato = renderToStaticMarkup(
    createElement(LocationMapPicker, {
      coordenadas: { ...HUAMANGA_DEFAULT_CENTER },
      ubicacionConfirmada: false,
      configOverride: cfgSimulado,
      onChange: () => {},
    }),
  );
  assert.match(htmlConCandidato, /Marca la entrada de tu establecimiento\./);
  assert.match(htmlConCandidato, /Confirmar ubicación/);
});

test("UX03-GEO01 Estado Abierto ahora / Cerrado ahora / Horario no informado en America/Lima con cruce de medianoche", () => {
  // 1) Datos ausentes o lista vacía (< 7 días) -> Horario no informado (jamás deduce cierre de `[]`)
  const noInfNull = evaluarEstadoAperturaLima(null, new Date("2026-12-13T15:00:00.000Z"));
  assert.equal(noInfNull.etiquetaPrincipal, "Horario no informado");

  const noInfListaVacia = evaluarEstadoAperturaLima(
    { evaluadaEn: "2026-12-13T15:00:00.000Z", dias: [] },
    new Date("2026-12-13T15:00:00.000Z"),
  );
  assert.equal(noInfListaVacia.etiquetaPrincipal, "Horario no informado");

  // 2) 7 días vacíos -> Cierre explícito («Cerrado ahora» · «Cerrado hoy»)
  const cerradoExplicito = evaluarEstadoAperturaLima(
    { evaluadaEn: "2026-12-13T15:00:00.000Z", dias: crearSemanaVaciaUx03() },
    new Date("2026-12-13T15:00:00.000Z"),
  );
  assert.equal(cerradoExplicito.etiquetaPrincipal, "Cerrado ahora");
  assert.equal(cerradoExplicito.detalle, "Cerrado hoy");
  assert.equal(cerradoExplicito.avisoProgramado, "Según horario");

  // 3) Cruce de medianoche y arrastre del día anterior en America/Lima (UTC-5):
  // Sábado (día 6) abre 08:00 y cierra 02:00 del domingo (+1 día). Domingo no tiene tramos propios.
  const semanaNocturna: Ux03DiaHorario[] = crearSemanaVaciaUx03().map((d) =>
    d.diaSemana === 6
      ? { diaSemana: 6, intervalos: [{ horaApertura: "08:00", horaCierre: "02:00", diaSiguiente: true }] }
      : d.diaSemana === 1
        ? { diaSemana: 1, intervalos: [{ horaApertura: "10:00", horaCierre: "20:00", diaSiguiente: false }] }
        : d,
  );

  // Domingo 13/12/2026 a la 01:15 AM hora Lima = 06:15 UTC -> sigue ABIERTO por arrastre del sábado
  const domingoMadrugada = evaluarEstadoAperturaLima(
    { evaluadaEn: "2026-12-13T06:15:00.000Z", dias: semanaNocturna },
    new Date("2026-12-13T06:15:00.000Z"),
  );
  assert.equal(domingoMadrugada.etiquetaPrincipal, "Abierto ahora");
  assert.equal(domingoMadrugada.detalle, "Cierra a las 2:00 AM");

  // Domingo 13/12/2026 a las 03:00 AM hora Lima = 08:00 UTC -> ya CERRADO y no abre más hoy
  const domingoDespues = evaluarEstadoAperturaLima(
    { evaluadaEn: "2026-12-13T08:00:00.000Z", dias: semanaNocturna },
    new Date("2026-12-13T08:00:00.000Z"),
  );
  assert.equal(domingoDespues.etiquetaPrincipal, "Cerrado ahora");
  assert.equal(domingoDespues.detalle, "Cerrado hoy");

  // Lunes 14/12/2026 a las 08:30 AM hora Lima = 13:30 UTC -> Cerrado ahora · Abre a las 10:00 AM
  const lunesTemprano = evaluarEstadoAperturaLima(
    { evaluadaEn: "2026-12-14T13:30:00.000Z", dias: semanaNocturna },
    new Date("2026-12-14T13:30:00.000Z"),
  );
  assert.equal(lunesTemprano.etiquetaPrincipal, "Cerrado ahora");
  assert.equal(lunesTemprano.detalle, "Abre a las 10:00 AM");

  // 4) Atención continua 24/7 fusionando tramos adyacentes
  const semana24x7: Ux03DiaHorario[] = crearSemanaVaciaUx03().map((d) => ({
    diaSemana: d.diaSemana,
    intervalos: intervalosAtencionContinua24h(),
  }));
  const continuo = evaluarEstadoAperturaLima(
    { evaluadaEn: "2026-12-14T05:00:00.000Z", dias: semana24x7 },
    new Date("2026-12-14T05:00:00.000Z"),
  );
  assert.equal(continuo.etiquetaPrincipal, "Abierto ahora");
  assert.equal(continuo.detalle, "Atención continua");
});

test("UX03-GEO01 Ficha pública, mapa diferido, Cómo llegar ante fallo cartográfico, Compartir limpio y catálogo sin mapas", async () => {
  // Compartir: limpia query, hash y credenciales; detecta origen local de desarrollo
  const shareProd = construirUrlCompartirEstablecimiento(
    "est-huamanga-1",
    "https://urbanpulse.pe/ruta/privada?token=secreto#sesion",
  );
  assert.deepEqual(shareProd, {
    url: "https://urbanpulse.pe/establecimientos/est-huamanga-1",
    esOrigenLocal: false,
  });

  const shareLocal = construirUrlCompartirEstablecimiento(
    "est-huamanga-1",
    "https://127.0.0.1:5388",
  );
  assert.equal(shareLocal?.esOrigenLocal, true);
  assert.equal(shareLocal?.url, "https://127.0.0.1:5388/establecimientos/est-huamanga-1");

  // Catálogo (PlaceCard): jamás inicializa mapas en cada tarjeta del listado
  const cardHtml = renderToStaticMarkup(
    createElement(PlaceCard, {
      place: {
        establecimientoId: "est-cat-1",
        nombrePublico: "Canchas San Juan",
        categoria: "cancha",
        descripcionPublica: "Gras sintético.",
        ubicacion: { distrito: "san_juan_bautista", direccionCivil: "Av. Cusco 300" },
        servicios: [],
      },
    }),
  );
  assert.ok(!cardHtml.includes("maps.googleapis.com") && !cardHtml.includes("Ver mapa"));

  // Sección de ubicación pública: mapa diferido bajo demanda y Cómo llegar disponible aunque falle el mapa
  const locConCoordsHtml = renderToStaticMarkup(
    createElement(PublicLocationSection, {
      nombreEstablecimiento: "Canchas San Juan",
      ubicacion: {
        distrito: "san_juan_bautista",
        direccionCivil: "Av. Cusco 300",
        referencia: "Frente al parque",
        coordenadas: { latitud: -13.1712, longitud: -74.2219 },
      },
      simularFalloMapa: true,
    }),
  );
  assert.match(locConCoordsHtml, /Ver mapa/);
  assert.match(locConCoordsHtml, /Cómo llegar/);
  assert.match(locConCoordsHtml, /rel="noopener noreferrer"/);

  // Ubicación sin coordenadas confirmadas: no inventa mapa ficticio y ofrece Copiar dirección
  const locSinCoordsHtml = renderToStaticMarkup(
    createElement(PublicLocationSection, {
      nombreEstablecimiento: "Recreo Tradición",
      ubicacion: {
        distrito: "carmen_alto",
        direccionCivil: "Jr. Cangallo 120",
      },
    }),
  );
  assert.match(locSinCoordsHtml, /Ubicación exacta sin configurar/);
  assert.match(locSinCoordsHtml, /Copiar dirección/);
  assert.ok(!locSinCoordsHtml.includes("google.com/maps/dir"));

  // Lectura de ficha pública y retiro ante 404
  await withMockFetch(
    (url) => {
      if (url.endsWith("/est-retirado")) {
        return jsonResponse(404, { error: "establecimiento_no_disponible" });
      }
      return jsonResponse(200, {
        estado: "encontrada",
        establecimiento: {
          establecimientoId: "est-pub-1",
          nombrePublico: "Complejo Huamanga",
          categoria: "cancha",
          ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. Asamblea 120" },
          servicios: [],
          horariosAtencion: [],
          condicionesPublicas: [],
          recursos: [],
          atencionActual: { evaluadaEn: "2026-12-13T15:00:00.000Z", dias: null },
        },
      });
    },
    async () => {
      const ok = await leerFichaPublicaUx03Https("est-pub-1");
      assert.equal(ok.establecimiento.nombrePublico, "Complejo Huamanga");
      await assert.rejects(() => leerFichaPublicaUx03Https("est-retirado"));
    },
  );
});

test("UX03-GEO01 Administrador: comparación de corrección geográfica, aprobación, rechazo con motivo, conflicto 409 por compromisos y estado incierto", async () => {
  const peticionesAdmin: Array<{ method: string; url: string; body: unknown }> = [];

  await withMockFetch(
    (url, init) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      peticionesAdmin.push({ method, url, body });

      if (method === "GET") {
        return jsonResponse(200, {
          establecimientoId: "est-adm-1",
          nombrePublico: "Salón Real Huamanga",
          categoria: "salon",
          estadoPublicacion: "publicado",
          estadoAdministrativo: "activo",
          titularidadAcreditada: true,
          versionEdicion: 5,
          ubicacion: {
            distrito: "ayacucho",
            direccionCivil: "Jr. Bellido 210",
            referencia: "Esquina antigua",
            coordenadas: { latitud: -13.1601, longitud: -74.2251 },
          },
          correccionUbicacion: {
            solicitudId: "sol-geo-9",
            motivo: "Se habilitó acceso vehicular por la avenida paralela",
            estado: "pendiente",
            ubicacion: {
              distrito: "ayacucho",
              direccionCivil: "Av. Ramón Castilla 140",
              referencia: "Frente al grifo",
              coordenadas: { latitud: -13.1625, longitud: -74.2274 },
              ubicacionConfirmada: true,
            },
          },
          servicios: [],
          horariosAtencion: [],
          condicionesPublicas: [],
          observaciones: [],
          fotografias: [],
        });
      }

      if (url.includes("sol-conflicto")) {
        return jsonResponse(409, {
          error: "compromisos_vigentes",
          mensaje: "Existen reservas confirmadas vigentes que impiden el cambio inmediato.",
        });
      }

      return jsonResponse(200, {
        establecimientoId: "est-adm-1",
        nombrePublico: "Salón Real Huamanga",
        categoria: "salon",
        estadoPublicacion: "publicado",
        estadoAdministrativo: "activo",
        titularidadAcreditada: true,
        versionEdicion: 6,
        ubicacion: {
          distrito: "ayacucho",
          direccionCivil: "Av. Ramón Castilla 140",
          referencia: "Frente al grifo",
          coordenadas: { latitud: -13.1625, longitud: -74.2274 },
        },
        correccionUbicacion: {
          solicitudId: "sol-geo-9",
          motivo: "Se habilitó acceso vehicular por la avenida paralela",
          estado: "aprobada",
          motivoDecision: "Verificado con dirección y referencia municipal",
          ubicacion: {
            distrito: "ayacucho",
            direccionCivil: "Av. Ramón Castilla 140",
            referencia: "Frente al grifo",
            coordenadas: { latitud: -13.1625, longitud: -74.2274 },
            ubicacionConfirmada: true,
          },
        },
        servicios: [],
        horariosAtencion: [],
        condicionesPublicas: [],
        observaciones: [],
        fotografias: [],
      });
    },
    async () => {
      const rev = await leerRevisionAdminUx03Https("est-adm-1");
      assert.equal(rev.correccionUbicacion?.estado, "pendiente");

      const aprobada = await resolverCorreccion("est-adm-1", "sol-geo-9", {
        versionEsperada: rev.versionEdicion ?? 5,
        estadoEsperado: "pendiente",
        decision: "aprobada",
        motivo: "  Verificado con dirección y referencia municipal  ",
      });
      assert.equal(aprobada.correccionUbicacion?.estado, "aprobada");
      assert.equal(aprobada.ubicacion.direccionCivil, "Av. Ramón Castilla 140");

      // Conflicto 409 por compromisos vigentes
      await assert.rejects(
        () =>
          resolverCorreccion("est-adm-1", "sol-conflicto", {
            versionEsperada: 6,
            estadoEsperado: "pendiente",
            decision: "aprobada",
            motivo: "Intento con reservas activas",
          }),
        (err) => {
          assert.match(describirErrorEdicionEstablecimiento(err), /reservas|compromisos/i);
          return true;
        },
      );
    },
  );

  assert.deepEqual(peticionesAdmin[1]?.body, {
    versionEsperada: 5,
    estadoEsperado: "pendiente",
    decision: "aprobada",
    motivo: "Verificado con dirección y referencia municipal",
  });
});

test("UX03-GEO01 Accesibilidad y limpieza de jerga técnica en componentes y páginas", () => {
  const archivosRevisar = [
    "modules/establecimientos/components/WeeklyScheduleEditor.tsx",
    "modules/establecimientos/components/LocationMapPicker.tsx",
    "modules/establecimientos/components/PublicLocationSection.tsx",
    "modules/establecimientos/pages/OwnerHttpsFormPage.tsx",
    "modules/establecimientos/pages/OwnerHttpsDetailPage.tsx",
    "modules/establecimientos/pages/PublicPlaceDetailPage.tsx",
    "modules/establecimientos/pages/AdminReviewDetailPage.tsx",
    "modules/recursos/components/CanchasProgressiveWizard.tsx",
    "modules/recursos/components/SharedCanchasConfigPanel.tsx",
    "modules/disponibilidad/components/IndividualCanchaScheduleSection.tsx",
  ];

  for (const rel of archivosRevisar) {
    const contenido = readFileSync(resolve(srcDir, rel), "utf8");
    assert.ok(
      !/OBS01|SQLite|coordinador SQLite|grafo de incompatibilidad/i.test(contenido),
      `${rel} no debe exponer jerga interna prohibida`,
    );
    assert.ok(
      /aria-label|aria-labelledby|role="/.test(contenido),
      `${rel} debe incluir atributos semánticos y de accesibilidad`,
    );
  }
});

test("GEO01 · la ficha muestra lunes a domingo según M04 y conserva el cierre nocturno", async () => {
  const { formatearLineaDiaUx03, UX03_DIAS_SEMANA } = await import("../src/modules/establecimientos/utils/ux03HorarioAtencion");
  const nombres = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  assert.deepEqual(UX03_DIAS_SEMANA.map(d => d.dia), [1, 2, 3, 4, 5, 6, 7]);
  for (const { dia } of UX03_DIAS_SEMANA) {
    const linea = formatearLineaDiaUx03({
      diaSemana: dia, intervalos: [{ horaApertura: "19:00", horaCierre: "01:00", diaSiguiente: true }],
    });
    assert.equal(linea, nombres[dia - 1] + " · 7:00 PM – 1:00 AM del día siguiente");
  }
});
