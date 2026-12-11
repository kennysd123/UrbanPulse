import test from "node:test";
import assert from "node:assert/strict";
import {
  calcularImportesCondiciones,
  MAX_BLOQUES_SELECCION,
  resumirRangoSeleccionado,
  toggleBloqueConsecutivo,
} from "../src/modules/disponibilidad/utils/horariosTarifasSelection";
import {
  clasificarCanchasEstablecimiento,
  construirPayloadCanchaDivisible,
  construirPayloadCanchaIndependiente,
  describirEstadoRevision,
  describirSiguientePaso,
  generarVistaPreviaDivisible,
} from "../src/modules/recursos/utils/canchasConfigAssistant";
import {
  agruparReservasPorFechaUso,
  clasificarEstadoFinanciero,
  filtrarReservasPropietario,
  resolverParametrosServidorReservas,
} from "../src/modules/reservas/utils/ownerReservasGrouping";
import { buildOwnerReservasQuery } from "../src/modules/reservas/api/reservasGras.https.api";
import { describeCf01Error } from "../src/shared/api/idempotency";
import { ApiError } from "../src/shared/api/httpClient";
import type { ReservaGrasPropietario } from "../src/modules/reservas/types/reservasGras.https";
import type { M03Recurso } from "../src/modules/recursos/types/recurso.https";

function makeReserva(overrides: Partial<ReservaGrasPropietario> = {}): ReservaGrasPropietario {
  return {
    reservaId: "res-1",
    recursoId: "rec-1",
    clavesDeBloque: ["g1.rec-1.2026-12-09.18"],
    inicioUso: "2026-12-09T18:00:00-05:00",
    finUso: "2026-12-09T19:00:00-05:00",
    confirmadaEn: "2026-12-08T10:00:00Z",
    totalCentimos: 10000,
    requeridoCentimos: 5000,
    opcion: "adelanto",
    modalidadPago: "eleccion",
    desglose: [],
    resumenFinanciero: {
      estado: "verificado",
      aplicadoCentimos: 5000,
      pendienteCentimos: 5000,
    },
    clienteRef: "cli-opaco-1",
    ...overrides,
  };
}

function makeRecurso(overrides: Partial<M03Recurso> = {}): M03Recurso {
  return {
    recursoId: "rec-1",
    establecimientoId: "est-1",
    nombre: "Cancha 1",
    activo: true,
    capacidad: 12,
    tipoRecurso: "cancha_gras",
    ...overrides,
  };
}

test("B2: selección de bloques consecutivos (1 a 24) y reinicio ante bloques no consecutivos", () => {
  let keys: string[] = [];
  keys = toggleBloqueConsecutivo(keys, "g1.rec-1.2026-12-09.18").selectedKeys;
  assert.deepEqual(keys, ["g1.rec-1.2026-12-09.18"]);

  keys = toggleBloqueConsecutivo(keys, "g1.rec-1.2026-12-09.19").selectedKeys;
  assert.deepEqual(keys, ["g1.rec-1.2026-12-09.18", "g1.rec-1.2026-12-09.19"]);

  // Bloque no consecutivo reinicia la selección en el nuevo bloque
  keys = toggleBloqueConsecutivo(keys, "g1.rec-1.2026-12-09.21").selectedKeys;
  assert.deepEqual(keys, ["g1.rec-1.2026-12-09.21"]);

  // Máximo 24 bloques consecutivos
  const full24 = Array.from({ length: MAX_BLOQUES_SELECCION }, (_, i) =>
    `g1.rec-1.2026-12-09.${String(i).padStart(2, "0")}`,
  );
  const overflow = toggleBloqueConsecutivo(full24, "g1.rec-1.2026-12-10.00");
  assert.equal(overflow.selectedKeys.length, MAX_BLOQUES_SELECCION);
  assert.ok(overflow.error);
});

test("B2: cálculo de importes desde condiciones del servidor y resumen de rango horario AM/PM", () => {
  const impAdelanto = calcularImportesCondiciones(
    {
      cobertura: "Libre",
      condicionesVersion: "v1",
      totalCentimos: 16000,
      modalidadPago: "eleccion",
      adelanto: { tipo: "porcentaje_pb", valor: 2500 },
      desglose: [],
    },
    "adelanto",
  );
  assert.equal(impAdelanto.totalCentimos, 16000);
  assert.equal(impAdelanto.importeAPagarCentimos, 4000);
  assert.equal(impAdelanto.saldoRestanteCentimos, 12000);

  const resumen = resumirRangoSeleccionado(
    [
      { clave: "g1.rec-1.2026-12-09.18", inicio: { fecha: "2026-12-09", hora: "18:00" }, fin: { fecha: "2026-12-09", hora: "19:00" } },
      { clave: "g1.rec-1.2026-12-09.19", inicio: { fecha: "2026-12-09", hora: "19:00" }, fin: { fecha: "2026-12-09", hora: "20:00" } },
    ],
    ["g1.rec-1.2026-12-09.18", "g1.rec-1.2026-12-09.19"],
  );
  assert.deepEqual(resumen, {
    inicioLabel: "18:00",
    finLabel: "20:00",
    rangoLabel: "6:00 PM – 8:00 PM",
    duracionLabel: "2 horas",
  });
});

test("B3: agrupación por fecha de uso en Lima y orden cronológico dentro de cada grupo", () => {
  const rHoyTarde = makeReserva({
    reservaId: "r-hoy-tarde",
    inicioUso: "2026-12-09T20:00:00-05:00",
    finUso: "2026-12-09T21:00:00-05:00",
  });
  const rHoyManana = makeReserva({
    reservaId: "r-hoy-manana",
    inicioUso: "2026-12-09T09:00:00-05:00",
    finUso: "2026-12-09T10:00:00-05:00",
  });
  const rManana = makeReserva({
    reservaId: "r-manana",
    inicioUso: "2026-12-10T18:00:00-05:00",
    finUso: "2026-12-10T19:00:00-05:00",
    resumenFinanciero: { estado: "verificado", aplicadoCentimos: 10000, pendienteCentimos: 0 },
  });

  const grupos = agruparReservasPorFechaUso([rManana, rHoyTarde, rHoyManana], "2026-12-09");
  assert.equal(grupos.length, 2);
  assert.equal(grupos[0].titulo, "Hoy, 9 de diciembre");
  assert.deepEqual(
    grupos[0].reservas.map((r) => r.reservaId),
    ["r-hoy-manana", "r-hoy-tarde"],
  );
  assert.equal(grupos[1].titulo, "Mañana, 10 de diciembre");

  assert.equal(clasificarEstadoFinanciero(rManana.resumenFinanciero), "pagado_total");
  assert.equal(clasificarEstadoFinanciero(rHoyTarde.resumenFinanciero), "con_saldo");

  const soloPagadas = filtrarReservasPropietario(
    [rManana, rHoyTarde, rHoyManana],
    {
      modoFecha: "todas",
      fechaEspecifica: "",
      desde: "",
      hasta: "",
      recursoId: "",
      estadoFinanciero: "pagado_total",
    },
    "2026-12-09",
  );
  assert.deepEqual(
    soloPagadas.map((r) => r.reservaId),
    ["r-manana"],
  );
});

test("B1: clasificación de canchas independientes, divisibles y establecimiento mixto", () => {
  const recursos = [
    makeRecurso({ recursoId: "c1", nombre: "Cancha 1" }),
    makeRecurso({ recursoId: "c2", nombre: "Cancha 2" }),
    makeRecurso({ recursoId: "c3", nombre: "Cancha 3 Principal" }),
    makeRecurso({ recursoId: "c3a", nombre: "Cancha 3A" }),
    makeRecurso({ recursoId: "c3b", nombre: "Cancha 3B" }),
  ];
  const asignaciones = [
    { recursoId: "c1", unidades: ["u1"] },
    { recursoId: "c2", unidades: ["u2"] },
    { recursoId: "c3", unidades: ["u3a", "u3b"] },
    { recursoId: "c3a", unidades: ["u3a"] },
    { recursoId: "c3b", unidades: ["u3b"] },
  ];

  const resumen = clasificarCanchasEstablecimiento(recursos, asignaciones);
  assert.equal(resumen.find((c) => c.recursoId === "c1")?.tipoDistribucion, "independiente");
  assert.equal(resumen.find((c) => c.recursoId === "c2")?.tipoDistribucion, "independiente");
  assert.equal(resumen.find((c) => c.recursoId === "c3")?.tipoDistribucion, "completa");
  assert.equal(resumen.find((c) => c.recursoId === "c3a")?.tipoDistribucion, "division");
  assert.equal(resumen.find((c) => c.recursoId === "c3b")?.tipoDistribucion, "division");

  const preview = generarVistaPreviaDivisible({
    nombreCompleta: "Cancha Principal",
    esDivisible: true,
    nombreDivisionA: "Cancha A",
    nombreDivisionB: "Cancha B",
  });
  assert.deepEqual(preview.unidades, ["u_div_a", "u_div_b"]);
  assert.equal(preview.asignaciones.length, 3);
});

test("F2 B1: estadoRevision programada vs vigente, siguientePaso y payloads compuestos", () => {
  const revProg = describirEstadoRevision({
    estadoRevision: "programada",
    revisionEspacial: 3,
    vigenteDesde: "2026-12-10T08:00:00",
    revisionVigente: { revisionEspacial: 2, vigenteDesde: "2026-12-09T15:00:00" },
  });
  assert.equal(revProg.esProgramada, true);
  // C3: sin identificadores internos de revisión; se distingue por la fecha de entrada en vigor.
  assert.match(revProg.textoActual, /^Configuración actual, vigente desde .*2026/);
  assert.match(revProg.textoProgramada ?? "", /^Cambio programado · Entra en vigor el .*10 de diciembre de 2026/);
  assert.doesNotMatch(`${revProg.textoActual} ${revProg.textoProgramada}`, /revisi[oó]n/i);

  assert.equal(describirSiguientePaso("validacion_tecnica_pendiente", "est-1").accionLabel, null);
  assert.equal(describirSiguientePaso("activar_canchas", "est-1").accionLabel, "Activar canchas pendientes");

  const payloadIndep = construirPayloadCanchaIndependiente({
    revisionEsperada: 1,
    nombre: "Cancha 2",
    activarAhora: true,
  });
  assert.equal(payloadIndep.altas?.[0].nombre, "Cancha 2");
  assert.deepEqual(payloadIndep.activar, ["cancha_nueva"]);

  const payloadDiv = construirPayloadCanchaDivisible({
    revisionEsperada: 1,
    principalExistenteId: "cancha-demo",
    nombreCompleta: "Cancha Principal",
    nombreDivisionA: "Cancha A",
    nombreDivisionB: "Cancha B",
    activarAhora: true,
  });
  assert.equal(payloadDiv.divisiones?.[0].principal, "cancha-demo");
  assert.deepEqual(payloadDiv.divisiones?.[0].partes, ["div_a", "div_b"]);
});

test("F2 B3: parámetros de servidor y validación de rango de 31 días", () => {
  const sinDesde = resolverParametrosServidorReservas({
    modoFecha: "rango",
    fechaEspecifica: "",
    desde: "",
    hasta: "2026-12-20",
    recursoId: "",
  });
  assert.equal(sinDesde.rangoValido, false);

  const masDe31 = resolverParametrosServidorReservas({
    modoFecha: "rango",
    fechaEspecifica: "",
    desde: "2026-12-01",
    hasta: "2027-01-15",
    recursoId: "",
  });
  assert.equal(masDe31.rangoValido, false);

  const qs = buildOwnerReservasQuery({
    limite: 20,
    desde: "2026-12-09",
    hasta: "2026-12-15",
    recursoId: "rec-1",
  });
  assert.equal(qs, "?limite=20&desde=2026-12-09&hasta=2026-12-15&recursoId=rec-1");
});

test("F2 idempotency.ts: incertidumbre en timeout y códigos UX02", () => {
  const timeoutRes = describeCf01Error(new Error("network timeout"));
  assert.equal(timeoutRes.uncertain, true);
  assert.match(timeoutRes.message, /No sabemos si se completó/i);

  const dupRes = describeCf01Error(new ApiError(409, [], "nombre_duplicado"));
  assert.match(dupRes.message, /Ya existe una cancha con ese nombre/i);

  const divRes = describeCf01Error(new ApiError(409, [], "division_invalida"));
  assert.match(divRes.message, /dividir una cancha independiente/i);

  const decIncomp = describeCf01Error(new ApiError(409, [], "declaracion_incompleta"));
  assert.match(decIncomp.message, /al menos un compromiso/i);

  const decInact = describeCf01Error(new ApiError(409, [], "declaracion_inactiva"));
  assert.match(decInact.message, /ya no está vigente/i);
});
