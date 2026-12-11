import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildOwnerEditDiff } from "../src/modules/establecimientos/pages/OwnerHttpsFormPage";
import type { M02Propia } from "../src/modules/establecimientos/types/establecimiento.https";
import {
  calcularConflictosAdicionales,
  ConflictosCompromisosPanel,
  extraerDetalleConflictos,
} from "../src/modules/recursos/components/ConflictosCompromisosPanel";
import { describeOwnerCanchasError } from "../src/modules/recursos/api/canchasUx02.https.api";
import {
  clasificarCanchasEstablecimiento,
  construirPayloadCanchaDivisible,
  construirPayloadRetirarCancha,
  construirPayloadSepararCancha,
  describirPendienteCancha,
  describirSiguientePaso,
  evaluarEstadoEfectivoCancha,
} from "../src/modules/recursos/utils/canchasConfigAssistant";
import { describeM04ApiError } from "../src/modules/disponibilidad/api/disponibilidad.https.api";
import { ApiError } from "../src/shared/api/httpClient";

declare const __ADM01_FRONTEND_SRC_DIR__: string;
const srcDir = __ADM01_FRONTEND_SRC_DIR__;

test("ADM01 Canchas programadas: fueraDeDistribucion no marca como retirada una cancha con papelVigente y salida futura programada", () => {
  // Antes de la fecha efectiva de salida: revisión vigente + revisión programada + papelVigente + salidasProgramadas
  const antesDeSalida = evaluarEstadoEfectivoCancha(
    {
      recursoId: "rec-norte",
      nombre: "Cancha Norte",
      capacidad: 12,
      activo: true,
      tipo: "independiente",
      papelVigente: "independiente",
      fueraDeDistribucion: true,
      listaParaReservar: true,
      pendientes: [],
    },
    {
      estadoRevision: "programada",
      vigenteDesde: "2026-12-22T08:00:00",
      revisionVigente: { numero: 2, vigenteDesde: "2026-12-01T08:00:00" },
      salidasProgramadas: [
        {
          recursoId: "rec-norte",
          nombre: "Cancha Norte",
          desde: "2026-12-22T08:00:00",
          motivo: "retiro",
        },
      ],
    },
  );

  assert.equal(antesDeSalida.situacion, "salida_programada");
  assert.equal(antesDeSalida.enDistribucionEfectivaHoy, true, "sigue vigente en la configuración efectiva antes de la fecha");
  assert.equal(antesDeSalida.papelEfectivo, "independiente");
  assert.equal(antesDeSalida.salidaProgramada?.motivo, "retiro");
  assert.match(antesDeSalida.vigenciaTexto, /Retiro programado/);
  assert.match(antesDeSalida.vigenciaTexto, /22 de diciembre de 2026/);

  // Después de la vigencia efectiva de salida: ya no tiene papelVigente ni salida futura pendiente
  const retiradaEfectiva = evaluarEstadoEfectivoCancha(
    {
      recursoId: "rec-norte",
      nombre: "Cancha Norte",
      capacidad: 12,
      activo: false,
      tipo: "independiente",
      papelVigente: null,
      fueraDeDistribucion: true,
      listaParaReservar: false,
      pendientes: ["asignacion_espacial"],
    },
    {
      estadoRevision: "vigente",
      vigenteDesde: "2026-12-22T08:00:00",
      revisionVigente: { numero: 3, vigenteDesde: "2026-12-22T08:00:00" },
      salidasProgramadas: [],
    },
  );

  assert.equal(retiradaEfectiva.situacion, "retirada_efectiva");
  assert.equal(retiradaEfectiva.enDistribucionEfectivaHoy, false);
  assert.equal(retiradaEfectiva.papelEfectivo, null);
});

test("ADM01 Canchas independientes como superficies independientes y payloads de combinación, separación (2 variantes) y retiro", () => {
  // Dos canchas independientes conservan sus propias unidades independientes
  const clasificadas = clasificarCanchasEstablecimiento(
    [
      { recursoId: "c1", establecimientoId: "est-1", nombre: "Cancha 1", activo: true, capacidad: 12, tipoRecurso: "cancha_gras" },
      { recursoId: "c2", establecimientoId: "est-1", nombre: "Cancha 2", activo: true, capacidad: 12, tipoRecurso: "cancha_gras" },
    ],
    [
      { recursoId: "c1", unidades: ["u1"] },
      { recursoId: "c2", unidades: ["u2"] },
    ],
  );
  assert.deepEqual(
    clasificadas.map((c) => [c.recursoId, c.tipoDistribucion, c.unidades]),
    [
      ["c1", "independiente", ["u1"]],
      ["c2", "independiente", ["u2"]],
    ],
  );

  // Combinar dos canchas independientes existentes bajo una cancha completa nueva
  const combinar = construirPayloadCanchaDivisible({
    revisionEsperada: 4,
    principalExistenteId: null,
    divisionAExistenteId: "rec-ind-a",
    divisionBExistenteId: "rec-ind-b",
    nombreCompleta: "Cancha Completa",
    nombreDivisionA: "",
    nombreDivisionB: "",
    activarAhora: true,
    vigenciaDesde: "2026-12-18T07:00:00",
  });
  assert.equal(combinar.revisionEsperada, 4);
  assert.equal(combinar.vigenciaDesde, "2026-12-18T07:00:00");
  assert.deepEqual(combinar.altas, [{ ref: "principal", nombre: "Cancha Completa" }]);
  assert.deepEqual(combinar.divisiones, [{ principal: "principal", partes: ["rec-ind-a", "rec-ind-b"] }]);

  // Separación variante 1: conservando la cancha completa
  const separarCompleta = construirPayloadSepararCancha({
    revisionEsperada: 5,
    principalId: "rec-principal",
    conservar: "completa",
  });
  assert.deepEqual(separarCompleta.separaciones, [{ principal: "rec-principal", conservar: "completa" }]);

  // Separación variante 2: conservando las partes como canchas independientes
  const separarPartes = construirPayloadSepararCancha({
    revisionEsperada: 5,
    principalId: "rec-principal",
    conservar: "partes",
    vigenciaDesde: "2026-12-25T06:00:00",
  });
  assert.deepEqual(separarPartes.separaciones, [{ principal: "rec-principal", conservar: "partes" }]);
  assert.equal(separarPartes.vigenciaDesde, "2026-12-25T06:00:00");

  // Retiro de cancha independiente
  const retirar = construirPayloadRetirarCancha({
    revisionEsperada: 6,
    recursoId: "rec-ind-1",
    vigenciaDesde: "2026-12-26T00:00:00",
  });
  assert.deepEqual(retirar.retiros, ["rec-ind-1"]);
  assert.equal(retirar.vigenciaDesde, "2026-12-26T00:00:00");
});

test("ADM01 ConflictosCompromisosPanel SSR: cancha, fecha es-PE, horas AM/PM, tipos, cruce de medianoche, adicionales, vigencia sugerida sin autoaplicar y cero PII", () => {
  // Incluso si un payload malicioso incluyera PII de cliente, extraerDetalleConflictos la descarta
  const raw409 = {
    error: "horario_incompatible",
    conflictos: [
      {
        fecha: "2026-12-15",
        inicio: "22:00",
        fin: "01:00",
        diaSiguiente: true,
        recursoId: "rec-1",
        recursoNombre: "Cancha Quinua",
        tipo: "reserva",
        clienteNombre: "DATO_PERSONAL_PROHIBIDO",
        clienteCorreo: "privado@ejemplo.pe",
        clienteTelefono: "+51999888777",
      },
      {
        fecha: "2026-12-16",
        inicio: "09:00",
        fin: "11:00",
        diaSiguiente: false,
        recursoId: "rec-2",
        recursoNombre: "Cancha Huanta",
        tipo: "retencion",
      },
      {
        fecha: "2026-12-16",
        inicio: "15:00",
        fin: "17:00",
        diaSiguiente: false,
        recursoId: "rec-1",
        recursoNombre: "Cancha Quinua",
        tipo: "compromiso_externo",
      },
      {
        fecha: "2026-12-17",
        inicio: "08:00",
        fin: "10:00",
        diaSiguiente: false,
        recursoId: "rec-2",
        recursoNombre: "Cancha Huanta",
        tipo: "bloqueo_operativo",
      },
    ],
    totalConflictos: 7,
    hayMasConflictos: true,
    vigenciaSugerida: "2026-12-18",
  };

  const detalle = extraerDetalleConflictos(raw409);
  assert.ok(detalle);
  assert.equal(calcularConflictosAdicionales(detalle), 3);
  assert.equal("clienteNombre" in (detalle.conflictos[0] as unknown as Record<string, unknown>), false);

  let autoAplicada = false;
  const html = renderToStaticMarkup(
    createElement(ConflictosCompromisosPanel, {
      detalle,
      modoVigencia: "fecha",
      onConfirmarVigenciaSugerida: () => {
        autoAplicada = true;
      },
    }),
  );

  assert.equal(autoAplicada, false, "jamás aplica automáticamente la vigencia sugerida al mostrar conflictos");
  assert.match(html, /Cancha Quinua/);
  assert.match(html, /Cancha Huanta/);
  assert.match(html, /15 de diciembre de 2026/);
  assert.match(html, /10:00\s*PM/);
  assert.match(html, /1:00\s*AM/);
  assert.match(html, /Cruza medianoche/);
  assert.match(html, /Reserva confirmada/);
  assert.match(html, /Reserva en proceso de pago/);
  assert.match(html, /Compromiso externo/);
  assert.match(html, /Bloqueo operativo/);
  assert.match(html, /y 3 conflictos más/);
  assert.match(html, /Aplicar desde el 18 de diciembre de 2026/);
  assert.doesNotMatch(html, /DATO_PERSONAL_PROHIBIDO|privado@ejemplo\.pe|999888777/);
});

test("ADM01 Edición limitada de establecimiento publicado vs borrador (D-12)", () => {
  const basePublicado: M02Propia = {
    establecimientoId: "est-pub-1",
    nombrePublico: "Complejo Los Libertadores",
    categoria: "cancha",
    descripcionPublica: "Gras sintético techado",
    ubicacion: {
      distrito: "ayacucho",
      direccionCivil: "Av. Independencia 510",
      referencia: "Frente al estadio",
      coordenadas: { latitud: -13.1588, longitud: -74.2232 },
    },
    estadoPublicacion: "publicado",
    contactoWhatsApp: { numero: "+51966000111", autorizarPublicacion: true },
  };

  // Aunque el borrador tuviera cambios en distrito, dirección, coordenadas o WhatsApp,
  // en estado `publicado` solo emite nombrePublico, descripcionPublica y ubicacion.referencia
  const diffPublicado = buildOwnerEditDiff(basePublicado, {
    nombrePublico: "Complejo Los Libertadores Norte",
    categoria: "karaoke",
    descripcionPublica: "Gras sintético FIFA Quality",
    distrito: "carmen_alto",
    direccionCivil: "Otra dirección no permitida",
    referencia: "A media cuadra del óvalo",
    latitud: "-13.2000",
    longitud: "-74.3000",
    numeroWhatsApp: "+51999999999",
    autorizarPublicacion: false,
  });

  assert.deepEqual(diffPublicado, {
    nombrePublico: "Complejo Los Libertadores Norte",
    descripcionPublica: "Gras sintético FIFA Quality",
    ubicacion: {
      referencia: "A media cuadra del óvalo",
    },
  });
  assert.equal("contactoWhatsApp" in diffPublicado, false);
  assert.equal("direccionCivil" in (diffPublicado.ubicacion ?? {}), false);
  assert.equal("distrito" in (diffPublicado.ubicacion ?? {}), false);
  assert.equal("coordenadas" in (diffPublicado.ubicacion ?? {}), false);

  // En `borrador` sí conserva la edición completa permitida
  const diffBorrador = buildOwnerEditDiff(
    { ...basePublicado, estadoPublicacion: "borrador" },
    {
      nombrePublico: "Complejo Los Libertadores",
      categoria: "cancha",
      descripcionPublica: "Gras sintético techado",
      distrito: "carmen_alto",
      direccionCivil: "Av. Los Incas 300",
      referencia: "Frente al estadio",
      latitud: "-13.1588",
      longitud: "-74.2232",
      numeroWhatsApp: "+51966000111",
      autorizarPublicacion: true,
    },
  );
  assert.deepEqual(diffBorrador, {
    ubicacion: {
      distrito: "carmen_alto",
      direccionCivil: "Av. Los Incas 300",
    },
  });
});

test("ADM01 Lenguaje natural para el propietario y retiro del editor espacial avanzado", () => {
  const errCompromisos = new ApiError(409, [], "compromisos_no_acreditados");
  assert.equal(
    describeOwnerCanchasError(errCompromisos),
    "No podemos confirmar este cambio en este momento. Inténtalo más tarde.",
  );
  assert.equal(
    describeM04ApiError(errCompromisos),
    "No podemos confirmar este cambio en este momento. Inténtalo más tarde.",
  );

  const labelValidacion = describirPendienteCancha("validacion_tecnica");
  const pasoValidacion = describirSiguientePaso("validacion_tecnica_pendiente", "est-1");
  assert.doesNotMatch(
    `${labelValidacion} ${pasoValidacion.titulo} ${pasoValidacion.descripcion}`,
    /OBS01|operador|SQLite|huella|revisionEsperada/i,
  );

  // Verifica que el editor espacial avanzado de bajo nivel (PUT configuracion-espacial) fue retirado de la pantalla del propietario
  const spatialPageSource = readFileSync(
    resolve(srcDir, "modules/recursos/pages/OwnerSpatialConfigHttpsPage.tsx"),
    "utf8",
  );
  assert.doesNotMatch(spatialPageSource, /putSpatialConfigurationHttps/);
  assert.doesNotMatch(spatialPageSource, /Editor espacial avanzado/i);

  // Verifica ausencia de jerga técnica prohibida en las pantallas operativas del propietario modificadas en ADM01
  const ownerFiles = [
    "modules/recursos/pages/OwnerSpatialConfigHttpsPage.tsx",
    "modules/recursos/pages/OwnerResourcesHttpsListPage.tsx",
    "modules/recursos/pages/OwnerResourceHttpsDetailPage.tsx",
    "modules/disponibilidad/pages/OwnerScheduleHttpsPage.tsx",
  ];
  for (const relPath of ownerFiles) {
    const content = readFileSync(resolve(srcDir, relPath), "utf8");
    assert.doesNotMatch(
      content,
      /OBS01|contacta al operador|validación técnica del operador|SQLite|M04 R1|M03-R1/i,
      `Texto técnico innecesario encontrado en ${relPath}`,
    );
  }
});
