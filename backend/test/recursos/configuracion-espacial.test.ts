import assert from "node:assert/strict";
import { test } from "node:test";
import { componerAsignaciones, resolverComposicion } from "../../src/recursos/dominio/configuracion-espacial.js";

const composicion = [
  { recursoId: "A", unidades: ["a"] },
  { recursoId: "B", unidades: ["b"] },
  { recursoId: "C", unidades: ["b", "a"] },
  { recursoId: "D", unidades: ["d"] },
];
const recursos = new Set(["A", "B", "C", "D"]);
const unidades = new Set(["a", "b", "d"]);

test("normaliza composiciones compartidas e independientes sin perder identidades", () => {
  assert.deepEqual(componerAsignaciones(composicion, recursos, unidades), [
    { recursoId: "A", unidades: ["a"] },
    { recursoId: "B", unidades: ["b"] },
    { recursoId: "C", unidades: ["a", "b"] },
    { recursoId: "D", unidades: ["d"] },
  ]);
});

test("rechaza composiciones incompletas, referencias ajenas y asignaciones duplicadas", () => {
  const primeras = composicion.slice(0, 3);
  assert.equal(componerAsignaciones(primeras, recursos, unidades), undefined);
  assert.equal(componerAsignaciones([...primeras, { recursoId: "D", unidades: ["ajena"] }], recursos, unidades), undefined);
  assert.equal(componerAsignaciones([...primeras, { recursoId: "D", unidades: ["d", "d"] }], recursos, unidades), undefined);
  assert.equal(componerAsignaciones([...primeras, composicion[0]], recursos, unidades), undefined);
});

test("exige una revisión única para el intervalo semiabierto completo", () => {
  const versiones = [{ revision: 1, desde: 10, asignaciones: composicion },
    { revision: 2, desde: 20, asignaciones: composicion }];
  assert.deepEqual(resolverComposicion(versiones, "A", 12, 20), { revision: 1, unidades: ["a"] });
  assert.deepEqual(resolverComposicion(versiones, "A", 20, 30), { revision: 2, unidades: ["a"] });
  assert.equal(resolverComposicion(versiones, "A", 19, 21), undefined);
  assert.equal(resolverComposicion([...versiones, { ...versiones[1], revision: 3 }], "A", 20, 21), undefined);
});
