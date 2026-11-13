import assert from "node:assert/strict";
import { test } from "node:test";
import { interseccionTemporal } from "../../../src/disponibilidad/dominio/interseccion-temporal.js";
import { evaluarPeriodo } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import type {
  EntradaPeriodo,
  ExtremoCompleto,
} from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";

const lima = { estado: "acreditada", zona: REFERENCIA_FUNCIONAL } as const;

function extremo(hora: number, minuto: number, dia = 12): ExtremoCompleto {
  return { fecha: { anio: 2026, mes: 11, dia }, hora: { hora, minuto } };
}

function entrada(inicio: ExtremoCompleto, fin: ExtremoCompleto): EntradaPeriodo {
  return { inicio, fin, referencia: lima };
}

function valido(valor: EntradaPeriodo) {
  const resultado = evaluarPeriodo(valor);
  if (resultado.estado !== "valido") {
    assert.fail(`Se esperaba un periodo válido: ${JSON.stringify(resultado)}`);
  }
  return resultado.periodo;
}

test("F1-01 · cancha: bloques adyacentes de duración distinta", () => {
  const a = valido(entrada(extremo(9, 0), extremo(10, 0)));
  const b = valido(entrada(extremo(10, 0), extremo(11, 30)));

  assert.deepEqual(interseccionTemporal(a, b), { tipo: "sin-cruce" });
  assert.deepEqual(interseccionTemporal(b, a), { tipo: "sin-cruce" });
});

test("F1-02 · karaoke: cruce interior con ambos extremos explícitos", () => {
  const a = valido(entrada(extremo(19, 0), extremo(21, 0)));
  const b = valido(entrada(extremo(20, 30), extremo(22, 0)));

  assert.deepEqual(interseccionTemporal(a, b), {
    tipo: "cruce",
    inicio: extremo(20, 30),
    fin: extremo(21, 0),
  });
});

test("F1-03a · referencia ambigua", () => {
  const base = entrada(extremo(9, 0), extremo(10, 0));

  assert.deepEqual(evaluarPeriodo({ ...base, referencia: { estado: "ambigua" } }), {
    estado: "no-acreditado",
    causas: [{ tipo: "comparabilidad", causa: "ambigua" }],
  });
});

test("F1-03b · referencia contradictoria", () => {
  const base = entrada(extremo(9, 0), extremo(10, 0));

  assert.deepEqual(
    evaluarPeriodo({ ...base, referencia: { estado: "contradictoria" } }),
    {
      estado: "no-acreditado",
      causas: [{ tipo: "comparabilidad", causa: "contradictoria" }],
    },
  );
});

test("F1-04 · duración cero", () => {
  assert.deepEqual(evaluarPeriodo(entrada(extremo(10, 0), extremo(10, 0))), {
    estado: "no-acreditado",
    causas: [{ tipo: "duracion-cero" }],
  });
});

test("F1-05 · extremos invertidos, sin reordenación", () => {
  const valor = entrada(extremo(11, 0), extremo(10, 0));

  assert.deepEqual(evaluarPeriodo(valor), {
    estado: "no-acreditado",
    causas: [{ tipo: "extremos-invertidos" }],
  });
  assert.deepEqual(valor.inicio, extremo(11, 0));
  assert.deepEqual(valor.fin, extremo(10, 0));
});

test("F1-06 · medianoche con fecha final explícita", () => {
  const resultado = valido(entrada(extremo(23, 0), extremo(1, 0, 13)));

  assert.deepEqual(resultado.inicio, extremo(23, 0));
  assert.deepEqual(resultado.fin, extremo(1, 0, 13));
});

test("F1-07 · medianoche sin fecha final", () => {
  const valor: EntradaPeriodo = {
    inicio: extremo(23, 0),
    fin: { hora: { hora: 1, minuto: 0 } },
    referencia: lima,
  };

  assert.deepEqual(evaluarPeriodo(valor), {
    estado: "no-acreditado",
    causas: [{ tipo: "dato-ausente", extremo: "fin", campo: "fecha" }],
  });
  assert.equal(valor.fin?.fecha, undefined);
});

test("C-F1-01 · America/Lima explícita y acreditada", () => {
  const valor = entrada(extremo(9, 0), extremo(10, 0));

  assert.equal(valido(valor).referencia, "America/Lima");
  assert.deepEqual(evaluarPeriodo({ ...valor, referencia: undefined }), {
    estado: "no-acreditado",
    causas: [{ tipo: "comparabilidad", causa: "sin-acreditar" }],
  });
});

test("C-F1-02 · referencia funcional conservada con el proceso en UTC", () => {
  assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, "UTC");

  const a = valido(entrada(extremo(23, 0), extremo(1, 0, 13)));
  const b = valido(entrada(extremo(0, 30, 13), extremo(2, 0, 13)));

  assert.equal(a.referencia, "America/Lima");
  assert.deepEqual(interseccionTemporal(a, b), {
    tipo: "cruce",
    inicio: extremo(0, 30, 13),
    fin: extremo(1, 0, 13),
  });
});
