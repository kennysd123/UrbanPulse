import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldRedirectToOnlyEstablishment } from "../src/modules/disponibilidad/utils/availabilityPagination.ts";

const primeraCompleta = {
  limite: 20,
  desplazamiento: 0,
  hayMas: false,
  siguienteDesplazamiento: null,
  limiteNavegacionAlcanzado: false,
};
const parcial = { ...primeraCompleta, hayMas: true, siguienteDesplazamiento: 20 };

const casos = [
  ["colección completa sin compatibles", primeraCompleta, 0, false],
  ["colección completa con un compatible", primeraCompleta, 1, true],
  ["página parcial con un compatible", parcial, 1, false],
  ["página parcial sin compatibles", parcial, 0, false],
  ["límite de navegación señalado en la primera página", { ...primeraCompleta, limiteNavegacionAlcanzado: true }, 1, false],
  ["página posterior a la primera", { ...primeraCompleta, desplazamiento: 20 }, 1, false],
  ["colección completa con varios compatibles", primeraCompleta, 2, false],
];

for (const [nombre, navegacion, compatibles, esperado] of casos) {
  test(nombre, () => {
    assert.equal(shouldRedirectToOnlyEstablishment(navegacion, compatibles), esperado);
  });
}
