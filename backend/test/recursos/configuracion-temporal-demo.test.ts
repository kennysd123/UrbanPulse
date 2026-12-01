import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { componerRegistroPrivadoDemo } from "../../src/app-demo-establecimientos.js";
import { DDL_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioIdentidadDemoSql } from "../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";
import { ServicioIdentidadDemo } from "../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { DDL_BLOQUES_CONFIGURADOS_CANCHA } from "../../src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ACREDITACION_SINTETICA_CANCHA_DEMO } from "../../src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.js";
import { DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO } from "../../src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { ControladorDisponibilidadPublicaCancha } from "../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { ConsultarConfiguracionTemporalDemo } from "../../src/recursos/aplicacion/consultar-configuracion-temporal-demo.js";
import { RepositorioRecursosPropiosDemoSql } from "../../src/recursos/infraestructura/repositorio-recursos-propios-demo-sql.js";
import {
  RUTA_BLOQUES_PROPIOS, RUTA_HORARIOS_ATENCION,
} from "../../src/recursos/presentacion/controlador-configuracion-temporal-demo.js";
import { rutasConfiguracionTemporal } from "../../src/recursos/presentacion/openapi-configuracion-temporal-demo.js";
import { ServidorDemoSolicitudesHttp } from "../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";

const inicio = "2028-02-29";
const horarios = (id: string) => RUTA_HORARIOS_ATENCION.replace("{establecimientoId}", id);
const bloques = (id: string, recurso: string) => RUTA_BLOQUES_PROPIOS
  .replace("{establecimientoId}", id).replace("{recursoId}", recurso);
const horaComercial = { dias: "  Feriados  ", horaApertura: "Consultar", horaCierre: "Variable" };

function insertarDatos(db: DatabaseSync) {
  db.exec(DDL_ESTABLECIMIENTOS + DDL_BLOQUES_CONFIGURADOS_CANCHA);
  const est = db.prepare(`
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion, horarios_json)
    VALUES (?, ?, ?, 'ayacucho', 'Calle Demo', ?, ?)
  `);
  est.run("publicada", "Cancha pública", "cancha", "publicado", JSON.stringify([
    { ...horaComercial, campoPrivado: "excluir" }, { dias: "Domingo", horaApertura: "08:00", horaCierre: "18:00" },
  ]));
  est.run("retirada", "Cancha retirada", "cancha", "retirado", "[]");
  est.run("borrador", "Cancha borrador", "cancha", "borrador", "[]");
  est.run("salon", "Salón", "salon", "publicado", '[{"dias":"lunes"}]');
  est.run("ajena", "Cancha ajena", "cancha", "publicado", "[]");
  db.exec(`
    INSERT INTO demo_recursos_establecimiento (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo) VALUES
      ('cancha', 'publicada', 'Cancha activa', 'gras_sintetico', 1),
      ('inactiva', 'publicada', 'Cancha inactiva', 'gras_sintetico', 0),
      ('retirada-rec', 'retirada', 'Cancha retirada', 'gras_sintetico', 1),
      ('borrador-rec', 'borrador', 'Cancha borrador', 'gras_sintetico', 0),
      ('modalidad-incompatible', 'publicada', 'Antigua', 'salon', 1),
      ('categoria-incompatible', 'salon', 'Histórica', 'gras_sintetico', 1),
      ('ajena-rec', 'ajena', 'Cancha ajena', 'gras_sintetico', 1);
    INSERT INTO demo_configuraciones_cancha VALUES
      ('cancha', '2028-02-29', 'r1'), ('cancha', '2028-03-01', 'r1'),
      ('cancha', '2028-03-03', 'r1'), ('cancha', '2028-03-03', 'r2'),
      ('cancha', '2028-04-30', 'r1');
    INSERT INTO demo_bloques_configurados_cancha VALUES
      ('cancha', '2028-02-29', 'r1', 'nocturno', 1380, '2028-03-01', 90),
      ('cancha', '2028-02-29', 'r1', 'a', 540, '2028-02-29', 555),
      ('cancha', '2028-02-29', 'r1', 'B', 540, '2028-02-29', 600),
      ('cancha', '2028-02-29', 'r1', 'previo', 420, '2028-02-29', 540),
      ('cancha', '2028-04-30', 'r1', 'invalido', 1380, '2028-04-31', 0);
  `);
  const perfil = componerRegistroPrivadoDemo(db);
  for (const id of ["publicada", "retirada", "borrador", "salon"]) {
    assert.equal(perfil.asignarTitularSintetico(id), "asignada");
  }
  db.exec(`
    INSERT INTO demo_usuarios VALUES ('otro-propietario', 1);
    INSERT INTO demo_usuarios_roles VALUES ('otro-propietario', 'propietario');
    INSERT INTO demo_establecimientos_titularidad VALUES ('ajena','otro-propietario','pruebas','pruebas','pruebas',0);
  `);
  return perfil;
}

function emitir(perfil: ReturnType<typeof componerRegistroPrivadoDemo>, rol: "propietario" | "cliente") {
  const emitida = perfil.emitir(rol);
  assert.equal(emitida.estado, "emitida");
  return emitida;
}

async function entorno(t: TestContext, conTemporal = true) {
  const db = new DatabaseSync(":memory:");
  const perfil = insertarDatos(db);
  db.exec(DDL_ACREDITACION_SINTETICA_CANCHA_DEMO + DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO);
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { throw new Error("Escritura no esperada"); } },
    registroEstablecimiento: perfil.controlador,
    recursosPropios: perfil.recursosPropios(),
    configuracionTemporal: conTemporal ? perfil.configuracionTemporal() : undefined,
    disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioDisponibilidadPublicaCanchaSql(db)),
  });
  const { url } = await servidor.iniciar();
  t.after(async () => { await servidor.detener(); db.close(); });
  return { db, perfil, url };
}

function llamada(base: string, ruta: string, credencial?: string, method = "GET") {
  return fetch(base + ruta, { method, headers: credencial ? { Authorization: "Bearer " + credencial } : {} });
}

async function respuesta(res: Response, codigo: number) {
  assert.equal(res.status, codigo);
  assert.equal(res.headers.get("cache-control"), "no-store");
  return res.json();
}

test("consulta horario propio, mantiene orden y textos y admite estados de publicación y actividad", async t => {
  const { db, perfil, url } = await entorno(t);
  const { credencial } = emitir(perfil, "propietario");
  db.exec("PRAGMA query_only = ON");
  assert.deepEqual(await respuesta(await llamada(url, horarios("publicada"), credencial), 200), {
    establecimientoId: "publicada",
    horariosAtencion: [horaComercial, { dias: "Domingo", horaApertura: "08:00", horaCierre: "18:00" }],
  });
  for (const id of ["borrador", "retirada"]) {
    assert.deepEqual(await respuesta(await llamada(url, horarios(id), credencial), 200), { establecimientoId: id, horariosAtencion: [] });
  }
  const invalida = await respuesta(await llamada(url, horarios("salon"), credencial), 503) as { error: string };
  assert.equal(invalida.error, "servicio_no_disponible");
  for (const [id, recurso] of [["publicada", "inactiva"], ["retirada", "retirada-rec"], ["borrador", "borrador-rec"]]) {
    const res = await respuesta(await llamada(url, bloques(id, recurso) + "?fecha=" + inicio, credencial), 200);
    assert.deepEqual(res, { establecimientoId: id, recursoId: recurso, fecha: inicio, referenciaTemporal: "America/Lima",
      estadoConfiguracion: "indeterminada", motivo: "configuracion_ausente", bloques: [] });
  }
});

test("acredita bearer vigente y alcance antes de exponer horarios o modalidad", async t => {
  const { db, perfil, url } = await entorno(t);
  const titular = emitir(perfil, "propietario").credencial;
  const cliente = emitir(perfil, "cliente").credencial;
  const revocada = emitir(perfil, "propietario");
  assert.equal(perfil.revocar(revocada.credencialId), "revocada");
  const operador = Symbol("operador de pruebas");
  const repo = new RepositorioIdentidadDemoSql(db);
  const vencida = new ServicioIdentidadDemo(repo, operador, () => Date.now() - 120000, 60000)
    .emitir(operador, "otro-propietario");
  const otro = new ServicioIdentidadDemo(repo, operador).emitir(operador, "otro-propietario");
  assert.equal(vencida.estado, "emitida");
  assert.equal(otro.estado, "emitida");
  for (const ruta of [horarios("publicada"), bloques("publicada", "cancha") + "?fecha=" + inicio]) {
    for (const cred of [undefined, "invalida", vencida.credencial, revocada.credencial]) {
      const res = await llamada(url, ruta, cred);
      assert.equal(res.headers.get("www-authenticate"), "Bearer");
      assert.equal((await respuesta(res, 401) as { error: string }).error, "credencial_invalida");
    }
    await respuesta(await llamada(url, ruta, cliente), 403);
    await respuesta(await llamada(url, ruta, otro.credencial), 404);
  }
  const neutral = await respuesta(await llamada(url, horarios("ajena"), titular), 404);
  for (const recurso of ["ajena-rec", "borrador-rec", "inexistente"]) {
    assert.deepEqual(await respuesta(await llamada(url, bloques("publicada", recurso) + "?fecha=" + inicio, titular), 404), neutral);
  }
  for (const [id, recurso] of [["publicada", "modalidad-incompatible"], ["salon", "categoria-incompatible"]]) {
    assert.equal((await respuesta(await llamada(url, bloques(id, recurso) + "?fecha=" + inicio, titular), 409) as { error: string }).error,
      "modalidad_incompatible");
  }
  await respuesta(await llamada(url, bloques("ajena", "ajena-rec") + "?fecha=" + inicio, otro.credencial), 200);
});

test("conserva los extremos, orden y cardinalidad de G7-F10 sin acreditar disponibilidad", async t => {
  const { db, perfil, url } = await entorno(t);
  const cred = emitir(perfil, "propietario").credencial;
  const detalle = bloques("publicada", "cancha") + "?fecha=";
  const leer = async (fecha: string, estado = 200) => respuesta(await llamada(url, detalle + fecha, cred), estado);
  db.exec("PRAGMA query_only = ON");
  const cambios = db.prepare("SELECT total_changes() AS total").get()?.total;
  const contexto = { establecimientoId: "publicada", recursoId: "cancha", referenciaTemporal: "America/Lima" };
  const registrada = await leer(inicio);
  const extremo = (hora: string, fecha = inicio) => ({ fecha, hora });
  assert.deepEqual(registrada, { ...contexto, fecha: inicio, estadoConfiguracion: "registrada", revisionConfiguracion: "r1", bloques: [
    { bloqueId: "previo", inicio: extremo("07:00"), fin: extremo("09:00") },
    { bloqueId: "B", inicio: extremo("09:00"), fin: extremo("10:00") },
    { bloqueId: "a", inicio: extremo("09:00"), fin: extremo("09:15") },
    { bloqueId: "nocturno", inicio: extremo("23:00"), fin: extremo("01:30", "2028-03-01") },
  ] });
  assert.deepEqual(await leer(inicio), registrada);
  assert.deepEqual(await leer("2028-03-01"), { ...contexto, fecha: "2028-03-01", estadoConfiguracion: "registrada",
    revisionConfiguracion: "r1", bloques: [] });
  for (const [fecha, motivo] of [["2028-03-02", "configuracion_ausente"], ["2028-03-03", "revisiones_multiples"]]) {
    assert.deepEqual(await leer(fecha), { ...contexto, fecha, estadoConfiguracion: "indeterminada", motivo, bloques: [] });
  }
  assert.equal((await leer("2028-04-30", 503) as { error: string }).error, "servicio_no_disponible");
  for (const fecha of ["0000-02-29", "2025-02-29", "2028-2-29", "2028-04-31"]) await leer(fecha, 400);
  const publica = await llamada(url, "/api/v1/demo/canchas/cancha/disponibilidad?fecha=" + inicio);
  const disp = await respuesta(publica, 200) as { estadoConfiguracion: string; garantiaReserva: boolean; retencionCreada: boolean; bloques: unknown[] };
  assert.equal(disp.estadoConfiguracion, "no-determinable");
  assert.equal(disp.garantiaReserva, false);
  assert.equal(disp.retencionCreada, false);
  assert.deepEqual(disp.bloques, []);
  assert.equal(db.prepare("SELECT total_changes() AS total").get()?.total, cambios);
  assert.equal(db.isTransaction, false);
  db.exec("PRAGMA query_only = OFF; ALTER TABLE demo_bloques_configurados_cancha RENAME TO debajo_de_prueba");
  assert.equal((await leer(inicio, 503) as { error: string }).error, "servicio_no_disponible");
  assert.equal(db.isTransaction, false);
});

test("contrato HTTP de solo lectura coincide con OpenAPI y conserva el perfil anterior", async t => {
  const { perfil, url } = await entorno(t);
  const anterior = await entorno(t, false);
  const cred = emitir(perfil, "propietario").credencial;
  type Api = { paths: Record<string, unknown>; components: { securitySchemes: Record<string, unknown> } };
  const actual = await (await llamada(url, "/openapi.json")).json() as Api;
  const previo = await (await llamada(anterior.url, "/openapi.json")).json() as Api;
  const { [RUTA_HORARIOS_ATENCION]: opHorarios, [RUTA_BLOQUES_PROPIOS]: opBloques, ...resto } = actual.paths;
  assert.deepEqual(resto, previo.paths);
  assert.deepEqual(opHorarios, rutasConfiguracionTemporal[RUTA_HORARIOS_ATENCION]);
  assert.deepEqual(opBloques, rutasConfiguracionTemporal[RUTA_BLOQUES_PROPIOS]);
  assert.ok(actual.components.securitySchemes.bearerPropietarioDemo);
  assert.equal((await llamada(url, "/docs")).status, 200);
  for (const ruta of [horarios("publicada"), bloques("publicada", "cancha") + "?fecha=" + inicio]) {
    for (const metodo of ["POST", "PATCH", "PUT", "DELETE", "HEAD"]) {
      const res = await llamada(url, ruta, cred, metodo);
      assert.equal(res.status, 405);
      assert.equal(res.headers.get("allow"), "GET");
      assert.equal(res.headers.get("cache-control"), "no-store");
    }
    const conCuerpo = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(url, { path: ruta, method: "GET", headers: { "Content-Length": 2, Authorization: "Bearer " + cred } },
        res => { res.resume(); resolve(res.statusCode); });
      req.once("error", reject);
      req.end("{}");
    });
    assert.equal(conCuerpo, 400);
  }
  for (const ruta of [horarios("publicada") + "?fecha=" + inicio, horarios("%2F"), bloques("publicada", "cancha"),
    bloques("publicada", "cancha") + "?fecha=" + inicio + "&fecha=" + inicio, bloques("publicada", "%ZZ") + "?fecha=" + inicio]) {
    await respuesta(await llamada(url, ruta, cred), 400);
  }
});

test("identidad y datos temporales comparten instantánea SQLite aunque otra conexión confirme un cambio", t => {
  const carpeta = mkdtempSync(join(tmpdir(), "urbanpulse-rf09-c-"));
  const ruta = join(carpeta, "snapshot.sqlite");
  const db = new DatabaseSync(ruta);
  const otra = new DatabaseSync(ruta);
  t.after(() => {
    otra.close();
    db.close();
    for (const archivo of [ruta, ruta + "-wal", ruta + "-shm"]) rmSync(archivo, { force: true });
    rmdirSync(carpeta);
  });
  db.exec("PRAGMA journal_mode=WAL");
  const perfil = insertarDatos(db);
  const cred = emitir(perfil, "propietario").credencial;
  const repo = new RepositorioIdentidadDemoSql(db);
  const servicio = new ServicioIdentidadDemo(repo, Symbol());
  let escribir = true;
  const casos = new ConsultarConfiguracionTemporalDemo(new RepositorioRecursosPropiosDemoSql(db, conexion => {
    repo.verificarParticipacion(conexion);
    return {
      esPropietarioElegible: id => servicio.esPropietarioElegible(id),
      resolverPrincipal(token) {
        const resultado = servicio.resolverPrincipal(token);
        if (escribir) {
          escribir = false;
          otra.exec("UPDATE demo_establecimientos SET horarios_json = '[]' WHERE establecimiento_id = 'publicada'");
        }
        return resultado;
      },
    };
  }));
  const primera = casos.ejecutar(cred, "publicada", { tipo: "horarios" });
  assert.equal(primera.estado, "horarios");
  assert.equal(primera.horarios.length, 2);
  assert.deepEqual(casos.ejecutar(cred, "publicada", { tipo: "horarios" }), { estado: "horarios", horarios: [] });
  assert.equal(db.isTransaction, false);
});
