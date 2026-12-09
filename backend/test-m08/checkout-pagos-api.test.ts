import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { huellaEsquema } from "../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { CheckoutPagosApi } from "../src/pagos/aplicacion/checkout-pagos-api.js";
import type { SolicitudAplicacionConfirmacion } from "../src/pagos/aplicacion/continuidad-gras.js";
import { RechazoSolicitud, type PagoApi, type PuertoPagosApi, type SolicitudPagoApi,
  type TarjetaTokenizada } from "../src/pagos/aplicacion/pagos-api.js";
import { CheckoutPreferencias, PlanificadorReconsultas, type Vinculo } from "../src/pagos/aplicacion/preferencias.js";
import { ADQUIRIDA, adaptadorPreferencias, entorno, HUELLA, identidad, sujeto, VENCE } from "./arnes-preferencias.js";

// Servicio CheckoutPagosApi (PAYMENTS-CONTINUITY-APPLY-01) sobre la continuidad SQLite real y un puerto Payments doble.
type Modo = "approved" | "rejected" | "in_process" | "reto" | "incierto" | "rechazo";
class PagosFalsos implements PuertoPagosApi {
  pagos: PagoApi[] = [];
  posts: { vendedor: string; s: SolicitudPagoApi; t: TarjetaTokenizada }[] = [];
  lecturas = 0;
  modo: Modo = "approved";
  limitar: number | null = null;
  nuevo(referencia: string, vendedor: string, estado: string, extra: Partial<PagoApi> = {}): PagoApi {
    const p: PagoApi = { id: String(5000 + this.pagos.length + 1), referencia, vendedor, moneda: "PEN", importe: 2501,
      comisionObservada: 250, estado, detalle: estado === "approved" ? "accredited" : "", prueba: true, desafio: null, ...extra };
    this.pagos.push(p);
    return p;
  }
  async crear(acceso: Vinculo, s: SolicitudPagoApi, t: TarjetaTokenizada): Promise<PagoApi> {
    this.posts.push({ vendedor: acceso.vendedor, s, t });
    if (this.modo === "rechazo") throw new RechazoSolicitud(400);
    const reto = this.modo === "reto";
    const p = this.nuevo(s.referencia, acceso.vendedor, reto ? "pending" : this.modo === "incierto" ? "approved" : this.modo,
      reto ? { detalle: "pending_challenge", desafio: { url: "https://acs.example.test/c", creq: "creq-1" } } : {});
    if (this.modo === "incierto") throw new Error("timeout");
    return p;
  }
  async consultar(acceso: Vinculo, id: string) {
    this.lecturas++;
    return this.pagos.find(p => p.id === id && p.vendedor === acceso.vendedor) ?? null;
  }
  async buscar(acceso: Vinculo, referencia: string) {
    this.lecturas++;
    if (this.limitar !== null) throw Object.assign(new Error("limite"), { reintentarTrasMs: this.limitar });
    return this.pagos.filter(p => p.referencia === referencia && p.vendedor === acceso.vendedor);
  }
}

const tarjeta: TarjetaTokenizada = { token: "ff8080814c11e237014c1ff593b57b4d", medio: "visa", emisor: "1",
  identificacion: { tipo: "DNI", numero: "123456789" } };
function solicitud(intentoId: string): SolicitudAplicacionConfirmacion {
  return { identidad: identidad(), intentoId, destino: sujeto(), huellaInstantanea: HUELLA,
    requeridoCentimos: 2501, receptorId: "receptor-hist", moneda: "PEN" };
}

function montar(t: TestContext) {
  const e = entorno(t);
  e.vincular(e);
  const remoto = new PagosFalsos();
  const hab = { creacion: true, consulta: true };
  const pagos = new CheckoutPagosApi(e.ambito, e.repo, e.registro, e.m05, e.autorizar, remoto, () => e.estado.politica,
    randomUUID, () => "comprador@example.test", { margenMinimoMs: 0, descripcion: "Reserva gras", margenRechazoMs: 30_000,
      hostsDesafio: ["example.test"], habilitacion: () => hab });
  const checkout = new CheckoutPreferencias(e.ambito, e.repo, e.registro, e.m05, e.autorizar,
    adaptadorPreferencias(e.mp, e.boveda), () => e.estado.politica, randomUUID,
    { margenMinimoMs: 0, leaseAvisoMs: 60_000, alterno: pagos });
  const situacion = () => e.ambito.enLectura(c => e.continuidad.situacion(c, sujeto()));
  const iniciar = (clave: string) => pagos.iniciar("cliente", identidad(), clave, tarjeta);
  const recuperar = (intento: string) => pagos.recuperar("cliente", identidad(), intento);
  return { e, remoto, hab, pagos, checkout, situacion, iniciar, recuperar };
}

test("R2B-PAYC-01 aprobado: idempotencia durable, un POST, verificación, Tx-C única y nuevo intento bloqueado", async t => {
  const x = montar(t);
  const r = await x.iniciar("k1");
  assert.equal(r.estado, "verificado");
  assert.equal(r.aplicable, true);
  assert.deepEqual(r.comision, { solicitada: 250, observada: 250 });
  assert.equal(x.remoto.posts.length, 1);
  const post = x.remoto.posts[0]!;
  assert.equal(post.s.claveIdempotencia, r.intentoId, "clave de idempotencia = intento persistido en Tx-D");
  assert.deepEqual([post.s.importe, post.s.comision, post.s.pagadorEmail, post.vendedor], [2501, 250, "comprador@example.test", "1001"]);
  assert.equal(x.e.db.prepare("SELECT proveedor FROM m08_c_intentos").get()?.proveedor, "mp-payments");
  assert.equal(x.e.db.prepare("SELECT proveedor FROM m08_mp_checkout").get()?.proveedor, "mp-payments");
  assert.deepEqual(await x.iniciar("k1"), { intentoId: r.intentoId, estado: "incierto", motivo: "repeticion" });
  assert.equal(x.remoto.posts.length, 1, "la repetición nunca reenvía el token");
  assert.equal(x.situacion()?.tipo, "aprobado_verificado");
  assert.equal((await x.recuperar(r.intentoId)).estado, "verificado");
  await assert.rejects(x.iniciar("k2"), { message: "conflicto" }, "aprobado: sin nuevo intento");
  const a = x.e.ambito.enEscritura(s => x.e.continuidad.aplicarParaConfirmar(s, solicitud(r.intentoId)));
  assert.equal(a.ok, true);
  assert.deepEqual(x.e.ambito.enEscritura(s => x.e.continuidad.aplicarParaConfirmar(s, solicitud(r.intentoId))),
    { ...a, replay: true }, "aplicación única con replay");
  assert.equal(x.situacion()?.tipo, "aplicado");
  assert.equal(x.remoto.posts.length, 1);
});

test("R2B-PAYC-02 hallazgo 03: 400/422 liberan solo tras búsqueda completa vacía; pago rechazado libera; pendiente y 3DS bloquean", async t => {
  const a = montar(t);
  a.remoto.modo = "rechazo";
  const r1 = await a.iniciar("k1");
  assert.deepEqual(r1, { intentoId: r1.intentoId, estado: "incierto", motivo: "rechazo_por_confirmar", reintentarTrasMs: 30_000 });
  await assert.rejects(a.iniciar("k2"), { message: "conflicto" }, "rechazo sin confirmar: sigue bloqueando");
  a.e.estado.ahora += 10_000;
  assert.deepEqual(await a.recuperar(r1.intentoId), { estado: "incierto", motivo: "rechazo_por_confirmar", reintentarTrasMs: 20_000 });
  assert.equal(a.e.db.prepare("SELECT estado FROM m08_c_intentos").get()?.estado, "incierto");
  a.e.estado.ahora += 20_000;
  assert.deepEqual(await a.recuperar(r1.intentoId), { estado: "rechazado", motivo: "solicitud_rechazada" });
  assert.equal(a.e.db.prepare("SELECT estado FROM m08_c_intentos").get()?.estado, "rechazado_verificado");
  assert.equal(a.e.db.prepare("SELECT count(*) n FROM m08_c_referencias").get()?.n, 0, "sin referencia de pago");
  a.remoto.modo = "approved";
  const r2 = await a.iniciar("k2");
  assert.equal(r2.estado, "verificado", "nuevo intento permitido tras rechazo sin efecto");
  assert.equal(a.remoto.posts.length, 2);
  assert.notEqual(a.remoto.posts[0]!.s.referencia, a.remoto.posts[1]!.s.referencia);

  const b = montar(t);
  b.remoto.modo = "rejected";
  const rb = await b.iniciar("k1");
  assert.equal(rb.estado, "rechazado");
  assert.equal(b.e.db.prepare("SELECT estado FROM m08_c_intentos").get()?.estado, "rechazado_verificado");
  b.remoto.modo = "approved";
  assert.equal((await b.iniciar("k2")).estado, "verificado");

  const c = montar(t);
  c.remoto.modo = "reto";
  const rc = await c.iniciar("k1");
  assert.deepEqual([rc.estado, rc.desafio], ["desafio", { url: "https://acs.example.test/c", creq: "creq-1" }]);
  await assert.rejects(c.iniciar("k2"), { message: "conflicto" }, "desafío abierto: posible efecto financiero");
  Object.assign(c.remoto.pagos[0]!, { estado: "approved", detalle: "accredited", desafio: null });
  assert.equal((await c.recuperar(rc.intentoId)).estado, "verificado");
  assert.equal(c.remoto.posts.length, 1);

  const d = montar(t);
  d.remoto.modo = "in_process";
  const rd = await d.iniciar("k1");
  assert.equal(rd.estado, "pendiente");
  await assert.rejects(d.iniciar("k2"), { message: "conflicto" });
  // Un pago aparecido tras un rechazo concluyente es una contradicción y abre incidencia.
  const f = montar(t);
  f.remoto.modo = "rechazo";
  const rf = await f.iniciar("k1");
  f.e.estado.ahora += 30_000;
  f.remoto.nuevo(f.remoto.posts[0]!.s.referencia, "1001", "approved");
  assert.deepEqual(await f.recuperar(rf.intentoId), { estado: "incidencia", motivo: "efecto_tras_rechazo_solicitud" });
  await assert.rejects(f.iniciar("k2"), { message: "conflicto" });
  // Tras cerrarse sin efecto, un pago posterior también abre incidencia (nunca se aplica).
  const g = montar(t);
  g.remoto.modo = "rechazo";
  const rg = await g.iniciar("k1");
  g.e.estado.ahora += 30_000;
  assert.equal((await g.recuperar(rg.intentoId)).estado, "rechazado");
  g.remoto.nuevo(g.remoto.posts[0]!.s.referencia, "1001", "approved");
  assert.equal((await g.recuperar(rg.intentoId)).estado, "incidencia");
  // Token malformado: ni intento ni POST.
  const h = montar(t);
  await assert.rejects(h.pagos.iniciar("cliente", identidad(), "k1", { ...tarjeta, token: "4009175332806176" }),
    { message: "invalido" });
  assert.deepEqual([h.remoto.posts.length, h.e.db.prepare("SELECT count(*) n FROM m08_c_intentos").get()?.n], [0, 0]);
});

test("R2B-PAYC-03 incierto: sin reintento ni clave nueva; recuperación por búsqueda, Retry-After e incidencias", async t => {
  const x = montar(t);
  x.remoto.modo = "incierto";
  const r = await x.iniciar("k1");
  assert.deepEqual(r, { intentoId: r.intentoId, estado: "incierto" });
  await assert.rejects(x.iniciar("k2"), { message: "conflicto" }, "incierto: posible efecto, sin nuevo intento");
  assert.equal((await x.iniciar("k1")).motivo, "repeticion");
  assert.equal(x.remoto.posts.length, 1);
  x.remoto.limitar = 7000;
  assert.deepEqual(await x.recuperar(r.intentoId), { estado: "incierto", motivo: "proveedor_limitado", reintentarTrasMs: 7000 });
  x.remoto.limitar = null;
  assert.equal((await x.recuperar(r.intentoId)).estado, "verificado");
  // Contradicción posterior del mismo pago y comisión discordante.
  Object.assign(x.remoto.pagos[0]!, { estado: "rejected" });
  assert.equal((await x.recuperar(r.intentoId)).estado, "incidencia");
  const y = montar(t);
  y.remoto.modo = "incierto";
  const ry = await y.iniciar("k1");
  Object.assign(y.remoto.pagos[0]!, { comisionObservada: 100 });
  assert.equal((await y.recuperar(ry.intentoId)).motivo, "comision_discordante");
  y.remoto.nuevo(y.remoto.posts[0]!.s.referencia, "1001", "approved");
  assert.equal((await y.recuperar(ry.intentoId)).estado, "incidencia");
});

test("R2B-PAYC-04 pago tardío: conservado para conciliación, no aplicable; sin nuevo intento tras vencer", async t => {
  const x = montar(t);
  x.e.estado.ahora = ADQUIRIDA + 590_000;
  x.remoto.modo = "in_process";
  const r = await x.iniciar("k1");
  assert.equal(r.estado, "pendiente");
  x.e.estado.ahora = VENCE + 60_000;
  Object.assign(x.remoto.pagos[0]!, { estado: "approved", detalle: "accredited" });
  const tardio = await x.recuperar(r.intentoId);
  assert.deepEqual([tardio.estado, tardio.aplicable], ["verificado", false]);
  assert.equal(x.situacion()?.tipo, "aprobado_verificado", "evidencia tardía conservada");
  assert.deepEqual(x.e.ambito.enEscritura(s => x.e.continuidad.aplicarParaConfirmar(s, solicitud(r.intentoId))),
    { ok: false, motivo: "destino_no_acreditado" }, "sin confirmación de reserva vencida");
  await assert.rejects(x.iniciar("k2"), { message: "conflicto" });
  const v = montar(t);
  v.e.estado.ahora = VENCE;
  await assert.rejects(v.iniciar("k1"), { message: "conflicto" }, "retención vencida: sin POST");
  assert.equal(v.remoto.posts.length, 0);
});

test("R2B-PAYC-05 guardas cerradas: sin creación, sin consultas remotas, sin rastro", async t => {
  const x = montar(t);
  x.hab.creacion = false;
  x.hab.consulta = false;
  await assert.rejects(x.iniciar("k1"), { message: "indisponible" });
  assert.equal(x.e.db.prepare("SELECT count(*) n FROM m08_c_intentos").get()?.n, 0);
  x.hab.creacion = true;
  x.remoto.modo = "incierto";
  const r = await x.iniciar("k1");
  x.hab.creacion = false;
  assert.deepEqual(await x.recuperar(r.intentoId), { estado: "incierto", motivo: "consulta_no_habilitada" });
  assert.equal(x.remoto.lecturas, 0);
  // Por defecto (sin habilitación inyectada) el servicio queda cerrado.
  const cerrado = new CheckoutPagosApi(x.e.ambito, x.e.repo, x.e.registro, x.e.m05, x.e.autorizar, x.remoto,
    () => x.e.estado.politica, randomUUID, () => "c@example.test", { margenMinimoMs: 0, descripcion: "d", margenRechazoMs: 0,
    hostsDesafio: [] });
  assert.deepEqual(cerrado.habilitacion(), { creacion: false, consulta: false });
  await assert.rejects(cerrado.iniciar("cliente", identidad(), "k9", tarjeta), { message: "indisponible" });
});

test("R2B-PAYC-06 reconsulta y estado compartidos con Preferencias; delta: proveedores, integridad y huella", async t => {
  const x = montar(t);
  x.remoto.modo = "incierto";
  const r = await x.iniciar("k1");
  const plan = new PlanificadorReconsultas({ baseMs: 1000, maxMs: 60_000, maxPausaMs: 60_000, horizonteMs: 3_600_000,
    lote: 10, ventana: 10 });
  assert.deepEqual(await x.checkout.reconsultar("servicio", plan), { consultados: 1, aplazados: 0, cerrados: 1 });
  assert.equal(x.situacion()?.tipo, "aprobado_verificado");
  const est = x.checkout.estado("cliente", identidad().procesoId);
  assert.deepEqual([est.intento?.intentoId, est.intento?.electronico], [r.intentoId, true]);
  // Preferencias tampoco abre un intento mientras el de Payments esté aprobado.
  await assert.rejects(x.checkout.iniciar("cliente", identidad(), "kp"), { message: "conflicto" });
  assert.throws(() => x.e.db.exec("UPDATE m08_mp_checkout SET preferencia='pref-x'"), /CHECK constraint/);
  assert.throws(() => x.e.db.exec("UPDATE m08_mp_checkout SET proveedor='mp-preferencias'"), /inmutable|FOREIGN KEY/);
  assert.throws(() => x.e.db.exec("DELETE FROM m08_mp_checkout"), /inmutable/);
  t.diagnostic(`huellaEsquema v7+delta candidato: ${huellaEsquema(x.e.db)}`);
});
