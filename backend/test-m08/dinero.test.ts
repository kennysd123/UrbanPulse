import assert from "node:assert/strict";
import { test } from "node:test";
import { fijarImportes, MAXIMO_CENTIMOS, pendienteTrasAplicar, sumarCentimos } from "../src/pagos/dominio/dinero.js";

const total = { modo: "total" } as const;
const fijo = (centimos: number) => ({ modo: "adelanto", adelanto: { tipo: "fijo", centimos } }) as const;
const porcentaje = (puntosBasicos: number) =>
  ({ modo: "adelanto", adelanto: { tipo: "porcentual", puntosBasicos } }) as const;

test("R1-01 total obligatorio y rango técnico", () => {
  assert.equal(fijarImportes("PEN", 1, total, "total").requeridoCentimos, 1);
  assert.equal(fijarImportes("PEN", MAXIMO_CENTIMOS, total, "total").totalCentimos, MAXIMO_CENTIMOS);
  assert.throws(() => fijarImportes("PEN", 1, total, "adelanto"), { message: "invalido" });
});

test("R1-02 adelanto fijo obligatorio y elección autorizada", () => {
  assert.equal(fijarImportes("PEN", 10_000, fijo(2500), "adelanto").requeridoCentimos, 2500);
  assert.throws(() => fijarImportes("PEN", 10_000, fijo(2500), "total"), { message: "invalido" });
  const eleccion = { ...fijo(2500), modo: "eleccion" } as const;
  assert.equal(fijarImportes("PEN", 10_000, eleccion, "total").adelantoCentimos, 2500);
  assert.equal(fijarImportes("PEN", 10_000, eleccion, "adelanto").requeridoCentimos, 2500);
});

test("R1-05 porcentaje exacto y mitades hacia arriba; producto intermedio fuera de Number seguro", () => {
  assert.equal(fijarImportes("PEN", 101, porcentaje(5000), "adelanto").requeridoCentimos, 51);
  assert.equal(pendienteTrasAplicar(101, 51), 50);
  assert.equal(fijarImportes("PEN", 5000, porcentaje(1), "adelanto").requeridoCentimos, 1);
  assert.equal(fijarImportes("PEN", MAXIMO_CENTIMOS, porcentaje(5000), "adelanto").requeridoCentimos,
    4_503_599_627_370_496);
  assert.equal(fijarImportes("PEN", MAXIMO_CENTIMOS, porcentaje(10_000), "adelanto").requeridoCentimos,
    MAXIMO_CENTIMOS);
});

test("R1-06 rechaza negativos, cero, fracciones, moneda, escala, excedentes y suma fuera de rango", () => {
  for (const monto of [-1, 0, 0.5, Number.NaN, Number.POSITIVE_INFINITY, MAXIMO_CENTIMOS + 1]) {
    assert.throws(() => fijarImportes("PEN", monto, total, "total"), { message: "invalido" });
  }
  for (const puntos of [0, 1.5, 10_001]) {
    assert.throws(() => fijarImportes("PEN", 101, porcentaje(puntos), "adelanto"), { message: "invalido" });
  }
  assert.throws(() => fijarImportes("PEN", 99, fijo(100), "adelanto"), { message: "invalido" });
  assert.throws(() => fijarImportes("PEN", 1, porcentaje(1), "adelanto"), { message: "invalido" });
  assert.throws(() => fijarImportes("USD", 1, total, "total"), { message: "invalido" });
  assert.throws(() => sumarCentimos([MAXIMO_CENTIMOS, 1]), { message: "invalido" });
  assert.equal(sumarCentimos([MAXIMO_CENTIMOS - 1, 1]), MAXIMO_CENTIMOS);
});

test("R1-07 conserva la opción al aplicar un adelanto igual al total", () => {
  const importes = fijarImportes("PEN", 800, fijo(800), "adelanto");
  assert.equal(importes.opcion, "adelanto");
  assert.equal(pendienteTrasAplicar(importes.totalCentimos, importes.requeridoCentimos), 0);
});
