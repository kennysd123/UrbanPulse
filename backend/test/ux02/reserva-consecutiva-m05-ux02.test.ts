// UX02 FINAL-REMEDIATION-M05-01 · Regla `RETENCION_ACTIVA_EXISTENTE`: la retención de un proceso con Reserva confirmada y
// persistida por M05 deja de contar como operación pendiente del cliente. Composición real (M05, M05-B, M08 doble aislado,
// CF01 y OBS01) sobre una base SQLite v8 aislada; sin red ni proveedores reales.

import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { AutoridadPilotoM04 } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { RepositorioContinuidadGrasSql } from "../../src/pagos/infraestructura/repositorio-continuidad-gras-sql.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V8 } from "../../src/piloto/infraestructura/base-https.js";
import { componerInicioComercialGras } from "../../src/reservas/infraestructura/composicion-inicio-gras.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { fixtureUx02, ORIGEN_UX02 } from "./fixture-ux02.js";

type F = Awaited<ReturnType<typeof fixtureUx02>>;
const R = "gras-ux02-1";
const DIA = "2026-12-06";
const CLI = (n: number) => `cli-ux02-${n}`;
const bloque = (recursoId: string, hora: number) => `g1.${recursoId}.${DIA}.${String(hora).padStart(2, "0")}`;

/** Condiciones públicas del bloque y su versión (o una versión sintácticamente válida si el bloque no está libre). */
async function condiciones(f: F, recursoId: string, hora: number) {
  const c = await f.http("GET", `/api/v1/recursos/${recursoId}/condiciones-gras?fecha=${DIA}&clavesDeBloque=${bloque(recursoId, hora)}&opcion=total`);
  return { cobertura: c.cuerpo?.cobertura as string, version: (c.cuerpo?.condicionesVersion as string | undefined) ?? "0".repeat(64) };
}

function cuerpoInicio(recursoId: string, hora: number, version: string) {
  return { establecimientoId: "est-ux02", recursoId, clavesDeBloque: [bloque(recursoId, hora)], opcion: "total" as const,
    condicionesVersion: version };
}

/** Inicia una operación (retención) por HTTP; siempre llega al backend, aunque el bloque no esté libre. */
async function iniciar(f: F, cliente: number, recursoId: string, hora: number, clave = randomUUID().replace(/-/g, "")) {
  const { version } = await condiciones(f, recursoId, hora);
  const r = await f.http("POST", "/api/v1/operaciones-gras", f.tokens.cliente(cliente), cuerpoInicio(recursoId, hora, version),
    { "Idempotency-Key": clave });
  return { estado: r.estado, error: r.cuerpo?.error as string | undefined, procesoId: r.cuerpo?.procesoId as string, clave,
    cuerpo: cuerpoInicio(recursoId, hora, version) };
}

/** Situación de pago M08 del proceso en el doble aislado: en proceso, incierto o aprobado y verificado (sin confirmar). */
function pago(f: F, procesoId: string, cliente: number, estado: "en_proceso" | "incierto" | "aprobado") {
  const c = f.comp.coordinador;
  const repo = new RepositorioContinuidadGrasSql(f.db, (s, w) => c.resolverDb(s, w));
  const intentoId = randomUUID();
  c.enEscritura((scope, ahora) => {
    const w = repo.escribir(scope as never);
    const ctx = w.contexto({ autoridad: "M05", procesoId })!;
    const intento = { intentoId, correlacion: `corr-${intentoId}`, estado: "preparado" as const, secuencia: 1,
      proveedor: "doble-aislado", entorno: "piloto" };
    w.preparar(ctx, intento, CLI(cliente), `despacho-${intentoId}`, ahora);
    if (estado === "incierto") w.incierto(intento, ahora, CLI(cliente));
    if (estado === "aprobado") {
      w.observar(intento, { proveedor: "doble-aislado", entorno: "piloto", eventoId: `evt-${intentoId}`, pagoId: `pago-${intentoId}`,
        correlacion: intento.correlacion, estado: "aprobado_verificado", operacionId: ctx.operacionId, receptorId: ctx.receptorId,
        importeCentimos: ctx.requeridoCentimos, moneda: "PEN" }, true, ahora, CLI(cliente));
    }
  });
}

const confirmar = (f: F, procesoId: string, cliente: number) =>
  f.http("POST", `/api/v1/operaciones-gras/${procesoId}/confirmacion`, f.tokens.cliente(cliente));

/** Retención + pago aprobado + confirmación M05 (201). */
async function reservar(f: F, cliente: number, recursoId: string, hora: number) {
  const op = await iniciar(f, cliente, recursoId, hora);
  assert.equal(op.estado, 201, `retención ${recursoId} ${hora}: ${op.error}`);
  pago(f, op.procesoId, cliente, "aprobado");
  const c = await confirmar(f, op.procesoId, cliente);
  assert.equal(c.estado, 201, c.texto);
  return { ...op, reservaId: c.cuerpo.reservaId as string };
}

const pendientesDe = (f: F, cliente: number) => Number(f.db.prepare(
  `SELECT count(*) AS n FROM m05_a_inicios_gras i JOIN m05_a_retenciones_gras r ON r.proceso_id = i.proceso_id
   WHERE i.cliente_id = ? AND r.vence_en_ms > ? AND NOT EXISTS (SELECT 1 FROM m05_b_reservas_gras b WHERE b.proceso_id = i.proceso_id)`,
).get(CLI(cliente), f.ahora())?.n);

const retencion = (f: F, procesoId: string) => f.db.prepare(
  "SELECT retencion_id, adquirida_en_ms, vence_en_ms, inicio_uso_ms, fin_uso_ms FROM m05_a_retenciones_gras WHERE proceso_id = ?",
).get(procesoId);

/** Cancha R dividida en A y B, más una cancha independiente C2. */
async function mixto(f: F) {
  const r = await f.http("POST", f.rutas.configuracion(), f.tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "a", nombre: "Cancha B1-A" }, { ref: "b", nombre: "Cancha B1-B" }, { ref: "c2", nombre: "Cancha 2" }],
    divisiones: [{ principal: R, partes: ["a", "b"] }], activar: ["a", "b", "c2"],
    declaracion: { tipo: "sin_compromisos_pendientes" } }, { "Idempotency-Key": "mixto-m05" });
  assert.equal(r.estado, 201, r.texto);
  const id = (ref: string) => r.cuerpo.resultado.recursosCreados.find((x: any) => x.ref === ref).recursoId as string;
  return { a: id("a"), b: id("b"), c2: id("c2") };
}

test("M05-UX02-01: reserva consecutiva inmediata tras la confirmación en canchas independientes", async t => {
  const f = await fixtureUx02(t);
  const { c2 } = await mixto(f);

  // 1–3. Retención válida; mientras está pendiente, la segunda operación se rechaza con la regla vigente.
  const primera = await iniciar(f, 1, R, 15);
  assert.equal(primera.estado, 201);
  const segunda = await iniciar(f, 1, c2, 16);
  assert.deepEqual([segunda.estado, segunda.error], [409, "RETENCION_ACTIVA_EXISTENTE"]);
  const antes = retencion(f, primera.procesoId);

  // 4. Pago aprobado y confirmación autoritativa de M05.
  pago(f, primera.procesoId, 1, "aprobado");
  const conf = await confirmar(f, primera.procesoId, 1);
  assert.equal(conf.estado, 201, conf.texto);
  const reservaId = conf.cuerpo.reservaId as string;
  const detalle = (await f.http("GET", `/api/v1/reservas-gras/${reservaId}`, f.tokens.cli1)).cuerpo;

  // 5–6. Sin avanzar el reloj (la retención original sigue vigente), otra reserva compatible se admite.
  assert.ok(Number((antes as { vence_en_ms: number }).vence_en_ms) > f.ahora(), "la retención original no ha vencido");
  const tercera = await iniciar(f, 1, c2, 16);
  assert.equal(tercera.estado, 201, tercera.error);

  // 7. La primera Reserva sigue confirmada, con los mismos importes; la retención y su historial no cambian.
  const despues = (await f.http("GET", `/api/v1/reservas-gras/${reservaId}`, f.tokens.cli1)).cuerpo;
  assert.deepEqual([despues.estado, despues.totalCentimos, despues.inicioUso, despues.finUso],
    ["confirmada", detalle.totalCentimos, detalle.inicioUso, detalle.finUso]);
  assert.deepEqual(retencion(f, primera.procesoId), antes);
  assert.equal(f.contar("m05_a_retenciones_gras"), 2);

  // 8–9. Su horario sigue ocupado: otro cliente y el mismo cliente reciben el rechazo espacial, no el del límite.
  assert.equal((await condiciones(f, R, 15)).cobertura, "No disponible");
  const ajeno = await iniciar(f, 2, R, 15);
  assert.deepEqual([ajeno.estado, ajeno.error], [409, "COBERTURA_INSUFICIENTE"]);

  // 10. Confirmación única e idempotencia: repetir la confirmación y el inicio original no crea nada nuevo.
  assert.equal((await confirmar(f, primera.procesoId, 1)).estado, 200);
  const replay = await f.http("POST", "/api/v1/operaciones-gras", f.tokens.cli1, primera.cuerpo, { "Idempotency-Key": primera.clave });
  assert.deepEqual([replay.estado, replay.cuerpo.procesoId], [200, primera.procesoId]);
  assert.deepEqual([f.contar("m05_b_reservas_gras"), f.contar("m08_c_aplicaciones"), f.contar("m05_a_retenciones_gras")], [1, 1, 2]);

  // La nueva operación es la única pendiente: una cuarta sigue rechazada por el límite por cliente.
  assert.equal(pendientesDe(f, 1), 1);
  const cuarta = await iniciar(f, 1, R, 18);
  assert.deepEqual([cuarta.estado, cuarta.error], [409, "RETENCION_ACTIVA_EXISTENTE"]);
});

test("M05-UX02-02: cancha completa divisible y divisiones conservan la protección espacial", async t => {
  const f = await fixtureUx02(t);
  const { a, b } = await mixto(f);

  // Reserva confirmada de la cancha completa a las 15:00.
  await reservar(f, 1, R, 15);
  // Inmediatamente: una división en el mismo horario es incompatible (rechazo espacial, no del límite).
  for (const division of [a, b]) {
    const r = await iniciar(f, 1, division, 15);
    assert.deepEqual([r.estado, r.error], [409, "COBERTURA_INSUFICIENTE"]);
  }
  // Una división en otro horario es compatible: se admite y se confirma sin esperar.
  await reservar(f, 1, a, 16);
  // La otra división, en ese mismo horario, sigue libre para el mismo cliente (tercera reserva consecutiva).
  await reservar(f, 1, b, 16);
  // La cancha completa a las 16:00 queda ocupada por sus dos divisiones.
  const completa = await iniciar(f, 2, R, 16);
  assert.deepEqual([completa.estado, completa.error], [409, "COBERTURA_INSUFICIENTE"]);
  assert.deepEqual([f.contar("m05_b_reservas_gras"), pendientesDe(f, 1)], [3, 0]);
});

test("M05-UX02-03: pago en proceso, incierto o aprobado sin confirmar sigue contando como operación pendiente", async t => {
  const f = await fixtureUx02(t);

  // En proceso: la confirmación no procede y la segunda operación sigue rechazada.
  const enProceso = await iniciar(f, 1, R, 15);
  pago(f, enProceso.procesoId, 1, "en_proceso");
  const c1 = await confirmar(f, enProceso.procesoId, 1);
  assert.deepEqual([c1.estado, c1.cuerpo.motivo], [409, "PAGO_EN_PROCESO"]);
  assert.equal((await iniciar(f, 1, R, 17)).error, "RETENCION_ACTIVA_EXISTENTE");

  // Incierto: mismas restricciones; no se libera la retención ni se reintenta el pago.
  const incierto = await iniciar(f, 2, R, 18);
  pago(f, incierto.procesoId, 2, "incierto");
  const c2 = await confirmar(f, incierto.procesoId, 2);
  assert.deepEqual([c2.estado, c2.cuerpo.motivo], [409, "PAGO_INCIERTO"]);
  assert.equal((await iniciar(f, 2, R, 19)).error, "RETENCION_ACTIVA_EXISTENTE");
  assert.ok(Number((retencion(f, incierto.procesoId) as { vence_en_ms: number }).vence_en_ms) > f.ahora(), "retención intacta");

  // Aprobado y verificado, pero sin Reserva confirmada: el pago aprobado por sí solo no cuenta como confirmación.
  const aprobado = await iniciar(f, 3, R, 20);
  pago(f, aprobado.procesoId, 3, "aprobado");
  assert.equal((await iniciar(f, 3, R, 21)).error, "RETENCION_ACTIVA_EXISTENTE");
  assert.equal(f.contar("m05_b_reservas_gras"), 0);
  // Solo tras la confirmación persistida de M05 se admite la siguiente.
  assert.equal((await confirmar(f, aprobado.procesoId, 3)).estado, 201);
  assert.equal((await iniciar(f, 3, R, 21)).estado, 201);
  assert.deepEqual([pendientesDe(f, 1), pendientesDe(f, 2), pendientesDe(f, 3)], [1, 1, 1]);
});

test("M05-UX02-04: expiración sin cambios para las retenciones pendientes; la Reserva confirmada no expira", async t => {
  const f = await fixtureUx02(t);

  // Retención pendiente: cuenta durante sus 600 s exactos y deja de contar al vencer.
  const pendiente = await iniciar(f, 1, R, 15);
  f.avanzar(599_000);
  assert.equal((await iniciar(f, 1, R, 16)).error, "RETENCION_ACTIVA_EXISTENTE");
  f.avanzar(1_000);
  assert.equal((await iniciar(f, 1, R, 16)).estado, 201, "a los 600 s vence");
  assert.equal(Number((retencion(f, pendiente.procesoId) as { vence_en_ms: number }).vence_en_ms) - Number(
    (retencion(f, pendiente.procesoId) as { adquirida_en_ms: number }).adquirida_en_ms), 600_000);

  // Reserva confirmada: tras vencer su retención, sigue confirmada y su horario sigue ocupado.
  const { reservaId } = await reservar(f, 2, R, 18);
  f.avanzar(601_000);
  assert.equal((await f.http("GET", `/api/v1/reservas-gras/${reservaId}`, f.tokens.cliente(2))).cuerpo.estado, "confirmada");
  const r = await iniciar(f, 3, R, 18);
  assert.deepEqual([r.estado, r.error], [409, "COBERTURA_INSUFICIENTE"]);
});

test("M05-UX02-05: concurrencia y reintentos conservan una sola operación pendiente y una sola confirmación", async t => {
  const f = await fixtureUx02(t);
  await reservar(f, 1, R, 15);

  // Dos inicios simultáneos del mismo cliente tras confirmar: exactamente uno se admite.
  const [x, y] = await Promise.all([iniciar(f, 1, R, 16), iniciar(f, 1, R, 17)]);
  assert.deepEqual([x.estado, y.estado].sort(), [201, 409]);
  assert.equal([x, y].find(r => r.estado === 409)!.error, "RETENCION_ACTIVA_EXISTENTE");
  assert.equal(pendientesDe(f, 1), 1);
  // Reintento del inicio admitido con su misma clave: misma operación, sin otra retención.
  const admitido = [x, y].find(r => r.estado === 201)!;
  const retenciones = f.contar("m05_a_retenciones_gras");
  const rep = await f.http("POST", "/api/v1/operaciones-gras", f.tokens.cli1, admitido.cuerpo, { "Idempotency-Key": admitido.clave });
  assert.deepEqual([rep.estado, rep.cuerpo.procesoId, f.contar("m05_a_retenciones_gras")], [200, admitido.procesoId, retenciones]);

  // Confirmación y nuevo inicio simultáneos del mismo cliente: la confirmación es única y el inicio se decide
  // contra el estado persistido (antes o después de la Reserva), nunca con dos operaciones pendientes.
  const op = await iniciar(f, 2, R, 19);
  pago(f, op.procesoId, 2, "aprobado");
  const [conf, nuevo, conf2] = await Promise.all([confirmar(f, op.procesoId, 2), iniciar(f, 2, R, 20), confirmar(f, op.procesoId, 2)]);
  assert.deepEqual([conf.estado, conf2.estado].sort(), [200, 201]);
  assert.ok(nuevo.estado === 201 || nuevo.error === "RETENCION_ACTIVA_EXISTENTE", JSON.stringify(nuevo));
  assert.ok(pendientesDe(f, 2) <= 1);
  if (nuevo.estado !== 201) assert.equal((await iniciar(f, 2, R, 20)).estado, 201, "reintento con otra clave tras confirmar");
  assert.equal(Number(f.db.prepare("SELECT count(*) AS n FROM m05_b_reservas_gras WHERE proceso_id = ?").get(op.procesoId)?.n), 1);
  assert.deepEqual([f.contar("m05_b_reservas_gras"), f.contar("m08_c_aplicaciones")], [2, 2]);
});

test("M05-UX02-06: tras reabrir la base, la decisión depende solo de la confirmación persistida", async t => {
  const f = await fixtureUx02(t);
  await reservar(f, 1, R, 15);
  const pendiente = await iniciar(f, 2, R, 16);
  assert.equal(pendiente.estado, 201);
  const v17 = (await condiciones(f, R, 17)).version;
  const v18 = (await condiciones(f, R, 18)).version;
  f.db.close();

  // Nueva conexión y nueva composición sobre el mismo archivo (como tras reiniciar el backend).
  const db = abrirBaseHttps(f.ruta, MIGRACIONES_HTTPS_V8);
  const reloj = () => f.ahora();
  const secretos = new SecretosUsuarios();
  const comp = componerInicioComercialGras({ db, secretos, origen: ORIGEN_UX02, reloj, claveReferenciaOpaca: randomBytes(32),
    acceso: new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, reloj, 3_600_000),
    autoridadM04: new AutoridadPilotoM04(db, "composicion-ux02", () => ({ entorno: "piloto-ux02", revisionOperativa: "rev-op-ux02",
      operadores: [{ principal: "op-ux02", referencia: "ref-op-ux02" }] }), reloj) });
  // Sesión emitida por la nueva composición: la revalidación M01 del inicio exige una sesión vigente.
  const actor = async (cliente: number) => {
    const token = secretos.emitirToken();
    db.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en, revocada_en) VALUES (?, ?, ?, ?, NULL)")
      .run(secretos.huellaToken(token)!, CLI(cliente), f.ahora(), f.ahora() + 3_600_000);
    const autenticado = await comp.autenticarActor(token);
    assert.ok(autenticado);
    return autenticado;
  };
  const [a1, a2] = [await actor(1), await actor(2)];
  const iniciarDirecto = (quien: typeof a1, hora: number, version: string) =>
    comp.operacionesM05.iniciar(quien, randomUUID().replace(/-/g, ""), cuerpoInicio(R, hora, version));

  // El cliente con Reserva confirmada inicia otra; el cliente con retención pendiente sigue limitado.
  const confirmado = iniciarDirecto(a1, 17, v17);
  assert.equal(confirmado.ok, true, JSON.stringify(confirmado));
  assert.deepEqual(iniciarDirecto(a2, 18, v18), { ok: false, error: "RETENCION_ACTIVA_EXISTENTE" });
  // Cierre antes de que el fixture retire su directorio temporal.
  db.close();
});
