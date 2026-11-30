import assert from "node:assert/strict";
import { request } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { componerRegistroPrivadoDemo } from "../../../src/app-demo-establecimientos.js";
import { ConsultarBorradoresPropietarioDemo } from "../../../src/establecimientos/aplicacion/consultar-borradores-propietario-demo.js";
import { EditarBorradorPropietarioDemo } from "../../../src/establecimientos/aplicacion/editar-borrador-propietario-demo.js";
import { RegistrarEstablecimientoDemo, type BorradorRegistrado } from "../../../src/establecimientos/aplicacion/registrar-establecimiento-demo.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioCatalogoEstablecimientosSql } from "../../../src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { RepositorioTitularidadDemoSql } from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { ControladorCatalogoEstablecimientos } from "../../../src/establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { ControladorFichaEstablecimiento } from "../../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import {
  ControladorRegistroEstablecimientoDemo, RUTA_FICHA_BORRADOR, RUTA_REGISTRO_ESTABLECIMIENTO,
} from "../../../src/establecimientos/presentacion/controlador-registro-establecimiento-demo.js";
import { RepositorioRecursosPublicosSql } from "../../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioIdentidadDemoSql } from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

const rutaPublica = "/api/v1/demo/establecimientos";
const titularA = "propietario-listado-a";
const titularB = "propietario-listado-b";
const titularSinBorradores = "propietario-listado-vacio";

async function preparar(t: TestContext, modo: "normal" | "denegado" | "publico" = "normal") {
  const db = new DatabaseSync(":memory:");
  db.exec(DDL_ESTABLECIMIENTOS);
  const demo = modo === "publico" ? undefined : componerRegistroPrivadoDemo(db);
  const operador = Symbol("credenciales sintéticas de la suite");
  const usuarios = new RepositorioIdentidadDemoSql(db);
  const identidad = new ServicioIdentidadDemo(usuarios, operador);
  if (demo) {
    for (const titular of [titularA, titularB, titularSinBorradores]) {
      db.prepare("INSERT INTO demo_usuarios (usuario_id, habilitada) VALUES (?, 1)").run(titular);
      db.prepare("INSERT INTO demo_usuarios_roles (usuario_id, rol) VALUES (?, 'propietario')").run(titular);
    }
  }
  let controlador = demo?.controlador;
  if (modo === "denegado") {
    const repo = new RepositorioTitularidadDemoSql(db, () => usuarios);
    controlador = new ControladorRegistroEstablecimientoDemo(
      new RegistrarEstablecimientoDemo(identidad, repo, () => true),
      new ConsultarBorradoresPropietarioDemo(identidad, {
        leerBorradoresPropios() { assert.fail("Lectura de listado denegada"); },
        leerBorradorPropio() { assert.fail("Lectura individual denegada"); },
      }, () => false),
      new EditarBorradorPropietarioDemo(identidad, repo, () => false),
    );
  }

  const recursos = new RepositorioRecursosPublicosSql(db);
  const fichaRepo = new RepositorioFichaEstablecimientoSql(db);
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail("Registro de solicitud inesperado"); } },
    catalogoEstablecimientos: new ControladorCatalogoEstablecimientos(
      new RepositorioCatalogoEstablecimientosSql(db, recursos),
    ),
    fichaEstablecimiento: new ControladorFichaEstablecimiento(fichaRepo, recursos, fichaRepo),
    conEstablecimientos: true,
    registroEstablecimiento: controlador,
  });
  t.after(async () => {
    try { await servidor.detener(); } finally { db.close(); }
  });
  const { url } = await servidor.iniciar(0);
  const ruta = url + RUTA_REGISTRO_ESTABLECIMIENTO;

  function emitir(titular: string = titularA, emitidaEn = Date.now()) {
    const emisor = new ServicioIdentidadDemo(usuarios, operador, () => emitidaEn);
    const resultado = emisor.emitir(operador, titular);
    assert.ok(resultado.estado === "emitida");
    return resultado;
  }
  function get(credencial?: string, consulta = "", headers: Record<string, string> = {}) {
    return fetch(ruta + consulta, {
      headers: { ...headers, ...(credencial ? { Authorization: "Bearer " + credencial } : {}) },
    });
  }
  function patch(
    consulta: string, credencial: string | undefined, body: string,
    headers: Record<string, string> = {},
  ) {
    return fetch(ruta + consulta, {
      method: "PATCH", body,
      headers: { "Content-Type": "application/json", ...headers, ...(credencial ? { Authorization: "Bearer " + credencial } : {}) },
    });
  }

  function sembrar(id: string, estado: string, titular?: string) {
    db.prepare(`
      INSERT INTO demo_establecimientos
        (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
      VALUES (?, 'Cancha sintética', 'cancha', 'ayacucho', 'Av. Prueba', ?)
    `).run(id, estado);
    if (titular) {
      db.prepare(`
        INSERT INTO demo_establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, autor, fecha)
        VALUES (?, ?, 'evidencia local', 'fixture', 'operador de prueba', 1)
      `).run(id, titular);
    }
  }
  return { db, demo, emitir, get, patch, sembrar, ruta, url };
}

async function pagina(respuesta: Response) {
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get("cache-control"), "no-store");
  return await respuesta.json() as {
    establecimientos: BorradorRegistrado[];
    navegacion: {
      limite: number; desplazamiento: number; hayMas: boolean;
      siguienteDesplazamiento: number | null; limiteNavegacionAlcanzado: boolean;
    };
  };
}

test("L04: aplica titularidad y borrador antes de ordenar y paginar para dos propietarios", async (t) => {
  const f = await preparar(t);
  f.sembrar("b", "borrador", titularA);
  f.sembrar("A", "borrador", titularA);
  f.sembrar("0-ajeno", "borrador", titularB);
  f.sembrar("1-legado", "borrador");
  f.sembrar("2-publicado", "publicado", titularA);
  f.sembrar("3-retirado", "retirado", titularA);
  const a = f.emitir().credencial;
  const b = f.emitir(titularB).credencial;
  const primera = await pagina(await f.get(a, "?limite=1"));
  assert.deepEqual(primera.establecimientos, [{
    establecimientoId: "A", nombrePublico: "Cancha sintética", categoria: "cancha", estadoPublicacion: "borrador",
    ubicacion: { distrito: "ayacucho", direccionCivil: "Av. Prueba" },
  }]);
  assert.deepEqual(primera.navegacion, {
    limite: 1, desplazamiento: 0, hayMas: true, siguienteDesplazamiento: 1, limiteNavegacionAlcanzado: false,
  });
  const segunda = await pagina(await f.get(a, "?limite=1&desplazamiento=1"));
  assert.deepEqual(segunda.establecimientos.map((e) => e.establecimientoId), ["b"]);
  assert.deepEqual(segunda.navegacion, {
    limite: 1, desplazamiento: 1, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false,
  });
  assert.deepEqual((await pagina(await f.get(b))).establecimientos.map((e) => e.establecimientoId), ["0-ajeno"]);
  const vacia = await pagina(await f.get(f.emitir(titularSinBorradores).credencial));
  assert.deepEqual(vacia, {
    establecimientos: [],
    navegacion: { limite: 20, desplazamiento: 0, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false },
  });
  assert.deepEqual((await pagina(await f.get(a, "?limite=50&desplazamiento=10000"))).establecimientos, []);
});

test("L01: resuelve credencial, rol y permiso antes de validar o leer la consulta", async (t) => {
  const f = await preparar(t);
  const revocada = f.emitir();
  assert.equal(f.demo?.revocar(revocada.credencialId), "revocada");
  const vencida = f.emitir(titularA, 1);
  // Deja el repositorio inutilizable para que cualquier lectura indebida produzca 503.
  f.db.exec("ALTER TABLE demo_establecimientos_titularidad RENAME TO titularidad_fuera_de_servicio");
  for (const credencial of [undefined, "invalida", revocada.credencial, vencida.credencial]) {
    const respuesta = await f.get(credencial, "?limite=00");
    assert.equal(respuesta.status, 401);
    assert.equal(respuesta.headers.get("www-authenticate"), "Bearer");
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    await respuesta.arrayBuffer();
  }
  const cliente = f.demo?.emitir("cliente");
  assert.ok(cliente?.estado === "emitida");
  assert.equal((await f.get(cliente.credencial, "?limite=00")).status, 403);
  const denegado = await preparar(t, "denegado");
  const respuesta = await denegado.get(denegado.emitir().credencial, "?limite=00");
  assert.equal(respuesta.status, 403);
  assert.equal(respuesta.headers.get("cache-control"), "no-store");
});

test("L02: rechaza entradas y cuerpos declarados y responde HEAD sin contenido", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  for (const consulta of [
    "?propietarioId=otro", "?limite=1&limite=2", "?limite=0", "?limite=51", "?limite=01", "?limite=%31",
    "?limite=1.0", "?limite=+1", "?desplazamiento=-1", "?desplazamiento=10001",
  ]) {
    const r = await f.get(credencial, consulta);
    assert.equal(r.status, 400, consulta);
    assert.equal(r.headers.get("cache-control"), "no-store");
    await r.arrayBuffer();
  }
  assert.equal((await f.get(credencial, "", { "x-owner-id": titularB })).status, 400);
  const conCuerpo = await new Promise<number | undefined>((resolve, reject) => {
    const peticion = request(f.ruta, {
      method: "GET", headers: { Authorization: "Bearer " + credencial, "Content-Length": "2" },
    }, (respuesta) => {
      respuesta.resume();
      respuesta.once("end", () => resolve(respuesta.statusCode));
    });
    peticion.once("error", reject);
    peticion.end("{}");
  });
  assert.equal(conCuerpo, 400);
  const head = await fetch(f.ruta, { method: "HEAD" });
  assert.equal(head.status, 405);
  assert.equal(head.headers.get("allow"), "GET, POST");
  assert.equal(head.headers.get("cache-control"), "no-store");
  assert.equal(await head.text(), "");
});

test("L03: fallos de lectura e identidad devuelven 503 saneado", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  f.db.exec("ALTER TABLE demo_establecimientos_titularidad RENAME TO titularidad_fuera_de_servicio");
  const lectura = await f.get(credencial);
  assert.equal(lectura.status, 503);
  assert.equal(lectura.headers.get("cache-control"), "no-store");
  assert.deepEqual(await lectura.json(), {
    error: "servicio_no_disponible", mensaje: "El listado no está disponible.",
  });
  f.db.exec("ALTER TABLE demo_usuarios_credenciales RENAME TO credenciales_fuera_de_servicio");
  const identidad = await f.get(credencial, "?limite=00");
  assert.equal(identidad.status, 503);
  assert.deepEqual(await identidad.json(), {
    error: "servicio_no_disponible", mensaje: "El listado no está disponible.",
  });
});

test("L05: POST y GET comparten ruta y proyección sin publicar los borradores", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  const entrada = {
    nombrePublico: "Cancha Nueva", categoria: "cancha", descripcionPublica: "Descripción sintética",
    ubicacion: {
      distrito: "ayacucho", direccionCivil: "Av. Prueba", referencia: "Una esquina",
      coordenadas: { latitud: 0, longitud: -74 },
    },
  };
  const alta = await fetch(f.ruta, {
    method: "POST", body: JSON.stringify(entrada),
    headers: { Authorization: "Bearer " + credencial, "Content-Type": "application/json" },
  });
  assert.equal(alta.status, 201);
  const borrador = await alta.json() as BorradorRegistrado;
  assert.deepEqual(borrador, { establecimientoId: borrador.establecimientoId, estadoPublicacion: "borrador", ...entrada });
  assert.deepEqual((await pagina(await f.get(credencial))).establecimientos, [borrador]);
  f.db.exec("PRAGMA query_only = ON");
  const ficha = await f.get(credencial, "/" + borrador.establecimientoId);
  assert.equal(ficha.status, 200);
  assert.equal(ficha.headers.get("cache-control"), "no-store");
  assert.deepEqual(await ficha.json(), borrador);
  const catalogo = await pagina(await fetch(f.url + rutaPublica));
  assert.deepEqual(catalogo.establecimientos, []);
  assert.equal((await fetch(f.url + rutaPublica + "/" + borrador.establecimientoId)).status, 404);
});

test("L06: OpenAPI comparte GET y POST y la variante pública omite ambos", async (t) => {
  const f = await preparar(t);
  const doc = await (await fetch(f.url + "/openapi.json")).json() as {
    paths: Record<string, Record<string, {
      security: object[]; responses: Record<string, { headers: Record<string, { schema: { enum: string[] } }> }>;
      parameters: { name: string }[];
    }>>;
  };
  const ruta = doc.paths[RUTA_REGISTRO_ESTABLECIMIENTO];
  assert.deepEqual(Object.keys(ruta).sort(), ["get", "post"]);
  for (const operacion of Object.values(ruta)) {
    assert.deepEqual(operacion.security, [{ bearerPropietarioDemo: [] }]);
    assert.deepEqual(operacion.responses["405"].headers.Allow.schema.enum, ["GET, POST"]);
  }
  assert.deepEqual(Object.keys(ruta.get.responses), ["200", "400", "401", "403", "405", "503"]);
  assert.deepEqual(ruta.get.parameters.map((p) => p.name), ["limite", "desplazamiento"]);
  const ficha = doc.paths[RUTA_FICHA_BORRADOR];
  assert.deepEqual(Object.keys(ficha).sort(), ["get", "patch"]);
  assert.deepEqual(ficha.patch.security, [{ bearerPropietarioDemo: [] }]);
  assert.deepEqual(Object.keys(ficha.patch.responses), ["200", "400", "401", "403", "404", "405", "413", "415", "503"]);
  assert.deepEqual(ficha.patch.responses["405"].headers.Allow.schema.enum, ["GET, PATCH"]);
  assert.deepEqual(ficha.patch.parameters, ficha.get.parameters);
  assert.deepEqual(ficha.get.security, [{ bearerPropietarioDemo: [] }]);
  assert.deepEqual(Object.keys(ficha.get.responses), ["200", "400", "401", "403", "404", "405", "503"]);
  assert.deepEqual(ficha.get.responses["405"].headers.Allow.schema.enum, ["GET, PATCH"]);
  assert.deepEqual(ficha.get.parameters.map((parametro) => parametro.name), ["establecimientoId"]);
  const publico = await preparar(t, "publico");
  publico.sembrar("establecimiento-visible", "publicado");
  const docPublico = await (await fetch(publico.url + "/openapi.json")).json() as typeof doc;
  assert.equal(docPublico.paths[RUTA_REGISTRO_ESTABLECIMIENTO], undefined);
  assert.equal(docPublico.paths[RUTA_FICHA_BORRADOR], undefined);
  assert.equal((await publico.get()).status, 404);
  assert.equal((await publico.get(undefined, "/establecimiento-visible")).status, 404);
  assert.equal((await publico.patch("/establecimiento-visible", undefined, "{}")).status, 404);
  const catalogo = await pagina(await fetch(publico.url + rutaPublica));
  assert.deepEqual(catalogo.establecimientos.map((e) => e.establecimientoId), ["establecimiento-visible"]);
});

test("F02: ficha privada devuelve el mismo 404 para todos los identificadores fuera del alcance", async (t) => {
  const f = await preparar(t);
  f.sembrar("propio-a", "borrador", titularA);
  f.sembrar("propio-b", "borrador", titularB);
  f.sembrar("publicado", "publicado", titularA);
  f.sembrar("retirado", "retirado", titularA);
  f.sembrar("legado", "borrador");
  const a = f.emitir(titularA).credencial;
  const b = f.emitir(titularB).credencial;
  const ficha = await f.get(b, "/propio-b");
  assert.equal(ficha.status, 200);
  assert.deepEqual(await ficha.json(), {
    establecimientoId: "propio-b", nombrePublico: "Cancha sintética", categoria: "cancha",
    estadoPublicacion: "borrador", ubicacion: { distrito: "ayacucho", direccionCivil: "Av. Prueba" },
  });

  const ausente = await f.get(a, "/inexistente");
  const encabezados = ["cache-control", "content-type", "content-length", "www-authenticate", "allow"];
  const cabecerasDe = (r: Response) => encabezados.map((nombre) => r.headers.get(nombre));
  assert.equal(ausente.status, 404);
  assert.equal(ausente.headers.get("cache-control"), "no-store");
  const cuerpo = await ausente.text();
  assert.equal(JSON.parse(cuerpo).error, "establecimiento_no_encontrado");
  for (const [token, id] of [[a, "propio-b"], [b, "propio-a"], [a, "publicado"], [a, "retirado"], [a, "legado"]]) {
    const respuesta = await f.get(token, "/" + id);
    assert.equal(respuesta.status, 404);
    assert.deepEqual(cabecerasDe(respuesta), cabecerasDe(ausente));
    assert.equal(await respuesta.text(), cuerpo);
  }
});

test("F03: la ficha acredita identidad y permiso antes de validar el destino", async (t) => {
  const f = await preparar(t);
  const revocada = f.emitir();
  assert.equal(f.demo?.revocar(revocada.credencialId), "revocada");
  const vencida = f.emitir(titularA, 1);
  f.db.exec("ALTER TABLE demo_establecimientos_titularidad RENAME TO titularidad_fuera_de_servicio");
  for (const credencial of [undefined, "invalida", vencida.credencial, revocada.credencial]) {
    const respuesta = await f.get(credencial, "/%2F");
    assert.equal(respuesta.status, 401);
    assert.equal(respuesta.headers.get("www-authenticate"), "Bearer");
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    await respuesta.arrayBuffer();
  }
  const cliente = f.demo?.emitir("cliente");
  assert.ok(cliente?.estado === "emitida");
  assert.equal((await f.get(cliente.credencial, "/%2F")).status, 403);
  const denegado = await preparar(t, "denegado");
  assert.equal((await denegado.get(denegado.emitir().credencial, "/%2F")).status, 403);
  assert.equal((await f.get(f.emitir().credencial, "/%2F")).status, 400);
});

test("F03: ficha privada rechaza identificadores, transporte y métodos fuera de contrato", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  for (const destino of ["/", "/a/b", "/%5C", "/%ZZ", "/%00", "/%0A", "/" + "a".repeat(65), "/a?propietarioId=otro"]) {
    const respuesta = await f.get(credencial, destino);
    assert.equal(respuesta.status, 400, destino);
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    await respuesta.arrayBuffer();
  }
  assert.equal((await f.get(credencial, "/a", { "x-owner-id": titularB })).status, 400);
  const conCuerpo = await new Promise<number | undefined>((resolve, reject) => {
    const peticion = request(f.ruta + "/a", {
      method: "GET", headers: { Authorization: "Bearer " + credencial, "Content-Length": "2" },
    }, (respuesta) => {
      respuesta.resume();
      respuesta.once("end", () => resolve(respuesta.statusCode));
    });
    peticion.once("error", reject);
    peticion.end("{}");
  });
  assert.equal(conCuerpo, 400);
  for (const method of ["POST", "HEAD"]) {
    const respuesta = await fetch(f.ruta + "/a", { method });
    assert.equal(respuesta.status, 405);
    assert.equal(respuesta.headers.get("allow"), "GET, PATCH");
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    if (method === "HEAD") assert.equal(await respuesta.text(), "");
  }
});

test("F04: la ficha responde 503 saneado si falla identidad o SQLite", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  f.db.exec("ALTER TABLE demo_establecimientos_titularidad RENAME TO titularidad_fuera_de_servicio");
  const lectura = await f.get(credencial, "/borrador");
  assert.equal(lectura.status, 503);
  assert.equal(lectura.headers.get("cache-control"), "no-store");
  const esperado = { error: "servicio_no_disponible", mensaje: "La ficha privada no está disponible." };
  assert.deepEqual(await lectura.json(), esperado);
  f.db.exec("ALTER TABLE demo_usuarios_credenciales RENAME TO credenciales_fuera_de_servicio");
  const identidad = await f.get(credencial, "/%2F");
  assert.equal(identidad.status, 503);
  assert.deepEqual(await identidad.json(), esperado);
});

test("E01: PATCH conserva campos omitidos, combina ubicación y elimina opcionales", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  const destino = "/borrador-a";
  f.sembrar(destino.slice(1), "borrador", titularA);
  f.db.exec("UPDATE demo_establecimientos SET descripcion_publica='Anterior', referencia_ubicacion='Esquina', latitud=-13, longitud=-74");
  const evidencia = f.db.prepare("SELECT * FROM demo_establecimientos_titularidad").get();
  const primero = await f.patch(destino, credencial, JSON.stringify({
    nombrePublico: " Cancha remodelada ", ubicacion: { distrito: "quinua", coordenadas: { latitud: 0, longitud: -75 } },
  }));
  assert.equal(primero.status, 200);
  assert.equal(primero.headers.get("cache-control"), "no-store");
  assert.deepEqual(await primero.json(), {
    establecimientoId: "borrador-a", categoria: "cancha", estadoPublicacion: "borrador",
    nombrePublico: "Cancha remodelada", descripcionPublica: "Anterior",
    ubicacion: { distrito: "quinua", direccionCivil: "Av. Prueba", referencia: "Esquina", coordenadas: { latitud: 0, longitud: -75 } },
  });
  const segundo = await f.patch(destino, credencial, JSON.stringify({
    descripcionPublica: null, ubicacion: { referencia: null, coordenadas: null, direccionCivil: " Vía Norte " },
  }));
  assert.equal(segundo.status, 200);
  const esperado = {
    establecimientoId: "borrador-a", categoria: "cancha", estadoPublicacion: "borrador",
    nombrePublico: "Cancha remodelada", ubicacion: { distrito: "quinua", direccionCivil: "Vía Norte" },
  };
  assert.deepEqual(await segundo.json(), esperado);
  assert.deepEqual(await (await f.get(credencial, destino)).json(), esperado);
  assert.deepEqual((await pagina(await f.get(credencial))).establecimientos, [esperado]);
  assert.deepEqual(f.db.prepare("SELECT * FROM demo_establecimientos_titularidad").get(), evidencia);
  assert.deepEqual((await pagina(await fetch(f.url + rutaPublica))).establecimientos, []);
});

test("E02: aplica precedencia y 404 neutral antes de leer el contenido de PATCH", async (t) => {
  const f = await preparar(t);
  f.sembrar("propio", "borrador", titularA);
  f.sembrar("ajeno", "borrador", titularB);
  f.sembrar("publicado", "publicado", titularA);
  f.sembrar("retirado", "retirado", titularA);
  f.sembrar("legado", "borrador");
  const a = f.emitir(titularA).credencial;
  const b = f.emitir(titularB).credencial;
  const sinCredencial = await f.patch("/%2F", undefined, "{");
  assert.equal(sinCredencial.status, 401);
  assert.equal(sinCredencial.headers.get("www-authenticate"), "Bearer");
  assert.equal((await f.patch("/%2F", "invalida", "{")).status, 401);
  const cliente = f.demo?.emitir("cliente");
  assert.ok(cliente?.estado === "emitida");
  assert.equal((await f.patch("/%2F", cliente.credencial, "{")).status, 403);
  const denegado = await preparar(t, "denegado");
  assert.equal((await denegado.patch("/%2F", denegado.emitir().credencial, "{")).status, 403);
  assert.equal((await f.patch("/%2F", a, "{")).status, 400);
  assert.equal((await f.patch("/propio?limite=1", a, "{")).status, 400);
  const ausente = await f.get(a, "/ausente");
  const neutral = await ausente.text();
  assert.equal(ausente.status, 404);
  for (const [token, id] of [[a, "ajeno"], [b, "propio"], [a, "ausente"], [a, "publicado"], [a, "retirado"], [a, "legado"]]) {
    const r = await f.patch("/" + id, token, "{", { "Content-Type": "text/plain", "x-owner-id": titularB });
    assert.equal(r.status, 404);
    for (const nombre of ["cache-control", "content-type", "content-length", "www-authenticate", "allow"]) {
      assert.equal(r.headers.get(nombre), ausente.headers.get(nombre));
    }
    assert.equal(await r.text(), neutral);
  }
});

test("E03: PATCH rechaza contenido protegido, vacío o inválido sin tocar el borrador", async (t) => {
  const f = await preparar(t);
  f.sembrar("borrador-a", "borrador", titularA);
  const { credencial } = f.emitir();
  const destino = "/borrador-a";
  const antes = f.db.prepare("SELECT * FROM demo_establecimientos").get();
  const invalidos = [
    {}, [], null, { ubicacion: {} }, { ubicacion: null }, { nombrePublico: " " }, { nombrePublico: null },
    { descripcionPublica: 5 }, { ubicacion: { distrito: "invalido" } }, { ubicacion: { direccionCivil: null } },
    { ubicacion: { referencia: [] } }, { ubicacion: { coordenadas: { latitud: 0 } } },
    { ubicacion: { coordenadas: { latitud: 91, longitud: 0 } } }, { ubicacion: { evidencia: "ajena" } },
    ...["establecimientoId", "categoria", "titularId", "roles", "estadoPublicacion", "recursos", "tarifas",
      "condicionesPago", "evidencia"].map((campo) => ({ nombrePublico: "No debe persistir", [campo]: "valor" })),
  ];
  for (const cuerpo of ["", "{", ...invalidos.map((entrada) => JSON.stringify(entrada))]) {
    const r = await f.patch(destino, credencial, cuerpo);
    assert.equal(r.status, 400);
    assert.equal(r.headers.get("cache-control"), "no-store");
    await r.arrayBuffer();
  }
  assert.equal((await f.patch(destino, credencial, "{}", { "x-owner-id": titularB })).status, 400);
  assert.equal((await f.patch(destino, credencial, "{}", { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await f.patch(destino, credencial, " ".repeat(65_537))).status, 413);
  assert.deepEqual(f.db.prepare("SELECT * FROM demo_establecimientos").get(), antes);
});

test("E04: un fallo de COMMIT devuelve 503 y revierte toda la edición", async (t) => {
  const f = await preparar(t);
  f.sembrar("borrador-a", "borrador", titularA);
  const { credencial } = f.emitir();
  const antes = f.db.prepare("SELECT * FROM demo_establecimientos").get();
  f.db.exec(`
    CREATE TABLE padre_edicion (id TEXT PRIMARY KEY);
    CREATE TABLE hijo_edicion (id TEXT REFERENCES padre_edicion(id) DEFERRABLE INITIALLY DEFERRED);
    CREATE TRIGGER falla_edicion AFTER UPDATE ON demo_establecimientos
    BEGIN INSERT INTO hijo_edicion VALUES ('sin-padre'); END;
  `);
  const resultado = await f.patch("/borrador-a", credencial, '{"nombrePublico":"No persiste","ubicacion":{"distrito":"quinua"}}');
  assert.equal(resultado.status, 503);
  assert.deepEqual(await resultado.json(), { error: "servicio_no_disponible", mensaje: "La edición no está disponible." });
  assert.deepEqual(f.db.prepare("SELECT * FROM demo_establecimientos").get(), antes);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM hijo_edicion").get()?.n, 0);
  assert.equal(f.db.isTransaction, false);
});
