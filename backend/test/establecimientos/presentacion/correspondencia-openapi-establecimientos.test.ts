import assert from "node:assert/strict";
import { test } from "node:test";
import { request } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { crearOpenApiDemo } from "../../../src/solicitudes/presentacion/openapi-demo.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioRecursosPublicosSql } from "../../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { RepositorioCatalogoEstablecimientosSql } from "../../../src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { ControladorCatalogoEstablecimientos } from "../../../src/establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { ControladorFichaEstablecimiento } from "../../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";

function get(puerto: number, path: string, method = "GET"): Promise<{ codigo: number; texto: string; headers: import("node:http").IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: puerto, path, method, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (d) => chunks.push(Buffer.from(d)));
      res.on("end", () => resolve({ codigo: res.statusCode!, texto: Buffer.concat(chunks).toString("utf-8"), headers: res.headers }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end();
  });
}

test("Ubicación en OpenAPI y HTTP real (U01, U06–U07, U09–U10, U12–U14)", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(DDL_ESTABLECIMIENTOS);
  const insertar = db.prepare(`
    INSERT INTO demo_establecimientos (
      establecimiento_id, nombre_publico, categoria, distrito, direccion_civil,
      referencia_ubicacion, estado_publicacion, servicios_json, tarifas_json
    ) VALUES (?,?,'cancha','ayacucho',?,?,'publicado',?,?)
  `);
  const tarifas = [{ concepto: "Cancha por hora", montoCentimos: 3500, moneda: "PEN", criterio: "por_hora" }];
  insertar.run("a", "Cancha Norte", "Av. Demostración 101, Jirón Mayor", "Frente al parque sintético",
    '["Estacionamiento"]', JSON.stringify(tarifas));
  insertar.run("b", "Cancha Sur", "Vía 100%_", null, '[]', '[]');
  const repo = new RepositorioCatalogoEstablecimientosSql(db, new RepositorioRecursosPublicosSql(db));
  let respuestaInvalida = false;
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
    catalogoEstablecimientos: new ControladorCatalogoEstablecimientos({
      async leerPagina(parametros) {
        const pagina = await repo.leerPagina(parametros);
        if (respuestaInvalida) {
          Object.assign(pagina.establecimientos[0], { referenciaCircular: pagina });
        }
        return pagina;
      },
    }),
    conEstablecimientos: true,
  });
  const { puerto } = await servidor.iniciar();
  t.after(() => servidor.detener());
  const ruta = "/api/v1/demo/establecimientos";
  const contrato = await get(puerto, "/openapi.json");
  assert.equal(contrato.codigo, 200);
  const documento = JSON.parse(contrato.texto);
  assert.deepEqual(Object.keys(documento.paths[ruta]), ["get"]);
  const operacion = documento.paths[ruta].get;
  const ubicacion = operacion.parameters.find((p: { name: string }) => p.name === "ubicacion");
  assert.equal(ubicacion.in, "query");
  assert.equal(ubicacion.required, false);
  assert.deepEqual(ubicacion.schema, { type: "string" });
  assert.match(ubicacion.description, /NFC.*1–100.*AND/);
  const respuestas = operacion.responses;
  for (const [ejemplo, ids] of [
    [ubicacion.examples.direccion.value, ["a"]], [ubicacion.examples.referencia.value, ["a"]],
    [ubicacion.examples.literal.value, ["b"]], ["jirón", ["a"]],
  ]) {
    const resultado = await get(puerto, ruta + "?ubicacion=" + encodeURIComponent(ejemplo));
    assert.equal(resultado.codigo, 200);
    const json = JSON.parse(resultado.texto);
    assert.equal(json.estado, "consultada");
    assert.deepEqual(json.establecimientos.map((e: { establecimientoId: string }) => e.establecimientoId), ids);
    assert.equal(resultado.headers["cache-control"], "no-store");
    assert.equal(Number(resultado.headers["content-length"]), Buffer.byteLength(resultado.texto));
  }
  const combinada = await get(puerto, ruta +
    "?ubicacion=parque+sint%C3%A9tico&q=norte&servicio=estacionamiento&categoria=cancha&distrito=ayacucho");
  assert.equal(combinada.codigo, 200);
  assert.deepEqual(JSON.parse(combinada.texto).establecimientos.map((e: { establecimientoId: string }) => e.establecimientoId), ["a"]);
  const vacia = await get(puerto, ruta + "?ubicacion=parque+sint%C3%A9tico&q=sur");
  assert.equal(vacia.codigo, 200);
  assert.deepEqual(JSON.parse(vacia.texto), respuestas["200"].content["application/json"].examples.vacia.value);
  assert.equal(respuestas["200"].content["application/json"].schema.$ref, "#/components/schemas/ColeccionEstablecimientos");
  for (const caso of ["?ubicacion=", "?ubicacion=a&ubicacion=b", "?ubicacion=%C3"]) {
    assert.ok(ubicacion.description.includes(caso));
    const invalida = await get(puerto, ruta + caso);
    assert.equal(invalida.codigo, 400);
    assert.deepEqual(JSON.parse(invalida.texto), respuestas["400"].content["application/json"].examples.parametros.value);
  }
  const sinFiltro = await get(puerto, ruta + "?limite=1");
  assert.equal(sinFiltro.codigo, 200);
  const pagina = JSON.parse(sinFiltro.texto);
  assert.equal(pagina.establecimientos[0].establecimientoId, "a");
  assert.deepEqual(pagina.establecimientos[0].tarifaDesde, tarifas[0]);
  assert.deepEqual(pagina.navegacion, {
    limite: 1, desplazamiento: 0, hayMas: true, siguienteDesplazamiento: 1, limiteNavegacionAlcanzado: false,
  });
  assert.equal(sinFiltro.headers["cache-control"], "no-store");
  const legado = await get(puerto, ruta + "?q=sur&categoria=cancha");
  assert.equal(legado.codigo, 200);
  assert.deepEqual(JSON.parse(legado.texto).establecimientos.map((e: { establecimientoId: string }) => e.establecimientoId), ["b"]);
  const head = await get(puerto, ruta + "?ubicacion=parque", "HEAD");
  assert.equal(head.codigo, 405);
  assert.equal(head.texto, "");
  assert.equal(head.headers.allow, respuestas["405"].headers.Allow.schema.enum[0]);
  const servidorSinCatalogo = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
  });
  const sinCatalogo = await servidorSinCatalogo.iniciar();
  t.after(() => servidorSinCatalogo.detener());
  const contratoSinCatalogo = await get(sinCatalogo.puerto, "/openapi.json");
  assert.equal(contratoSinCatalogo.codigo, 200);
  const rutasSinCatalogo = JSON.parse(contratoSinCatalogo.texto).paths;
  assert.equal(Object.hasOwn(rutasSinCatalogo, ruta), false);
  for (const otro of Object.keys(rutasSinCatalogo)) {
    assert.deepEqual(rutasSinCatalogo[otro], documento.paths[otro]);
  }
  respuestaInvalida = true;
  const interno = await get(puerto, ruta + "?ubicacion=parque");
  assert.equal(interno.codigo, 500);
  assert.deepEqual(JSON.parse(interno.texto), respuestas["500"].content["application/json"].example);
  db.exec("DROP TABLE demo_recursos_establecimiento");
  const fallo = await get(puerto, ruta + "?ubicacion=parque");
  assert.equal(fallo.codigo, 503);
  assert.deepEqual(JSON.parse(fallo.texto), respuestas["503"].content["application/json"].example);
});

test("Swagger/OpenAPI Establecimientos: correspondencia de esquemas, retrocompatibilidad y recursos locales", async () => {
  // 1. Capacidad inactiva por defecto (retrocompatibilidad G7-F3 a G7-F5)
  const docSin = crearOpenApiDemo(true, true, false);
  const pathsSin = docSin.paths as Record<string, unknown>;
  assert.equal(pathsSin["/api/v1/demo/establecimientos"], undefined);
  assert.equal(pathsSin["/api/v1/demo/establecimientos/{establecimientoId}"], undefined);

  // 2. Capacidad activa (G7-F6)
  const docCon = crearOpenApiDemo(true, true, true);
  const pathsCon = docCon.paths as Record<string, unknown>;
  assert.ok(pathsCon["/api/v1/demo/establecimientos"]);
  assert.ok(pathsCon["/api/v1/demo/establecimientos/{establecimientoId}"]);

  const schemas = (docCon.components as { schemas: Record<string, unknown> }).schemas;
  assert.ok(schemas.CategoriaEstablecimiento);
  assert.ok(schemas.DistritoDemo);
  assert.ok(schemas.TarifaReferencial);
  assert.ok(schemas.HorarioAtencion);
  assert.ok(schemas.RecursoInformativo);
  assert.ok(schemas.EstablecimientoResumen);
  assert.ok(schemas.EstablecimientoDetalle);
  assert.ok(schemas.ColeccionEstablecimientos);
  assert.ok(schemas.RespuestaFichaEstablecimiento);

  // 3. Verificación de servicio HTTP sobre el mismo origen
  const mockCat = new ControladorCatalogoEstablecimientos({
    leerPagina: async () => ({ establecimientos: [], hayMas: false }),
  });
  const mockFicha = new ControladorFichaEstablecimiento(
    { leerFichaPublica: async () => null },
    { obtenerRecursosPublicosPorEstablecimiento: async () => [], obtenerRecursosPublicosPorEstablecimientos: async () => new Map() },
  );

  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
    catalogoEstablecimientos: mockCat,
    fichaEstablecimiento: mockFicha,
    conEstablecimientos: true,
  });

  const info = await servidor.iniciar();
  try {
    // /openapi.json debe devolver exactamente el documento con establecimientos
    const rOpenApi = await get(info.puerto, "/openapi.json");
    assert.equal(rOpenApi.codigo, 200);
    assert.equal(rOpenApi.headers["content-type"], "application/json; charset=utf-8");
    const json = JSON.parse(rOpenApi.texto);
    assert.ok(json.paths["/api/v1/demo/establecimientos"]);
    assert.ok(json.paths["/api/v1/demo/establecimientos/{establecimientoId}"]);

    // /docs debe servir la interfaz Swagger UI
    const rDocs = await get(info.puerto, "/docs");
    assert.equal(rDocs.codigo, 200);
    assert.ok(rDocs.texto.includes("UrbanPulse — Swagger UI"));
  } finally {
    await servidor.detener();
  }
});

test("Swagger/OpenAPI Establecimientos: validación de correspondencia de cargas útiles reales frente a esquemas OpenAPI", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(DDL_ESTABLECIMIENTOS);

  // Insertar establecimiento y recurso sintéticos de prueba
  db.prepare(`
    INSERT INTO demo_establecimientos (
      establecimiento_id, nombre_publico, categoria, descripcion_publica, distrito, direccion_civil,
      referencia_ubicacion, latitud, longitud, estado_publicacion, condiciones_json, servicios_json, horarios_json, tarifas_json
    ) VALUES (
      'demo-est-cancha-01', 'Cancha Sintética Demo Alfa', 'cancha', 'Instalación deportiva sintética',
      'ayacucho', 'Av. Demostración 101', 'Frente al parque', -13.15878, -74.22321, 'publicado',
      '["Uso obligatorio de calzado deportivo"]', '["Estacionamiento", "Vestuarios"]',
      '[{"dias":"Lunes a Viernes","horaApertura":"08:00","horaCierre":"22:00"}]', '[]'
    )
  `).run();

  db.prepare(`
    INSERT INTO demo_recursos_establecimiento (
      recurso_id, establecimiento_id, nombre_recurso, modalidad, capacidad_referencial,
      tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto, activo
    ) VALUES (
      'demo-rec-01', 'demo-est-cancha-01', 'Cancha 1 (Fútbol 7)', 'gras_sintetico', 14,
      4000, 'PEN', 'por_hora', 'Tarifa diurna', 1
    )
  `).run();

  const repoRecursos = new RepositorioRecursosPublicosSql(db);
  const repoCatalogo = new RepositorioCatalogoEstablecimientosSql(db, repoRecursos);
  const repoFicha = new RepositorioFichaEstablecimientoSql(db);

  const controladorCat = new ControladorCatalogoEstablecimientos(repoCatalogo);
  const controladorFicha = new ControladorFichaEstablecimiento(repoFicha, repoRecursos, repoFicha);

  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
    catalogoEstablecimientos: controladorCat,
    fichaEstablecimiento: controladorFicha,
    conEstablecimientos: true,
  });

  const info = await servidor.iniciar();
  try {
    const docOpenApi = crearOpenApiDemo(true, true, true);
    const schemas = (docOpenApi.components as { schemas: Record<string, any> }).schemas;

    // 1. Contrastar respuesta de Catálogo 200 con esquema ColeccionEstablecimientos
    const rCat = await get(info.puerto, "/api/v1/demo/establecimientos?limite=10");
    assert.equal(rCat.codigo, 200);
    const bodyCat = JSON.parse(rCat.texto);

    assert.equal(bodyCat.estado, "consultada");
    assert.ok(Array.isArray(bodyCat.establecimientos));
    assert.equal(typeof bodyCat.navegacion, "object");
    assert.equal(typeof bodyCat.navegacion.limite, "number");
    assert.equal(typeof bodyCat.navegacion.desplazamiento, "number");
    assert.equal(typeof bodyCat.navegacion.hayMas, "boolean");

    const estItem = bodyCat.establecimientos[0];
    assert.equal(typeof estItem.establecimientoId, "string");
    assert.equal(typeof estItem.nombrePublico, "string");
    assert.ok(schemas.CategoriaEstablecimiento.enum.includes(estItem.categoria));
    assert.ok(schemas.DistritoDemo.enum.includes(estItem.ubicacion.distrito));
    assert.equal(typeof estItem.ubicacion.direccionCivil, "string");
    assert.ok(Array.isArray(estItem.servicios));

    if (estItem.tarifaDesde) {
      assert.equal(typeof estItem.tarifaDesde.concepto, "string");
      assert.ok(Number.isInteger(estItem.tarifaDesde.montoCentimos));
      assert.ok(estItem.tarifaDesde.montoCentimos >= 0);
      assert.equal(estItem.tarifaDesde.moneda, "PEN");
      assert.ok(schemas.TarifaReferencial.properties.criterio.enum.includes(estItem.tarifaDesde.criterio));
    }

    // 2. Contrastar respuesta de Ficha 200 con esquema RespuestaFichaEstablecimiento
    const rFicha = await get(info.puerto, "/api/v1/demo/establecimientos/demo-est-cancha-01");
    assert.equal(rFicha.codigo, 200);
    const bodyFicha = JSON.parse(rFicha.texto);

    assert.equal(bodyFicha.estado, "encontrada");
    assert.equal(typeof bodyFicha.establecimiento, "object");
    const detalle = bodyFicha.establecimiento;
    assert.equal(detalle.establecimientoId, "demo-est-cancha-01");
    assert.ok(schemas.CategoriaEstablecimiento.enum.includes(detalle.categoria));
    assert.ok(Array.isArray(detalle.horariosAtencion));
    assert.ok(Array.isArray(detalle.tarifasReferenciales));
    assert.ok(Array.isArray(detalle.condicionesPublicas));
    assert.ok(Array.isArray(detalle.recursos));

    const rec = detalle.recursos[0];
    assert.equal(typeof rec.recursoId, "string");
    assert.equal(typeof rec.nombre, "string");
    assert.equal(typeof rec.modalidad, "string");
    if (rec.capacidadReferencial !== undefined) {
      assert.ok(Number.isInteger(rec.capacidadReferencial) && rec.capacidadReferencial > 0);
    }
    if (rec.tarifaReferencial) {
      assert.equal(rec.tarifaReferencial.moneda, "PEN");
      assert.ok(schemas.TarifaReferencial.properties.criterio.enum.includes(rec.tarifaReferencial.criterio));
    }

    // 3. Contrastar error 404 con esquema ErrorRespuestaDemo
    const r404 = await get(info.puerto, "/api/v1/demo/establecimientos/demo-est-inexistente");
    assert.equal(r404.codigo, 404);
    const body404 = JSON.parse(r404.texto);
    assert.equal(typeof body404.error, "string");
    assert.equal(typeof body404.mensaje, "string");

    // 4. Contrastar error 400 con esquema ErrorRespuestaDemo
    const r400 = await get(info.puerto, "/api/v1/demo/establecimientos?categoria=invalida");
    assert.equal(r400.codigo, 400);
    const body400 = JSON.parse(r400.texto);
    assert.equal(typeof body400.error, "string");
    assert.equal(typeof body400.mensaje, "string");
  } finally {
    await servidor.detener();
    db.close();
  }
});


test("G7-F7 Swagger: búsqueda real, parámetros y errores SQLite", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(DDL_ESTABLECIMIENTOS);
  db.prepare(`INSERT INTO demo_establecimientos
    (establecimiento_id,nombre_publico,categoria,distrito,direccion_civil,estado_publicacion)
    VALUES ('a','SALÓN PEÑA','salon','ayacucho','Dirección','publicado')`).run();
  const repo = new RepositorioCatalogoEstablecimientosSql(db, new RepositorioRecursosPublicosSql(db));
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
    catalogoEstablecimientos: new ControladorCatalogoEstablecimientos(repo),
    conEstablecimientos: true,
  });
  const {puerto} = await servidor.iniciar();
  try {
    const doc = JSON.parse((await get(puerto, "/openapi.json")).texto);
    const operacion = doc.paths["/api/v1/demo/establecimientos"].get;
    const q = operacion.parameters.find((p: {name: string}) => p.name === "q");
    assert.equal(q.required, false); assert.equal(q.schema.type, "string");
    assert.equal(q.schema.maxLength, undefined);
    assert.ok(q.description.includes("NFC")); assert.ok(q.description.includes("1–100"));
    assert.ok(operacion.responses["200"].content["application/json"].examples.vacia);
    for (const [query, cantidad] of [
      ["q=sal%C3%B3n&categoria=salon&distrito=ayacucho", 1],
      ["q=sal%C3%B3n&categoria=cancha", 0], ["q=ausente", 0],
    ] as const) {
      const r = await get(puerto, "/api/v1/demo/establecimientos?" + query);
      assert.equal(r.codigo, 200);
      const cuerpo = JSON.parse(r.texto);
      assert.equal(cuerpo.estado, "consultada");
      assert.equal(cuerpo.establecimientos.length, cantidad);
      assert.equal(cuerpo.navegacion.hayMas, false);
      assert.equal(cuerpo.navegacion.siguienteDesplazamiento, null);
      if (cantidad) assert.equal(cuerpo.establecimientos[0].nombrePublico, "SALÓN PEÑA");
    }
    const invalida = await get(puerto, "/api/v1/demo/establecimientos?q=%C3");
    assert.equal(invalida.codigo, 400);
    assert.equal(JSON.parse(invalida.texto).error, "parametros_invalidos");
    const sin = crearOpenApiDemo(true, true, false);
    assert.equal((sin.paths as Record<string, unknown>)["/api/v1/demo/establecimientos"], undefined);
    // Error real en SQLite, no un puerto de lectura ficticio.
    db.exec("DROP TABLE demo_recursos_establecimiento");
    const fallo = await get(puerto, "/api/v1/demo/establecimientos?q=pe%C3%B1a");
    assert.equal(fallo.codigo, 503);
    assert.equal(JSON.parse(fallo.texto).error, "lectura_no_acreditada");
  } finally { await servidor.detener(); db.close(); }
});


test("G7-F8 Swagger y HTTP real: servicios y corrupción sin exposición", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(DDL_ESTABLECIMIENTOS);
  db.prepare(`INSERT INTO demo_establecimientos
    (establecimiento_id,nombre_publico,categoria,distrito,direccion_civil,estado_publicacion,servicios_json)
    VALUES ('a','Cancha','cancha','ayacucho','Dirección','publicado',?)`).run('["Estacionamiento","Iluminación nocturna"]');
  const repo = new RepositorioCatalogoEstablecimientosSql(db, new RepositorioRecursosPublicosSql(db));
  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
    catalogoEstablecimientos: new ControladorCatalogoEstablecimientos(repo), conEstablecimientos: true,
  });
  const {puerto} = await servidor.iniciar();
  const ruta = "/api/v1/demo/establecimientos";
  try {
    const doc = JSON.parse((await get(puerto, "/openapi.json")).texto);
    assert.equal(doc.openapi, "3.0.3");
    const op = doc.paths[ruta].get;
    const servicio = op.parameters.find((p: {name: string}) => p.name === "servicio");
    assert.equal(servicio.required, false); assert.equal(servicio.schema.type, "string");
    assert.equal(servicio.schema.maxLength, undefined);
    for (const texto of ["NFC", "1–100", "AND", "sin concatenarlos", "informativa"]) assert.ok(servicio.description.includes(texto));
    for (const codigo of ["200", "400", "405", "503", "500"]) assert.ok(op.responses[codigo]);
    for (const [query, cantidad] of [
      ["", 1], ["?servicio=estacionamiento", 1],
      ["?servicio=iluminacio%CC%81n&q=cancha&categoria=cancha&distrito=ayacucho", 1],
      ["?servicio=piscina", 0], ["?q=estacionamiento", 0],
      ["?servicio=estacionamiento&categoria=salon", 0],
    ] as const) {
      const r = await get(puerto, ruta + query);
      assert.equal(r.codigo, 200);
      const cuerpo = JSON.parse(r.texto);
      assert.equal(cuerpo.establecimientos.length, cantidad);
      assert.equal(cuerpo.navegacion.hayMas, false);
      if (cantidad) assert.deepEqual(cuerpo.establecimientos[0].servicios, ["Estacionamiento", "Iluminación nocturna"]);
    }
    const invalida = await get(puerto, ruta + "?servicio=");
    assert.equal(invalida.codigo, 400);
    assert.deepEqual(JSON.parse(invalida.texto), op.responses["400"].content["application/json"].examples.parametros.value);
    for (const conLectura of [false, true]) {
      const sin = crearOpenApiDemo(conLectura, true, false);
      assert.equal((sin.paths as Record<string, unknown>)[ruta], undefined);
    }
    // Corrupción exclusivamente en esta base en memoria; el DDL del producto se conserva.
    db.exec("PRAGMA ignore_check_constraints = ON");
    for (const json of ['{secreto', '{}', '["Estacionamiento",7]']) {
      db.prepare("UPDATE demo_establecimientos SET servicios_json=?").run(json);
      const r = await get(puerto, ruta + "?servicio=estacionamiento");
      assert.equal(r.codigo, 503);
      assert.equal(JSON.parse(r.texto).error, "lectura_no_acreditada");
      assert.equal(r.texto.includes("secreto"), false);
      assert.equal(r.texto.includes("servicios_json"), false);
    }
  } finally { await servidor.detener(); db.close(); }
});
