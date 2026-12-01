import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { componerRegistroPrivadoDemo } from "../../src/app-demo-establecimientos.js";
import { AutorizacionPropietario } from "../../src/establecimientos/aplicacion/autorizacion-propietario.js";
import { DDL_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioTitularidadDemoSql } from "../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { ControladorFichaEstablecimiento } from "../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import { RepositorioIdentidadDemoSql } from "../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";
import { ServicioIdentidadDemo } from "../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioRecursosPublicosSql } from "../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { RUTA_RECURSO_PROPIO, RUTA_RECURSOS_PROPIOS } from "../../src/recursos/presentacion/controlador-recursos-propios-demo.js";
import { rutasRecursosPropios, esquemasRecursosPropios } from "../../src/recursos/presentacion/openapi-recursos-propios-demo.js";
import type { RecursoPrivadoDemo } from "../../src/recursos/dominio/recurso-privado-demo.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { ControladorDisponibilidadPublicaCancha } from "../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { ServidorDemoSolicitudesHttp } from "../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";

const lista = (id: string) => RUTA_RECURSOS_PROPIOS.replace("{establecimientoId}", id);
const ficha = (id: string) => "/api/v1/demo/establecimientos/" + id;
const altaContextual = "/api/v1/demo/solicitudes-evento/contextuales";
const bandeja = "/api/v1/propietario/solicitudes-evento";
const tarifa = { concepto: "Referencia", montoCentimos: 0, moneda: "PEN", criterio: "por_evento" };

function entorno(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(DDL_ESTABLECIMIENTOS);
  const insertar = db.prepare(`
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, distrito, direccion_civil, categoria, estado_publicacion)
    VALUES (?, ?, 'ayacucho', 'Calle Demo', ?, ?)
  `);
  for (const cat of ["cancha", "karaoke", "salon", "recreo"] as const) {
    insertar.run(cat, "Demo " + cat, cat, cat === "recreo" ? "borrador" : "publicado");
  }
  insertar.run("otro", "Ajeno", "salon", "publicado");
  insertar.run("retirado", "Retirado", "salon", "retirado");
  db.exec(`
    INSERT INTO demo_recursos_establecimiento (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo) VALUES
      ('a-cancha', 'cancha', 'Cancha activa', 'gras_sintetico', 1),
      ('z-cancha', 'cancha', 'Cancha inactiva', 'gras_sintetico', 0),
      ('salon-activo', 'salon', 'Salón activo', 'salon', 1),
      ('legacy', 'salon', 'Histórico', 'otra-modalidad', 0),
      ('inactivo-retirado', 'retirado', 'Retirado', 'salon', 0);
  `);
  const perfil = componerRegistroPrivadoDemo(db);
  for (const id of ["cancha", "karaoke", "salon", "recreo", "retirado"]) {
    assert.equal(perfil.asignarTitularSintetico(id), "asignada");
  }
  db.exec("INSERT INTO demo_usuarios VALUES ('propietario-prueba-2', 1); INSERT INTO demo_usuarios_roles VALUES ('propietario-prueba-2', 'propietario')");
  const repoUsuarios = new RepositorioIdentidadDemoSql(db);
  const operador = Symbol("operador de pruebas");
  let ahora = Date.now() - 120000;
  const identidad = new ServicioIdentidadDemo(repoUsuarios, operador, () => ahora, 60000);
  const titulares = new RepositorioTitularidadDemoSql(db, conexion => {
    repoUsuarios.verificarParticipacion(conexion);
    return repoUsuarios;
  });
  const asignar = new AutorizacionPropietario(identidad, titulares, titulares, { autoridad: operador, autor: "pruebas" }, () => false);
  assert.equal(asignar.asignarInicial(operador, "otro", "propietario-prueba-2", {
    establecimientoId: "otro", titularId: "propietario-prueba-2", referencia: "fixture", origen: "operador-local",
  }), "asignada");
  const fichaRepo = new RepositorioFichaEstablecimientoSql(db);
  async function iniciar(conRecursos = true) {
    const srv = new ServidorDemoSolicitudesHttp({
      registro: { async guardarNueva() { throw new Error("No se debe invocar"); } },
      conEstablecimientos: true,
      fichaEstablecimiento: new ControladorFichaEstablecimiento(fichaRepo, new RepositorioRecursosPublicosSql(db), fichaRepo),
      registroEstablecimiento: perfil.controlador,
      solicitudesContextuales: perfil.solicitudesContextuales(),
      recursosPropios: conRecursos ? perfil.recursosPropios() : undefined,
      disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(new RepositorioDisponibilidadPublicaCanchaSql(db)),
    });
    const { url } = await srv.iniciar();
    t.after(() => srv.detener());
    return url;
  }
  function emitir(rol: "propietario" | "cliente") {
    const resultado = perfil.emitir(rol);
    if (resultado.estado !== "emitida") throw new Error("Credencial de prueba");
    return resultado;
  }
  return { db, iniciar, emitir, revocar: perfil.revocar, expirar: () => { ahora = Date.now(); },
    emitirOtro: () => {
      const resultado = identidad.emitir(operador, "propietario-prueba-2");
      if (resultado.estado !== "emitida") throw new Error("Credencial de prueba");
      return resultado.credencial;
    },
  };
}

function llamada(base: string, ruta: string, credencial?: string, metodo = "GET", json?: unknown) {
  return fetch(base + ruta, {
    method: metodo,
    headers: { ...(credencial ? { Authorization: "Bearer " + credencial } : {}),
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}) },
    ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
  });
}

async function recurso(respuesta: Response, status: number) {
  assert.equal(respuesta.status, status);
  assert.equal(respuesta.headers.get("cache-control"), "no-store");
  return ((await respuesta.json()) as { recurso: RecursoPrivadoDemo }).recurso;
}

test("alta inactiva en las cuatro categorías y recorrido de inventario y edición", async t => {
  const e = entorno(t);
  const base = await e.iniciar();
  const titular = e.emitir("propietario").credencial;
  for (const [id, modalidad] of [["cancha", "gras_sintetico"], ["karaoke", "karaoke_box"], ["salon", "salon"], ["recreo", "recreo"]]) {
    const alta = await llamada(base, lista(id), titular, "POST", {
      nombre: " Nuevo ", capacidadReferencial: 1, tarifaReferencial: tarifa,
    });
    const nuevo = await recurso(alta, 201);
    assert.match(nuevo.recursoId, /^demo-rec-[a-f0-9-]+$/);
    assert.deepEqual(nuevo, { recursoId: nuevo.recursoId, establecimientoId: id, nombre: "Nuevo",
      modalidad, activo: false, capacidadReferencial: 1, tarifaReferencial: tarifa });
    const location = alta.headers.get("location");
    assert.equal(location, lista(id) + "/" + nuevo.recursoId);
    assert.deepEqual(await recurso(await llamada(base, location!, titular), 200), nuevo);

    const sinCapacidad = await recurso(await llamada(base, location!, titular, "PATCH", {
      nombre: " Editado ", capacidadReferencial: null,
    }), 200);
    assert.deepEqual(sinCapacidad, { recursoId: nuevo.recursoId, establecimientoId: id, nombre: "Editado",
      modalidad, activo: false, tarifaReferencial: tarifa });
    const sinTarifa = await recurso(await llamada(base, location!, titular, "PATCH", { tarifaReferencial: null }), 200);
    assert.equal(sinTarifa.tarifaReferencial, undefined);
    assert.equal(sinTarifa.nombre, "Editado");
  }
  const ids: string[] = [];
  type Pagina = { recursos: RecursoPrivadoDemo[]; navegacion: { siguienteDesplazamiento: number | null } };
  let offset: number | null = 0;
  const estados: boolean[] = [];
  while (offset !== null) {
    const response: Response = await llamada(base, lista("cancha") + "?limite=1&desplazamiento=" + offset, titular);
    assert.equal(response.status, 200);
    const pagina = await response.json() as Pagina;
    ids.push(pagina.recursos[0].recursoId);
    estados.push(pagina.recursos[0].activo);
    offset = pagina.navegacion.siguienteDesplazamiento;
  }
  assert.deepEqual(ids, [...ids].sort());
  assert.deepEqual(estados, [true, false, false]);
  const vacia = await (await llamada(base, lista("cancha") + "?desplazamiento=50", titular)).json() as Pagina;
  assert.deepEqual(vacia.recursos, []);
});

test("autenticación, titularidad, estados y validaciones en las cuatro rutas", async t => {
  const e = entorno(t);
  const base = await e.iniciar();
  const titular = e.emitir("propietario").credencial;
  let otra = e.emitirOtro();
  e.expirar();
  const vencida = otra;
  otra = e.emitirOtro();
  const revocada = e.emitir("propietario");
  assert.equal(e.revocar(revocada.credencialId), "revocada");
  const cliente = e.emitir("cliente").credencial;
  const operaciones = [
    ["GET", lista("cancha"), undefined], ["POST", lista("cancha"), { nombre: "X" }],
    ["GET", lista("cancha") + "/a-cancha", undefined], ["PATCH", lista("cancha") + "/a-cancha", { nombre: "X" }],
  ] as const;
  for (const [metodo, ruta, datos] of operaciones) {
    for (const cred of [undefined, "invalida", vencida, revocada.credencial]) {
      assert.equal((await llamada(base, ruta, cred, metodo, datos)).status, 401);
    }
    assert.equal((await llamada(base, ruta, cliente, metodo, datos)).status, 403);
    assert.equal((await llamada(base, ruta, otra, metodo, datos)).status, 404);
  }
  assert.equal((await llamada(base, lista("otro"), otra)).status, 200);
  assert.equal((await llamada(base, lista("otro"), titular)).status, 404);
  assert.equal((await llamada(base, lista("salon") + "/a-cancha", titular)).status, 404);
  assert.equal((await llamada(base, lista("retirado"), titular)).status, 200);
  assert.equal((await llamada(base, lista("retirado") + "/inactivo-retirado", titular)).status, 200);
  for (const [ruta, verbo, error] of [
    [lista("retirado"), "POST", "establecimiento_retirado"],
    [lista("retirado") + "/inactivo-retirado", "PATCH", "establecimiento_retirado"],
    [lista("salon") + "/legacy", "PATCH", "modalidad_incompatible"],
  ]) {
    const respuesta = await llamada(base, ruta, titular, verbo, { nombre: "X" });
    assert.equal(respuesta.status, 409);
    assert.equal((await respuesta.json() as { error: string }).error, error);
  }
  assert.equal((await recurso(await llamada(base, lista("salon") + "/legacy", titular), 200)).modalidad, "otra-modalidad");
  for (const cuerpo of [
    {}, { nombre: "  " }, { activo: true }, { modalidad: "salon" }, { establecimientoId: "otro" },
    { recursoId: "falso" }, { titularId: "otro" }, { identidad: "otro" },
    { capacidadReferencial: 0 }, { capacidadReferencial: 1.1 }, { capacidadReferencial: Number.MAX_SAFE_INTEGER + 1 },
    { tarifaReferencial: { ...tarifa, montoCentimos: -1 } }, { tarifaReferencial: { ...tarifa, moneda: "USD" } },
    { tarifaReferencial: { ...tarifa, criterio: "por_bloque" } }, { tarifaReferencial: { montoCentimos: 10 } },
  ]) assert.equal((await llamada(base, lista("cancha") + "/a-cancha", titular, "PATCH", cuerpo)).status, 400);
  assert.equal((await llamada(base, lista("cancha"), titular, "POST", { nombre: "X", capacidadReferencial: null })).status, 400);
  assert.equal((await llamada(base, lista("cancha") + "?limite=1&limite=2", titular)).status, 400);
  assert.equal((await llamada(base, lista("cancha") + "?limite=51", titular)).status, 400);
});

test("preserva ficha pública, disponibilidad, solicitudes y FK y revierte una escritura fallida", async t => {
  const e = entorno(t);
  const base = await e.iniciar();
  const titular = e.emitir("propietario").credencial;
  const cliente = e.emitir("cliente").credencial;
  const evento = {
    solicitudId: "previa", establecimientoId: "salon", unidadId: "salon-activo",
    fechaEvento: { anio: 2028, mes: 2, dia: 29 }, cantidadPersonas: 18, serviciosSolicitados: [],
  };
  assert.equal((await llamada(base, altaContextual, cliente, "POST", evento)).status, 201);
  const antes = await (await llamada(base, bandeja, titular)).json();
  const activo = await recurso(await llamada(base, lista("salon") + "/salon-activo", titular, "PATCH", {
    nombre: "Salón editado", capacidadReferencial: 2, tarifaReferencial: tarifa,
  }), 200);
  assert.equal(activo.activo, true);
  assert.deepEqual(await (await llamada(base, bandeja, titular)).json(), antes);
  const nuevoSalon = await recurso(await llamada(base, lista("salon"), titular, "POST", { nombre: "Oculto" }), 201);
  const fichaPublica = await (await llamada(base, ficha("salon"))).json() as { establecimiento: { recursos: RecursoPrivadoDemo[] } };
  assert.deepEqual(fichaPublica.establecimiento.recursos.map(r => r.nombre), ["Salón editado"]);
  assert.equal((await llamada(base, altaContextual, cliente, "POST", { ...evento, solicitudId: "otra", unidadId: nuevoSalon.recursoId })).status, 404);
  const cancha = await recurso(await llamada(base, lista("cancha"), titular, "POST", { nombre: "Privada" }), 201);
  assert.equal((await llamada(base, "/api/v1/demo/canchas/" + cancha.recursoId + "/disponibilidad?fecha=2028-02-29")).status, 404);

  assert.equal(e.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.throws(() => e.db.exec("DELETE FROM demo_recursos_establecimiento WHERE recurso_id = 'salon-activo'"), /FOREIGN KEY/);
  assert.throws(() => e.db.exec("UPDATE demo_recursos_establecimiento SET establecimiento_id = 'otro' WHERE recurso_id = 'salon-activo'"), /FOREIGN KEY/);
  e.db.exec(`
    CREATE TRIGGER error_recurso AFTER UPDATE ON demo_recursos_establecimiento
    WHEN NEW.nombre_recurso = 'Revertir' BEGIN SELECT RAISE(FAIL, 'fallo de prueba'); END;
  `);
  assert.equal((await llamada(base, lista("salon") + "/salon-activo", titular, "PATCH", { nombre: "Revertir" })).status, 503);
  assert.deepEqual(await recurso(await llamada(base, lista("salon") + "/salon-activo", titular), 200), activo);
  assert.equal(e.db.isTransaction, false);
  e.db.exec("PRAGMA foreign_keys=OFF");
  assert.equal((await llamada(base, lista("salon"), titular, "POST", { nombre: "Rechazada" })).status, 503);
});

test("OpenAPI condicional, RF08 y correspondencia con respuestas HTTP", async t => {
  const e = entorno(t);
  const url = await e.iniciar();
  const previo = await e.iniciar(false);
  type Api = { paths: Record<string, unknown>; components: { schemas: Record<string, unknown>; securitySchemes: Record<string, unknown> } };
  const api = await (await llamada(url, "/openapi.json")).json() as Api;
  const anterior = await (await llamada(previo, "/openapi.json")).json() as Api;
  const { [RUTA_RECURSOS_PROPIOS]: coleccion, [RUTA_RECURSO_PROPIO]: detalle, ...resto } = api.paths;
  assert.deepEqual(resto, anterior.paths);
  assert.deepEqual(coleccion, rutasRecursosPropios[RUTA_RECURSOS_PROPIOS]);
  assert.deepEqual(detalle, rutasRecursosPropios[RUTA_RECURSO_PROPIO]);
  assert.deepEqual(api.components.schemas.EdicionRecursoPropioDemo, esquemasRecursosPropios.EdicionRecursoPropioDemo);
  assert.ok(api.components.securitySchemes.bearerPropietarioDemo);
  assert.equal((await llamada(url, "/docs")).status, 200);
  const js = await (await llamada(url, "/docs/swagger-initializer.js")).text();
  assert.match(js, /persistAuthorization: false/);
  assert.match(js, /rutaPrivada \+ "\/"/);
  const titular = e.emitir("propietario").credencial;
  assert.equal((await llamada(url, "/api/v1/propietario/establecimientos", titular)).status, 200);
  const sin = await llamada(url, lista("cancha"));
  assert.equal(sin.status, 401);
  assert.equal(sin.headers.get("www-authenticate"), "Bearer");
  const head = await llamada(url, lista("cancha"), titular, "HEAD");
  assert.equal(head.status, 405);
  assert.equal(head.headers.get("allow"), "GET, POST");
  assert.equal(await head.text(), "");
  const post = rutasRecursosPropios[RUTA_RECURSOS_PROPIOS].post;
  const alta = await recurso(await llamada(url, lista("cancha"), titular, "POST",
    post.requestBody.content["application/json"].example), 201);
  const ejemplo = post.responses["201"].content["application/json"].example.recurso;
  assert.deepEqual(alta, { ...ejemplo, establecimientoId: "cancha", recursoId: alta.recursoId });
});
