import assert from "node:assert/strict";
import { test } from "node:test";
import { acreditarAmbito, seleccionarBloques, type AutoridadesEnsayo } from "../../src/reservas/dominio/seleccion-gras-ensayo.js";
import { autoridad, peticion } from "./fixtures/datos-ensayo-gras.js";

for (const cantidad of [1, 5, 6]) {
  test(`selección continua de ${cantidad} horas`, () => {
    const p = peticion("C", 0, cantidad);
    const resultado = seleccionarBloques(p)!;
    assert.equal(resultado.periodo.fin - resultado.periodo.inicio, cantidad * 60);
    const espacio = acreditarAmbito(p, resultado, autoridad("C"));
    assert.deepEqual(espacio?.unidades, ["a", "b"]);
  });
}

test("duplicados, huecos, mezcla, bloque parcial y fecha inexistente", () => {
  const p = peticion("A", 0, 3);
  const [a, b, c] = p.bloques;
  for (const bloques of [[a, a], [a, c], [a, { ...b, recurso: "B" }], [{ ...a, fin: { ...a.fin, hora: "20:30" } }],
    [{ ...a, inicio: { ...a.inicio, fecha: "2026-02-29" } }]]) {
    assert.equal(seleccionarBloques({ ...p, bloques }), undefined);
  }
});

test("medianoche, adyacencia y cambio de revisión", () => {
  const p = peticion("A", 3, 2);
  const s = seleccionarBloques(p)!;
  assert.equal(p.bloques[0].inicio.fecha, "2026-12-04");
  assert.equal(p.bloques[1].inicio.fecha, "2026-12-05");
  assert.equal(s.periodo.fin - s.periodo.inicio, 120);
  assert.deepEqual(acreditarAmbito(p, s, autoridad("A"))?.revisionesHorario, ["horario-1", "horario-2"]);
  assert.equal(seleccionarBloques(peticion("A", 5, 1))!.periodo.inicio, s.periodo.fin);
  const autorizada = autoridad("A");
  assert.equal(acreditarAmbito(p, s, { ...autorizada, horario: autorizada.horario.slice(0, 4) }), undefined);
});

test("canonicalización ignora permutación, conserva precondición y solo admite identidad experimental", () => {
  const p = peticion("A", 0, 2);
  const s = seleccionarBloques(p)!;
  assert.equal(seleccionarBloques({ ...p, bloques: [...p.bloques].reverse() })?.canonica, s.canonica);
  assert.notEqual(seleccionarBloques({ ...p, revisionEspacio: "espacio-1" })?.canonica, s.canonica);
  assert.equal(seleccionarBloques({ ...p, actor: "../operativo" }), undefined);
});

test("autoridad espacial y horaria falla cerrada ante revisión ambigua, unidad ajena o cobertura desconocida", () => {
  const p = peticion("C", 3, 2);
  const s = seleccionarBloques(p)!;
  const a = autoridad("C");
  const [composicion] = a.composiciones;
  const variantes: (AutoridadesEnsayo | undefined)[] = [
    undefined, { ...a, cobertura: undefined }, { ...a, cobertura: { inicio: s.periodo.inicio, fin: s.periodo.fin - 60 } },
    { ...a, recurso: "A" }, { ...a, ambito: "otro" },
    { ...a, composiciones: [...a.composiciones, { ...composicion, revision: "espacio-2" }] },
    { ...a, composiciones: [{ ...composicion, completa: false }] },
    { ...a, composiciones: [{ ...composicion, ambito: "otro" }] },
    { ...a, composiciones: [{ ...composicion, unidades: [] }] },
    { ...a, composiciones: [{ ...composicion, unidades: ["a", "a"] }] },
    { ...a, composiciones: [{ ...composicion, unidades: ["a", "ajena"] }] },
    { ...a, inventario: a.inventario.map(u => ({ ...u, ambito: "otro" })) },
    { ...a, horario: [...a.horario, { ...a.horario[3], revision: "ambigua" }] },
  ];
  for (const variante of variantes) assert.equal(acreditarAmbito(p, s, variante), undefined);
  assert.deepEqual(acreditarAmbito(p, s, { ...a, composiciones: [{ ...composicion, revision: "espacio-2" }] })?.unidades, ["a", "b"]);
});
