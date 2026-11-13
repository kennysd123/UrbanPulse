import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluarPeriodo } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import type { EntradaPeriodo } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { registrarSolicitudEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";
import type { IdentidadSolicitudEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";
import { evaluarPrecondicionTemporalEvento } from "../../../src/reservas/aplicacion/evaluar-precondicion-temporal-evento.js";
import type {
  CondicionesAceptadasEvento,
  EntradaPrecondicionTemporalEvento,
  ResultadoPrecondicionTemporalEvento,
} from "../../../src/reservas/aplicacion/evaluar-precondicion-temporal-evento.js";

function periodo(): EntradaPeriodo {
  return {
    inicio: { fecha: { anio: 2026, mes: 11, dia: 20 }, hora: { hora: 18, minuto: 0 } },
    fin: { fecha: { anio: 2026, mes: 11, dia: 20 }, hora: { hora: 22, minuto: 0 } },
    referencia: { estado: "acreditada", zona: "America/Lima" },
  };
}

function identidad(): IdentidadSolicitudEvento {
  return { solicitudId: "solicitud-1", clienteId: "cliente-1", unidadId: "ambiente-1", modalidad: "salon" };
}

function condiciones(): CondicionesAceptadasEvento {
  return { identidad: identidad(), condicionesId: "condiciones-1", periodo: periodo(),
    evidencia: { aceptacionId: "aceptacion-1", condicionesId: "condiciones-1",
      clienteId: "cliente-1", origen: "urbanpulse" } };
}

function entrada(): EntradaPrecondicionTemporalEvento {
  return { identidad: identidad(), periodoEvaluado: periodo(), condicionesAceptadas: condiciones() };
}

// Consumidor exclusivo de prueba: observa impedimentos, nunca confirma reservas.
function consumidorDePrueba(datos: EntradaPrecondicionTemporalEvento, guardas: {
  disponibilidadActual: () => boolean;
  pagoVerificadoYAplicado: () => boolean;
}, consultaAnteriorFavorable = false) {
  const precondicion = evaluarPrecondicionTemporalEvento(datos);
  if (precondicion.estado === "bloqueada") return { precondicion, impedimentos: [] };
  const impedimentos: string[] = [];
  if (!guardas.disponibilidadActual()) impedimentos.push("disponibilidad-no-acreditada");
  if (!guardas.pagoVerificadoYAplicado()) impedimentos.push("pago-no-verificado-y-aplicado");
  return { precondicion, impedimentos, consultaAnteriorFavorable };
}

function comprobarBloqueo(datos: EntradaPrecondicionTemporalEvento, motivo: string) {
  const antes = structuredClone(datos);
  let llamadas = 0;
  const observado = consumidorDePrueba(datos, {
    disponibilidadActual() { llamadas++; return true; },
    pagoVerificadoYAplicado() { llamadas++; return true; },
  });
  assert.equal(llamadas, 0, "un bloqueo no evalúa guardas posteriores");
  assert.deepEqual(datos, antes, "la evaluación no modifica su entrada");
  const resultado = observado.precondicion;
  assert.equal(resultado.estado, "bloqueada");
  if (resultado.estado !== "bloqueada") assert.fail();
  assert.equal(resultado.motivo, motivo);
  return resultado;
}

function comprobarDiagnostico(datos: EntradaPrecondicionTemporalEvento,
  objetivo: "evaluado" | "aceptado", estado: string) {
  const resultado = comprobarBloqueo(datos, `periodo-${objetivo}-no-acreditado`);
  assert.ok("diagnostico" in resultado);
  assert.equal(resultado.diagnostico.estado, estado);
  const fuente = objetivo === "evaluado" ? datos.periodoEvaluado : datos.condicionesAceptadas!.periodo;
  const nucleo = evaluarPeriodo(fuente);
  assert.equal(nucleo.estado, "no-acreditado");
  if (nucleo.estado !== "no-acreditado") assert.fail();
  assert.deepEqual(resultado.diagnostico.causas, nucleo.causas);
  return resultado.diagnostico;
}

for (const modalidad of ["salon", "recreo"] as const) {
  test(`A05-01: ${modalidad} válido con aceptación correspondiente`, () => {
    const datos = entrada();
    const id = { ...identidad(), modalidad };
    const resultado = evaluarPrecondicionTemporalEvento({ ...datos, identidad: id,
      condicionesAceptadas: { ...condiciones(), identidad: id } });
    assert.equal(resultado.estado, "habilitada-para-evaluar-guardas");
    if (resultado.estado !== "habilitada-para-evaluar-guardas") assert.fail();
    assert.equal(resultado.aceptacionId, "aceptacion-1");
    assert.equal(resultado.condicionesId, "condiciones-1");
    assert.deepEqual(resultado.periodoEvaluado.inicio, datos.periodoEvaluado.inicio);
    assert.deepEqual(resultado.periodoEvaluado.fin, datos.periodoEvaluado.fin);
    assert.deepEqual(Object.keys(resultado).sort(),
      ["aceptacionId", "condicionesId", "estado", "periodoEvaluado"]);
  });
}

const incompletos: readonly [string, EntradaPeriodo][] = [
  ["sin inicio", { ...periodo(), inicio: undefined }],
  ["sin fin", { ...periodo(), fin: undefined }],
  ["sin fecha inicial", { ...periodo(), inicio: { hora: { hora: 18, minuto: 0 } } }],
  ["sin hora inicial", { ...periodo(), inicio: { fecha: { anio: 2026, mes: 11, dia: 20 } } }],
  ["sin hora final", { ...periodo(), fin: { fecha: { anio: 2026, mes: 11, dia: 20 } } }],
  ["medianoche sin fecha final", { ...periodo(),
    inicio: { fecha: { anio: 2026, mes: 11, dia: 20 }, hora: { hora: 23, minuto: 0 } },
    fin: { hora: { hora: 1, minuto: 0 } } }],
];
for (const [nombre, periodoEvaluado] of incompletos) {
  test(`A05-02: ${nombre}`, () => {
    comprobarDiagnostico({ ...entrada(), periodoEvaluado }, "evaluado", "incompleto");
  });
}

for (const [caso, hora, causa] of [["A05-03", 18, "duracion-cero"],
  ["A05-04", 17, "extremos-invertidos"]] as const) {
  test(`${caso}: ${causa}`, () => {
    const periodoEvaluado = { ...periodo(), fin: {
      fecha: { anio: 2026, mes: 11, dia: 20 }, hora: { hora, minuto: 0 } } };
    const diagnostico = comprobarDiagnostico({ ...entrada(), periodoEvaluado }, "evaluado", "invalido");
    assert.deepEqual(diagnostico.causas, [{ tipo: causa }]);
  });
}

for (const estado of ["ambigua", "contradictoria", "sin-acreditar"] as const) {
  test(`A05-05: referencia ${estado}`, () => {
    const diagnostico = comprobarDiagnostico({ ...entrada(),
      periodoEvaluado: { ...periodo(), referencia: { estado } } }, "evaluado", "no-comparable");
    assert.deepEqual(diagnostico.causas, [{ tipo: "comparabilidad", causa: estado }]);
  });
}

test("A05-05: precedencia inválido, incompleto, no comparable y conservación de causas", () => {
  const parcial: EntradaPeriodo = { inicio: { fecha: { anio: 2026, mes: 2, dia: 30 } },
    referencia: { estado: "ambigua" } };
  comprobarDiagnostico({ ...entrada(), periodoEvaluado: parcial }, "evaluado", "invalido");
  comprobarDiagnostico({ ...entrada(), periodoEvaluado: { ...parcial,
    inicio: { fecha: { anio: 2026, mes: 2, dia: 28 } } } }, "evaluado", "incompleto");
  comprobarDiagnostico({ ...entrada(), periodoEvaluado: { ...periodo(), referencia: undefined } },
    "evaluado", "no-comparable");
});

test("A05-06: completar el período no acredita aceptación", () => {
  const resultado = comprobarBloqueo({ ...entrada(), condicionesAceptadas: undefined }, "aceptacion-ausente");
  assert.ok("periodoEvaluado" in resultado);
  assert.deepEqual(resultado.periodoEvaluado.inicio, periodo().inicio);
});

for (const [caso, campo, valor, motivo] of [
  ["A05-07", "solicitudId", "solicitud-2", "solicitud-distinta"],
  ["A05-08", "unidadId", "ambiente-2", "unidad-distinta"],
  ["A05-09", "clienteId", "cliente-2", "cliente-distinto"],
  ["A05-09", "modalidad", "recreo", "modalidad-distinta"],
] as const) {
  test(`${caso}: ${campo} distinto`, () => {
    comprobarBloqueo({ ...entrada(), condicionesAceptadas: { ...condiciones(),
      identidad: { ...identidad(), [campo]: valor } } }, motivo);
  });
}

const evidenciasInvalidas: readonly [string, Partial<CondicionesAceptadasEvento["evidencia"]>, string][] = [
  ["condiciones distintas", { condicionesId: "condiciones-2" }, "evidencia-inconsistente"],
  ["aceptacionId vacío", { aceptacionId: "" }, "evidencia-inconsistente"],
  ["aceptacionId blanco", { aceptacionId: " " }, "evidencia-inconsistente"],
  ["condicionesId vacío", { condicionesId: "" }, "evidencia-inconsistente"],
  ["cliente distinto", { clienteId: "cliente-2" }, "cliente-distinto"],
  ["cliente vacío", { clienteId: "" }, "cliente-distinto"],
  ["origen externo", { origen: "whatsapp" as "urbanpulse" }, "evidencia-inconsistente"],
];
for (const [nombre, cambios, motivo] of evidenciasInvalidas) {
  test(`A05-09: evidencia ${nombre}`, () => {
    comprobarBloqueo({ ...entrada(), condicionesAceptadas: { ...condiciones(),
      evidencia: { ...condiciones().evidencia, ...cambios } } }, motivo);
  });
}

for (const campo of ["solicitudId", "unidadId", "clienteId"] as const) {
  test(`A05-09: ${campo} vacío en ambas identidades no acredita correspondencia`, () => {
    const id = { ...identidad(), [campo]: "" };
    comprobarBloqueo({ ...entrada(), identidad: id, condicionesAceptadas: {
      ...condiciones(), identidad: id, evidencia: { ...condiciones().evidencia, clienteId: id.clienteId },
    } }, "evidencia-inconsistente");
  });
}

test("A05-09: ambas referencias de condiciones vacías o evidencia ausente", () => {
  comprobarBloqueo({ ...entrada(), condicionesAceptadas: { ...condiciones(), condicionesId: "",
    evidencia: { ...condiciones().evidencia, condicionesId: "" } } }, "evidencia-inconsistente");
  comprobarBloqueo({ ...entrada(), condicionesAceptadas: { ...condiciones(),
    evidencia: undefined } as unknown as CondicionesAceptadasEvento }, "evidencia-inconsistente");
});

for (const modalidad of ["cancha", "karaoke"] as const) {
  test(`A05-09: modalidad forzada ${modalidad} en ambas identidades`, () => {
    const id = { ...identidad(), modalidad } as unknown as IdentidadSolicitudEvento;
    comprobarBloqueo({ ...entrada(), identidad: id,
      condicionesAceptadas: { ...condiciones(), identidad: id } }, "evidencia-inconsistente");
  });
}

for (const [nombre, periodoAceptado] of incompletos) {
  test(`A05-10: período aceptado ${nombre}`, () => {
    comprobarDiagnostico({ ...entrada(), condicionesAceptadas: { ...condiciones(), periodo: periodoAceptado } },
      "aceptado", "incompleto");
  });
}

test("A05-10: período aceptado inválido y no comparable conservan diagnósticos", () => {
  comprobarDiagnostico({ ...entrada(), condicionesAceptadas: { ...condiciones(),
    periodo: { ...periodo(), fin: periodo().inicio } } }, "aceptado", "invalido");
  comprobarDiagnostico({ ...entrada(), condicionesAceptadas: { ...condiciones(),
    periodo: { ...periodo(), referencia: { estado: "ambigua" } } } }, "aceptado", "no-comparable");
});

for (const [caso, extremo, hora] of [["A05-11", "inicio", 19], ["A05-12", "fin", 23]] as const) {
  test(`${caso}: cambia ${extremo} aunque los períodos se solapen`, () => {
    comprobarBloqueo({ ...entrada(), periodoEvaluado: { ...periodo(), [extremo]: {
      fecha: { anio: 2026, mes: 11, dia: 20 }, hora: { hora, minuto: 0 },
    } } }, "periodo-distinto");
  });
}

test("A05-11/12: igualdad exacta incluye fecha y minuto de ambos extremos", () => {
  for (const extremo of ["inicio", "fin"] as const) {
    const original = periodo()[extremo]!;
    for (const nuevo of [{ ...original, hora: { ...original.hora!, minuto: 1 } },
      { ...original, fecha: { ...original.fecha!, dia: extremo === "inicio" ? 19 : 21 } }]) {
      comprobarBloqueo({ ...entrada(), periodoEvaluado: { ...periodo(), [extremo]: nuevo } }, "periodo-distinto");
    }
  }
});

for (const [caso, disponibilidad, pago, previa, esperado] of [
  ["A05-13", false, true, false, "disponibilidad-no-acreditada"],
  ["A05-14", true, false, false, "pago-no-verificado-y-aplicado"],
  ["A05-15", false, true, true, "disponibilidad-no-acreditada"],
] as const) {
  test(`${caso}: la habilitación conserva el impedimento ${esperado}`, () => {
    let consultas = 0;
    let pagos = 0;
    const resultado = consumidorDePrueba(entrada(), {
      disponibilidadActual() { consultas++; return disponibilidad; },
      pagoVerificadoYAplicado() { pagos++; return pago; },
    }, previa);
    assert.equal(resultado.precondicion.estado, "habilitada-para-evaluar-guardas");
    assert.deepEqual(resultado.impedimentos, [esperado]);
    assert.equal(consultas, 1);
    assert.equal(pagos, 1);
    assert.equal(resultado.consultaAnteriorFavorable, previa);
    assert.equal("reserva" in resultado, false);
  });
}

test("A05-14: pago aprobado sin verificación o sin aplicación sigue impedido", () => {
  for (const [verificado, aplicado] of [[false, false], [false, true], [true, false]]) {
    const pago = { aprobado: true, verificado, aplicado };
    const resultado = consumidorDePrueba(entrada(), {
      disponibilidadActual: () => true,
      pagoVerificadoYAplicado: () => pago.verificado && pago.aplicado,
    });
    assert.deepEqual(resultado.impedimentos, ["pago-no-verificado-y-aplicado"]);
  }
});

test("Flujo A04/A05: parcial → completo → aceptación correspondiente → guardas", async () => {
  const guardadas: unknown[] = [];
  const inicial = { ...identidad(), fechaEvento: { anio: 2026, mes: 11, dia: 20 },
    cantidadPersonas: 30, serviciosSolicitados: [] };
  const registro = await registrarSolicitudEvento(inicial, {
    async guardarNueva(solicitud) { guardadas.push(solicitud); return "guardada"; },
  });
  assert.equal(registro.estado, "registrada");
  assert.deepEqual(guardadas, [inicial]);
  comprobarDiagnostico({ identidad: identidad(), periodoEvaluado: {
    inicio: { fecha: inicial.fechaEvento } } }, "evaluado", "incompleto");
  comprobarBloqueo({ identidad: identidad(), periodoEvaluado: periodo() }, "aceptacion-ausente");
  let guardas = 0;
  const resultado = consumidorDePrueba(entrada(), {
    disponibilidadActual() { guardas++; return false; },
    pagoVerificadoYAplicado() { guardas++; return false; },
  });
  assert.equal(resultado.precondicion.estado, "habilitada-para-evaluar-guardas");
  assert.equal(guardas, 2);
  assert.deepEqual(resultado.impedimentos,
    ["disponibilidad-no-acreditada", "pago-no-verificado-y-aplicado"]);
  assert.deepEqual(guardadas, [inicial], "la coordinación no completa por inferencia la solicitud registrada");
});
