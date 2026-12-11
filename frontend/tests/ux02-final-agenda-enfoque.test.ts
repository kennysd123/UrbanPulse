// UX02 FINAL-REMEDIATION-M05-01 §8: «Ver esta reserva en Reservas» abre el listado autorizado del propietario filtrado
// por la fecha y la cancha de la Reserva elegida en la agenda, con esa Reserva resaltada.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  leerEnfoqueReservaPropietario,
  ownerReservaGrasEnfocadaRoute,
  ownerReservasGrasRoute,
} from "../src/modules/reservas/api/reservasGras.https.api";

const ENFOQUE = { fecha: "2026-12-11", recursoId: "cancha-grande", reservaId: "f1aa2c66-f825-4d9a-b8da-1f48bb9cb9bd" };

test("§8: la ruta conserva el listado del establecimiento y añade fecha, cancha y Reserva", () => {
  const ruta = ownerReservaGrasEnfocadaRoute("huamanga-demo", ENFOQUE);
  const [camino, consulta] = ruta.split("?");
  assert.equal(camino, ownerReservasGrasRoute("huamanga-demo"));
  assert.deepEqual(leerEnfoqueReservaPropietario(consulta), ENFOQUE);
});

test("§8: el identificador del establecimiento se codifica en el camino", () => {
  assert.ok(ownerReservaGrasEnfocadaRoute("est/01", ENFOQUE).startsWith("/cuenta/establecimientos/est%2F01/reservas-gras?"));
});

test("§8: un enfoque incompleto o con formato inválido se descarta entero", () => {
  for (const consulta of [
    "",
    "fecha=2026-12-11&recurso=cancha-grande",
    "fecha=11/12/2026&recurso=cancha-grande&reserva=r1",
    "fecha=2026-12-11&recurso=cancha grande&reserva=r1",
    "fecha=2026-12-11&recurso=cancha-grande&reserva=" + "x".repeat(65),
    "fecha=2026-12-11&recurso=%3Cscript%3E&reserva=r1",
  ]) {
    assert.equal(leerEnfoqueReservaPropietario(consulta), null, consulta);
  }
});
