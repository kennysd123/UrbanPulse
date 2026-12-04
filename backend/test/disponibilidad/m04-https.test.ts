import assert from "node:assert/strict";

import { randomBytes, randomUUID } from "node:crypto";

import { copyFileSync, mkdtempSync, rmSync } from "node:fs";


import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";


import { abrirBaseHttps, MIGRACIONES_HTTPS_V4 } from "../../src/piloto/infraestructura/base-https.js";
import { MIGRACION_USUARIOS } from "../../src/usuarios/infraestructura/migracion-usuarios.js";
import { MIGRACION_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/migracion-establecimientos.js";
import { MIGRACION_RECURSOS } from "../../src/recursos/infraestructura/migracion-recursos.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { AutoridadPilotoM04 } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { type PoliticaPiloto } from "../../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { ErrorM04, GestionHorarioM04 } from "../../src/disponibilidad/aplicacion/gestion-horario-m04.js";
import { desplazar, generarBloques, hoyLima, interpretarSemana, solapaVigencia } from "../../src/disponibilidad/dominio/horarios-https.js";

const semana = (apertura = "07:00", cierre = "23:00") => Array.from({ length: 7 }, (_, i) => ({
  diaSemana: i + 1, intervalos: [{ horaApertura: apertura, horaCierre: cierre, diaSiguiente: false }],
}));
const cancha = { nombrePublico: "Cancha aislada de pruebas", categoria: "cancha",
  ubicacion: { distrito: "ayacucho", direccionCivil: "Emplazamiento sintético de pruebas" } } as const;
const politicaPrueba = (principal: string): PoliticaPiloto => ({
  entorno: "pruebas-aisladas-m04", revisionOperativa: "config-prueba-1",
  operadores: [{ principal, referencia: "registro-operadores-prueba-m04" }],
});
const manifiesto = (instancia: string, establecimientoId: string, venceEn: number) => ({
  instancia, entorno: politicaPrueba("prueba").entorno, establecimientoId, incluirNuevosRecursos: true, venceEn,
  alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "fixture-cercado-m04",
  aislamiento: "declaracion-solo-entorno-temporal-prueba",
  evidenciaImportaciones: "inventario-prueba-sin-importador",
  inventarioFuentes: "inventario-fuentes-del-fixture-temporal",
  fuentesExternas: [{ id: "agenda-externa-de-prueba", estado: "excluida", evidencia: "fixture-no-conectado" }],
});
const comprobante = (s: unknown) => s instanceof ErrorM04 && s.estado === 409 && s.codigo === "compromisos_no_acreditados";
const cuentas = (nombre: string) => ({ correo: nombre + "@example.test", contrasena: randomBytes(24).toString("base64url") });
const servicio = (db: DatabaseSync) => new AccesoUsuarios(new RepositorioAccesoSql(db),
  new SecretosUsuarios(), randomUUID, Date.now, 3_600_000);
const v3 = [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS, MIGRACION_RECURSOS];

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m04-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("Dominio M04: cierre, adyacencia, varios intervalos, domingo-lunes, bisiesto y vigencia", () => {
  const dias = semana();
  dias.forEach(d => { d.intervalos = []; });
  dias[6].intervalos = [{ horaApertura: "22:00", horaCierre: "02:00", diaSiguiente: true }];
  const revision = { id: "r1", desde: "2028-02-27", dias: interpretarSemana(dias)! };
  const domingo = generarBloques([revision], "2028-02-27", "cancha").bloques;
  assert.equal(domingo.length, 2);
  assert.deepEqual(domingo[1].fin, { fecha: "2028-02-28", hora: "00:00" });
  assert.deepEqual(generarBloques([revision], "2028-02-28", "cancha").bloques.map(b => b.inicio.hora), ["00:00", "01:00"]);
  assert.equal(generarBloques([revision], "2028-02-29", "cancha").estadoConfiguracion, "cerrada");
  assert.equal(generarBloques([], "2028-02-29", "cancha").motivo, "horario_ausente");
  assert.equal(generarBloques([revision], "2028-02-26", "cancha").motivo, "sin_revision_aplicable");
  assert.equal(hoyLima(Date.parse("2028-02-29T04:59:00Z")), "2028-02-28");
  const lunes = { id: "r2", desde: "2028-02-28", dias: interpretarSemana(semana("01:00", "10:00"))! };
  assert.ok(solapaVigencia(revision, lunes));
  assert.equal(interpretarSemana(semana("07:30")), undefined);
  const multiples = semana();
  multiples[0].intervalos = [
    { horaApertura: "07:00", horaCierre: "08:00", diaSiguiente: false },
    { horaApertura: "08:00", horaCierre: "10:00", diaSiguiente: false },
  ];
  assert.ok(interpretarSemana(multiples));
  multiples[0].intervalos[1].horaApertura = "07:00";
  assert.equal(interpretarSemana(multiples), undefined);
  dias[0].intervalos = [{ horaApertura: "01:00", horaCierre: "03:00", diaSiguiente: false }];
  assert.equal(interpretarSemana(dias), undefined);
});

test("Integración SQLite: v3, respaldo/restauración, rollback de migración y de revisión/selector", async t => {
  const dir = temporal(t);
  const ruta = join(dir, "piloto.sqlite");
  const respaldo = join(dir, "v3.sqlite");
  let db = abrirBaseHttps(ruta, v3);
  const m01 = servicio(db);
  const cuenta = cuentas("v3");
  await m01.aprovisionar(cuenta, "propietario", "test");
  const sesion = (await m01.iniciar(cuenta))!;
  const ficha = new GestionEstablecimientos(m01, new RepositorioEstablecimientosHttps(db), randomUUID)
    .alta(sesion.token, cancha);
  db.prepare("INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo) VALUES (?,?,?,?,?)")
    .run("m03-previo", ficha.establecimientoId, "M03 v3", "gras_sintetico", 0);
  await backup(db, respaldo);
  db.close();
  assert.throws(() => abrirBaseHttps(ruta, [...v3, "CREATE TABLE parcial(x); SELECT * FROM inexistente;"]));
  db = abrirBaseHttps(ruta, v3);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 3);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='parcial'").get(), undefined);
  db.close();
  db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V4);
  try {
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 4);
    assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
    assert.equal(servicio(db).resolverPrincipal(sesion.token).estado, "autenticado");
    assert.equal(new RepositorioRecursosHttps(db).buscar(ficha.establecimientoId, "m03-previo")?.nombre, "M03 v3");
    assert.throws(() => db.exec("INSERT INTO disponibilidad_selector VALUES ('ajeno','inexistente')"));
    const repo = new RepositorioHorariosM04(db);
    const h = { id: randomUUID(), desde: "2028-02-27", dias: interpretarSemana(semana())! };
    assert.throws(() => repo.escribir(() => {
      repo.guardar(ficha.establecimientoId, h, null, sesion.principal.usuarioId, Date.now());
      throw new Error("fallo posterior al selector");
    }), /fallo posterior/);
    assert.deepEqual(repo.historia(ficha.establecimientoId), []);
    db.exec("PRAGMA journal_mode=WAL");
    const concurrente = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
    try {
      const escritor = new RepositorioHorariosM04(concurrente);
      repo.leer(() => {
        assert.equal(repo.historia(ficha.establecimientoId).length, 0);
        escritor.escribir(() => escritor.guardar(ficha.establecimientoId, h, null, sesion.principal.usuarioId, Date.now()));
        assert.equal(repo.historia(ficha.establecimientoId).length, 0);
      });
      assert.equal(repo.historia(ficha.establecimientoId).length, 1);
    } finally { concurrente.close(); }
  } finally { db.close(); }
  copyFileSync(respaldo, ruta);
  db = abrirBaseHttps(ruta, v3);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 3);
  db.close();
  const ajena = join(dir, "demo.sqlite");
  new DatabaseSync(ajena).close();
  assert.throws(() => abrirBaseHttps(ajena), /ajena/);
});

test("Integración OBS01: frontera, base, alcance, composición, escritor, importación, fuente, expiración y 409", async t => {
  const ruta = join(temporal(t), "piloto.sqlite");
  const db = abrirBaseHttps(ruta);
  try {
    const acceso = servicio(db);
    const cuenta = cuentas("integracion");
    await acceso.aprovisionar(cuenta, "propietario", "test");
    const sesion = (await acceso.iniciar(cuenta))!;
    const est = new RepositorioEstablecimientosHttps(db);
    const m02 = new GestionEstablecimientos(acceso, est, randomUUID);
    const ficha = m02.alta(sesion.token, cancha).establecimientoId;
    const ajena = m02.alta(sesion.token, cancha).establecimientoId;
    const reloj = Date.now();
    let instante = reloj;
    let policy = politicaPrueba("test");
    const autoridad = new AutoridadPilotoM04(db, "composicion-prueba", () => policy, () => instante);
    const m = manifiesto(autoridad.identidad().instancia, ficha, reloj + 1000);
    assert.throws(() => autoridad.emitir("ajeno", m), /autorizado/);
    assert.throws(() => autoridad.emitir("test", { ...m, alcanceEspacial: "" }), /incompleto/);
    assert.throws(() => autoridad.emitir("test", { ...m, instancia: randomUUID() }), /Ámbito/);
    assert.throws(() => autoridad.emitir("test", { ...m, inventarioFuentes: undefined }), /incompleto/);
    assert.throws(() => autoridad.emitir("test", { ...m, evidenciaImportaciones: null }), /incompleto/);
    assert.throws(() => autoridad.emitir("test", { ...m, fuentesExternas: [{ ...m.fuentesExternas[0], estado: "no_conciliada" }] }), /no conciliado/);
    assert.throws(() => autoridad.emitir("test", { ...m,
      fuentesExternas: [{ ...m.fuentesExternas[0], estado: "conciliada_con_compromisos" }] }), /no conciliado/);
    const primera = autoridad.emitir("test", { ...m, incluirNuevosRecursos: false });
    assert.equal(autoridad.permite(ficha, instante), true);
    assert.equal(autoridad.permite(ajena, instante), false);
    db.prepare("INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo) VALUES (?,?,?,?,?)")
      .run("fuera-de-alcance", ficha, "Cancha", "gras_sintetico", 0);
    assert.equal(autoridad.permite(ficha, instante), false);
    const segunda = autoridad.emitir("test", m);
    assert.notEqual(primera, segunda);
    assert.equal(autoridad.permite(ficha, instante), true);
    assert.equal(new AutoridadPilotoM04(db, "otra-composicion", () => policy).permite(ficha, instante), false);
    db.exec("CREATE TABLE escritor_importacion_desconocido(x)");
    assert.equal(autoridad.permite(ficha, instante), false);
    db.exec("DROP TABLE escritor_importacion_desconocido");
    instante = m.venceEn;
    assert.equal(autoridad.permite(ficha, instante), false);
    instante = reloj;
    db.prepare("UPDATE establecimientos SET direccion='Otro ámbito' WHERE id=?").run(ficha);
    db.prepare("UPDATE establecimientos SET direccion=? WHERE id=?").run(cancha.ubicacion.direccionCivil, ficha);
    assert.equal(autoridad.permite(ficha, instante), false);
    const id = autoridad.emitir("test", m);
    const repo = new RepositorioHorariosM04(db);
    let permisoEfectivo = true;
    const gestion = new GestionHorarioM04(acceso, est, new RepositorioRecursosHttps(db), repo,
      (alcance, ahora) => autoridad.autorizarEfecto(alcance, ahora), randomUUID, () => permisoEfectivo, () => instante);
    const entrada = { revisionEsperada: null, vigenteDesde: hoyLima(reloj), dias: semana() };
    gestion.prevalidar(sesion.token, "disponibilidad:horarios:escribir", ficha);
    permisoEfectivo = false;
    assert.throws(() => gestion.editar(sesion.token, ficha, entrada), (error: unknown) =>
      error instanceof ErrorM04 && error.estado === 403);
    permisoEfectivo = true;
    policy = { ...policy, revisionOperativa: "prueba-fuentes-cambiadas" };
    assert.throws(() => gestion.editar(sesion.token, ficha, entrada), comprobante);
    assert.deepEqual(repo.historia(ficha), []);
    const invalidada = autoridad.consultar("test", id) as { estado: string; evento: { motivo: string } };
    assert.equal(invalidada.estado, "invalidada");
    assert.match(invalidada.evento.motivo, /operativa/);
    policy = politicaPrueba("test");
    assert.equal(autoridad.permite(ficha, instante), false);
    const ultima = autoridad.emitir("test", m);
    autoridad.revocar("test", ultima, "ensayo de revocación");
    assert.equal((autoridad.consultar("test", ultima) as { estado: string }).estado, "revocada");
  } finally { db.close(); }
});
