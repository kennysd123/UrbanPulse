import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { AutorizacionPropietario } from "../../../src/establecimientos/aplicacion/autorizacion-propietario.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { DDL_TITULARIDAD_DEMO, RepositorioTitularidadDemoSql } from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { ControladorFichaEstablecimiento } from "../../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import { RepositorioRecursosPublicosSql } from "../../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { DDL_IDENTIDAD_DEMO, RepositorioIdentidadDemoSql } from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";
import { DDL_SOLICITUDES_EVENTO, RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { RepositorioColeccionSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-coleccion-solicitudes-evento-sql.js";
import { SolicitudesContextualesDemo } from "../../../src/solicitudes/aplicacion/solicitudes-contextuales-demo.js";
import type { SolicitudContextual } from "../../../src/solicitudes/aplicacion/solicitudes-contextuales-demo.js";
import {
  DDL_SOLICITUDES_CONTEXTUALES_DEMO, RepositorioSolicitudesContextualesDemoSql,
} from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-contextuales-demo-sql.js";
import { sembrarUnidadesEventoDemo, UNIDADES_EVENTO_DEMO } from "../../../src/solicitudes/infraestructura/sembrar-solicitudes-contextuales-demo.js";
import {
  ControladorSolicitudesContextualesDemo, RUTA_ALTA_CONTEXTUAL, RUTA_BANDEJA_PROPIETARIO,
} from "../../../src/solicitudes/presentacion/controlador-solicitudes-contextuales-demo.js";
import { ejemploSolicitud } from "../../../src/solicitudes/presentacion/openapi-demo.js";
import { rutasSolicitudesContextuales } from "../../../src/solicitudes/presentacion/openapi-solicitudes-contextuales-demo.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";

const [salon, recreo] = UNIDADES_EVENTO_DEMO;
const entrada = {
  solicitudId: "evento-contextual-demo",
  establecimientoId: salon.establecimientoId, unidadId: salon.unidadId,
  fechaEvento: { anio: 2028, mes: 2, dia: 29 }, cantidadPersonas: 12, serviciosSolicitados: ["Decoración"],
};
const rutaLegacy = "/api/v1/solicitudes-evento";

function entorno(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const ddl of [DDL_ESTABLECIMIENTOS, DDL_IDENTIDAD_DEMO, DDL_TITULARIDAD_DEMO,
    DDL_SOLICITUDES_EVENTO, DDL_SOLICITUDES_CONTEXTUALES_DEMO]) db.exec(ddl);
  const agregarEstablecimiento = db.prepare(`
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
    VALUES (?, ?, ?, 'ayacucho', 'Calle Demo', 'publicado')
  `);
  for (const unidad of UNIDADES_EVENTO_DEMO) {
    agregarEstablecimiento.run(unidad.establecimientoId, unidad.nombre, unidad.modalidad);
  }
  sembrarUnidadesEventoDemo(db);

  db.exec(`
    INSERT INTO demo_usuarios VALUES ('cliente-verificado',1), ('titular-salon',1), ('titular-recreo',1);
    INSERT INTO demo_usuarios_roles VALUES
      ('cliente-verificado','cliente'), ('titular-salon','propietario'), ('titular-recreo','propietario');
  `);
  const operador = Symbol("operador de prueba");
  let ahora = 1000;
  const repoUsuarios = new RepositorioIdentidadDemoSql(db);
  const servicio = new ServicioIdentidadDemo(repoUsuarios, operador, () => ahora, 100);
  const titularidad = new RepositorioTitularidadDemoSql(db, conexion => {
    repoUsuarios.verificarParticipacion(conexion);
    return repoUsuarios;
  });
  const permisos = new AutorizacionPropietario(
    servicio, titularidad, titularidad, { autoridad: operador, autor: "fixture-local" }, () => false, () => ahora,
  );
  for (const [unidad, titularId] of [[salon, "titular-salon"], [recreo, "titular-recreo"]] as const) {
    assert.equal(permisos.asignarInicial(operador, unidad.establecimientoId, titularId, {
      establecimientoId: unidad.establecimientoId, titularId, referencia: "fixture", origen: "operador-local",
    }), "asignada");
  }

  function emitir(usuario: string) {
    const credencial = servicio.emitir(operador, usuario);
    if (credencial.estado !== "emitida") throw new Error("Fixture de identidad inválida");
    return credencial;
  }
  const trabajo = new RepositorioSolicitudesContextualesDemoSql(db, conexion => {
    repoUsuarios.verificarParticipacion(conexion);
    return servicio;
  });
  const casos = new SolicitudesContextualesDemo(trabajo);
  const repoLegacy = new RepositorioSolicitudesEventoSql(db);
  async function iniciar(habilitado = true) {
    const ficha = new RepositorioFichaEstablecimientoSql(db);
    const srv = new ServidorDemoSolicitudesHttp({
      registro: repoLegacy, lecturaIndividual: repoLegacy,
      lecturaColeccion: new RepositorioColeccionSolicitudesEventoSql(db),
      conEstablecimientos: true,
      fichaEstablecimiento: new ControladorFichaEstablecimiento(ficha, new RepositorioRecursosPublicosSql(db), ficha),
      solicitudesContextuales: habilitado ? new ControladorSolicitudesContextualesDemo(casos) : undefined,
    });
    const direccion = await srv.iniciar();
    t.after(() => srv.detener());
    return direccion.url;
  }
  return {
    db, trabajo, casos, emitir, iniciar,
    avanzar: () => { ahora += 101; },
    revocar: (credencialId: string) => servicio.revocar(operador, credencialId),
  };
}

function enviarJson(base: string, ruta: string, dato: unknown, credencial?: string) {
  return fetch(base + ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(credencial ? { Authorization: "Bearer " + credencial } : {}) },
    body: JSON.stringify(dato),
  });
}
function bandeja(base: string, credencial?: string, query = "") {
  return fetch(base + RUTA_BANDEJA_PROPIETARIO + query, {
    headers: credencial ? { Authorization: "Bearer " + credencial } : {},
  });
}

test("ficha → solicitud → bandeja con dos titulares, persistencia y separación del legado", async t => {
  const e = entorno(t);
  const cliente = e.emitir("cliente-verificado").credencial;
  const titularSalon = e.emitir("titular-salon").credencial;
  const titularRecreo = e.emitir("titular-recreo").credencial;
  const base = await e.iniciar();
  for (const unidad of UNIDADES_EVENTO_DEMO) {
    const ficha = await fetch(base + "/api/v1/demo/establecimientos/" + unidad.establecimientoId);
    assert.equal(ficha.status, 200);
    const dto = await ficha.json() as { establecimiento: { recursos: { recursoId: string }[] } };
    assert.equal(dto.establecimiento.recursos[0].recursoId, unidad.unidadId);
  }
  assert.equal((await enviarJson(base, rutaLegacy, ejemploSolicitud)).status, 201);
  const inicial = await enviarJson(base, RUTA_ALTA_CONTEXTUAL, entrada, cliente);
  assert.equal(inicial.status, 201);
  const jsonInicial = await inicial.json();
  assert.deepEqual(jsonInicial, { estado: "registrada", solicitud: { ...entrada, modalidad: "salon", estado: "registrada" } });
  assert.equal(e.db.prepare("SELECT cliente_id FROM demo_solicitudes_evento_contextuales").get()?.cliente_id, "cliente-verificado");
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, { ...entrada, cantidadPersonas: 99 }, cliente)).status, 409);

  const idSegundo = "aaa-salon";
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, { ...entrada, solicitudId: idSegundo }, cliente)).status, 201);
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, {
    ...entrada, solicitudId: "evento-recreo", establecimientoId: recreo.establecimientoId, unidadId: recreo.unidadId,
  }, cliente)).status, 201);
  type Listado = { solicitudes: SolicitudContextual[]; navegacion: { siguienteDesplazamiento: number | null } };
  const primera = (await (await bandeja(base, titularSalon, "?limite=1")).json()) as Listado;
  assert.deepEqual(primera.solicitudes.map(s => s.solicitudId), [idSegundo]);
  assert.equal(primera.navegacion.siguienteDesplazamiento, 1);
  const segunda = (await (await bandeja(base, titularSalon, "?limite=1&desplazamiento=1")).json()) as Listado;
  assert.equal(segunda.navegacion.siguienteDesplazamiento, null);
  assert.deepEqual(segunda.solicitudes, [{ ...entrada, modalidad: "salon", estado: "registrada" }]);
  const otra = (await (await bandeja(base, titularRecreo)).json()) as Listado;
  assert.deepEqual(otra.solicitudes.map(s => [s.solicitudId, s.modalidad]), [["evento-recreo", "recreo"]]);
  const vacia = (await (await bandeja(base, titularSalon, "?desplazamiento=50")).json()) as Listado;
  assert.deepEqual(vacia.solicitudes, []);
  assert.doesNotMatch(JSON.stringify([primera, segunda, otra]), /clienteId|cliente-verificado|titularId|titular-salon|credencial/);

  assert.equal((await fetch(base + rutaLegacy + "/" + entrada.solicitudId)).status, 404);
  assert.equal((await fetch(base + rutaLegacy + "/" + ejemploSolicitud.solicitudId)).status, 200);
  const legado = (await (await fetch(base + "/api/v1/demo/solicitudes-evento")).json()) as Listado;
  assert.deepEqual(legado.solicitudes.map(s => s.solicitudId), [ejemploSolicitud.solicitudId]);
});

test("verifica credenciales y roles de ambas rutas y rechaza campos protegidos y parejas inválidas", async t => {
  const e = entorno(t);
  const base = await e.iniciar();
  const clienteVencido = e.emitir("cliente-verificado");
  const propietarioVencido = e.emitir("titular-salon");
  e.avanzar();
  const clienteRevocado = e.emitir("cliente-verificado");
  const propietarioRevocado = e.emitir("titular-salon");
  assert.equal(e.revocar(clienteRevocado.credencialId), "revocada");
  assert.equal(e.revocar(propietarioRevocado.credencialId), "revocada");
  const cliente = e.emitir("cliente-verificado").credencial;
  const propietario = e.emitir("titular-salon").credencial;
  for (const c of [undefined, "inválida", clienteVencido.credencial, clienteRevocado.credencial]) {
    assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, entrada, c)).status, 401);
  }
  for (const c of [undefined, "inválida", propietarioVencido.credencial, propietarioRevocado.credencial]) {
    assert.equal((await bandeja(base, c)).status, 401);
  }
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, entrada, propietario)).status, 403);
  assert.equal((await bandeja(base, cliente)).status, 403);
  for (const campo of ["clienteId", "titularId", "modalidad", "estado"]) {
    assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, { ...entrada, [campo]: "otro" }, cliente)).status, 400);
  }
  assert.equal((await bandeja(base, propietario, "?titularId=titular-recreo")).status, 400);
  assert.equal((await bandeja(base, propietario, "?limite=1&limite=2")).status, 400);
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, { ...entrada, unidadId: recreo.unidadId }, cliente)).status, 404);
  e.db.prepare("UPDATE demo_recursos_establecimiento SET activo = 0 WHERE recurso_id = ?").run(salon.unidadId);
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, entrada, cliente)).status, 404);
  e.db.prepare("UPDATE demo_recursos_establecimiento SET activo = 1 WHERE recurso_id = ?").run(salon.unidadId);
  e.db.prepare("UPDATE demo_establecimientos SET estado_publicacion = 'borrador' WHERE establecimiento_id = ?").run(salon.establecimientoId);
  assert.equal((await enviarJson(base, RUTA_ALTA_CONTEXTUAL, entrada, cliente)).status, 404);
  assert.equal(e.db.prepare("SELECT count(*) AS total FROM demo_solicitudes_evento_contextuales").get()?.total, 0);
});

test("FK compuesta habilitada, rollback y guarda ante integridad desactivada", t => {
  const e = entorno(t);
  const cliente = e.emitir("cliente-verificado").credencial;
  assert.equal(e.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.throws(() => e.trabajo.ejecutar("escritura", ctx => {
    ctx.guardar({ ...entrada, unidadId: recreo.unidadId, modalidad: "salon", estado: "registrada" }, "cliente-verificado");
  }), /FOREIGN KEY/);
  assert.throws(() => e.trabajo.ejecutar("escritura", ctx => {
    assert.equal(ctx.guardar({ ...entrada, modalidad: "salon", estado: "registrada" }, "cliente-verificado"), true);
    throw new Error("Fallo después del INSERT");
  }), /Fallo después del INSERT/);
  assert.equal(e.db.isTransaction, false);
  e.db.exec("PRAGMA foreign_keys = OFF");
  assert.deepEqual(e.casos.registrar(cliente, entrada), { estado: "fallo-tecnico" });
  assert.equal(e.db.prepare("SELECT count(*) AS total FROM demo_solicitudes_evento_contextuales").get()?.total, 0);
});

test("OpenAPI coincide con HTTP y oculta las operaciones en el perfil sin capacidad", async t => {
  const e = entorno(t);
  const cliente = e.emitir("cliente-verificado").credencial;
  const propietario = e.emitir("titular-salon").credencial;
  const base = await e.iniciar();
  const sinContextual = await e.iniciar(false);
  type Doc = { paths: Record<string, unknown>; components: { securitySchemes?: Record<string, unknown> } };
  const doc = (await (await fetch(base + "/openapi.json")).json()) as Doc;
  const previo = (await (await fetch(sinContextual + "/openapi.json")).json()) as Doc;
  const { [RUTA_ALTA_CONTEXTUAL]: alta, [RUTA_BANDEJA_PROPIETARIO]: lectura, ...resto } = doc.paths;
  assert.deepEqual(resto, previo.paths);
  assert.ok(doc.components.securitySchemes?.bearerSolicitudesDemo);
  assert.deepEqual(alta, rutasSolicitudesContextuales[RUTA_ALTA_CONTEXTUAL]);
  assert.deepEqual(lectura, rutasSolicitudesContextuales[RUTA_BANDEJA_PROPIETARIO]);
  assert.equal((await enviarJson(sinContextual, RUTA_ALTA_CONTEXTUAL, entrada, cliente)).status, 404);
  assert.equal((await fetch(base + "/docs")).status, 200);
  const js = await (await fetch(base + "/docs/swagger-initializer.js")).text();
  assert.ok(js.includes(RUTA_ALTA_CONTEXTUAL) && js.includes(RUTA_BANDEJA_PROPIETARIO));
  assert.match(js, /persistAuthorization: false/);

  const api = rutasSolicitudesContextuales[RUTA_ALTA_CONTEXTUAL].post;
  const altaReal = await enviarJson(base, RUTA_ALTA_CONTEXTUAL, api.requestBody.content["application/json"].example, cliente);
  assert.equal(altaReal.status, 201);
  assert.equal(altaReal.headers.get("cache-control"), "no-store");
  assert.deepEqual(await altaReal.json(), api.responses["201"].content["application/json"].example);
  const lista = await bandeja(base, propietario);
  assert.deepEqual(await lista.json(), rutasSolicitudesContextuales[RUTA_BANDEJA_PROPIETARIO].get.responses["200"].content["application/json"].example);
  const error401 = await bandeja(base);
  assert.equal(error401.headers.get("www-authenticate"), "Bearer");
  assert.equal(error401.headers.get("cache-control"), "no-store");
  const noMetodo = await fetch(base + RUTA_ALTA_CONTEXTUAL, { method: "HEAD" });
  assert.equal(noMetodo.status, 405);
  assert.equal(noMetodo.headers.get("allow"), "POST");
  assert.equal(await noMetodo.text(), "");
});
