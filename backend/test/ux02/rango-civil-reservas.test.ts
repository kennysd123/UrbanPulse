// DH-UX02-04 · Regla pura del rango civil de Lima para los filtros de Reservas del propietario.

import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_FECHAS_RANGO_RESERVAS, rangoCivilReservas } from "../../src/reservas/dominio/rango-civil-reservas.js";

test("Rango civil: medianoche explícita en America/Lima y límites de 1 a 31 fechas", () => {
  assert.equal(MAX_FECHAS_RANGO_RESERVAS, 31);
  assert.equal(rangoCivilReservas(undefined, undefined), null);
  const dia = rangoCivilReservas("2026-12-06", "2026-12-06");
  assert.deepEqual(dia, { desde: "2026-12-06", hasta: "2026-12-06",
    inicioMs: Date.UTC(2026, 11, 6, 5), finMs: Date.UTC(2026, 11, 7, 5) });
  // Una Reserva de 23:00 a 01:00 intersecta ambas fechas civiles; una que termina a medianoche, solo la primera.
  const cruce = { inicio: Date.UTC(2026, 11, 7, 4), fin: Date.UTC(2026, 11, 7, 6) };
  const intersecta = (r: { inicioMs: number; finMs: number }, u: { inicio: number; fin: number }) => u.inicio < r.finMs && u.fin > r.inicioMs;
  assert.equal(intersecta(dia!, cruce), true);
  assert.equal(intersecta(rangoCivilReservas("2026-12-07", "2026-12-07")!, cruce), true);
  assert.equal(intersecta(rangoCivilReservas("2026-12-07", "2026-12-07")!, { inicio: Date.UTC(2026, 11, 7, 4), fin: Date.UTC(2026, 11, 7, 5) }), false);
  // Solo `desde` equivale a 31 fechas; cambio de año.
  assert.deepEqual(rangoCivilReservas("2026-12-15", undefined), { desde: "2026-12-15", hasta: "2027-01-14",
    inicioMs: Date.UTC(2026, 11, 15, 5), finMs: Date.UTC(2027, 0, 15, 5) });
  assert.ok(rangoCivilReservas("2026-12-01", "2026-12-31"));
  for (const [desde, hasta] of [[undefined, "2026-12-06"], ["2026-12-01", "2027-01-01"], ["2026-12-07", "2026-12-06"],
    ["2026-02-30", undefined], ["2026-12-06", "2026-13-01"], ["06-12-2026", undefined]] as const) {
    assert.equal(rangoCivilReservas(desde, hasta), undefined, `${desde}..${hasta}`);
  }
});
