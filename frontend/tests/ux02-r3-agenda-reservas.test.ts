// UX02 R3: agenda centralizada (OBS-VP-10/11), bloqueo de horarios (OBS-VP-02) e identificación de Reservas (OBS-VP-09).
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  entradasEnConflicto,
  explicarBloqueoHorario,
  explicarConflicto,
  ordenarCanchasAgenda,
  proyectarAgenda,
  rangoHorasCivil,
} from "../src/modules/disponibilidad/utils/agendaOperativa";
import type { AgendaCancha, AgendaEntrada } from "../src/modules/disponibilidad/types/ocupaciones.https";
import {
  coordenadasReserva,
  formatDuracionReserva,
  nombreCanchaReserva,
  referenciaCortaReserva,
} from "../src/modules/reservas/utils/identificacionReserva";
import { UbicacionReserva } from "../src/modules/reservas/components/UbicacionReserva";

const periodo = (inicio: string, fin: string) => ({ inicio, fin, zona: "America/Lima" as const });
const CANCHAS: AgendaCancha[] = [
  { recursoId: "c2", nombre: "Cancha 2", activo: true, tipo: "independiente" },
  { recursoId: "gb", nombre: "Cancha Grande B", activo: true, tipo: "division", completaId: "g" },
  { recursoId: "p", nombre: "Cancha Principal", activo: true, tipo: "independiente" },
  { recursoId: "g", nombre: "Cancha Grande", activo: true, tipo: "completa", divisiones: ["gb", "ga"] },
  { recursoId: "ga", nombre: "Cancha Grande A", activo: true, tipo: "division", completaId: "g" },
];
const RESERVA_A: AgendaEntrada = {
  origen: "reserva_urbanpulse", recursoId: "ga", reservaId: "r-1",
  periodo: periodo("2026-12-10T10:00:00", "2026-12-10T12:00:00"), canchasRelacionadas: ["g"],
};
const MANT_P: AgendaEntrada = {
  origen: "restriccion", recursoId: "p", categoria: "mantenimiento", ocupacionId: "o-1", revision: 1,
  periodo: periodo("2026-12-10T08:00:00", "2026-12-10T09:00:00"), canchasRelacionadas: [],
};

test("agenda: todas las canchas, cancha completa seguida de sus divisiones e independientes separadas", () => {
  const orden = ordenarCanchasAgenda(CANCHAS).map((x) => [x.cancha.nombre, x.grupo]);
  assert.deepEqual(orden, [
    ["Cancha Grande", "g"], ["Cancha Grande A", "g"], ["Cancha Grande B", "g"],
    ["Cancha 2", null], ["Cancha Principal", null],
  ]);
});

test("agenda: una reserva en A se dibuja en A y como uso compartido en la completa, no en B ni en otras canchas", () => {
  const bloques = proyectarAgenda([RESERVA_A, MANT_P], "2026-12-10T00:00:00", "2026-12-10T23:59:59", ["g", "ga", "gb", "c2", "p"]);
  const resumen = bloques.map((b) => [b.recursoId, b.entrada.origen, b.relacionada]);
  assert.deepEqual(resumen, [
    ["ga", "reserva_urbanpulse", false],
    ["g", "reserva_urbanpulse", true],
    ["p", "restriccion", false],
  ]);
  assert.equal(bloques.filter((b) => !b.relacionada).length, 2, "los bloques derivados no cuentan como ocupaciones");
});

test("agenda: horas en 12 h, mediodía, medianoche y cruce de fecha", () => {
  assert.equal(rangoHorasCivil("2026-12-10T08:00:00", "2026-12-10T09:00:00"), "8:00 AM – 9:00 AM");
  assert.equal(rangoHorasCivil("2026-12-10T12:00:00", "2026-12-10T13:00:00"), "12:00 PM – 1:00 PM");
  const cruce = rangoHorasCivil("2026-12-10T22:30:00", "2026-12-11T01:00:00");
  assert.match(cruce, /^10:30 PM – .*11 de diciembre.*, 1:00 AM$/);
  assert.doesNotMatch(cruce, /:\d{2}:\d{2}/, "sin segundos");
});

test("OBS-VP-11: conflicto explicado con la reserva que lo causa, también por espacio compartido", () => {
  const nombres = Object.fromEntries(CANCHAS.map((c) => [c.recursoId, c.nombre]));
  const enP = entradasEnConflicto([MANT_P, RESERVA_A], "p", "2026-12-10T08:00:00", "2026-12-10T10:00:00");
  assert.deepEqual(enP, [MANT_P]);
  const sobreReserva: AgendaEntrada = { ...RESERVA_A, recursoId: "p", canchasRelacionadas: [],
    periodo: periodo("2026-12-10T08:00:00", "2026-12-10T09:00:00") };
  assert.equal(
    explicarConflicto("este mantenimiento", [sobreReserva], "p", nombres),
    "No se puede registrar este mantenimiento. La cancha tiene una reserva confirmada entre las 8:00 AM y las 9:00 AM. Selecciona otro horario.",
  );
  const enCompleta = entradasEnConflicto([RESERVA_A], "g", "2026-12-10T11:00:00", "2026-12-10T13:00:00");
  assert.match(explicarConflicto("este mantenimiento", enCompleta, "g", nombres), /en Cancha Grande A \(comparte espacio\)/);
  assert.deepEqual(entradasEnConflicto([RESERVA_A], "gb", "2026-12-10T10:00:00", "2026-12-10T12:00:00"), [],
    "la otra división no está en conflicto");
  assert.deepEqual(entradasEnConflicto([MANT_P], "p", "2026-12-10T09:00:00", "2026-12-10T10:00:00"), [],
    "consecutivo sin solapamiento");
});

test("OBS-VP-02: el rechazo del horario distingue compromisos desde hoy de la validación técnica pendiente", () => {
  const nombres = { p: "Cancha Principal" };
  const conCompromisos = explicarBloqueoHorario({ total: 2, completo: true, proximos: [MANT_P] }, nombres);
  assert.equal(conCompromisos.motivo, "compromisos");
  assert.match(conCompromisos.texto, /\(2 registros\)/);
  assert.match(conCompromisos.texto, /El más próximo: Mantenimiento en Cancha Principal, .*8:00 AM – 9:00 AM/);
  const sinCompromisos = explicarBloqueoHorario({ total: 0, completo: true, proximos: [] }, nombres);
  assert.equal(sinCompromisos.motivo, "validacion");
  assert.match(sinCompromisos.texto, /validación técnica/);
  assert.doesNotMatch(sinCompromisos.texto + conCompromisos.texto, /cobertura acreditada|OBS01|huella/i);
});

const DISTRITOS: Record<string, string> = { ayacucho: "Ayacucho" };
const formatoDistrito = (d: string) => DISTRITOS[d] ?? d;

const IDENT = {
  fuente: "datos_actuales" as const,
  recurso: { nombre: "Cancha Principal", activo: true },
  establecimiento: { nombre: "Complejo Huamanga", distrito: "ayacucho", direccion: "Jr. Lima 123", referencia: "Frente al parque",
    coordenadas: { latitud: -13.16, longitud: -74.22 } },
};

test("OBS-VP-09: identificación, duración y referencia abreviada sin inventar datos", () => {
  assert.equal(nombreCanchaReserva(IDENT), "Cancha Principal");
  assert.equal(nombreCanchaReserva(null), "Cancha reservada");
  assert.equal(formatDuracionReserva("2026-12-10T13:00:00.000Z", "2026-12-10T14:00:00.000Z"), "1 hora");
  assert.equal(formatDuracionReserva("2026-12-10T13:00:00.000Z", "2026-12-10T15:30:00.000Z"), "2 h 30 min");
  assert.equal(referenciaCortaReserva("47a7accf-38ab-4db1-96ed-ab59586c96d5"), "47A7ACCF");
  assert.equal(coordenadasReserva(IDENT), "-13.160000, -74.220000");
  assert.equal(coordenadasReserva({ ...IDENT, establecimiento: { ...IDENT.establecimiento, coordenadas: null } }), null);
});

test("OBS-VP-09: la ubicación muestra la dirección registrada y solo ofrece coordenadas si existen", () => {
  const con = renderToStaticMarkup(createElement(UbicacionReserva, { identificacion: IDENT, formatoDistrito }));
  assert.match(con, /Jr\. Lima 123/);
  assert.match(con, /Frente al parque/);
  assert.match(con, /Distrito de Ayacucho, Huamanga/);
  assert.match(con, /Copiar coordenadas/);
  const sin = renderToStaticMarkup(createElement(UbicacionReserva, {
    identificacion: { ...IDENT, establecimiento: { ...IDENT.establecimiento, coordenadas: null } }, formatoDistrito }));
  assert.doesNotMatch(sin, /Copiar coordenadas/);
  assert.match(sin, /no registró coordenadas/);
  assert.match(renderToStaticMarkup(createElement(UbicacionReserva, { identificacion: null, formatoDistrito })), /no está disponible/);
});
