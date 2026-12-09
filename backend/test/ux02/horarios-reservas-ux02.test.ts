// B2/B3 UX02 · Horarios y tarifas en un corte único (DH-UX02-03) y filtros de Reservas del propietario (DH-UX02-04).

import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureUx02 } from "./fixture-ux02.js";

const R = "gras-ux02-1";

test("B2: horarios-tarifas resuelve estados por bloque, tarifas autoritativas y no expone datos personales", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas } = f;

  // Validación de entrada y método.
  for (const ruta of [`/api/v1/canchas/${R}/horarios-tarifas`, `/api/v1/canchas/${R}/horarios-tarifas?fecha=2026-12-6`,
    `/api/v1/canchas/${R}/horarios-tarifas?fecha=2026-02-30`, `/api/v1/canchas/${R}/horarios-tarifas?fecha=2026-12-06&x=1`,
    `/api/v1/canchas/${R}/horarios-tarifas?fecha=2026-12-06&fecha=2026-12-07`, `/api/v1/canchas/a%2Fb/horarios-tarifas?fecha=2026-12-06`]) {
    assert.equal((await http("GET", ruta)).estado, 400, ruta);
  }
  assert.equal((await http("GET", rutas.horarios("no-existe", "2026-12-06"))).estado, 404);
  const metodo = await http("POST", rutas.horarios(R, "2026-12-06"), undefined, {});
  assert.deepEqual([metodo.estado, metodo.headers.get("allow")], [405, "GET"]);

  // Jornada completa, tarifas por franja y condiciones de pago comunes.
  const manana = await http("GET", rutas.horarios(R, "2026-12-06"));
  assert.equal(manana.estado, 200);
  assert.equal(manana.headers.get("cache-control"), "no-store");
  assert.deepEqual([manana.cuerpo.estadoConfiguracion, manana.cuerpo.moneda, manana.cuerpo.referenciaTemporal],
    ["generada", "PEN", "America/Lima"]);
  assert.deepEqual(manana.cuerpo.condicionesPago, { modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 } });
  assert.equal(manana.cuerpo.bloques.length, 15);
  const bloque = (cuerpo: any, hora: string) => cuerpo.bloques.find((b: any) => b.inicio.hora === hora);
  assert.deepEqual([bloque(manana.cuerpo, "08:00").estado, bloque(manana.cuerpo, "08:00").franja, bloque(manana.cuerpo, "08:00").tarifaCentimos],
    ["libre", "diurna", 8000]);
  assert.deepEqual([bloque(manana.cuerpo, "22:00").franja, bloque(manana.cuerpo, "22:00").tarifaCentimos], ["nocturna", 10000]);

  // Hoy (13:00 Lima): los bloques ya iniciados quedan fuera de ventana; fuera del horizonte de 30 días, también.
  const hoy = (await http("GET", rutas.horarios(R, "2026-12-05"))).cuerpo;
  assert.deepEqual([bloque(hoy, "12:00").estado, bloque(hoy, "12:00").motivo, bloque(hoy, "13:00").motivo, bloque(hoy, "14:00").estado],
    ["no_disponible", "fuera_de_ventana", "fuera_de_ventana", "libre"]);
  const lejano = (await http("GET", rutas.horarios(R, "2027-01-20"))).cuerpo;
  assert.ok(lejano.bloques.every((b: any) => b.estado === "no_disponible" && b.motivo === "fuera_de_ventana" && b.tarifaCentimos === null));

  // Retención (en proceso) y Reserva confirmada; la consulta cambia antes de que otro cliente retenga.
  assert.equal((await f.retener(R, "2026-12-06", 10)).estado, 201);
  await f.reservar(R, "2026-12-06", 15, "cli-ux02-2");
  const ocupada = await http("GET", rutas.horarios(R, "2026-12-06"));
  assert.deepEqual([bloque(ocupada.cuerpo, "10:00").estado, bloque(ocupada.cuerpo, "10:00").motivo], ["no_disponible", "en_proceso"]);
  assert.deepEqual([bloque(ocupada.cuerpo, "15:00").estado, bloque(ocupada.cuerpo, "15:00").tarifaCentimos], ["reservado", null]);
  assert.equal(bloque(ocupada.cuerpo, "16:00").estado, "libre");
  const sobreReserva = await f.retener(R, "2026-12-06", 15, f.tokens.cliente(3));
  assert.deepEqual([sobreReserva.estado, sobreReserva.cobertura], [409, "No disponible"], "el bloque reservado no se retiene");
  for (const privado of ["cli-ux02", "cli1@", "cli2@", "clienteRef", "clienteId", "procesoId", "retencionId"]) {
    assert.equal(ocupada.texto.includes(privado), false, privado);
  }

  // `condiciones-gras` conserva su contrato: sin atribución interna de impedimentos.
  const condiciones = await http("GET", `/api/v1/recursos/${R}/condiciones-gras?fecha=2026-12-06&clavesDeBloque=g1.${R}.2026-12-06.15`);
  assert.deepEqual([condiciones.estado, condiciones.cuerpo.cobertura, "impedimentos" in condiciones.cuerpo], [200, "No disponible", false]);

  // Sin OBS01 vigente, todo bloque pasa a «por verificar» sin tarifa.
  f.db.prepare("DELETE FROM disponibilidad_acreditaciones_vigentes WHERE establecimiento_id = 'est-ux02'").run();
  const sinObs = (await http("GET", rutas.horarios(R, "2026-12-07"))).cuerpo;
  assert.ok(sinObs.bloques.every((b: any) => b.estado === "por_verificar" && b.tarifaCentimos === null && b.franja === null));
  assert.equal(sinObs.condicionesPago, null);
});

test("B3: filtros desde/hasta/recursoId antes de paginar, cursor ligado a los filtros y compatibilidad", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;
  const r1 = await f.reservar(R, "2026-12-06", 15);
  const r2 = await f.reservar(R, "2026-12-07", 16, "cli-ux02-2");
  const r3 = await f.reservar(R, "2026-12-07", 18, "cli-ux02-3");
  const ids = (respuesta: any) => respuesta.cuerpo.reservas.map((r: any) => r.reservaId);

  // Sin filtros: comportamiento previo (las tres, orden por inicio de uso).
  const todas = await http("GET", rutas.reservasPropietario(), tokens.prop);
  assert.equal(todas.estado, 200);
  assert.deepEqual(ids(todas), [r1.reservaId, r2.reservaId, r3.reservaId]);
  const forma = Object.keys(todas.cuerpo.reservas[0]).sort();

  // Rango civil de Lima y recurso.
  assert.deepEqual(ids(await http("GET", rutas.reservasPropietario("desde=2026-12-06&hasta=2026-12-06"), tokens.prop)), [r1.reservaId]);
  assert.deepEqual(ids(await http("GET", rutas.reservasPropietario("desde=2026-12-07"), tokens.prop)), [r2.reservaId, r3.reservaId]);
  assert.deepEqual(ids(await http("GET", rutas.reservasPropietario("desde=2026-12-05&hasta=2026-12-05"), tokens.prop)), []);
  assert.deepEqual(ids(await http("GET", rutas.reservasPropietario(`recursoId=${R}`), tokens.prop)).length, 3);
  assert.deepEqual(ids(await http("GET", rutas.reservasPropietario("recursoId=cancha-ajena"), tokens.prop)), []);
  const filtrada = await http("GET", rutas.reservasPropietario(`desde=2026-12-06&hasta=2026-12-07&recursoId=${R}`), tokens.prop);
  assert.deepEqual(Object.keys(filtrada.cuerpo.reservas[0]).sort(), forma, "el DTO no cambia con filtros");
  assert.equal(JSON.stringify(filtrada.cuerpo).includes("cli1@"), false);

  // Paginación filtrada y cursor ligado al conjunto exacto de filtros.
  const consulta = "desde=2026-12-06&hasta=2026-12-07";
  const p1 = await http("GET", rutas.reservasPropietario(`${consulta}&limite=2`), tokens.prop);
  assert.deepEqual(ids(p1), [r1.reservaId, r2.reservaId]);
  assert.ok(p1.cuerpo.siguienteCursor);
  const cursor = encodeURIComponent(p1.cuerpo.siguienteCursor);
  const p2 = await http("GET", rutas.reservasPropietario(`${consulta}&limite=2&cursor=${cursor}`), tokens.prop);
  assert.deepEqual([ids(p2), p2.cuerpo.siguienteCursor], [[r3.reservaId], null]);
  assert.equal((await http("GET", rutas.reservasPropietario(`limite=2&cursor=${cursor}`), tokens.prop)).estado, 400);
  assert.equal((await http("GET", rutas.reservasPropietario(`desde=2026-12-06&limite=2&cursor=${cursor}`), tokens.prop)).estado, 400);

  // Entradas inválidas: hasta sin desde, más de 31 fechas, rango invertido, repetidos, vacíos y fechas imposibles.
  for (const q of ["hasta=2026-12-07", "desde=2026-12-01&hasta=2027-01-01", "desde=2026-12-07&hasta=2026-12-06",
    "desde=2026-12-06&desde=2026-12-07", "desde=", "desde=2026-02-30", "recursoId=", "recursoId=a%2Fb", "otro=1"]) {
    assert.equal((await http("GET", rutas.reservasPropietario(q), tokens.prop)).estado, 400, q);
  }
  assert.equal((await http("GET", rutas.reservasPropietario("desde=2026-12-01&hasta=2026-12-31"), tokens.prop)).estado, 200, "31 fechas");

  // Ámbito: el titular ajeno recibe 404 neutral; el listado del cliente no admite los filtros del propietario.
  assert.equal((await http("GET", rutas.reservasPropietario("desde=2026-12-06"), tokens.ajeno)).estado, 404);
  assert.equal((await http("GET", "/api/v1/reservas-gras?desde=2026-12-06", tokens.cli1)).estado, 400);
  assert.deepEqual(ids(await http("GET", "/api/v1/reservas-gras", tokens.cli1)), [r1.reservaId]);
});
