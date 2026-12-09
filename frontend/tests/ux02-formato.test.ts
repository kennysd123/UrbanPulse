import test from "node:test";
import assert from "node:assert/strict";
import {
  formatearFecha,
  formatearFechaHora,
  formatearFechaLarga,
  formatearFechaRelativa,
  formatearHora,
  formatearRangoHoras,
  obtenerFechaCivilLima,
} from "../src/shared/format/fechaHora";

test("formatearFecha y formatearFechaLarga no interpretan fecha civil como UTC", () => {
  assert.equal(obtenerFechaCivilLima("2026-12-09"), "2026-12-09");
  assert.equal(formatearFecha("2026-12-09"), "9 de diciembre de 2026");
  assert.equal(formatearFechaLarga("2026-12-09"), "Miércoles, 9 de diciembre de 2026");

  // Timestamp UTC que en America/Lima (-05:00) aún corresponde al 9 de diciembre a las 11:30 PM
  assert.equal(obtenerFechaCivilLima("2026-12-10T04:30:00Z"), "2026-12-09");
  assert.equal(formatearFecha("2026-12-10T04:30:00Z"), "9 de diciembre de 2026");
});

test("formatearFechaRelativa distingue Hoy, Mañana y fechas posteriores", () => {
  const ref = "2026-12-09";
  assert.equal(formatearFechaRelativa("2026-12-09", ref), "Hoy, 9 de diciembre");
  assert.equal(formatearFechaRelativa("2026-12-10", ref), "Mañana, 10 de diciembre");
  assert.equal(formatearFechaRelativa("2026-12-11", ref), "Viernes, 11 de diciembre");
  assert.equal(formatearFechaRelativa("2027-01-05", ref), "Martes, 5 de enero de 2027");
});

test("formatearHora convierte correctamente AM/PM, mediodía, medianoche y 24:00 sin segundos", () => {
  assert.equal(formatearHora("06:00"), "6:00 AM");
  assert.equal(formatearHora("06:00:45"), "6:00 AM");
  assert.equal(formatearHora("12:00"), "12:00 PM");
  assert.equal(formatearHora("18:00"), "6:00 PM");
  assert.equal(formatearHora("23:00"), "11:00 PM");
  assert.equal(formatearHora("00:00"), "12:00 AM");
  assert.equal(formatearHora("24:00"), "12:00 AM");
  assert.equal(formatearHora("2026-12-09T24:00:00"), "12:00 AM");
});

test("formatearRangoHoras maneja rangos normales, fin 24:00 y cruce de medianoche", () => {
  assert.equal(formatearRangoHoras("18:00", "20:00"), "6:00 PM – 8:00 PM");
  assert.equal(
    formatearRangoHoras("2026-12-09T18:00:00", "2026-12-09T20:00:00"),
    "6:00 PM – 8:00 PM",
  );
  // Fin de jornada 24:00 / 00:00 del día siguiente conserva la fecha correcta
  assert.equal(
    formatearRangoHoras("23:00", "24:00"),
    "11:00 PM – 12:00 AM (día siguiente)",
  );
  assert.equal(
    formatearRangoHoras("2026-12-09T23:00:00", "2026-12-09T24:00:00"),
    "11:00 PM – 12:00 AM (10 de diciembre)",
  );
  assert.equal(
    formatearRangoHoras("2026-12-09T23:00:00", "2026-12-10T00:00:00"),
    "11:00 PM – 12:00 AM (10 de diciembre)",
  );
  // Reserva que atraviesa medianoche más allá de las 12:00 AM
  assert.equal(
    formatearRangoHoras("2026-12-09T23:00:00", "2026-12-10T01:00:00"),
    "11:00 PM – 1:00 AM (10 de diciembre)",
  );
});

test("formatearFechaHora combina fecha y hora en 12h sin segundos", () => {
  assert.equal(
    formatearFechaHora("2026-12-09T18:30:00"),
    "9 de diciembre de 2026 · 6:30 PM",
  );
});
