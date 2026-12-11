// UX02 R3 · Identificación de Reservas del cliente (OBS-VP-09), agenda operativa centralizada (OBS-VP-10) y
// prevención de conflictos entre Reservas, retenciones y ocupaciones CF01 (OBS-VP-11). Base SQLite aislada.

import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureUx02 } from "./fixture-ux02.js";

const R = "gras-ux02-1";
const clave = (k: string) => ({ "Idempotency-Key": k });
const periodo = (inicio: string, fin: string) => ({ inicio, fin, zona: "America/Lima" });

/** Cancha R dividida en A y B, más una cancha independiente C2 (revisión espacial 2). */
async function mixto(f: Awaited<ReturnType<typeof fixtureUx02>>) {
  const r = await f.http("POST", f.rutas.configuracion(), f.tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "a", nombre: "Cancha B1-A" }, { ref: "b", nombre: "Cancha B1-B" }, { ref: "c2", nombre: "Cancha 2" }],
    divisiones: [{ principal: R, partes: ["a", "b"] }], activar: ["a", "b", "c2"],
    declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("mixto"));
  assert.equal(r.estado, 201, r.texto);
  const id = (ref: string) => r.cuerpo.resultado.recursosCreados.find((x: any) => x.ref === ref).recursoId as string;
  return { a: id("a"), b: id("b"), c2: id("c2"), revision: r.cuerpo.resultado.revisionEspacial as number };
}

function ocupacion(f: Awaited<ReturnType<typeof fixtureUx02>>, recursoId: string, revision: number, inicio: string, fin: string,
  k: string, tipo: "restriccion" | "compromiso_externo" = "restriccion") {
  return f.http("POST", f.rutas.ocupaciones(), f.tokens.prop, {
    tipo, ...(tipo === "restriccion" ? { categoria: "mantenimiento" } : { canal: "whatsapp" }),
    recursoId, revisionEspacialEsperada: revision, periodo: periodo(inicio, fin) }, clave(k));
}

test("OBS-VP-09: Mis reservas identifica cancha y establecimiento con datos actuales, sin alterar la Reserva", async t => {
  const f = await fixtureUx02(t);
  const { http, tokens, db } = f;
  const { reservaId } = await f.reservar(R, "2026-12-06", 15);

  const lista = await http("GET", "/api/v1/reservas-gras", tokens.cli1);
  assert.equal(lista.estado, 200, lista.texto);
  const esperado = {
    fuente: "datos_actuales",
    recurso: { nombre: "Cancha B1", activo: true },
    establecimiento: { nombre: "Complejo est-ux02", distrito: "ayacucho", direccion: "Jr. UX02 100", referencia: null,
      coordenadas: { latitud: -13.16, longitud: -74.22 } },
  };
  assert.deepEqual(lista.cuerpo.reservas[0].identificacion, esperado);
  const detalle = await http("GET", `/api/v1/reservas-gras/${reservaId}`, tokens.cli1);
  assert.equal(detalle.estado, 200, detalle.texto);
  assert.deepEqual(detalle.cuerpo.identificacion, esperado);
  const total = detalle.cuerpo.totalCentimos;

  // Datos actuales, no instantánea: un cambio de nombre, una desactivación o la retirada de coordenadas se reflejan,
  // mientras la Reserva, su horario y sus importes no cambian.
  db.prepare("UPDATE recursos SET nombre = 'Cancha Renovada', activo = 0 WHERE id = ?").run(R);
  db.prepare("UPDATE establecimientos SET latitud = NULL, longitud = NULL, referencia = 'Frente al parque' WHERE id = 'est-ux02'").run();
  const despues = (await http("GET", `/api/v1/reservas-gras/${reservaId}`, tokens.cli1)).cuerpo;
  assert.deepEqual(despues.identificacion.recurso, { nombre: "Cancha Renovada", activo: false });
  assert.deepEqual([despues.identificacion.establecimiento.coordenadas, despues.identificacion.establecimiento.referencia],
    [null, "Frente al parque"]);
  assert.deepEqual([despues.totalCentimos, despues.inicioUso, despues.estado], [total, detalle.cuerpo.inicioUso, "confirmada"]);

  // Solo las Reservas propias: otro cliente no ve la Reserva ni su identificación.
  assert.deepEqual((await http("GET", "/api/v1/reservas-gras", tokens.cli2)).cuerpo.reservas, []);
  assert.equal((await http("GET", `/api/v1/reservas-gras/${reservaId}`, tokens.cli2)).estado, 404);
  // El DTO del propietario no cambia ni expone datos del cliente.
  const prop = (await http("GET", f.rutas.reservasPropietario(), tokens.prop)).cuerpo.reservas[0];
  assert.equal("identificacion" in prop, false);
});

test("OBS-VP-10: agenda centralizada con Reservas, retenciones, ocupaciones CF01 y todas las canchas", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;
  const { a, b, c2, revision } = await mixto(f);
  const { reservaId } = await f.reservar(a, "2026-12-06", 15);
  assert.equal((await f.retener(b, "2026-12-06", 16, tokens.cliente(2))).estado, 201);
  assert.equal((await ocupacion(f, b, revision, "2026-12-06T18:00:00", "2026-12-06T19:00:00", "o-1")).estado, 201);
  assert.equal((await ocupacion(f, R, revision, "2026-12-06T20:00:00", "2026-12-06T21:00:00", "o-2", "compromiso_externo")).estado, 201);

  const agenda = await http("GET", rutas.agenda("2026-12-06T00:00:00", "2026-12-07T00:00:00"), tokens.prop);
  assert.equal(agenda.estado, 200, agenda.texto);
  assert.equal(agenda.headers.get("cache-control"), "no-store");
  const cuerpo = agenda.cuerpo;
  // Todas las canchas de gras, también la que no tiene entradas, con su papel espacial.
  const papel = Object.fromEntries(cuerpo.canchas.map((c: any) => [c.recursoId, c]));
  assert.deepEqual(Object.keys(papel).sort(), [R, a, b, c2].sort());
  assert.deepEqual([papel[R].tipo, [...papel[R].divisiones].sort(), papel[a].tipo, papel[a].completaId, papel[c2].tipo],
    ["completa", [a, b].sort(), "division", R, "independiente"]);

  const resumen = cuerpo.entradas.map((e: any) => [e.origen, e.recursoId, e.periodo.inicio.slice(11, 16), e.canchasRelacionadas]);
  assert.deepEqual(resumen, [
    ["reserva_urbanpulse", a, "15:00", [R]],
    ["retencion_temporal", b, "16:00", [R]],
    ["restriccion", b, "18:00", [R]],
    ["compromiso_externo", R, "20:00", [a, b].sort()],
  ]);
  assert.equal(cuerpo.entradas[0].reservaId, reservaId);
  assert.ok(cuerpo.entradas[1].venceEn);
  assert.equal(cuerpo.entradas[2].categoria, "mantenimiento");
  assert.equal(cuerpo.entradas[3].canal, "whatsapp");
  // Privacidad: ninguna entrada expone al cliente ni identificadores financieros.
  assert.ok(!/cli-ux02|cliente|procesoId|operacionId|obligacionId|aplicacion/.test(agenda.texto));
  assert.deepEqual([cuerpo.compromisosFuturos.total, cuerpo.compromisosFuturos.completo, cuerpo.compromisosFuturos.proximos.length],
    [4, true, 4]);

  // Al vencer la retención sin Reserva, deja de figurar; la Reserva confirmada permanece.
  f.avanzar(601_000);
  const tras = (await http("GET", rutas.agenda("2026-12-06T00:00:00", "2026-12-07T00:00:00"), tokens.prop)).cuerpo;
  assert.deepEqual(tras.entradas.map((e: any) => e.origen), ["reserva_urbanpulse", "restriccion", "compromiso_externo"]);

  // Titularidad, rol, sesión y validación del periodo.
  const ruta = rutas.agenda("2026-12-06T00:00:00", "2026-12-07T00:00:00");
  assert.equal((await http("GET", ruta, tokens.ajeno)).estado, 404);
  assert.equal((await http("GET", ruta, tokens.cli1)).estado, 403);
  assert.equal((await http("GET", ruta)).estado, 401);
  assert.equal((await http("GET", rutas.agenda("2026-12-06T00:00:00", "2026-12-14T00:00:00"), tokens.prop)).estado, 400);
  assert.equal((await http("GET", rutas.agenda("2026-12-07T00:00:00", "2026-12-06T00:00:00"), tokens.prop)).estado, 400);
  assert.equal((await http("GET", ruta + "&recursoId=x", tokens.prop)).estado, 400);
  const metodo = await http("POST", ruta, tokens.prop, {});
  assert.deepEqual([metodo.estado, metodo.headers.get("allow")], [405, "GET"]);
});

test("OBS-VP-11: CF01 rechaza ocupaciones incompatibles con Reservas y retenciones; respeta canchas independientes y divisiones", async t => {
  const f = await fixtureUx02(t);
  const { tokens } = f;
  const { a, b, c2, revision } = await mixto(f);
  await f.reservar(a, "2026-12-06", 15);
  const reservas = f.contar("m05_b_reservas_gras");

  // Reserva confirmada en A (15–16): ni A ni la cancha completa admiten mantenimiento solapado; B sí.
  const sobreA = await ocupacion(f, a, revision, "2026-12-06T15:00:00", "2026-12-06T17:00:00", "k-1");
  assert.deepEqual([sobreA.estado, sobreA.cuerpo.error], [409, "ocupacion_incompatible"]);
  assert.equal((await ocupacion(f, R, revision, "2026-12-06T15:30:00", "2026-12-06T16:30:00", "k-2")).cuerpo.error,
    "ocupacion_incompatible");
  assert.equal((await ocupacion(f, b, revision, "2026-12-06T15:00:00", "2026-12-06T16:00:00", "k-3")).estado, 201);
  // Consecutiva sin solapamiento: admitida.
  assert.equal((await ocupacion(f, a, revision, "2026-12-06T16:00:00", "2026-12-06T17:00:00", "k-4")).estado, 201);
  assert.equal(f.contar("m05_b_reservas_gras"), reservas, "la Reserva permanece intacta");

  // Retención vigente en C2 (17–18) frente a un compromiso externo: rechazado; consecutivo, admitido.
  assert.equal((await f.retener(c2, "2026-12-06", 17, tokens.cliente(2))).estado, 201);
  assert.equal((await ocupacion(f, c2, revision, "2026-12-06T17:00:00", "2026-12-06T18:00:00", "k-5", "compromiso_externo"))
    .cuerpo.error, "ocupacion_incompatible");
  assert.equal((await ocupacion(f, c2, revision, "2026-12-06T18:00:00", "2026-12-06T19:00:00", "k-6", "compromiso_externo")).estado,
    201);

  // Nueva reserva frente a ocupaciones existentes: B (mantenimiento 15–16) y C2 (compromiso 18–19) no se retienen.
  assert.deepEqual(Object.values(await f.retener(b, "2026-12-06", 15, tokens.cliente(3))).slice(0, 2), [409, "No disponible"]);
  assert.deepEqual(Object.values(await f.retener(c2, "2026-12-06", 18, tokens.cliente(3))).slice(0, 2), [409, "No disponible"]);
  // Una cancha independiente no queda bloqueada por las ocupaciones de otra.
  assert.equal((await f.retener(c2, "2026-12-06", 15, tokens.cliente(3))).estado, 201);

  // Ocupación que cruza medianoche: admitida, bloquea el último bloque del día y figura en la agenda del día siguiente.
  assert.equal((await ocupacion(f, b, revision, "2026-12-06T22:30:00", "2026-12-07T01:00:00", "k-7")).estado, 201);
  assert.equal((await f.retener(b, "2026-12-06", 22, tokens.cliente(4))).estado, 409);
  const siguiente = (await f.http("GET", f.rutas.agenda("2026-12-07T00:00:00", "2026-12-08T00:00:00"), tokens.prop)).cuerpo;
  assert.deepEqual(siguiente.entradas.map((e: any) => [e.recursoId, e.periodo.inicio, e.periodo.fin]),
    [[b, "2026-12-06T22:30:00", "2026-12-07T01:00:00"]]);

  // Escrituras concurrentes sobre el mismo intervalo: exactamente una se registra.
  const [x, y] = await Promise.all([
    ocupacion(f, a, revision, "2026-12-06T19:00:00", "2026-12-06T20:00:00", "k-8"),
    ocupacion(f, R, revision, "2026-12-06T19:30:00", "2026-12-06T20:30:00", "k-9"),
  ]);
  assert.deepEqual([x.estado, y.estado].sort(), [201, 409]);
});
