import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { consultarAgendaPublicaCancha } from "../../../src/disponibilidad/aplicacion/consultar-agenda-publica-cancha.js";
import { RepositorioAgendaPublicaCanchaSql } from "../../../src/disponibilidad/infraestructura/repositorio-agenda-publica-cancha-sql.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { fechasAgendaDemo, sembrarEvidenciaAgendaDemo } from "../../../src/disponibilidad/infraestructura/sembrar-agenda-publica-cancha-demo.js";
import {
  ControladorDisponibilidadPublicaCancha, RUTA_AGENDA_CANCHA, RUTA_DISPONIBILIDAD_CANCHA,
} from "../../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import type { operacionAgendaCancha } from "../../../src/disponibilidad/presentacion/openapi-agenda-publica-cancha.js";
import { SembradorDatosSinteticos } from "../../../src/establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { CANCHA_DEMO } from "../infraestructura/fixture-disponibilidad-publica.js";

const base = "2026-12-10";
const estados = ["impedido", "libre", "reservado", "bloqueado", "impedido", "indeterminado"];
const consulta = (fecha: string, id = CANCHA_DEMO, ruta = RUTA_AGENDA_CANCHA) =>
  ruta.replace("{recursoId}", id) + "?fecha=" + fecha;

function fixture(t: TestContext, fecha = base) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-agenda-test-"));
  const ruta = join(dir, "demo.sqlite");
  const conexiones: DatabaseSync[] = [];
  const abrir = () => {
    const db = new DatabaseSync(ruta);
    conexiones.push(db);
    return db;
  };
  t.after(() => {
    for (const db of conexiones) db.close();
    rmSync(dir, { recursive: true });
  });
  new SembradorDatosSinteticos().sembrarRutaNueva(ruta);
  const db = abrir();
  db.exec("PRAGMA journal_mode = WAL");
  const fechas = sembrarEvidenciaAgendaDemo(db, fecha);
  return { db, abrir, fechas };
}

async function dto(repo: RepositorioAgendaPublicaCanchaSql, fecha = base) {
  const resultado = await consultarAgendaPublicaCancha(CANCHA_DEMO, fecha, repo);
  assert.equal(resultado.tipo, "consultada");
  return resultado.dato;
}

async function servidor(t: TestContext, db: DatabaseSync, agenda = true) {
  const repo = new RepositorioAgendaPublicaCanchaSql(db);
  const http = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { throw new Error("Operación fuera del alcance"); } },
    conEstablecimientos: true,
    disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioDisponibilidadPublicaCanchaSql(db)),
    agendaCancha: agenda ? new ControladorDisponibilidadPublicaCancha({
      leer(id, fecha) {
        if (id === "provocar-500") throw new Error("Detalle de error privado");
        return repo.leer(id, fecha);
      },
    }, "agenda") : undefined,
  });
  t.after(() => http.detener());
  return (await http.iniciar()).url;
}

test("AG-02 a AG-04: semillas reproducibles, estados saneados y extremos civiles", async t => {
  const { db, fechas } = fixture(t, "2028-02-29");
  const repetida = fixture(t, "2028-02-29");
  const repo = new RepositorioAgendaPublicaCanchaSql(db);
  db.exec("PRAGMA query_only = ON");
  const cambios = () => db.prepare("SELECT total_changes() AS total").get()?.total;
  const antes = cambios();
  const dia = await dto(repo, fechas.conBloques);
  assert.deepEqual(dia.bloques.map(b => b.estado), estados);
  assert.equal(dia.estadoConfiguracion, "acreditada");
  assert.equal(dia.referenciaTemporal, "America/Lima");
  assert.equal(dia.naturalezaEvidencia, "sintetica");
  assert.equal(dia.garantiaReserva, false);
  assert.equal(dia.retencionCreada, false);
  assert.equal(new Date(dia.consultadaEn).toISOString(), dia.consultadaEn);
  assert.deepEqual(dia.bloques.map(b => [b.inicio.hora, b.fin.hora]), [
    [{ hora: 0, minuto: 0 }, { hora: 0, minuto: 30 }],
    [{ hora: 7, minuto: 0 }, { hora: 9, minuto: 0 }],
    [{ hora: 9, minuto: 0 }, { hora: 10, minuto: 0 }],
    [{ hora: 10, minuto: 0 }, { hora: 11, minuto: 30 }],
    [{ hora: 11, minuto: 30 }, { hora: 12, minuto: 30 }],
    [{ hora: 23, minuto: 0 }, { hora: 1, minuto: 0 }],
  ]);
  assert.deepEqual(dia.bloques.at(-1)?.fin.fecha, { anio: 2028, mes: 3, dia: 1 });
  for (const bloque of dia.bloques) {
    const extras = bloque.estado === "impedido" ? ["motivo"] : bloque.estado === "indeterminado" ? ["motivos"] : [];
    assert.deepEqual(Object.keys(bloque).sort(), ["inicio", "fin", "estado", ...extras].sort());
  }
  assert.doesNotMatch(JSON.stringify(dia), /interno-|testigo-|efecto-|hecho-|persona|importe|credencial/i);
  assert.deepEqual(dia, { ...await dto(new RepositorioAgendaPublicaCanchaSql(repetida.db), fechas.conBloques),
    consultadaEn: dia.consultadaEn });
  const vacia = await dto(repo, fechas.sinBloques);
  const ausente = await dto(repo, fechas.sinRevision);
  assert.deepEqual(vacia.bloques, []);
  assert.deepEqual(ausente.bloques, []);
  assert.equal(vacia.estadoConfiguracion, "acreditada");
  assert.equal("revisionConfiguracion" in vacia && vacia.revisionConfiguracion, "r1");
  assert.equal(ausente.estadoConfiguracion, "no-determinable");
  assert.equal("revisionConfiguracion" in ausente, false);
  assert.equal(cambios(), antes);
  assert.throws(() => fechasAgendaDemo("2027-02-29"));
  assert.throws(() => fechasAgendaDemo("9999-12-30"));
});

test("AG-02 y AG-03: dos conexiones conservan testigos y atribuciones de la instantánea", async t => {
  const { db, abrir } = fixture(t);
  const escritor = abrir();
  let retiro = false;
  const repo = new RepositorioAgendaPublicaCanchaSql(db, () => {
    if (retiro) return;
    escritor.exec(`
      BEGIN IMMEDIATE;
      DELETE FROM demo_agenda_espacial_sintetica_r3;
      DELETE FROM demo_agenda_atribucion_sintetica_r3 WHERE tipo_testigo = 'reserva-confirmada-sintetica';
      COMMIT;
    `);
    retiro = true;
  });
  const antes = await dto(repo);
  assert.equal(retiro, true);
  assert.deepEqual(antes.bloques.map(b => b.estado), estados);
  const despues = await dto(repo);
  assert.deepEqual(despues.bloques.map(b => b.estado), [
    "impedido", "indeterminado", "impedido", "bloqueado", "impedido", "indeterminado",
  ]);
});

test("AG-03: dos categorías concluyentes o un testigo ajeno al intervalo no se atribuyen", async t => {
  const { db } = fixture(t);
  const repo = new RepositorioAgendaPublicaCanchaSql(db);
  db.exec(`
    UPDATE demo_efectos_ocupacion_sinteticas_cancha
    SET inicio_minuto = 540 WHERE efecto_id = 'efecto-bloqueo-sintetico-r3';
    UPDATE demo_agenda_atribucion_sintetica_r3
    SET inicio_minuto = 540 WHERE efecto_id = 'efecto-bloqueo-sintetico-r3';
  `);
  const dosCausas = (await dto(repo)).bloques[2];
  assert.equal(dosCausas.estado, "impedido");
  assert.equal("motivo" in dosCausas && dosCausas.motivo, "uso-incompatible");
  db.exec("UPDATE demo_agenda_atribucion_sintetica_r3 SET fin_minuto = 675 WHERE efecto_id = 'efecto-bloqueo-sintetico-r3'");
  assert.equal((await dto(repo)).bloques[3].estado, "impedido");
});

test("AG-02 y AG-03: faltantes de cobertura y revisiones múltiples conservan incertidumbre", async t => {
  const { db } = fixture(t);
  const repo = new RepositorioAgendaPublicaCanchaSql(db);
  db.exec("DELETE FROM demo_coberturas_ocupacion_sinteticas_cancha WHERE clase_efecto = 'tiempo-operativo'");
  const manana = (await dto(repo)).bloques[1];
  assert.equal(manana.estado, "indeterminado");
  assert.ok("motivos" in manana && manana.motivos.includes("cobertura-de-ocupaciones-insuficiente"));
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, 'otra-revision')").run(CANCHA_DEMO, base);
  const consultas = await dto(repo);
  assert.equal(consultas.estadoConfiguracion, "no-determinable");
  assert.deepEqual(consultas.bloques, []);
});

test("AG-01 y AG-04: HTTP, OpenAPI, Swagger, elegibilidad y coexistencia R2", async t => {
  const { db } = fixture(t);
  const actual = await servidor(t, db);
  const sinAgenda = await servidor(t, db, false);
  const spec = async (url: string) => await (await fetch(url + "/openapi.json")).json() as {
    paths: Record<string, unknown>; components: { schemas: Record<string, unknown> };
  };
  const vigente = await spec(actual);
  const anterior = await spec(sinAgenda);
  const { [RUTA_AGENDA_CANCHA]: ruta, ...resto } = vigente.paths;
  const { AgendaPublicaCancha: esquema, ...esquemasPrevios } = vigente.components.schemas;
  assert.ok(esquema);
  assert.deepEqual(esquemasPrevios, anterior.components.schemas);
  assert.deepEqual(resto, anterior.paths);
  const { get } = ruta as { get: typeof operacionAgendaCancha };
  assert.deepEqual(Object.keys(get.responses), ["200", "400", "404", "405", "500", "503"]);
  assert.match(await (await fetch(actual + "/docs")).text(), /swagger-ui/);
  assert.match(await (await fetch(actual + "/docs/swagger-initializer.js")).text(), /\/openapi\.json/);

  for (const { value } of Object.values(get.responses["200"].content["application/json"].examples)) {
    const respuesta = await fetch(actual + consulta(value.fecha));
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    const cuerpo = await respuesta.json() as typeof value;
    assert.equal(new Date(cuerpo.consultadaEn).toISOString(), cuerpo.consultadaEn);
    assert.deepEqual({ ...cuerpo, consultadaEn: value.consultadaEn }, value);
  }
  const r2 = await (await fetch(actual + consulta(base, CANCHA_DEMO, RUTA_DISPONIBILIDAD_CANCHA))).json() as {
    bloques: { resultado: string }[];
  };
  assert.equal(r2.bloques[1].resultado, "no-determinable");
  assert.equal(r2.bloques[2].resultado, "impedido");
  assert.doesNotMatch(JSON.stringify(r2), /consultadaEn|naturaleza.*agenda|reservado|bloqueado/);

  async function error(path: string, estado: 400 | 404 | 405 | 500 | 503, codigo: string, opciones?: RequestInit) {
    const respuesta = await fetch(actual + path, opciones);
    const contrato = get.responses[estado];
    assert.equal(respuesta.status, estado);
    assert.equal(respuesta.headers.get("cache-control"), contrato.headers["Cache-Control"].schema.enum[0]);
    assert.deepEqual(await respuesta.json(), contrato.content["application/json"].examples[codigo].value);
  }
  await error(consulta("2026-02-29"), 400, "parametros_invalidos");
  await error(consulta(base) + "&fecha=" + base, 400, "parametros_invalidos");
  await error(consulta(base, "demo-rec-karaoke-01-a"), 400, "modalidad_fuera_de_alcance");
  await error(consulta(base, "inexistente"), 404, "cancha_no_encontrada");
  await error(consulta(base, "demo-rec-cancha-01-c"), 404, "cancha_no_encontrada");
  await error(consulta(base), 405, "metodo_no_permitido", { method: "OPTIONS" });
  const head = await fetch(actual + consulta(base), { method: "HEAD" });
  assert.equal(head.status, 405);
  assert.equal(head.headers.get("allow"), "GET");
  assert.equal(await head.text(), "");
  await error(consulta(base), 400, "peticion_invalida", { method: "POST", body: "{}" });
  await error(consulta(base, "provocar-500"), 500, "error_fatal");
  db.exec("UPDATE demo_agenda_espacial_sintetica_r3 SET evidencia_json = '{}'");
  await error(consulta(base), 503, "lectura_no_acreditada");
  db.exec("UPDATE demo_establecimientos SET estado_publicacion = 'retirado' WHERE establecimiento_id = 'demo-est-cancha-01'");
  await error(consulta(base), 404, "cancha_no_encontrada");
});
