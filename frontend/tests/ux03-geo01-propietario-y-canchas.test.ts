import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  EstablishmentFormStepper,
  M02_FORM_STEPS,
  pasoActualTexto,
} from "../src/modules/establecimientos/components/M02Ui";
import { WeeklyScheduleEditor } from "../src/modules/establecimientos/components/WeeklyScheduleEditor";
import { buildOwnerEditDiff } from "../src/modules/establecimientos/pages/OwnerHttpsFormPage";
import {
  crearEstablecimientoUx03Https,
  derivarGuiaPreparacionEstablecimiento,
  describirErrorEdicionEstablecimiento,
  editarEstablecimientoPropioUx03Https,
  type Ux03Propia,
} from "../src/modules/establecimientos/utils/ux03EstablecimientosAdapter";
import {
  aplicarADiasLaborablesUx03,
  aplicarAFinDeSemanaUx03,
  crearSemanaPredeterminadaUx03,
  crearSemanaVaciaUx03,
  formatearLineaDiaUx03,
  intervalosAtencionContinua24h,
  validarSemanaUx03,
} from "../src/modules/establecimientos/utils/ux03HorarioAtencion";
import {
  aplicarEntradaNumeroWhatsApp,
  clasificarEstadoWhatsApp,
  descomponerNumeroWhatsApp,
  describirEstadoWhatsApp,
  normalizarYValidarWhatsApp,
} from "../src/modules/establecimientos/utils/ux03WhatsApp";
import {
  calcularInterseccionHorarioRecurso,
  clasificarModoLimiteCancha,
  ejecutarColaCompartidaCanchas,
  guardarLimite,
  leerLimite,
} from "../src/modules/disponibilidad/utils/ux03ScheduleAdapter";
import { CanchasProgressiveWizard } from "../src/modules/recursos/components/CanchasProgressiveWizard";
import { SharedCanchasConfigPanel } from "../src/modules/recursos/components/SharedCanchasConfigPanel";
import {
  ajustarTarjetasCanchasBorrador,
  aplicarConfiguracionCompartidaCanchas,
  clasificarEstadoActivacionCanchaUx03,
  construirOperacionAsistenteCanchas,
  vincularRecursosCreadosPorRef,
} from "../src/modules/recursos/utils/ux03CanchasWizardUtils";
import type { UX02EstadoCanchas } from "../src/modules/recursos/types/canchasUx02.https";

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

function sampleOwnPlace(overrides: Partial<Ux03Propia> = {}): Ux03Propia {
  return {
    establecimientoId: "est-ux03-1",
    nombrePublico: "Complejo Deportivo Los Andes",
    categoria: "cancha",
    estadoPublicacion: "borrador",
    estadoAdministrativo: "activo",
    descripcionPublica: "Canchas techadas de gras sintético en Huamanga.",
    ubicacion: {
      distrito: "ayacucho",
      direccionCivil: "Av. Mariscal Cáceres 420",
      referencia: "A media cuadra del arco",
      coordenadas: { latitud: -13.16042, longitud: -74.22531 },
    },
    ubicacionConfirmada: true,
    versionEdicion: 3,
    servicios: ["Iluminación LED"],
    horariosAtencion: [],
    condicionesPublicas: [],
    recursos: [],
    fotografias: [],
    observaciones: [],
    ...overrides,
  };
}

test("UX03-GEO01 Propietario: asistente de 6 pasos, edición en 5 secciones sin saturar menú lateral y diff aislado", async () => {
  assert.deepEqual([...M02_FORM_STEPS], [
    "Información general",
    "Ubicación",
    "Contacto",
    "Fotografías",
    "Vista previa",
    "Confirmación",
  ]);

  assert.equal(pasoActualTexto(1), "Paso 2 de 6 · Ubicación");
  const stepperHtml = renderToStaticMarkup(
    createElement(EstablishmentFormStepper, {
      currentStep: 1,
      onSelectStep: () => {},
    }),
  );
  assert.match(stepperHtml, /Paso 2 de 6 · Ubicación/);

  const formPageSrc = readFileSync(
    resolve(srcDir, "modules/establecimientos/pages/OwnerHttpsFormPage.tsx"),
    "utf8",
  );
  // Verifica las 5 secciones integradas en edición y uso de EstablishmentFormStepper
  assert.ok(formPageSrc.includes("EstablishmentFormStepper"));
  for (const seccion of [
    "Información general",
    "Ubicación",
    "Contacto",
    "Horarios",
    "Fotografías",
  ]) {
    assert.ok(formPageSrc.includes(seccion), `Falta sección ${seccion}`);
  }

  // Creación única del borrador con ubicacionConfirmada en raíz y edición aislada por contrato
  const peticiones: Array<{ method: string; url: string; body: Record<string, unknown> }> = [];
  await withMockFetch(
    (url, init) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      peticiones.push({ method: init?.method ?? "GET", url, body });
      if (init?.method === "POST") {
        return jsonResponse(201, sampleOwnPlace({ versionEdicion: 1 }));
      }
      return jsonResponse(200, sampleOwnPlace({ versionEdicion: 4 }));
    },
    async () => {
      const creado = await crearEstablecimientoUx03Https({
        nombrePublico: "Complejo Los Andes",
        categoria: "karaoke",
        ubicacion: {
          distrito: "ayacucho",
          direccionCivil: "Jr. 28 de Julio 210",
          coordenadas: { latitud: -13.161, longitud: -74.226 },
        },
        ubicacionConfirmada: true,
      });
      assert.equal(creado.versionEdicion, 1);

      // Mutación aislada de horario informativo (nunca mezclada con solicitarCorreccion ni contacto)
      await editarEstablecimientoPropioUx03Https("est-ux03-1", {
        versionEsperada: 3,
        atencionInformativa: crearSemanaPredeterminadaUx03(),
      });

      // Mutación aislada de solicitud de corrección geográfica en publicado (ubicacionConfirmada dentro de Lugar)
      await editarEstablecimientoPropioUx03Https("est-ux03-1", {
        versionEsperada: 4,
        solicitarCorreccion: {
          motivo: "Entrada principal trasladada a la calle lateral",
          ubicacion: {
            distrito: "jesus_nazareno",
            direccionCivil: "Av. Los Incas 512",
            referencia: "Portón morado",
            coordenadas: { latitud: -13.1521, longitud: -74.2198 },
            ubicacionConfirmada: true,
          },
        },
      });
    },
  );

  assert.equal(peticiones.length, 3);
  assert.equal(peticiones[0]!.body.ubicacionConfirmada, true);
  assert.deepEqual(Object.keys(peticiones[1]!.body).sort(), ["atencionInformativa", "versionEsperada"]);
  assert.deepEqual(Object.keys(peticiones[2]!.body).sort(), ["solicitarCorreccion", "versionEsperada"]);

  // Preserva buildOwnerEditDiff acreditado
  const base = sampleOwnPlace();
  const diff = buildOwnerEditDiff(base, {
    nombrePublico: base.nombrePublico,
    categoria: base.categoria,
    descripcionPublica: "Nueva descripción comercial",
    distrito: base.ubicacion.distrito,
    direccionCivil: base.ubicacion.direccionCivil,
    referencia: base.ubicacion.referencia ?? "",
    latitud: String(base.ubicacion.coordenadas!.latitud),
    longitud: String(base.ubicacion.coordenadas!.longitud),
    numeroWhatsApp: "",
    autorizarPublicacion: false,
  });
  assert.deepEqual(diff, { descripcionPublica: "Nueva descripción comercial" });
});

test("UX03-GEO01 WhatsApp: +51 por defecto, pegado internacional sin duplicar, 3 estados y conflicto 409 sin reactivar", async () => {
  // Pegado internacional con +51 no duplica prefijo
  const pegadoPeru = aplicarEntradaNumeroWhatsApp("+51", "+51 966 123 456");
  assert.equal(pegadoPeru.codigoPais, "+51");
  assert.equal(pegadoPeru.numeroNacional, "966123456");

  const normOk = normalizarYValidarWhatsApp(pegadoPeru.codigoPais, pegadoPeru.numeroNacional);
  assert.equal(normOk.valido, true);
  if (normOk.valido) {
    assert.equal(normOk.normalizado, "+51966123456");
  }

  // Número inválido rechazado conforme a /^\+[1-9][0-9]{7,14}$/
  const normInvalido = normalizarYValidarWhatsApp("+51", "123");
  assert.equal(normInvalido.valido, false);
  if (!normInvalido.valido) {
    assert.ok(normInvalido.error);
  }

  // Pegado de otro país detecta prefijo internacional
  const pegadoChile = descomponerNumeroWhatsApp("+56987654321");
  assert.equal(pegadoChile.codigoPais, "+56");
  assert.equal(pegadoChile.numeroNacional, "987654321");

  // Distinción visual y lógica de los 3 estados: activado, desactivado y eliminado
  const contactoActivo = { numero: "+51966123456", autorizarPublicacion: true };
  const contactoDesactivado = { numero: "+51966123456", autorizarPublicacion: false };

  assert.equal(clasificarEstadoWhatsApp(contactoActivo), "activado");
  assert.equal(describirEstadoWhatsApp(contactoActivo, "publicado").titulo, "WhatsApp activado");

  assert.equal(clasificarEstadoWhatsApp(contactoDesactivado), "desactivado");
  assert.equal(describirEstadoWhatsApp(contactoDesactivado, "publicado").titulo, "WhatsApp desactivado");

  assert.equal(clasificarEstadoWhatsApp(null), "eliminado");
  assert.equal(describirEstadoWhatsApp(null, "publicado").titulo, "WhatsApp eliminado");

  // Conflicto 409 de versión obsoleta informa sin reactivar automáticamente un contacto revocado en otra sesión
  let patchCount = 0;
  await withMockFetch(
    () => {
      patchCount += 1;
      return jsonResponse(409, {
        error: "revision_desactualizada",
        mensaje: "El contacto fue modificado o revocado desde otra sesión.",
      });
    },
    async () => {
      await assert.rejects(
        () =>
          editarEstablecimientoPropioUx03Https("est-ux03-1", {
            versionEsperada: 2,
            contacto: { numero: "+51966123456", autorizarPublicacion: true },
          }),
        (err) => {
          const msg = describirErrorEdicionEstablecimiento(err);
          assert.match(msg, /modificado|cambios|revocad/i);
          return true;
        },
      );
    },
  );
  assert.equal(patchCount, 1, "Jamás reintenta ni reactiva automáticamente tras un 409");
});

test("UX03-GEO01 Horarios semanales: 12 h AM/PM, cruce de medianoche «del día siguiente», atención continua 24 h y prohibición 00:00–00:00", () => {
  let semana = crearSemanaVaciaUx03();
  semana = semana.map((d) =>
    d.diaSemana === 1
      ? { diaSemana: 1, intervalos: [{ horaApertura: "09:00", horaCierre: "21:00", diaSiguiente: false }] }
      : d.diaSemana === 6
        ? { diaSemana: 6, intervalos: [{ horaApertura: "08:00", horaCierre: "01:00", diaSiguiente: true }] }
        : d,
  );

  // Aplicar a días laborables y fin de semana
  semana = aplicarADiasLaborablesUx03(semana, 1);
  semana = aplicarAFinDeSemanaUx03(semana, 6);

  assert.equal(validarSemanaUx03(semana).length, 0);
  const lineaSabado = formatearLineaDiaUx03(semana.find((d) => d.diaSemana === 6)!);
  assert.equal(lineaSabado, "Sábado · 8:00 AM – 1:00 AM del día siguiente");

  // Atención continua representada con 2 intervalos adyacentes < 24 h, nunca 00:00–00:00
  const tramos24 = intervalosAtencionContinua24h();
  assert.equal(tramos24.length, 2);
  const semana24 = semana.map((d) => (d.diaSemana === 5 ? { diaSemana: 5 as const, intervalos: tramos24 } : d));
  assert.equal(validarSemanaUx03(semana24).length, 0);
  assert.match(formatearLineaDiaUx03(semana24.find((d) => d.diaSemana === 5)!), /Atención continua \(24 horas\)/);

  // Prohibición explícita de 00:00–00:00
  const semanaInvalida = crearSemanaPredeterminadaUx03().map((d) =>
    d.diaSemana === 1
      ? { diaSemana: 1 as const, intervalos: [{ horaApertura: "00:00", horaCierre: "00:00", diaSiguiente: true }] }
      : d,
  );
  const errs = validarSemanaUx03(semanaInvalida);
  assert.ok(errs.length > 0, "Debe rechazar el intervalo 00:00–00:00");

  // Interacción del componente WeeklyScheduleEditor
  let cambiosRecibidos = 0;
  const htmlEditor = renderToStaticMarkup(
    createElement(WeeklyScheduleEditor, {
      dias: semana,
      onChange: () => {
        cambiosRecibidos += 1;
      },
      titulo: "Horario semanal de atención",
    }),
  );
  assert.equal(cambiosRecibidos, 0);
  assert.match(htmlEditor, /8:00 AM – 1:00 AM del día siguiente/);
  assert.match(htmlEditor, /Aplicar lunes a días laborables|laborables/i);
});

test("UX03-GEO01 Guía de preparación: 10 áreas, sin porcentajes ficticios, opcionales preservados y separación publicación vs elegibilidad", () => {
  const guia = derivarGuiaPreparacionEstablecimiento({
    establecimiento: sampleOwnPlace({
      estadoPublicacion: "publicado",
      ubicacionConfirmada: false,
      ubicacion: {
        distrito: "ayacucho",
        direccionCivil: "Jr. Libertad 310",
      },
      contacto: null,
    }),
    galeria: {
      entidad: "establecimiento",
      establecimientoId: "est-ux03-1",
      limites: { maximoFotografias: 10, maximoBytes: 5_000_000, tiposMime: ["image/jpeg"] },
      fotografias: [],
    },
    recursos: [{ recursoId: "c1", nombre: "Cancha 1", activo: false }],
    hayMasRecursos: false,
    politicaGras: null,
    horarioGras: {
      estadoHorario: "registrado",
      revisionVigente: "rev-1",
    },
    estadoCanchas: {
      horario: "registrado",
      politicaComercial: "pendiente",
      validacionTecnica: "pendiente",
      cobertura: "indeterminada",
      estadoRevision: "vigente",
      canchas: [
        {
          recursoId: "c1",
          nombre: "Cancha 1",
          activo: false,
          publicable: false,
          pendientes: ["politica_comercial", "activacion"],
        },
      ],
    },
    erroresLectura: [],
  });

  assert.equal(guia.items.length, 10);
  // Sin porcentajes inventados en ningún texto de la guía
  const todoTexto = JSON.stringify(guia);
  assert.ok(!/\d+\s*%/.test(todoTexto), "No debe inventar porcentajes de preparación");

  // WhatsApp y fotografías permanecen como opcionales, nunca bloqueantes
  const byKey = new Map(guia.items.map((i) => [i.clave, i]));
  assert.equal(byKey.get("contacto")?.estado, "opcional");
  assert.equal(byKey.get("fotografias")?.estado, "opcional");
  assert.equal(byKey.get("tarifas")?.estado, "pendiente");
  assert.equal(byKey.get("activacion")?.estado, "pendiente");
  assert.equal(byKey.get("publicacion_administrativa")?.estado, "completado");

  // Separación explícita entre publicación administrativa y elegibilidad para reservas
  assert.ok(guia.notaSeparacionPublicacionYReservas.length > 10);
});

test("UX03-GEO01 Asistente de canchas en 4 pasos y correlación estricta recursosCreados[].ref -> recursoId", () => {
  const tarjetas = ajustarTarjetasCanchasBorrador([], 3, ["cancha_ux03_1"], 0);
  assert.equal(tarjetas.length, 3);
  assert.notEqual(tarjetas[0]!.ref, "cancha_ux03_1", "Evita colisión con recursoId existente");

  tarjetas[0]!.nombre = "Cancha Mismo Nombre";
  tarjetas[0]!.capacidadTexto = "12";
  tarjetas[1]!.nombre = "Cancha Mismo Nombre";
  tarjetas[1]!.capacidadTexto = "14";
  tarjetas[2]!.nombre = "Cancha Norte";

  const op = construirOperacionAsistenteCanchas({
    revisionEsperada: 1,
    tarjetas,
    usarDivisiones: false,
    idsExistentes: ["cancha_ux03_1"],
  });
  assert.equal(op.ok, true);
  if (!op.ok) return;

  // El backend devuelve el orden invertido y nombres idénticos: la correlación DEBE usar exclusivamente `ref`
  const vinculos = vincularRecursosCreadosPorRef(
    [
      { ref: tarjetas[2]!.ref, recursoId: "id-real-3", nombre: "Cancha Norte", tipo: "independiente", activo: false },
      { ref: tarjetas[1]!.ref, recursoId: "id-real-2", nombre: "Cancha Mismo Nombre", tipo: "independiente", activo: false },
      { ref: tarjetas[0]!.ref, recursoId: "id-real-1", nombre: "Cancha Mismo Nombre", tipo: "independiente", activo: false },
    ],
    op.metasPorRef,
  );

  const v0 = vinculos.find((v) => v.ref === tarjetas[0]!.ref)!;
  const v1 = vinculos.find((v) => v.ref === tarjetas[1]!.ref)!;
  assert.equal(v0.recursoId, "id-real-1");
  assert.equal(v0.capacidadSolicitada, 12);
  assert.equal(v1.recursoId, "id-real-2");
  assert.equal(v1.capacidadSolicitada, 14);

  // Si falta `ref` o llega duplicada, detiene la fila en vez de adivinar por índice o nombre
  const vinculosInvalidos = vincularRecursosCreadosPorRef(
    [
      { ref: tarjetas[0]!.ref, recursoId: "id-dup-a", nombre: "Cancha A", tipo: "independiente", activo: false },
      { ref: tarjetas[0]!.ref, recursoId: "id-dup-b", nombre: "Cancha B", tipo: "independiente", activo: false },
    ],
    op.metasPorRef,
  );
  assert.equal(
    vinculosInvalidos.find((v) => v.ref === tarjetas[0]!.ref)?.estado,
    "detenido_ref_duplicada",
  );
  assert.equal(
    vinculosInvalidos.find((v) => v.ref === tarjetas[1]!.ref)?.estado,
    "detenido_sin_ref",
  );

  // Renderizado del asistente de 4 pasos con pregunta inicial exacta
  const wizardHtml = renderToStaticMarkup(
    createElement(CanchasProgressiveWizard, {
      establecimientoId: "est-ux03-1",
      estadoCanchas: null,
      revisionFallback: null,
      recursosInventario: [],
      onNavigate: () => {},
      onRefresh: () => {},
    }),
  );
  assert.match(wizardHtml, /¿Cuántas canchas deseas registrar\?/);
  assert.match(wizardHtml, /Paso 1\. Mis canchas/);
  assert.match(wizardHtml, /Paso 2\. Organización/);
  assert.match(wizardHtml, /Paso 3\. Horarios y precios/);
  assert.match(wizardHtml, /Paso 4\. Revisar y habilitar/);
});

test("UX03-GEO01 Horarios individuales de canchas: heredar vs personalizar vs cancha cerrada, intersección sin recorte silencioso y tarifas compartidas con fallos parciales/inciertos", async () => {
  // Distinción estricta: null = heredar, 7 días vacíos = cerrada, con intervalos = personalizar
  assert.equal(clasificarModoLimiteCancha(null), "heredar");
  assert.equal(
    clasificarModoLimiteCancha([1, 2, 3, 4, 5, 6, 7].map((d) => ({ diaSemana: d as 1, intervalos: [] }))),
    "cerrada",
  );
  assert.equal(
    clasificarModoLimiteCancha(
      [1, 2, 3, 4, 5, 6, 7].map((d) => ({
        diaSemana: d as 1,
        intervalos: d === 1 ? [{ horaApertura: "08:00", horaCierre: "20:00", diaSiguiente: false }] : [],
      })),
    ),
    "personalizar",
  );

  // Advertencia cuando las horas de la cancha salen del horario general (sin recortar silenciosamente)
  const general = [1, 2, 3, 4, 5, 6, 7].map((d) => ({
    diaSemana: d as 1,
    intervalos: [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }],
  }));
  const solicitadoCancha = [1, 2, 3, 4, 5, 6, 7].map((d) => ({
    diaSemana: d as 1,
    intervalos:
      d === 1
        ? [{ horaApertura: "06:00", horaCierre: "23:00", diaSiguiente: false }]
        : [{ horaApertura: "08:00", horaCierre: "20:00", diaSiguiente: false }],
  }));
  const inter = calcularInterseccionHorarioRecurso(general, solicitadoCancha);
  assert.equal(inter.hayExcesoFueraDeGeneral, true);
  assert.equal(inter.diasConExceso.length, 1);
  assert.equal(inter.diasConExceso[0]!.nombreDia, "Lunes");
  assert.match(inter.diasConExceso[0]!.resumenInterseccionEfectiva, /8:00 AM – 10:00 PM/);

  // Contrato HTTP exacto de leerLimite / guardarLimite (recursoId idéntico en query y cuerpo)
  let putUrl = "";
  let putBody: Record<string, unknown> = {};
  await withMockFetch(
    (url, init) => {
      if (init?.method === "PUT") {
        putUrl = url;
        putBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return jsonResponse(200, {
          establecimientoId: "est-1",
          recursoId: "c1",
          revisionGeneral: "rev-g-2",
          revisionHorario: "rev-c1-1",
          vigenteDesde: "2026-12-14",
          dias: null,
          revisionVigente: "rev-c1-1",
          diasVigentes: null,
          estadoVigenciaUltima: "vigente",
          cambioAplicado: true,
        });
      }
      return jsonResponse(200, {
        establecimientoId: "est-1",
        recursoId: "c1",
        revisionGeneral: "rev-g-2",
        revisionHorario: null,
        vigenteDesde: null,
        dias: null,
        revisionVigente: null,
        diasVigentes: null,
        estadoVigenciaUltima: "sin_programacion",
      });
    },
    async () => {
      const leido = await leerLimite("est-1", "c1");
      assert.equal(leido.dias, null);
      await guardarLimite("est-1", {
        recursoId: "c1",
        revisionEsperada: null,
        revisionGeneralEsperada: "rev-g-2",
        vigenteDesde: "2026-12-14",
        dias: null,
      });
    },
  );
  assert.match(putUrl, /\/v1\/propietario\/establecimientos\/est-1\/horarios-atencion\?recursoId=c1$/);
  assert.equal(putBody.recursoId, "c1");

  // Aplicación compartida: omite personalizadas no autorizadas, conserva guardadas ante fallo parcial y marca inciertos (503)
  const resCompartida = await withMockFetch(
    (url) => {
      if (url.includes("c-ok")) {
        return jsonResponse(200, {
          recursoId: "c-ok",
          establecimientoId: "est-1",
          revision: 2,
          vigenteDesde: "2026-12-14T10:00:00",
          especifico: { modalidadPago: "eleccion", adelanto: null, franjas: [] },
          heredado: { modalidadPago: "eleccion", adelanto: null, franjas: [] },
          efectivo: { modalidadPago: "eleccion", adelanto: null, franjas: [] },
        });
      }
      if (url.includes("c-conflict")) {
        return jsonResponse(409, { error: "revision_desactualizada", mensaje: "Cambió en paralelo" });
      }
      return jsonResponse(503, { error: "servicio_no_disponible" });
    },
    () =>
      aplicarConfiguracionCompartidaCanchas({
        establecimientoId: "est-1",
        revisionGeneralHorario: "rev-g-1",
        confirmarSustitucionPersonalizadas: false,
        canchasSeleccionadas: [
          {
            recursoId: "c-custom",
            nombre: "Cancha VIP",
            tieneHorarioPersonalizado: false,
            revisionLimite: null,
            configComercialActual: {
              recursoId: "c-custom",
              establecimientoId: "est-1",
              revision: 1,
              vigenteDesde: "2026-12-13T10:00:00",
              especifico: { modalidadPago: "total", adelanto: null, franjas: null },
              heredado: { modalidadPago: "eleccion", adelanto: null, franjas: [] },
              efectivo: { modalidadPago: "total", adelanto: null, franjas: [] },
            },
          },
          {
            recursoId: "c-ok",
            nombre: "Cancha 1",
            tieneHorarioPersonalizado: false,
            revisionLimite: null,
            configComercialActual: null,
          },
          {
            recursoId: "c-conflict",
            nombre: "Cancha 2",
            tieneHorarioPersonalizado: false,
            revisionLimite: null,
            configComercialActual: null,
          },
          {
            recursoId: "c-uncertain",
            nombre: "Cancha 3",
            tieneHorarioPersonalizado: false,
            revisionLimite: null,
            configComercialActual: null,
          },
        ],
        tarifaCompartida: {
          vigenteDesde: "2026-12-14T10:00:00",
          modalidadPago: "eleccion",
          adelanto: { tipo: "fijo", valor: 3000 },
          franjas: [
            { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 6000 },
            { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 8000 },
          ],
        },
      }),
  );

  assert.deepEqual(
    resCompartida.map((r) => [r.recursoId, r.estado]),
    [
      ["c-custom", "omitido"],
      ["c-ok", "guardado"],
      ["c-conflict", "conflicto"],
      ["c-uncertain", "incierto"],
    ],
  );

  // Corte inmediato de cola si cambia la sesión activa a mitad de operación
  let activas = true;
  const colaSesion = await ejecutarColaCompartidaCanchas({
    autorizarSustitucionPersonalizadas: true,
    isSessionActive: () => activas,
    tareas: [
      {
        recursoId: "c1",
        recursoNombre: "Cancha 1",
        seccion: "horario",
        teniaPersonalizacion: false,
        ejecutarPut: async () => {
          activas = false;
        },
      },
      {
        recursoId: "c2",
        recursoNombre: "Cancha 2",
        seccion: "horario",
        teniaPersonalizacion: false,
        ejecutarPut: async () => {
          throw new Error("No debe ejecutarse tras cierre de sesión");
        },
      },
    ],
  });
  assert.equal(colaSesion.interrumpidoPorSesion, true);
  assert.equal(colaSesion.resultados.length, 1, "La primera tarea terminó antes del cierre y la segunda no se ejecutó");

  // Renderizado del panel compartido con distinción PEN comercial vs referencial
  const estadoSample: UX02EstadoCanchas = {
    establecimientoId: "est-1",
    estadoRevision: "vigente",
    revisionEspacial: 1,
    vigenteDesde: "2026-12-13T08:00:00",
    revisionVigente: { revision: 1, vigenteDesde: "2026-12-13T08:00:00" },
    cobertura: "acreditada",
    horario: "pendiente",
    politicaComercial: "pendiente",
    declaracion: { estado: "ausente" },
    validacionTecnica: "vigente",
    siguientePaso: "registrar_horario",
    canchas: [
      {
        recursoId: "c1",
        nombre: "Cancha 1",
        tipo: "independiente",
        papelVigente: "independiente",
        activo: false,
        publicable: false,
        pendientes: ["horario", "politica_comercial", "activacion"],
      },
    ],
  };

  const diag = clasificarEstadoActivacionCanchaUx03({
    cancha: estadoSample.canchas[0]!,
    estadoCanchas: estadoSample,
  });
  assert.equal(diag.etiquetaEstado, "Configuración pendiente");
  const textosAcciones = diag.accionesPendientes.map((a) => a.mensaje);
  assert.ok(textosAcciones.includes("Configura el horario de esta cancha"));
  assert.ok(textosAcciones.includes("Establece sus precios de reserva"));

  const sharedHtml = renderToStaticMarkup(
    createElement(SharedCanchasConfigPanel, {
      establecimientoId: "est-1",
      canchas: estadoSample.canchas,
      onNavigate: () => {},
    }),
  );
  assert.match(sharedHtml, /Seleccionar todas/);
  assert.match(sharedHtml, /Diferencia entre precios de reserva y tarifa referencial en soles \(S\/\)/);
});
