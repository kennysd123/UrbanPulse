import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildClaveBloque,
  isContiguousGrasSelection,
  parseClaveBloque,
} from "../src/modules/disponibilidad/api/operacionesGras.https.api";
import {
  centimosToSolesInput,
  formatAdelantoResumen,
  formatCentimosSoles,
  formatLimaReadable,
  formatModalidadPagoLabel,
  pbToPorcentajeInput,
  porcentajeInputToPb,
  solesInputToCentimos,
} from "../src/modules/establecimientos/api/politicaComercialGras.https.api";

test("A5.2 selección Gras: acepta 1 bloque, 24 bloques y cruce de medianoche; rechaza >24, duplicados, huecos y otro recurso", () => {
  assert.equal(isContiguousGrasSelection([]), false);
  assert.equal(isContiguousGrasSelection([buildClaveBloque("rec1", "2026-12-10", 10)]), true);

  const twentyFour = Array.from({ length: 24 }, (_, i) => buildClaveBloque("rec1", "2026-12-10", i));
  assert.equal(isContiguousGrasSelection(twentyFour), true);

  const twentyFive = [...twentyFour, buildClaveBloque("rec1", "2026-12-11", 0)];
  assert.equal(isContiguousGrasSelection(twentyFive), false);

  assert.equal(
    isContiguousGrasSelection([
      buildClaveBloque("rec1", "2026-12-10", 22),
      buildClaveBloque("rec1", "2026-12-10", 23),
      buildClaveBloque("rec1", "2026-12-11", 0),
      buildClaveBloque("rec1", "2026-12-11", 1),
    ]),
    true,
  );

  assert.equal(
    isContiguousGrasSelection([
      buildClaveBloque("rec1", "2026-12-10", 10),
      buildClaveBloque("rec1", "2026-12-10", 12),
    ]),
    false,
  );

  assert.equal(
    isContiguousGrasSelection([
      buildClaveBloque("rec1", "2026-12-10", 10),
      buildClaveBloque("rec1", "2026-12-10", 10),
    ]),
    false,
  );

  assert.equal(
    isContiguousGrasSelection([
      buildClaveBloque("rec1", "2026-12-10", 10),
      buildClaveBloque("rec2", "2026-12-10", 11),
    ]),
    false,
  );

  assert.deepEqual(parseClaveBloque("g1.rec1.2026-12-10.23"), {
    recursoId: "rec1",
    fecha: "2026-12-10",
    hora: 23,
  });
  assert.equal(parseClaveBloque("invalida"), null);
});

test("A5.2 conversión monetaria exacta Soles ↔ céntimos y porcentajes sin punto flotante", () => {
  assert.equal(solesInputToCentimos("50"), 5000);
  assert.equal(solesInputToCentimos("50.00"), 5000);
  assert.equal(solesInputToCentimos("19.99"), 1999);
  assert.equal(solesInputToCentimos("30,5"), 3050);
  assert.equal(solesInputToCentimos("0.01"), 1);
  assert.equal(solesInputToCentimos("0"), null);
  assert.equal(solesInputToCentimos("-10"), null);
  assert.equal(solesInputToCentimos("10.123"), null);
  assert.equal(solesInputToCentimos("abc"), null);

  assert.equal(centimosToSolesInput(5000), "50.00");
  assert.equal(centimosToSolesInput(1999), "19.99");
  assert.equal(centimosToSolesInput(5), "0.05");

  assert.equal(porcentajeInputToPb("50"), 5000);
  assert.equal(porcentajeInputToPb("12.5"), 1250);
  assert.equal(porcentajeInputToPb("100"), 10000);
  assert.equal(porcentajeInputToPb("100.01"), null);
  assert.equal(porcentajeInputToPb("0"), null);
  assert.equal(pbToPorcentajeInput(5000), "50");
  assert.equal(pbToPorcentajeInput(1250), "12.50");

  assert.equal(formatCentimosSoles(0), "S/ 0.00");
  assert.equal(formatCentimosSoles(5000), "S/ 50.00");
  assert.equal(formatCentimosSoles(3055), "S/ 30.55");
  assert.equal(formatAdelantoResumen(null), "Sin adelanto");
  assert.equal(formatAdelantoResumen({ tipo: "fijo", valor: 3000 }), "Fijo (S/ 30.00)");
  assert.equal(formatAdelantoResumen({ tipo: "porcentaje_pb", valor: 5000 }), "Porcentaje (50%)");
  assert.equal(formatModalidadPagoLabel("eleccion"), "Adelanto o pago total");
  assert.match(formatLimaReadable("2026-12-06T13:00:00.000Z"), /hora de Lima/);
});
