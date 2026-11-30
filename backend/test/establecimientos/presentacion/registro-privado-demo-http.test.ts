import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { componerRegistroPrivadoDemo } from "../../../src/app-demo-establecimientos.js";
import {
  type BorradorRegistrado, RegistrarEstablecimientoDemo,
} from "../../../src/establecimientos/aplicacion/registrar-establecimiento-demo.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioCatalogoEstablecimientosSql } from "../../../src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { RepositorioTitularidadDemoSql } from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { ControladorCatalogoEstablecimientos } from "../../../src/establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { ControladorFichaEstablecimiento } from "../../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import {
  ControladorRegistroEstablecimientoDemo, RUTA_REGISTRO_ESTABLECIMIENTO,
} from "../../../src/establecimientos/presentacion/controlador-registro-establecimiento-demo.js";
import { RepositorioRecursosPublicosSql } from "../../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import type { crearOpenApiDemo } from "../../../src/solicitudes/presentacion/openapi-demo.js";
import type { operacionRegistroEstablecimientoDemo } from "../../../src/establecimientos/presentacion/openapi-registro-establecimiento-demo.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioIdentidadDemoSql } from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

const valido = {
  nombrePublico: " Cancha nueva ",
  categoria: "cancha",
  ubicacion: { distrito: "ayacucho", direccionCivil: " Avenida Parque Sintético " },
};
const rutaPublica = "/api/v1/demo/establecimientos";

async function preparar(t: TestContext, modo: "activo" | "inactivo" | "colision" = "activo") {
  const db = new DatabaseSync(":memory:");
  db.exec(DDL_ESTABLECIMIENTOS);
  db.exec(`
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
    VALUES ('demo-est-previo', 'Cancha publicada', 'cancha', 'ayacucho', 'Av. Parque Sintético', 'publicado');
  `);
  const demo = modo === "inactivo" ? undefined : componerRegistroPrivadoDemo(db);
  let controlador = demo?.controlador;
  let permiso = true;
  if (modo === "colision") {
    const repoUsuarios = new RepositorioIdentidadDemoSql(db);
    const identidad = new ServicioIdentidadDemo(repoUsuarios, Symbol("fixture"));
    const repo = new RepositorioTitularidadDemoSql(db, (conexion) => {
      repoUsuarios.verificarParticipacion(conexion);
      return repoUsuarios;
    });
    controlador = new ControladorRegistroEstablecimientoDemo(
      new RegistrarEstablecimientoDemo(identidad, repo, () => permiso, () => "demo-est-previo"),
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
    try { await servidor.detener(); } finally { if (db.isOpen) db.close(); }
  });
  const { url } = await servidor.iniciar(0);
  function emitir(rol: "propietario" | "cliente" = "propietario") {
    const resultado = demo?.emitir(rol);
    assert.equal(resultado?.estado, "emitida");
    if (resultado?.estado !== "emitida") throw new Error("Falta credencial sintética");
    return resultado;
  }
  function post(credencial: string | undefined, datos: string = JSON.stringify(valido), headers?: Record<string, string>) {
    return fetch(url + RUTA_REGISTRO_ESTABLECIMIENTO, {
      method: "POST", body: datos, headers: {
        "Content-Type": "application/json",
        ...(credencial ? { Authorization: "Bearer " + credencial } : {}),
        ...headers,
      },
    });
  }
  const totales = () => [
    db.prepare("SELECT count(*) AS n FROM demo_establecimientos").get()?.n,
    db.prepare("SELECT count(*) AS n FROM demo_establecimientos_titularidad").get()?.n,
  ];
  return { db, url, emitir, post, totales, revocar: demo?.revocar, denegarPermiso: () => { permiso = false; } };
}

async function contrato(url: string) {
  return await (await fetch(url + "/openapi.json")).json() as ReturnType<typeof crearOpenApiDemo>;
}

function operacion(doc: Awaited<ReturnType<typeof contrato>>) {
  const ruta = doc.paths[RUTA_REGISTRO_ESTABLECIMIENTO] as {
    post: ReturnType<typeof operacionRegistroEstablecimientoDemo>;
  };
  return ruta.post;
}

test("R03/R06/R10: alta privada real, titularidad derivada y contrato OpenAPI; borrador fuera del catálogo", async (t) => {
  const f = await preparar(t);
  const doc = await contrato(f.url);
  const op = operacion(doc);
  assert.deepEqual(op.security, [{ bearerPropietarioDemo: [] }]);
  assert.deepEqual(doc.components.securitySchemes?.bearerPropietarioDemo, { type: "http", scheme: "bearer" });
  assert.deepEqual(op.parameters, []);
  const entrada = doc.components.schemas.EntradaRegistroEstablecimiento;
  assert.ok(entrada);
  assert.equal(entrada.additionalProperties, false);
  assert.deepEqual(entrada.required, ["nombrePublico", "categoria", "ubicacion"]);
  assert.deepEqual(entrada.properties.ubicacion.required, ["distrito", "direccionCivil"]);
  assert.deepEqual(entrada.properties.ubicacion.properties.coordenadas.required, ["latitud", "longitud"]);
  assert.equal((doc.paths[rutaPublica] as { get: { security?: unknown } }).get.security, undefined);
  const { credencial } = f.emitir();
  const respuesta = await f.post(credencial);
  assert.equal(respuesta.status, 201);
  assert.equal(respuesta.headers.get("cache-control"), "no-store");
  const borrador = await respuesta.json() as BorradorRegistrado;
  assert.match(borrador.establecimientoId, /^demo-est-[0-9a-f-]{36}$/u);
  assert.equal(op.responses["201"].content["application/json"].schema.$ref,
    "#/components/schemas/BorradorEstablecimientoRegistrado");
  const esquemaSalida = doc.components.schemas.BorradorEstablecimientoRegistrado;
  assert.ok(esquemaSalida);
  assert.deepEqual(Object.keys(borrador).sort(), [...esquemaSalida.required].sort());
  assert.deepEqual(borrador, {
    establecimientoId: borrador.establecimientoId, estadoPublicacion: "borrador",
    nombrePublico: "Cancha nueva", categoria: "cancha",
    ubicacion: { distrito: "ayacucho", direccionCivil: "Avenida Parque Sintético" },
  });
  const fila = f.db.prepare(`
    SELECT titular_id, autor, origen, referencia
    FROM demo_establecimientos_titularidad WHERE establecimiento_id = ?
  `).get(borrador.establecimientoId);
  assert.deepEqual({ ...fila }, {
    titular_id: "demo-propietario-rf08", autor: "demo-propietario-rf08", origen: "registro-propietario-demo",
    referencia: "registro:" + borrador.establecimientoId,
  });
  const catalogo = await (await fetch(f.url + rutaPublica + "?ubicacion=parque")).json() as {
    establecimientos: Array<{ establecimientoId: string }>;
  };
  assert.deepEqual(catalogo.establecimientos.map((e) => e.establecimientoId),
    ["demo-est-previo"]);
  assert.equal((await fetch(f.url + rutaPublica + "/" + borrador.establecimientoId)).status, 404);

  const opcionales = {
    ...valido, descripcionPublica: " Descripción sintética ",
    ubicacion: { ...valido.ubicacion, referencia: " Frente al campo ",
      coordenadas: { latitud: -90, longitud: 180 } },
  };
  const otra = await f.post(credencial, JSON.stringify(opcionales));
  assert.equal(otra.status, 201);
  const poblado = await otra.json() as BorradorRegistrado;
  assert.equal(poblado.descripcionPublica, "Descripción sintética");
  assert.equal(poblado.ubicacion.referencia, "Frente al campo");
  assert.deepEqual(poblado.ubicacion.coordenadas, { latitud: -90, longitud: 180 });
  assert.deepEqual(f.totales(), [3, 2]);
});

test("R01/R02: autenticación y permiso preceden al cuerpo; revocada y vencida quedan fuera", async (t) => {
  const f = await preparar(t);
  const revocada = f.emitir();
  assert.equal(f.revocar?.(revocada.credencialId), "revocada");
  const vencida = f.emitir();
  f.db.prepare("UPDATE demo_usuarios_credenciales SET emitida_en = 0, vence_en = 1 WHERE credencial_id = ?")
    .run(vencida.credencialId);
  const respuestas = operacion(await contrato(f.url)).responses as Record<string, {
    content: { "application/json": { example: unknown } };
  }>;
  for (const credencial of [undefined, "no-canonica", randomBytes(32).toString("base64url"),
    revocada.credencial, vencida.credencial]) {
    const respuesta = await f.post(credencial, "{");
    assert.equal(respuesta.status, 401);
    assert.equal(respuesta.headers.get("www-authenticate"), "Bearer");
    assert.deepEqual(await respuesta.json(), respuestas["401"].content["application/json"].example);
  }
  const denegada = await f.post(f.emitir("cliente").credencial, "{");
  assert.equal(denegada.status, 403);
  assert.deepEqual(await denegada.json(), respuestas["403"].content["application/json"].example);
  assert.deepEqual(f.totales(), [1, 0]);
});

test("R04: datos protegidos, coordenadas, JSON y transporte se rechazan sin escribir", async (t) => {
  const f = await preparar(t);
  const { credencial } = f.emitir();
  const casos = [
    { ...valido, nombrePublico: " " },
    { ...valido, categoria: "otra" },
    { ...valido, ubicacion: { distrito: "invalido", direccionCivil: "Av. Demo" } },
    { ...valido, ubicacion: { distrito: "ayacucho" } },
    ...["establecimientoId", "titularId", "propietarioId", "roles", "estadoPublicacion"].map(
      (campo) => ({ ...valido, [campo]: "dato-suministrado" }),
    ),
    ...[{ latitud: 12 }, { latitud: 91, longitud: 0 }, { latitud: 0, longitud: "0" }].map(
      (coordenadas) => ({ ...valido, ubicacion: { ...valido.ubicacion, coordenadas } }),
    ),
  ];
  for (const cuerpo of [...casos.map((datos) => JSON.stringify(datos)), "{"]) {
    const respuesta = await f.post(credencial, cuerpo);
    assert.equal(respuesta.status, 400);
    assert.equal((await respuesta.json() as { error: string }).error, "entrada_invalida");
  }
  assert.equal((await f.post(credencial, JSON.stringify(valido), { "x-owner-id": "otro" })).status, 400);
  assert.equal((await f.post(credencial, "{}", { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await f.post(credencial, " ".repeat(65_537))).status, 413);
  const metodo = await fetch(f.url + RUTA_REGISTRO_ESTABLECIMIENTO, { method: "PUT" });
  assert.equal(metodo.status, 405);
  assert.equal(metodo.headers.get("allow"), "GET, POST");
  assert.deepEqual(f.totales(), [1, 0]);
});

test("R05/R07: devuelve conflicto o fallo técnico sin cambiar filas ni exponer el fallo", async (t) => {
  const colision = await preparar(t, "colision");
  const credencial = colision.emitir().credencial;
  colision.denegarPermiso();
  assert.equal((await colision.post(credencial, "{")).status, 403);
  const f = await preparar(t);
  f.db.exec(`
    CREATE TRIGGER rechazar_vinculo BEFORE INSERT ON demo_establecimientos_titularidad
    BEGIN SELECT RAISE(ABORT, 'detalle interno de fixture'); END;
  `);
  const error = await f.post(f.emitir().credencial);
  assert.equal(error.status, 503);
  assert.deepEqual(await error.json(), { error: "servicio_no_disponible", mensaje: "El registro no está disponible." });
  assert.deepEqual(f.totales(), [1, 0]);
  const duplicado = await preparar(t, "colision");
  const conflicto = await duplicado.post(duplicado.emitir().credencial);
  assert.equal(conflicto.status, 409);
  assert.equal((await conflicto.json() as { error: string }).error, "id_duplicado");
  assert.deepEqual(duplicado.totales(), [1, 0]);
});

test("R11: instancia deshabilitada omite el registro privado y conserva la demo pública", async (t) => {
  const f = await preparar(t, "inactivo");
  const doc = await contrato(f.url);
  assert.equal(doc.paths[RUTA_REGISTRO_ESTABLECIMIENTO], undefined);
  assert.equal(doc.components.securitySchemes, undefined);
  assert.equal(doc.components.schemas.EntradaRegistroEstablecimiento, undefined);
  assert.equal((await f.post(undefined)).status, 404);
  assert.equal((await fetch(f.url + "/docs")).status, 200);
  assert.equal((await fetch(f.url + rutaPublica + "/demo-est-previo")).status, 200);
});
