import test from "node:test";
import assert from "node:assert/strict";
import { agruparCanchasDiagrama } from "../src/modules/recursos/components/SpatialLayoutDiagram";
import {
  canchasSinEspacio,
  construirPayloadIncorporarCanchas,
  describirPendienteCancha,
} from "../src/modules/recursos/utils/canchasConfigAssistant";
import type { UX02EstadoCanchas } from "../src/modules/recursos/types/canchasUx02.https";

// Distribución real de la base de validación: dos independientes y una cancha completa con dos divisiones.
const UNIDADES = ["u-c2", "u-ga", "u-gb", "u-principal", "u-libre"];
const ASIGNACIONES = [
  { recursoId: "cancha-2", unidades: ["u-c2"] },
  { recursoId: "grande", unidades: ["u-ga", "u-gb"] },
  { recursoId: "grande-b", unidades: ["u-gb"] },
  { recursoId: "grande-a", unidades: ["u-ga"] },
  { recursoId: "principal", unidades: ["u-principal"] },
];

test("C1: el diagrama separa canchas independientes y agrupa las divisiones en su cancha completa", () => {
  const grupos = agruparCanchasDiagrama(UNIDADES, ASIGNACIONES);
  assert.deepEqual(grupos, [
    { recursoId: "grande", tipo: "divisible", unidades: ["u-ga", "u-gb"] },
    { recursoId: "cancha-2", tipo: "independiente", unidades: ["u-c2"] },
    { recursoId: "principal", tipo: "independiente", unidades: ["u-principal"] },
    { recursoId: null, tipo: "sin_asignar", unidades: ["u-libre"] },
  ]);
  // Cada espacio aparece una sola vez: la vista no duplica ni inventa canchas.
  assert.deepEqual(grupos.flatMap((g) => g.unidades).sort(), [...UNIDADES].sort());
});

test("C1: solo independientes producen una superficie por cancha", () => {
  const grupos = agruparCanchasDiagrama(["a", "b"], [{ recursoId: "x", unidades: ["a"] }, { recursoId: "y", unidades: ["b"] }]);
  assert.deepEqual(grupos.map((g) => [g.recursoId, g.tipo]), [["x", "independiente"], ["y", "independiente"]]);
});

test("C1: canchas sin espacio se incorporan como independientes con la declaración del titular", () => {
  const estado = {
    canchas: [
      { recursoId: "c2", nombre: "Cancha 2", activo: true, tipo: "independiente", pendientes: [] },
      { recursoId: "nueva", nombre: "Cancha Nueva", activo: true, tipo: "independiente", pendientes: ["asignacion_espacial"] },
    ],
  } as unknown as Pick<UX02EstadoCanchas, "canchas">;
  assert.deepEqual(canchasSinEspacio(estado), [{ recursoId: "nueva", nombre: "Cancha Nueva" }]);
  assert.deepEqual(canchasSinEspacio(null), []);
  assert.deepEqual(construirPayloadIncorporarCanchas(3), {
    revisionEsperada: 3,
    altas: [],
    divisiones: [],
    activar: [],
    declaracion: { tipo: "sin_compromisos_pendientes", compromisos: [] },
  });
  assert.equal(describirPendienteCancha("asignacion_espacial"), "Sin espacio en la distribución");
});
