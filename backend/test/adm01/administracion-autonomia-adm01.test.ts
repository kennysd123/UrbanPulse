/**
 * ADM01 · gestionar-administracion-y-autonomia-propietario (D-01..D-12).
 *
 * Pruebas sobre bases SQLite aisladas en el directorio temporal; reloj fijo; sin red, proveedores reales ni la base
 * personal del responsable. Cubren solicitudes del rol propietario, suspensión de cuentas y establecimientos con la
 * guarda financiera, multirol, acreditación de instancia y su precedencia, migración v8→v9 con copia previa,
 * edición publicada, cambio de horario compatible y reorganización de canchas con salidas programadas.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { compromisosIncompatibles } from "../../src/disponibilidad/aplicacion/gestion-horario-m04.js";
import { detalleConflictos, diaSiguienteAlUltimo, type CompromisoAfectado } from "../../src/disponibilidad/dominio/conflictos-compromisos.js";
import { vigenciaMaximaInstancia } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { fueraDeDistribucion } from "../../src/disponibilidad/infraestructura/materializacion-salidas-canchas.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V8, MIGRACIONES_HTTPS_VIGENTES, respaldarAntesDeMigrar }
  from "../../src/piloto/infraestructura/base-https.js";
import { resolverUnidades } from "../../src/recursos/dominio/configuracion-comercial-gras.js";
import { AHORA_UX02 } from "../ux02/fixture-ux02.js";
import { fixtureAdm01, MANANA } from "./fixture-adm01.js";

const HORA = 3_600_000;
const MIN = 60_000;
const R = {
  solicitudes: "/api/v1/usuarios/solicitudes-propietario",
  adminSolicitudes: "/api/v1/admin/solicitudes-propietario",
  usuarios: "/api/v1/admin/usuarios",
  resumen: "/api/v1/admin/resumen",
  adminEst: "/api/v1/admin/establecimientos",
  propEst: "/api/v1/propietario/establecimientos",
  publico: "/api/v1/establecimientos",
};
const SOLICITUD = { nombreComercial: "Complejo Solicitante", distrito: "ayacucho", telefono: "+51 966 123 456" };
const clave = () => ({ "Idempotency-Key": randomUUID().replace(/-/g, "") });
const lima = (fecha: string, hora: number) => Date.parse(`${fecha}T${String(hora).padStart(2, "0")}:00:00-05:00`);

// ---------------------------------------------------------------------------------------------------------------
// D-09 · Migración v9

test("D-09: v8→v9 aditiva con copia previa, integridad, FKs y apertura repetida; sin restauración automática", () => {
  const dir = mkdtempSync(join(tmpdir(), "adm01-mig-"));
  try {
    const ruta = join(dir, "base.sqlite");
    const v8 = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V8);
    v8.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES ('c1','c1@adm01.test',1,1)").run();
    v8.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES ('c1','cliente')").run();
    v8.close();
    const copia = respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_VIGENTES, AHORA_UX02);
    assert.ok(copia && existsSync(copia), "copia previa");
    const respaldo = new DatabaseSync(copia!, { readOnly: true });
    assert.equal(respaldo.prepare("PRAGMA user_version").get()?.user_version, 8);
    respaldo.close();
    const v9 = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES);
    assert.equal(v9.prepare("PRAGMA user_version").get()?.user_version, MIGRACIONES_HTTPS_VIGENTES.length);
    // ADM01-E añadió la v10 (metadatos multimedia): la v8 migra directamente a la versión vigente.
    assert.equal(MIGRACIONES_HTTPS_VIGENTES.length, 10);
    assert.equal(v9.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
    assert.equal(v9.prepare("PRAGMA foreign_key_check").all().length, 0);
    for (const tabla of ["usuarios_solicitud_propietario", "usuarios_evento", "establecimientos_estado_administrativo",
      "establecimientos_evento", "disponibilidad_acreditacion_instancia"]) {
      assert.ok(v9.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(tabla), tabla);
    }
    assert.equal(v9.prepare("SELECT correo FROM usuarios_cuenta WHERE id='c1'").get()?.correo, "c1@adm01.test");
    v9.close();
    // Apertura repetida: sin nueva copia (la base ya es vigente) y sin cambios.
    assert.equal(respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_VIGENTES, AHORA_UX02 + 1), undefined);
    const otra = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES);
    assert.equal(otra.prepare("PRAGMA user_version").get()?.user_version, 10);
    otra.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("D-09: una v8 con huella alterada no migra y conserva su versión (atomicidad)", () => {
  const dir = mkdtempSync(join(tmpdir(), "adm01-mig-"));
  try {
    const ruta = join(dir, "base.sqlite");
    const v8 = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V8);
    v8.exec("CREATE TABLE ajena (x INTEGER) STRICT");
    v8.close();
    assert.throws(() => abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES));
    const db = new DatabaseSync(ruta, { readOnly: true });
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 8);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='usuarios_evento'").get(), undefined);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("D-09: las restricciones SQL impiden estados parciales y el historial es inmutable", async t => {
  const f = await fixtureAdm01(t);
  const { db } = f;
  assert.throws(() => db.prepare(`INSERT INTO usuarios_solicitud_propietario (id, cuenta_id, estado, nombre_comercial, distrito,
    telefono, mensaje, creada_en, decidida_por, decidida_en, motivo) VALUES ('s1','sol-adm01','aprobada','X','ayacucho',
    '+51966123456',NULL,1,NULL,NULL,NULL)`).run());
  assert.throws(() => db.prepare(`INSERT INTO establecimientos_estado_administrativo (establecimiento_id, estado, motivo, actor, fecha)
    VALUES ('est-ux02','activo','m','admin-adm01',1)`).run());
  assert.throws(() => db.prepare(`INSERT INTO establecimientos_estado_administrativo (establecimiento_id, estado, motivo, actor, fecha)
    VALUES ('est-ux02','suspendido','m','prop-ux02',1)`).run(), "solo un administrador suspende");
  const sol = await f.adm("POST", R.solicitudes, f.tokens.sol, SOLICITUD);
  assert.equal(sol.estado, 201, sol.texto);
  assert.throws(() => db.prepare("DELETE FROM usuarios_solicitud_propietario").run());
  assert.throws(() => db.prepare("UPDATE usuarios_solicitud_propietario SET decidida_por='sol-adm01', decidida_en=1, estado='aprobada'").run(),
    "el solicitante no decide su propia solicitud");
});

// ---------------------------------------------------------------------------------------------------------------
// D-01/D-02 · Solicitudes del rol propietario

test("D-02: solicitud, duplicado pendiente, rechazo con motivo, nueva solicitud y aprobación que solo concede propietario", async t => {
  const f = await fixtureAdm01(t);
  const s1 = await f.adm("POST", R.solicitudes, f.tokens.sol, SOLICITUD);
  assert.equal(s1.estado, 201, s1.texto);
  assert.equal(s1.cuerpo.estado, "pendiente");
  assert.equal(s1.cuerpo.telefono, "+51966123456");
  const dup = await f.adm("POST", R.solicitudes, f.tokens.sol, SOLICITUD);
  assert.equal(dup.estado, 409);
  assert.equal(dup.cuerpo.error, "solicitud_pendiente");
  // Propietario y administrador no solicitan; un cliente no ve la bandeja administrativa.
  assert.equal((await f.adm("POST", R.solicitudes, f.tokens.prop, SOLICITUD)).estado, 403);
  assert.equal((await f.adm("POST", R.solicitudes, f.tokens.admin, SOLICITUD)).estado, 403);
  assert.equal((await f.adm("GET", R.adminSolicitudes, f.tokens.sol)).estado, 403);
  assert.equal((await f.adm("GET", R.adminSolicitudes)).estado, 401);
  // Escritura sin Origin exacto.
  assert.equal((await f.adm("POST", R.solicitudes, f.tokens.sol2, SOLICITUD, { Origin: "https://otro.test" })).estado, 403);

  const bandeja = await f.adm("GET", R.adminSolicitudes + "?estado=pendiente", f.tokens.admin);
  assert.equal(bandeja.estado, 200, bandeja.texto);
  assert.ok(bandeja.cuerpo.solicitudes.some((s: any) => s.solicitudId === s1.cuerpo.solicitudId || s.id === s1.cuerpo.solicitudId));
  const id = s1.cuerpo.solicitudId ?? s1.cuerpo.id;
  const decision = (cuerpo: unknown, token = f.tokens.admin) => f.adm("PATCH", `${R.adminSolicitudes}/${id}/estado`, token, cuerpo);
  assert.equal((await decision({ estadoEsperado: "pendiente", estado: "rechazada" })).estado, 400, "rechazo sin motivo");
  assert.equal((await decision({ estadoEsperado: "pendiente", estado: "aprobada", motivo: "x" })).estado, 400, "aprobación con motivo");
  const rechazo = await decision({ estadoEsperado: "pendiente", estado: "rechazada", motivo: "Faltan datos del local" });
  assert.equal(rechazo.estado, 200, rechazo.texto);
  assert.equal(rechazo.cuerpo.estado, "rechazada");
  assert.deepEqual(f.roles("sol-adm01"), ["cliente"]);
  const repetida = await decision({ estadoEsperado: "pendiente", estado: "rechazada", motivo: "otra" });
  assert.equal(repetida.estado, 409);
  const propias = await f.adm("GET", R.solicitudes, f.tokens.sol);
  assert.equal(propias.cuerpo.solicitudes[0].motivo, "Faltan datos del local");

  const s2 = await f.adm("POST", R.solicitudes, f.tokens.sol, { ...SOLICITUD, mensaje: "Corrijo los datos" });
  assert.equal(s2.estado, 201, s2.texto);
  const id2 = s2.cuerpo.solicitudId ?? s2.cuerpo.id;
  const aprobada = await f.adm("PATCH", `${R.adminSolicitudes}/${id2}/estado`, f.tokens.admin, { estadoEsperado: "pendiente", estado: "aprobada" });
  assert.equal(aprobada.estado, 200, aprobada.texto);
  assert.deepEqual(f.roles("sol-adm01"), ["cliente", "propietario"], "conserva cliente y nunca concede administrador");
  const evento = f.db.prepare("SELECT tipo, actor FROM usuarios_evento WHERE cuenta_id='sol-adm01'").all();
  assert.equal(evento.length, 1);
  assert.equal(evento[0].tipo, "rol_otorgado");
  // La sesión vigente refleja el rol nuevo: el propietario aprobado crea su establecimiento desde cero.
  const alta = await f.adm("POST", R.propEst, f.tokens.sol, { nombrePublico: "Complejo Nuevo", categoria: "cancha",
    ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. Nuevo 123" } });
  assert.equal(alta.estado, 201, alta.texto);
});

test("D-02: decisiones concurrentes sobre la misma solicitud: una gana y la otra recibe 409 sin roles duplicados", async t => {
  const f = await fixtureAdm01(t);
  const s = await f.adm("POST", R.solicitudes, f.tokens.sol, SOLICITUD);
  const id = s.cuerpo.solicitudId ?? s.cuerpo.id;
  const [a, b] = await Promise.all([
    f.adm("PATCH", `${R.adminSolicitudes}/${id}/estado`, f.tokens.admin, { estadoEsperado: "pendiente", estado: "aprobada" }),
    f.adm("PATCH", `${R.adminSolicitudes}/${id}/estado`, f.tokens.admin2, { estadoEsperado: "pendiente", estado: "rechazada", motivo: "No" }),
  ]);
  assert.deepEqual([a.estado, b.estado].sort(), [200, 409]);
  const roles = f.roles("sol-adm01");
  assert.ok(a.estado === 200 ? roles.includes("propietario") : !roles.includes("propietario"));
  assert.equal(Number(f.db.prepare("SELECT count(*) AS n FROM usuarios_evento WHERE cuenta_id='sol-adm01'").get()?.n), a.estado === 200 ? 1 : 0);
});

// ---------------------------------------------------------------------------------------------------------------
// D-03 · Suspensión de cuentas

test("D-03: suspender revoca sesiones y bloquea el inicio; reactivar; administradores y la propia cuenta protegidos", async t => {
  const f = await fixtureAdm01(t);
  const estado = (id: string, cuerpo: unknown, token = f.tokens.admin) => f.adm("PATCH", `${R.usuarios}/${id}/estado`, token, cuerpo);
  assert.equal((await estado("admin2-adm01", { estadoEsperado: "habilitada", estado: "suspendida", motivo: "x" })).estado, 403);
  assert.equal((await estado("admin-adm01", { estadoEsperado: "habilitada", estado: "suspendida", motivo: "x" })).estado, 403);
  assert.equal((await estado("cli-ux02-3", { estadoEsperado: "habilitada", estado: "suspendida", motivo: "x" }, f.tokens.prop)).estado, 403);
  const suspendida = await estado("cli-ux02-3", { estadoEsperado: "habilitada", estado: "suspendida", motivo: "Uso indebido" });
  assert.equal(suspendida.estado, 200, suspendida.texto);
  assert.equal(Number(f.db.prepare("SELECT count(*) AS n FROM usuarios_sesion WHERE cuenta_id='cli-ux02-3' AND revocada_en IS NULL").get()?.n), 0);
  // La sesión revocada ya no inicia operaciones comerciales.
  const intento = await f.retener("gras-ux02-1", MANANA, 10, f.tokens.cliente(3));
  assert.notEqual(intento.estado, 201);
  assert.equal((await estado("cli-ux02-3", { estadoEsperado: "habilitada", estado: "suspendida", motivo: "x" })).estado, 409);
  const detalle = await f.adm("GET", `${R.usuarios}/cli-ux02-3`, f.tokens.admin);
  assert.equal(detalle.estado, 200);
  assert.equal(detalle.cuerpo.estado ?? detalle.cuerpo.usuario?.estado, "suspendida");
  const reactivada = await estado("cli-ux02-3", { estadoEsperado: "suspendida", estado: "habilitada", motivo: "Aclarado" });
  assert.equal(reactivada.estado, 200, reactivada.texto);
  const nueva = f.sesion("cli-ux02-3");
  assert.equal((await f.retener("gras-ux02-1", MANANA, 10, nueva)).estado, 201, "reactivada vuelve a operar");
  const lista = await f.adm("GET", `${R.usuarios}?q=ux02&limite=50`, f.tokens.admin);
  assert.equal(lista.estado, 200, lista.texto);
  assert.ok(!JSON.stringify(lista.cuerpo).includes("contrasena"));
});

test("D-03: con una retención vigente sin Reserva la suspensión se rechaza temporalmente; vencida, procede sin tocar la retención", async t => {
  const f = await fixtureAdm01(t);
  const r = await f.retener("gras-ux02-1", MANANA, 11, f.tokens.cliente(4));
  assert.equal(r.estado, 201);
  const cuerpo = { estadoEsperado: "habilitada", estado: "suspendida", motivo: "Revisión" };
  const rechazo = await f.adm("PATCH", `${R.usuarios}/cli-ux02-4/estado`, f.tokens.admin, cuerpo);
  assert.equal(rechazo.estado, 409, rechazo.texto);
  assert.equal(rechazo.cuerpo.error, "operaciones_en_curso");
  const retenciones = f.contar("m05_a_retenciones_gras");
  f.avanzar(11 * MIN);
  const ok = await f.adm("PATCH", `${R.usuarios}/cli-ux02-4/estado`, f.tokens.admin, cuerpo);
  assert.equal(ok.estado, 200, ok.texto);
  assert.equal(f.contar("m05_a_retenciones_gras"), retenciones, "no libera ni borra retenciones");
});

test("D-03: suspender a un cliente con Reserva confirmada conserva Reserva y pagos", async t => {
  const f = await fixtureAdm01(t);
  const { reservaId } = await f.reservar("gras-ux02-1", MANANA, 15, "cli-ux02-5");
  const pagos = f.contar("m08_c_intentos");
  const ok = await f.adm("PATCH", `${R.usuarios}/cli-ux02-5/estado`, f.tokens.admin,
    { estadoEsperado: "habilitada", estado: "suspendida", motivo: "Revisión" });
  assert.equal(ok.estado, 200, ok.texto);
  assert.ok(f.db.prepare("SELECT 1 FROM m05_b_reservas_gras WHERE reserva_id=?").get(reservaId));
  assert.equal(f.contar("m08_c_intentos"), pagos);
});

// ---------------------------------------------------------------------------------------------------------------
// D-11 · Multirol

test("D-11: una cuenta cliente+propietario opera en ambos roles sin selector", async t => {
  const f = await fixtureAdm01(t);
  const propias = await f.adm("GET", R.propEst, f.tokens.multi);
  assert.equal(propias.estado, 200, propias.texto);
  const r = await f.retener("gras-ux02-1", MANANA, 9, f.tokens.multi);
  assert.equal(r.estado, 201, "inicia como cliente");
  // El rol de propietario no concede acceso a establecimientos ajenos.
  assert.equal((await f.adm("GET", `${R.propEst}/est-ux02`, f.tokens.multi)).estado, 404);
});

// ---------------------------------------------------------------------------------------------------------------
// D-04 · Suspensión de establecimientos

test("D-04: suspender oculta, bloquea nuevos inicios y conserva Reservas; guarda financiera y reactivación", async t => {
  const f = await fixtureAdm01(t);
  const { reservaId } = await f.reservar("gras-ux02-1", MANANA, 16, "cli-ux02-1");
  const retenida = await f.retener("gras-ux02-1", MANANA, 17, f.tokens.cliente(2));
  assert.equal(retenida.estado, 201);
  const ruta = `${R.adminEst}/est-ux02/estado-administrativo`;
  const suspender = { estadoEsperado: "activo", estado: "suspendido", motivo: "Denuncia en revisión" };
  const enCurso = await f.adm("PATCH", ruta, f.tokens.admin, suspender);
  assert.equal(enCurso.estado, 409, enCurso.texto);
  assert.equal(enCurso.cuerpo.error, "operaciones_en_curso");
  assert.equal((await f.adm("PATCH", ruta, f.tokens.prop, suspender)).estado, 403);
  f.avanzar(11 * MIN);
  const ok = await f.adm("PATCH", ruta, f.tokens.admin, suspender);
  assert.equal(ok.estado, 200, ok.texto);
  // Oculto en el catálogo y la ficha públicos; sin nuevos inicios; Reserva confirmada intacta.
  const catalogo = await f.adm("GET", R.publico);
  assert.ok(!JSON.stringify(catalogo.cuerpo).includes("est-ux02"));
  assert.equal((await f.adm("GET", `${R.publico}/est-ux02`)).estado, 404);
  assert.notEqual((await f.retener("gras-ux02-1", MANANA, 18, f.tokens.cliente(3))).estado, 201);
  assert.ok(f.db.prepare("SELECT 1 FROM m05_b_reservas_gras WHERE reserva_id=?").get(reservaId));
  const propia = await f.adm("GET", `${R.propEst}/est-ux02`, f.tokens.prop);
  assert.equal(propia.estado, 200);
  assert.equal(propia.cuerpo.estadoAdministrativo?.estado ?? propia.cuerpo.estadoAdministrativo, "suspendido");
  assert.equal(propia.cuerpo.estadoPublicacion, "publicado", "la publicación es una dimensión independiente");
  const repetida = await f.adm("PATCH", ruta, f.tokens.admin, suspender);
  assert.equal(repetida.cuerpo.error, "conflicto_estado");
  const reactivar = await f.adm("PATCH", ruta, f.tokens.admin, { estadoEsperado: "suspendido", estado: "activo", motivo: "Resuelto" });
  assert.equal(reactivar.estado, 200, reactivar.texto);
  assert.equal((await f.adm("GET", `${R.publico}/est-ux02`)).estado, 200);
  assert.equal((await f.retener("gras-ux02-1", MANANA, 18, f.tokens.cliente(3))).estado, 201);
  const eventos = f.db.prepare("SELECT tipo FROM establecimientos_evento WHERE establecimiento_id='est-ux02' ORDER BY fecha, rowid").all();
  assert.deepEqual(eventos.map(e => e.tipo), ["suspension", "reactivacion"]);
});

test("D-04: carrera entre suspensión e inicio: el inicio posterior a la suspensión se rechaza en su transacción", async t => {
  const f = await fixtureAdm01(t);
  const ruta = `${R.adminEst}/est-ux02/estado-administrativo`;
  const [s, r] = await Promise.all([
    f.adm("PATCH", ruta, f.tokens.admin, { estadoEsperado: "activo", estado: "suspendido", motivo: "Carrera" }),
    f.retener("gras-ux02-1", MANANA, 12, f.tokens.cliente(6)),
  ]);
  // Serialización: o el inicio quedó antes (y la suspensión espera por la retención) o la suspensión ganó.
  if (s.estado === 200) {
    const retenciones = Number(f.db.prepare(`SELECT count(*) AS n FROM m05_a_retenciones_gras r JOIN m05_a_inicios_gras i
      ON i.proceso_id=r.proceso_id WHERE i.establecimiento_id='est-ux02' AND r.vence_en_ms > ?`).get(f.ahora())?.n);
    assert.equal(retenciones, 0, "ninguna retención vigente convive con la suspensión");
  } else {
    assert.equal(s.estado, 409);
    assert.equal(r.estado, 201);
  }
});

test("D-04/N11: observaciones de borradores; el retirado no se suspende; resumen administrativo", async t => {
  const f = await fixtureAdm01(t);
  const alta = await f.adm("POST", R.propEst, f.tokens.prop, { nombrePublico: "Borrador Uno", categoria: "cancha",
    ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. Borrador 1" } });
  assert.equal(alta.estado, 201, alta.texto);
  const id = alta.cuerpo.establecimientoId;
  const obs = await f.adm("POST", `${R.adminEst}/${id}/observaciones`, f.tokens.admin, { texto: "Falta la referencia" });
  assert.equal(obs.estado, 201, obs.texto);
  assert.equal((await f.adm("POST", `${R.adminEst}/est-ux02/observaciones`, f.tokens.admin, { texto: "x" })).estado, 409,
    "solo borradores");
  const filtro = await f.adm("GET", `${R.adminEst}?observacion=abierta`, f.tokens.admin);
  assert.equal(filtro.estado, 200, filtro.texto);
  assert.ok(filtro.cuerpo.establecimientos.some((e: any) => e.establecimientoId === id));
  const propia = await f.adm("GET", `${R.propEst}/${id}`, f.tokens.prop);
  assert.equal(propia.cuerpo.observaciones?.[0]?.texto ?? propia.cuerpo.administracion?.observaciones?.[0]?.texto, "Falta la referencia");
  // Un establecimiento retirado no se suspende.
  const retirar = await f.adm("PATCH", `${R.adminEst}/est-ajeno-ux02/estado-publicacion`, f.tokens.admin,
    { estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Cierre definitivo" });
  assert.equal(retirar.estado, 200, retirar.texto);
  const retirado = await f.adm("PATCH", `${R.adminEst}/est-ajeno-ux02/estado-administrativo`, f.tokens.admin,
    { estadoEsperado: "activo", estado: "suspendido", motivo: "x" });
  assert.equal(retirado.estado, 409);
  assert.equal(retirado.cuerpo.error, "establecimiento_retirado");
  const resumen = await f.adm("GET", R.resumen, f.tokens.admin);
  assert.equal(resumen.estado, 200, resumen.texto);
  assert.equal((await f.adm("GET", R.resumen, f.tokens.prop)).estado, 403);
});

// ---------------------------------------------------------------------------------------------------------------
// D-12 · Edición publicada

test("D-12: en una ficha publicada cambian nombre, descripción y referencia; dirección y distrito bloqueados; trazabilidad", async t => {
  const f = await fixtureAdm01(t);
  const ruta = `${R.propEst}/est-ux02`;
  const ok = await f.adm("PATCH", ruta, f.tokens.prop, { nombrePublico: "Complejo Renovado", descripcionPublica: "Nueva",
    ubicacion: { referencia: "Frente al parque" } });
  assert.equal(ok.estado, 200, ok.texto);
  assert.equal(ok.cuerpo.nombrePublico, "Complejo Renovado");
  for (const cuerpo of [{ ubicacion: { direccionCivil: "Otra 1" } }, { ubicacion: { distrito: "carmen_alto" } },
    { ubicacion: { coordenadas: { latitud: -13.1, longitud: -74.2 } } }]) {
    assert.equal((await f.adm("PATCH", ruta, f.tokens.prop, cuerpo)).estado, 409, JSON.stringify(cuerpo));
  }
  const evento = f.db.prepare("SELECT actor, detalle FROM establecimientos_evento WHERE tipo='edicion_publicada'").get();
  assert.equal(evento?.actor, "prop-ux02");
  const detalle = JSON.parse(String(evento?.detalle));
  assert.equal(detalle.anterior.nombrePublico, "Complejo est-ux02");
  assert.equal(detalle.nuevo.nombrePublico, "Complejo Renovado");
});

// ---------------------------------------------------------------------------------------------------------------
// D-05 · Acreditación de instancia

test("D-05: vigencia máxima por entorno; producción sin habilitar", () => {
  assert.equal(vigenciaMaximaInstancia("demostracion-m08"), 7 * 24 * HORA);
  assert.equal(vigenciaMaximaInstancia("piloto-ux02"), 24 * HORA);
  assert.equal(vigenciaMaximaInstancia("produccion"), undefined);
});

test("D-05: la instancia acredita establecimientos sin acreditación propia; la propia revocada nunca se puentea; vence", async t => {
  const f = await fixtureAdm01(t);
  const instancia = String(f.db.prepare("SELECT instancia FROM disponibilidad_instancia WHERE unica=1").get()?.instancia);
  const manifiesto = (venceEn: number) => ({ ambito: "instancia", instancia, entorno: "piloto-ux02", venceEn,
    alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "todas-las-unidades", aislamiento: "piloto-sqlite-adm01",
    evidenciaImportaciones: "sin-importacion", inventarioFuentes: "cf01,m04,m05,m08",
    fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta", evidencia: "adm01" }] });
  assert.throws(() => f.autoridadM04.emitirInstancia("intruso", manifiesto(f.ahora() + HORA)), "solo el operador inscrito");
  assert.throws(() => f.autoridadM04.emitirInstancia("op-ux02", manifiesto(f.ahora() + 25 * HORA)), "supera 24 h fuera de demostración");
  assert.throws(() => f.autoridadM04.emitirInstancia("op-ux02", { ...manifiesto(f.ahora() + HORA), entorno: "otro" }));
  const id = f.autoridadM04.emitirInstancia("op-ux02", manifiesto(f.ahora() + 2 * HORA));
  assert.equal(f.autoridadM04.estadoInstancia(f.ahora()).estado, "vigente");
  // est-ajeno-ux02 nunca tuvo acreditación propia: la instancia lo acredita.
  assert.equal(f.autoridadM04.permite("est-ajeno-ux02", f.ahora()), true);
  // Sin declaración del propietario para el periodo, la instancia no basta para la disponibilidad pública.
  assert.equal(f.autoridadM04.evaluarComercialGras("est-ajeno-ux02", f.ahora(),
    { desdeMs: lima(MANANA, 10), hastaMs: lima(MANANA, 11) }).estado, "no_acreditado");
  // est-ux02 tiene OBS01 propia: revocarla no deja paso a la instancia.
  assert.equal(f.autoridadM04.permite("est-ux02", f.ahora()), true);
  f.autoridadM04.revocar("op-ux02", f.obs01, "Prueba de precedencia");
  assert.equal(f.autoridadM04.permite("est-ux02", f.ahora()), false);
  // Vencimiento.
  f.avanzar(3 * HORA);
  assert.equal(f.autoridadM04.permite("est-ajeno-ux02", f.ahora()), false);
  assert.notEqual(f.autoridadM04.estadoInstancia(f.ahora()).estado, "vigente");
  // Revocación explícita de una nueva.
  const otra = f.autoridadM04.emitirInstancia("op-ux02", manifiesto(f.ahora() + HORA));
  assert.notEqual(otra, id);
  f.autoridadM04.revocarInstancia("op-ux02", otra, "Fin de la prueba");
  assert.equal(f.autoridadM04.permite("est-ajeno-ux02", f.ahora()), false);
  assert.throws(() => f.db.prepare("DELETE FROM disponibilidad_acreditacion_instancia").run(), "historial inmutable");
});

// ---------------------------------------------------------------------------------------------------------------
// D-06 · Cambio de horario compatible

const semana = (apertura: string, cierre: string, diaSiguiente = false) => Array.from({ length: 7 }, (_, i) => ({ diaSemana: i + 1,
  intervalos: [{ horaApertura: apertura, horaCierre: cierre, diaSiguiente }] }));

test("D-06: compromisos fuera del horario nuevo → 409 sin escritura, con conflictos y vigencia sugerida; compatible → aplicado", async t => {
  const f = await fixtureAdm01(t);
  await f.reservar("gras-ux02-1", MANANA, 20, "cli-ux02-1");
  const ruta = `${R.propEst}/est-ux02/horarios-atencion`;
  const antes = f.db.prepare("SELECT revision FROM disponibilidad_selector WHERE establecimiento_id='est-ux02'").get()?.revision;
  const hoy = await f.adm("PUT", ruta, f.tokens.prop, { revisionEsperada: "hor-ux02-1", vigenteDesde: "2026-12-05", dias: semana("08:00", "18:00") }, clave());
  assert.equal(hoy.estado, 409, "la vigencia mínima es mañana: " + hoy.texto);
  const r = await f.adm("PUT", ruta, f.tokens.prop, { revisionEsperada: "hor-ux02-1", vigenteDesde: MANANA, dias: semana("08:00", "18:00") }, clave());
  assert.equal(r.estado, 409, r.texto);
  assert.equal(r.cuerpo.error, "horario_incompatible");
  assert.equal(r.cuerpo.totalConflictos, 1);
  assert.equal(r.cuerpo.hayMasConflictos, false);
  assert.deepEqual(r.cuerpo.conflictos[0], { fecha: MANANA, inicio: "20:00", fin: "21:00", diaSiguiente: false,
    recursoId: "gras-ux02-1", recursoNombre: "Cancha B1", tipo: "reserva" });
  assert.equal(r.cuerpo.vigenciaSugerida, "2026-12-07");
  assert.ok(!JSON.stringify(r.cuerpo).includes("cli-ux02"), "sin datos del cliente");
  assert.equal(f.db.prepare("SELECT revision FROM disponibilidad_selector WHERE establecimiento_id='est-ux02'").get()?.revision, antes);
  // Ampliación compatible desde mañana; luego la reducción en la vigencia sugerida.
  const ampliacion = await f.adm("PUT", ruta, f.tokens.prop, { revisionEsperada: "hor-ux02-1", vigenteDesde: MANANA, dias: semana("07:00", "23:00") }, clave());
  assert.ok([200, 201].includes(ampliacion.estado), ampliacion.texto);
  assert.equal(ampliacion.cuerpo.cambioAplicado, true);
  const rev = ampliacion.cuerpo.revisionHorario;
  const reduccion = await f.adm("PUT", ruta, f.tokens.prop, { revisionEsperada: rev, vigenteDesde: "2026-12-07", dias: semana("08:00", "18:00") }, clave());
  assert.ok([200, 201].includes(reduccion.estado), reduccion.texto);
  assert.equal(reduccion.cuerpo.vigenteDesde, "2026-12-07");
});

test("D-06: medianoche, límite de veinte conflictos y día siguiente al último compromiso", () => {
  const anterior = [{ id: "h1", desde: "2026-12-01", dias: semana("18:00", "02:00", true) }];
  const resultante = [...anterior, { id: "h2", desde: "2026-12-06", dias: semana("18:00", "23:00") }];
  const tras = { inicioMs: lima("2026-12-06", 23), finMs: lima("2026-12-07", 1), recursoId: "r1", recursoNombre: "C1", tipo: "reserva" } as const;
  const antes = { inicioMs: lima("2026-12-06", 20), finMs: lima("2026-12-06", 22), recursoId: "r1", recursoNombre: "C1", tipo: "reserva" } as const;
  const incompatibles = compromisosIncompatibles(anterior, resultante, [tras, antes]);
  assert.deepEqual(incompatibles, [tras]);
  const dto = detalleConflictos(incompatibles);
  assert.equal(dto.conflictos[0].diaSiguiente, true);
  assert.equal(diaSiguienteAlUltimo(incompatibles), "2026-12-08");
  const muchos: CompromisoAfectado[] = Array.from({ length: 23 }, (_, i) => ({ inicioMs: lima("2026-12-06", 0) + i * HORA,
    finMs: lima("2026-12-06", 0) + (i + 1) * HORA, recursoId: "r1", recursoNombre: "C1", tipo: "compromiso_externo" }));
  const detalle = detalleConflictos(muchos);
  assert.equal(detalle.conflictos.length, 20);
  assert.equal(detalle.totalConflictos, 23);
  assert.equal(detalle.hayMasConflictos, true);
});

// ---------------------------------------------------------------------------------------------------------------
// D-08 · Reorganización de canchas

test("D-08: resolución por la revisión aplicable al periodo de uso: una cancha retirada queda fuera", () => {
  const revisiones = [
    { revision: 1, desde: 0, asignaciones: [{ recursoId: "a", unidades: ["u1"] }, { recursoId: "b", unidades: ["u2"] }] },
    { revision: 2, desde: 1000, asignaciones: [{ recursoId: "a", unidades: ["u1"] }] },
  ];
  assert.equal(resolverUnidades(revisiones, "b", 500, 900).estado, "resuelta");
  assert.equal(resolverUnidades(revisiones, "b", 2000, 3000).estado, "fuera");
  assert.equal(resolverUnidades(revisiones, "z", 2000, 3000).estado, "ausente");
  assert.deepEqual([...fueraDeDistribucion(revisiones, 999)], []);
  assert.deepEqual([...fueraDeDistribucion(revisiones, 1000)], ["b"]);
});

test("D-08: combinar independientes existentes, separar conservando partes y retirar con salidas programadas", async t => {
  const f = await fixtureAdm01(t);
  const ruta = `${R.propEst}/est-ux02/configuracion-canchas`;
  const estado = async () => (await f.adm("GET", ruta, f.tokens.prop)).cuerpo;
  const declaracion = { tipo: "sin_compromisos_pendientes" };
  // Dos canchas nuevas independientes.
  let e = await estado();
  const altas = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    altas: [{ ref: "a", nombre: "Cancha A" }, { ref: "b", nombre: "Cancha B" }], activar: ["a", "b"], declaracion }, clave());
  assert.equal(altas.estado, 201, altas.texto);
  const ids = Object.fromEntries(altas.cuerpo.resultado.recursosCreados.map((c: any) => [c.ref, c.recursoId]));
  f.avanzar(2_000);
  const unidad = (id: string) => (f.db.prepare("SELECT asignaciones FROM cf01_espacio WHERE establecimiento_id='est-ux02' ORDER BY revision DESC LIMIT 1")
    .get()?.asignaciones as string);
  const unidadesA = JSON.parse(unidad(ids.a)).find((x: any) => x.recursoId === ids.a).unidades;
  // Combinar A y B en una principal nueva: las partes conservan sus unidades y la principal, su unión.
  e = await estado();
  const combinar = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    altas: [{ ref: "p", nombre: "Cancha AB" }], divisiones: [{ principal: "p", partes: [ids.a, ids.b] }], activar: ["p"], declaracion }, clave());
  assert.equal(combinar.estado, 201, combinar.texto);
  const principal = combinar.cuerpo.resultado.recursosCreados[0].recursoId;
  f.avanzar(2_000);
  const ultima = JSON.parse(unidad(principal));
  assert.deepEqual(ultima.find((x: any) => x.recursoId === ids.a).unidades, unidadesA);
  assert.equal(ultima.find((x: any) => x.recursoId === principal).unidades.length, 2);
  // Separar conservando las partes: la principal sale de la distribución; las partes vuelven a ser independientes.
  e = await estado();
  const separar = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    separaciones: [{ principal, conservar: "partes" }], declaracion }, clave());
  assert.equal(separar.estado, 201, separar.texto);
  assert.deepEqual(separar.cuerpo.resultado.separados, [{ principal, conservar: "partes", salen: [principal] }]);
  f.avanzar(2_000);
  f.materializar("est-ux02", f.ahora());
  e = await estado();
  assert.equal(e.canchas.find((c: any) => c.recursoId === principal).fueraDeDistribucion, true);
  assert.equal(e.canchas.find((c: any) => c.recursoId === ids.a).tipo, "independiente");
  assert.ok(f.db.prepare("SELECT 1 FROM recursos WHERE id=? AND activo=0").get(principal), "materializada sin borrar el recurso");
  // Una cancha que salió no vuelve a la distribución ni se reorganiza.
  const vuelta = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    divisiones: [{ principal, partes: [ids.a, ids.b] }], declaracion }, clave());
  assert.equal(vuelta.estado, 409);
  assert.equal(vuelta.cuerpo.error, "division_invalida");
});

test("D-08: retiro programado con compromisos posteriores → 409 con vigencia sugerida; protegido frente a reservas posteriores", async t => {
  const f = await fixtureAdm01(t);
  const ruta = `${R.propEst}/est-ux02/configuracion-canchas`;
  const estado = async () => (await f.adm("GET", ruta, f.tokens.prop)).cuerpo;
  const declaracion = { tipo: "sin_compromisos_pendientes" };
  let e = await estado();
  const alta = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    altas: [{ ref: "c", nombre: "Cancha C" }], activar: ["c"], declaracion }, clave());
  assert.equal(alta.estado, 201, alta.texto);
  f.avanzar(2_000);
  await f.reservar("gras-ux02-1", MANANA, 19, "cli-ux02-1");
  e = await estado();
  // Retiro con vigencia explícita anterior al fin de la Reserva → conflicto explicado, sin escritura.
  const revisiones = f.contar("cf01_espacio");
  const conflicto = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    vigenciaDesde: `${MANANA}T12:00:00`, retiros: ["gras-ux02-1"], declaracion }, clave());
  assert.equal(conflicto.estado, 409, conflicto.texto);
  assert.equal(conflicto.cuerpo.error, "ocupacion_incompatible");
  assert.equal(conflicto.cuerpo.totalConflictos, 1);
  assert.equal(conflicto.cuerpo.conflictos[0].tipo, "reserva");
  assert.equal(conflicto.cuerpo.vigenciaSugerida, `${MANANA}T20:00:00`);
  assert.equal(f.contar("cf01_espacio"), revisiones);
  // Con la vigencia sugerida, el retiro queda programado y se informa como salida.
  const programado = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    vigenciaDesde: conflicto.cuerpo.vigenciaSugerida, retiros: ["gras-ux02-1"], declaracion }, clave());
  assert.equal(programado.estado, 201, programado.texto);
  assert.deepEqual(programado.cuerpo.resultado.retirados, ["gras-ux02-1"]);
  e = await estado();
  assert.deepEqual(e.salidasProgramadas.map((s: any) => [s.recursoId, s.motivo]), [["gras-ux02-1", "retiro"]]);
  // Una reserva nueva posterior al retiro (día siguiente) no puede iniciarse; antes del retiro sí.
  const condicionesDespues = await f.http("GET",
    "/api/v1/recursos/gras-ux02-1/condiciones-gras?fecha=2026-12-07&clavesDeBloque=g1.gras-ux02-1.2026-12-07.10&opcion=total");
  assert.equal(condicionesDespues.cuerpo?.cobertura, "No disponible", condicionesDespues.texto);
  const despues = await f.retener("gras-ux02-1", "2026-12-07", 10, f.tokens.cliente(2));
  assert.notEqual(despues.estado, 201);
  const antes = await f.retener("gras-ux02-1", MANANA, 10, f.tokens.cliente(3));
  assert.equal(antes.estado, 201);
  // La salida se materializa al llegar su vigencia (idempotente, aunque el servidor se haya reiniciado).
  assert.equal(f.materializar(undefined, f.ahora()), 0);
  f.fijar(lima(MANANA, 21));
  assert.equal(f.materializar(undefined, f.ahora()), 1);
  assert.equal(f.materializar(undefined, f.ahora()), 0);
  assert.ok(f.db.prepare("SELECT 1 FROM recursos WHERE id='gras-ux02-1' AND activo=0").get());
  assert.ok(f.db.prepare("SELECT 1 FROM m05_b_reservas_gras").get(), "las Reservas se conservan");
});

test("D-08: retiro sin vigencia explícita se desplaza tras el último compromiso de la cancha", async t => {
  const f = await fixtureAdm01(t);
  const ruta = `${R.propEst}/est-ux02/configuracion-canchas`;
  const declaracion = { tipo: "sin_compromisos_pendientes" };
  let e = (await f.adm("GET", ruta, f.tokens.prop)).cuerpo;
  const alta = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial,
    altas: [{ ref: "c", nombre: "Cancha C" }], activar: ["c"], declaracion }, clave());
  assert.equal(alta.estado, 201, alta.texto);
  f.avanzar(2_000);
  await f.reservar("gras-ux02-1", MANANA, 14, "cli-ux02-1");
  e = (await f.adm("GET", ruta, f.tokens.prop)).cuerpo;
  const retiro = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial, retiros: ["gras-ux02-1"], declaracion }, clave());
  assert.equal(retiro.estado, 201, retiro.texto);
  assert.equal(retiro.cuerpo.resultado.vigenteDesde, `${MANANA}T15:00:00`);
  // No se retira la última cancha que queda en la distribución por un retiro inválido de algo ya retirado.
  e = (await f.adm("GET", ruta, f.tokens.prop)).cuerpo;
  const otra = await f.adm("POST", ruta, f.tokens.prop, { revisionEsperada: e.revisionEspacial, retiros: ["gras-ux02-1"], declaracion }, clave());
  assert.equal(otra.estado, 409);
});
