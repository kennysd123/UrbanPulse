import assert from "node:assert/strict";
import { request } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { componerRegistroPrivadoDemo } from "../../src/app-demo-establecimientos.js";
import { AutorizacionPropietario } from "../../src/establecimientos/aplicacion/autorizacion-propietario.js";
import { DDL_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioTitularidadDemoSql } from "../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { ControladorFichaEstablecimiento } from "../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import { ControladorCatalogoEstablecimientos } from "../../src/establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { RepositorioCatalogoEstablecimientosSql } from "../../src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioIdentidadDemoSql } from "../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";
import { ServicioIdentidadDemo } from "../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioRecursosPublicosSql } from "../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import {
  RUTA_ACTIVAR_RECURSO_PROPIO, RUTA_DESACTIVAR_RECURSO_PROPIO, RUTA_RECURSO_PROPIO, RUTA_RECURSOS_PROPIOS,
} from "../../src/recursos/presentacion/controlador-recursos-propios-demo.js";
import { rutasRecursosPropios, esquemasRecursosPropios } from "../../src/recursos/presentacion/openapi-recursos-propios-demo.js";
import type { RecursoPrivadoDemo } from "../../src/recursos/dominio/recurso-privado-demo.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { ControladorDisponibilidadPublicaCancha } from "../../src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { DDL_BLOQUES_CONFIGURADOS_CANCHA } from "../../src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ACREDITACION_SINTETICA_CANCHA_DEMO } from "../../src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.js";
import { DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO } from "../../src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.js";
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
  const recursosPublicos = new RepositorioRecursosPublicosSql(db);
  async function iniciar(conRecursos = true) {
    const srv = new ServidorDemoSolicitudesHttp({
      registro: { async guardarNueva() { throw new Error("No se debe invocar"); } },
      conEstablecimientos: true,
      fichaEstablecimiento: new ControladorFichaEstablecimiento(fichaRepo, recursosPublicos, fichaRepo),
      catalogoEstablecimientos: new ControladorCatalogoEstablecimientos(new RepositorioCatalogoEstablecimientosSql(db, recursosPublicos)),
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
  const { [RUTA_RECURSOS_PROPIOS]: coleccion, [RUTA_RECURSO_PROPIO]: detalle,
    [RUTA_ACTIVAR_RECURSO_PROPIO]: activar, [RUTA_DESACTIVAR_RECURSO_PROPIO]: desactivar, ...resto } = api.paths;
  assert.deepEqual(resto, anterior.paths);
  assert.deepEqual(coleccion, rutasRecursosPropios[RUTA_RECURSOS_PROPIOS]);
  assert.deepEqual(detalle, rutasRecursosPropios[RUTA_RECURSO_PROPIO]);
  assert.deepEqual(activar, rutasRecursosPropios[RUTA_ACTIVAR_RECURSO_PROPIO]);
  assert.deepEqual(desactivar, rutasRecursosPropios[RUTA_DESACTIVAR_RECURSO_PROPIO]);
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

test("actividad privada aplica la matriz, preserva la fila y revierte una activación fallida", async t => {
  const e = entorno(t);
  const base = await e.iniciar();
  const titular = e.emitir("propietario").credencial;
  const detalle = lista("cancha") + "/z-cancha";
  const snapshot = () => ({ ...e.db.prepare("SELECT * FROM demo_recursos_establecimiento WHERE recurso_id = 'z-cancha'").get() });
  const original = snapshot();
  const originalApi = await recurso(await llamada(base, detalle, titular), 200);
  e.db.exec(`
    CREATE TABLE actividad_prueba (recurso_id TEXT);
    CREATE TRIGGER observar_actividad AFTER UPDATE ON demo_recursos_establecimiento
    BEGIN INSERT INTO actividad_prueba VALUES (NEW.recurso_id); END;
    CREATE TRIGGER fallar_actividad AFTER UPDATE OF activo ON demo_recursos_establecimiento
    WHEN NEW.recurso_id = 'z-cancha' BEGIN SELECT RAISE(FAIL, 'fallo de prueba'); END;
  `);
  const post = (accion: string) => llamada(base, detalle + "/" + accion, titular, "POST");
  const contenido = async (accion: string, codigo: number) => {
    const respuesta = await post(accion);
    assert.equal(respuesta.status, codigo);
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    return respuesta.json();
  };
  assert.deepEqual(await contenido("desactivar", 200), { recurso: originalApi, cambioAplicado: false });
  assert.equal((await contenido("activar", 503) as { error: string }).error, "servicio_no_disponible");
  assert.deepEqual(snapshot(), original);
  assert.equal(e.db.isTransaction, false);
  assert.deepEqual(e.db.prepare("SELECT * FROM actividad_prueba").all(), []);
  e.db.exec("DROP TRIGGER fallar_actividad");
  const activado = { ...originalApi, activo: true };
  const simultaneas = await Promise.all([contenido("activar", 200), contenido("activar", 200)]);
  for (const item of simultaneas) {
    assert.deepEqual((item as { recurso: unknown }).recurso, activado);
  }
  assert.deepEqual(simultaneas.map(item => (item as { cambioAplicado: boolean }).cambioAplicado).sort(), [false, true]);
  assert.deepEqual(await contenido("activar", 200), { recurso: activado, cambioAplicado: false });
  const bloqueado = await contenido("desactivar", 409) as { error: string; mensaje: string };
  const contrato = rutasRecursosPropios[RUTA_DESACTIVAR_RECURSO_PROPIO].post;
  assert.deepEqual(bloqueado, contrato.responses["409"].content["application/json"].examples.compromisos_no_acreditados.value);
  assert.deepEqual(snapshot(), { ...original, activo: 1 });
  assert.equal(e.db.prepare("SELECT count(*) AS total FROM actividad_prueba").get()?.total, 1);
  assert.equal(e.db.prepare("SELECT estado_publicacion FROM demo_establecimientos WHERE establecimiento_id = 'cancha'").get()?.estado_publicacion, "publicado");
});

test("ambas acciones verifican credencial, titularidad, par, estado, modalidad y contrato HTTP", async t => {
  const e = entorno(t);
  const base = await e.iniciar();
  const titular = e.emitir("propietario").credencial;
  const cliente = e.emitir("cliente").credencial;
  const vencida = e.emitirOtro();
  e.expirar();
  const otro = e.emitirOtro();
  const revocada = e.emitir("propietario");
  assert.equal(e.revocar(revocada.credencialId), "revocada");
  const detalle = lista("cancha") + "/z-cancha";
  const antes = e.db.prepare("SELECT recurso_id, activo FROM demo_recursos_establecimiento ORDER BY recurso_id").all();
  for (const [accion, ruta] of [["activar", RUTA_ACTIVAR_RECURSO_PROPIO], ["desactivar", RUTA_DESACTIVAR_RECURSO_PROPIO]] as const) {
    const destino = detalle + "/" + accion;
    const op = rutasRecursosPropios[ruta].post;
    assert.deepEqual(op.security, [{ bearerPropietarioDemo: [] }]);
    assert.deepEqual(op.parameters.map(p => p.in), ["path", "path"]);
    assert.equal(Object.hasOwn(op, "requestBody"), false);
    for (const cred of [undefined, "invalida", vencida, revocada.credencial]) {
      const res = await llamada(base, destino, cred, "POST");
      assert.equal(res.status, 401);
      assert.equal(res.headers.get("www-authenticate"), "Bearer");
      assert.equal(res.headers.get("cache-control"), "no-store");
    }
    assert.equal((await llamada(base, destino, cliente, "POST")).status, 403);
    const ajeno = await llamada(base, destino, otro, "POST");
    assert.equal(ajeno.status, 404);
    const errorNeutral = await ajeno.json();
    for (const id of [lista("salon") + "/z-cancha", lista("cancha") + "/inexistente"]) {
      const res = await llamada(base, id + "/" + accion, titular, "POST");
      assert.equal(res.status, 404);
      assert.deepEqual(await res.json(), errorNeutral);
    }
    for (const [id, error] of [
      [lista("retirado") + "/inactivo-retirado", "establecimiento_retirado"],
      [lista("salon") + "/legacy", "modalidad_incompatible"],
    ]) {
      const res = await llamada(base, id + "/" + accion, titular, "POST");
      assert.equal(res.status, 409);
      assert.equal((await res.json() as { error: string }).error, error);
    }
    assert.equal((await llamada(base, destino + "?limite=1", titular, "POST")).status, 400);
    const queryVacia = await new Promise<number | undefined>((resolve, reject) => {
      const peticion = request(base, {
        path: destino + "?", method: "POST", headers: { Authorization: "Bearer " + titular },
      }, res => {
        res.resume();
        resolve(res.statusCode);
      });
      peticion.once("error", reject);
      peticion.end();
    });
    assert.equal(queryVacia, 400);
    assert.equal((await llamada(base, destino, titular, "POST", {})).status, 400);
    assert.equal((await llamada(base, lista("cancha") + "/%2F/" + accion, titular, "POST")).status, 400);
    for (const metodo of ["GET", "PATCH", "HEAD"]) {
      const res = await llamada(base, destino, titular, metodo);
      assert.equal(res.status, 405);
      assert.equal(res.headers.get("allow"), "POST");
    }
  }
  assert.deepEqual(e.db.prepare("SELECT recurso_id, activo FROM demo_recursos_establecimiento ORDER BY recurso_id").all(), antes);
});

test("actividad conserva asociaciones y aplica los filtros existentes de ficha, catálogo, disponibilidad y alta contextual", async t => {
  const e = entorno(t);
  e.db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA + DDL_ACREDITACION_SINTETICA_CANCHA_DEMO + DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO);
  const base = await e.iniciar();
  const titular = e.emitir("propietario").credencial;
  const cliente = e.emitir("cliente").credencial;
  const referencia = { ...tarifa, montoCentimos: 12500 };
  const alta = async (id: string) => recurso(await llamada(base, lista(id), titular, "POST", {
    nombre: "Ambiente auxiliar", tarifaReferencial: referencia,
  }), 201);
  const publicado = await alta("salon");
  const borrador = await alta("recreo");
  const publico = async (id: string) => ((await (await llamada(base, ficha(id))).json()) as {
    establecimiento: { recursos: RecursoPrivadoDemo[] };
  }).establecimiento.recursos.map(r => r.recursoId);
  const catalogo = async () => ((await (await llamada(base, "/api/v1/demo/establecimientos")).json()) as {
    establecimientos: { establecimientoId: string; tarifaDesde?: unknown }[];
  }).establecimientos;
  const evento = {
    solicitudId: "previa", establecimientoId: "salon", unidadId: "salon-activo",
    fechaEvento: { anio: 2028, mes: 2, dia: 29 }, cantidadPersonas: 18, serviciosSolicitados: [],
  };
  assert.equal((await llamada(base, altaContextual, cliente, "POST", evento)).status, 201);
  const bandejaAntes = await (await llamada(base, bandeja, titular)).json();
  assert.deepEqual(await publico("salon"), ["salon-activo"]);
  assert.equal((await catalogo()).find(item => item.establecimientoId === "salon")?.tarifaDesde, undefined);
  const nuevoEvento = { ...evento, solicitudId: "posterior", unidadId: publicado.recursoId };
  assert.equal((await llamada(base, altaContextual, cliente, "POST", nuevoEvento)).status, 404);
  const disponibilidad = "/api/v1/demo/canchas/z-cancha/disponibilidad?fecha=2028-02-29";
  assert.equal((await llamada(base, disponibilidad)).status, 404);
  for (const [est, id] of [["salon", publicado.recursoId], ["recreo", borrador.recursoId], ["cancha", "z-cancha"]]) {
    const res = await llamada(base, lista(est) + "/" + id + "/activar", titular, "POST");
    assert.equal(res.status, 200);
    assert.equal((await res.json() as { cambioAplicado: boolean }).cambioAplicado, true);
  }
  assert.equal((await llamada(base, lista("salon") + "/salon-activo/desactivar", titular, "POST")).status, 409);
  assert.deepEqual(await (await llamada(base, bandeja, titular)).json(), bandejaAntes);
  assert.equal((await llamada(base, altaContextual, cliente, "POST", nuevoEvento)).status, 201);
  assert.equal((await llamada(base, ficha("recreo"))).status, 404);
  assert.ok(!(await catalogo()).some(item => item.establecimientoId === "recreo"));
  assert.ok((await publico("salon")).includes(publicado.recursoId));
  assert.deepEqual((await catalogo()).find(item => item.establecimientoId === "salon")?.tarifaDesde, referencia);
  const respuesta = await llamada(base, disponibilidad);
  assert.equal(respuesta.status, 200);
  const informe = await respuesta.json() as { estadoConfiguracion: string; bloques: unknown[]; garantiaReserva: boolean; retencionCreada: boolean };
  assert.equal(informe.estadoConfiguracion, "no-determinable");
  assert.deepEqual(informe.bloques, []);
  assert.equal(informe.garantiaReserva, false);
  assert.equal(informe.retencionCreada, false);
  assert.deepEqual(e.db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.throws(() => e.db.exec("DELETE FROM demo_recursos_establecimiento WHERE recurso_id = 'salon-activo'"), /FOREIGN KEY/);
  assert.throws(() => e.db.prepare("UPDATE demo_recursos_establecimiento SET establecimiento_id = 'otro' WHERE recurso_id = ?").run(publicado.recursoId), /FOREIGN KEY/);
});
