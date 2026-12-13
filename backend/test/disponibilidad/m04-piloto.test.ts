import { openapiEstablecimientosHttps } from "../../src/establecimientos/presentacion/openapi-establecimientos-https.js";
import { openapiDisponibilidadHttps } from "../../src/disponibilidad/presentacion/openapi-disponibilidad-https.js";
import assert from "node:assert/strict";
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { desplazar, hoyLima } from "../../src/disponibilidad/dominio/horarios-https.js";
import { principalOperativo } from "../../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { OPERACIONES_OPENAPI_UX02, RUTAS_OPENAPI_UX02 } from "../../src/disponibilidad/presentacion/openapi-ux02.js";
import { EXTENSION_ADM01_E, OPERACIONES_AMPLIADAS_ADM01_E, OPERACIONES_OPENAPI_ADM01_E, RUTAS_OPENAPI_ADM01_E }
  from "../../src/multimedia/presentacion/openapi-multimedia.js";
import { EXTENSION_ADM01, OPERACIONES_AMPLIADAS_ADM01, OPERACIONES_OPENAPI_ADM01, RUTAS_OPENAPI_ADM01 }
  from "../../src/usuarios/presentacion/openapi-adm01.js";
import {
  ESQUEMAS_OPENAPI_PREFERENCIAS_MP, RUTAS_OPENAPI_PREFERENCIAS_MP, RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ,
} from "../../src/pagos/presentacion/openapi-preferencias.js";

test("Piloto HTTPS real y CLI OBS01: emisión, 16/17 bloques, concurrencia, revocación y dos OpenAPI", async t => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m04-https-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, "piloto.sqlite");
  const cert = join(dir, "cert.pem");
  const clave = join(dir, "key.pem");
  const config = join(dir, "openssl.cnf");
  writeFileSync(config, "[req]\ndistinguished_name = dn\n[dn]\n");
  assert.equal(spawnSync("openssl", ["req", "-config", config, "-x509", "-newkey", "rsa:2048", "-nodes",
    "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
    "-keyout", clave, "-out", cert], { stdio: "ignore", windowsHide: true }).status, 0);
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const local = listener.address();
  if (!local || typeof local === "string") throw new Error("Puerto ausente");
  await new Promise<void>(ok => listener.close(() => ok()));
  const origen = "https://127.0.0.1:" + local.port;
  const ca = readFileSync(cert);
  const app = fileURLToPath(new URL("../../src/main.js", import.meta.url));
  const cli = fileURLToPath(new URL("../../src/app-acreditaciones-m04.js", import.meta.url));
  const env: NodeJS.ProcessEnv = { ...process.env, URBANPULSE_USUARIOS_SQLITE: ruta,
    URBANPULSE_USUARIOS_DOCS: "1", URBANPULSE_USUARIOS_ORIGEN: origen, URBANPULSE_USUARIOS_PUERTO: String(local.port),
    URBANPULSE_USUARIOS_TLS_CLAVE: clave, URBANPULSE_USUARIOS_TLS_CERT: cert };
  delete env.URBANPULSE_USUARIOS_REGISTRO;
  const cuentas = ["titular", "ajeno", "admin"].map(id => ({
    correo: id + "@example.test", contrasena: randomBytes(24).toString("base64url"),
  }));
  for (const [i, cuenta] of cuentas.entries()) {
    assert.equal(spawnSync(process.execPath, [app, "--aprovisionar", i === 2 ? "administrador" : "propietario", cuenta.correo],
      { env, input: cuenta.contrasena, windowsHide: true, stdio: ["pipe", "ignore", "ignore"] }).status, 0);
  }

  const enviar = (
    method: string, path: string, cookie?: string, body?: unknown, origin = origen,
    headers: Record<string, string> = {},
  ) => new Promise<{ status: number | undefined; headers: import("node:http").IncomingHttpHeaders; data: string }>((ok, fail) => {
    const req = request(origen + path, { method, ca, agent: false, headers: {
      ...(cookie ? { Cookie: cookie } : {}), Origin: origin, ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    } }, res => {
      let data = "";
      res.setEncoding("utf8").on("data", s => { data += s; });
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, data }));
      res.on("error", fail);
    });
    req.on("error", fail);
    req.setTimeout(8000, () => req.destroy(new Error("Plazo HTTPS")));
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });

  async function levantar(registro: boolean, escenario: () => Promise<void>) {
    const ambiente = { ...env, ...(registro ? { URBANPULSE_USUARIOS_REGISTRO: "1" } : {}) };
    const proceso = spawn(process.execPath, [app], { env: ambiente, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const salida = once(proceso, "exit");
    let listo = false;
    proceso.stdout.setEncoding("utf8").on("data", s => { if (s.includes(origen)) listo = true; });
    proceso.stderr.resume();
    try {
      for (let i = 0; i < 120 && !listo && proceso.exitCode === null; i++) await esperar(50);
      assert.ok(listo, "HTTPS activo");
      await escenario();
    } finally {
      if (proceso.exitCode === null) proceso.kill();
      await salida;
    }
  }

  const correr = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { env, encoding: "utf8", windowsHide: true });
  const ejecutar = (...args: string[]) => {
    const r = correr(...args);
    assert.equal(r.status, 0, args[0] + " por CLI");
    return JSON.parse(r.stdout);
  };
  const snapshot = () => {
    const db = new DatabaseSync(ruta, { readOnly: true });
    try {
      return { historia: db.prepare("SELECT * FROM disponibilidad_horarios ORDER BY rowid").all(),
        selector: db.prepare("SELECT * FROM disponibilidad_selector").all() };
    } finally { db.close(); }
  };
  async function contrato(registro: boolean) {
    const res = await enviar("GET", "/openapi.json");
    assert.equal(res.status, 200);
    const doc = JSON.parse(res.data);
    const verbos = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);
    const contar = (rutas: Record<string, object>) => Object.values(rutas)
      .reduce((n, item) => n + Object.keys(item).filter(k => verbos.has(k)).length, 0);
    // M08 R2: el runtime HTTPS integrado documenta además, exactamente, el contrato R2B; el inventario previo no cambia.
    const rutasM08 = new Set([...Object.keys(RUTAS_OPENAPI_PREFERENCIAS_MP).map(ruta => "/api/v1" + ruta),
      ...Object.keys(RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ)]);
    const documentadas = doc.paths as Record<string, object>;
    assert.deepEqual(Object.keys(documentadas).filter(ruta => rutasM08.has(ruta)).sort(), [...rutasM08].sort());
    assert.equal(contar(Object.fromEntries(Object.entries(documentadas).filter(([ruta]) => rutasM08.has(ruta)))),
      contar({ ...RUTAS_OPENAPI_PREFERENCIAS_MP, ...RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ } as Record<string, object>));
    // UX02: inventario exacto de las rutas nuevas, fuera del conteo histórico.
    const rutasUx02 = new Set<string>(RUTAS_OPENAPI_UX02);
    assert.deepEqual(Object.keys(documentadas).filter(ruta => rutasUx02.has(ruta)).sort(), [...rutasUx02].sort());
    assert.equal(contar(Object.fromEntries(Object.entries(documentadas).filter(([ruta]) => rutasUx02.has(ruta)))),
      OPERACIONES_OPENAPI_UX02);
    // ADM01: inventario exacto de las once operaciones nuevas, fuera del conteo histórico.
    const rutasAdm01 = new Set<string>(RUTAS_OPENAPI_ADM01);
    assert.deepEqual(Object.keys(documentadas).filter(ruta => rutasAdm01.has(ruta)).sort(), [...rutasAdm01].sort());
    assert.equal(contar(Object.fromEntries(Object.entries(documentadas).filter(([ruta]) => rutasAdm01.has(ruta)))),
      OPERACIONES_OPENAPI_ADM01);
    // ADM01-E: inventario exacto de las doce operaciones multimedia, fuera del conteo histórico.
    const rutasAdm01E = new Set<string>(RUTAS_OPENAPI_ADM01_E);
    assert.deepEqual(Object.keys(documentadas).filter(ruta => rutasAdm01E.has(ruta)).sort(), [...rutasAdm01E].sort());
    assert.equal(contar(Object.fromEntries(Object.entries(documentadas).filter(([ruta]) => rutasAdm01E.has(ruta)))),
      OPERACIONES_OPENAPI_ADM01_E);
    // UX03 amplía contratos reales. Comprobar los pares autorizados y reconstruir exclusivamente
    // sus formas M02/M04 antes de verificar las mismas huellas históricas de la composición.
    const decision = "/api/v1/admin/establecimientos/{establecimientoId}/correcciones-ubicacion/{solicitudId}";
    assert.deepEqual(Object.keys(doc.paths[decision]), ["patch"]);
    assert.equal(doc.paths[decision].patch.operationId, "resolverCorreccionUbicacion");
    delete documentadas[decision];
    assert.equal(contar(Object.fromEntries(Object.entries(documentadas)
      .filter(([ruta]) => !rutasM08.has(ruta) && !rutasUx02.has(ruta) && !rutasAdm01.has(ruta) && !rutasAdm01E.has(ruta)))),
    registro ? 40 : 39);
    for (const ruta of rutasAdm01E) delete documentadas[ruta];
    const ampliadasE = Object.entries(documentadas).flatMap(([ruta, item]) => Object.entries(item as Record<string, Record<string, unknown>>)
      .filter(([, op]) => op && typeof op === "object" && EXTENSION_ADM01_E in op).map(([metodo]) => `${metodo} ${ruta}`)).sort();
    assert.deepEqual(ampliadasE, OPERACIONES_AMPLIADAS_ADM01_E.map(([metodo, ruta]) => `${metodo} ${ruta}`).sort());
    for (const item of Object.values(documentadas) as Record<string, Record<string, unknown>>[]) {
      for (const op of Object.values(item)) if (op && typeof op === "object") delete op[EXTENSION_ADM01_E];
    }
    // ADM01: las operaciones existentes ampliadas llevan solo la extensión descrita; se retira para la forma histórica.
    const ampliadas = Object.entries(documentadas).flatMap(([ruta, item]) => Object.entries(item as Record<string, Record<string, unknown>>)
      .filter(([, op]) => op && typeof op === "object" && EXTENSION_ADM01 in op).map(([metodo]) => `${metodo} ${ruta}`)).sort();
    assert.deepEqual(ampliadas, OPERACIONES_AMPLIADAS_ADM01.map(([metodo, ruta]) => `${metodo} ${ruta}`).sort());
    for (const item of Object.values(documentadas) as Record<string, Record<string, unknown>>[]) {
      for (const op of Object.values(item)) if (op && typeof op === "object") delete op[EXTENSION_ADM01];
    }
    const m02 = openapiEstablecimientosHttps();
    const m04 = openapiDisponibilidadHttps();
    const previas: Record<string, Record<string, unknown>> = { ...m02.paths, ...m04.paths };
    const ampliacionesUx03: string[] = [];
    for (const [ruta, item] of Object.entries(documentadas)) {
      for (const [verbo, operacion] of Object.entries(item)) {
        if (operacion?.["x-urbanpulse-ux03-geo01"] !== true) continue;
        ampliacionesUx03.push(operacion.operationId);
        const original = previas[ruta][verbo] as Record<string, unknown>;
        assert.equal(operacion.operationId, original.operationId);
        assert.deepEqual(operacion.security, original.security);
        doc.paths[ruta][verbo] = original;
      }
    }
    assert.deepEqual(ampliacionesUx03.sort(), ["catalogoEstablecimientos", "fichaEstablecimiento", "altaEstablecimiento",
      "detalleEstablecimientoPropio", "editarEstablecimientoPropio", "detalleEstablecimientoRevision",
      "obtenerHorarioAtencionM04", "guardarHorarioAtencionM04"].sort());
    for (const nombre of ["M02Alta", "M02Edicion", "M02Resumen", "M02Ficha"] as const) {
      doc.components.schemas[nombre] = m02.schemas[nombre];
    }
    for (const nombre of ["M02CorreccionUbicacion", "M02DecisionUbicacion", "M02DetallePropio", "M02DetalleRevision",
      "M04Limite", "M04LimiteEditado", "M04EdicionLimite"]) {
      assert.ok(doc.components.schemas[nombre]);
      delete doc.components.schemas[nombre];
    }
    const { paths, components } = doc;
    const esIncrementoA = (ruta: string) => !rutasM08.has(ruta) && (
      ruta.endsWith("/politica-comercial-gras") ||
      ruta.endsWith("/configuracion-comercial-gras") ||
      ruta.endsWith("/condiciones-gras") ||
      ruta.startsWith("/api/v1/operaciones-gras"));
    const esIncrementoB = (ruta: string) =>
      ruta.startsWith("/api/v1/reservas-gras") ||
      ruta.endsWith("/reservas-gras");
    assert.equal(Object.keys(paths).filter(esIncrementoA).length, 6);
    // UX02 (DH-UX02-05): el único cambio aprobado sobre el contrato histórico es `correo` en Principal.
    // Se verifica exactamente ese delta y se reconstruye la forma histórica para conservar la huella previa.
    const principal = components.schemas.Principal;
    assert.deepEqual(principal.required, ["usuarioId", "correo", "roles"]);
    assert.deepEqual(Object.keys(principal.properties), ["usuarioId", "correo", "roles"]);
    const { correo: _correoUx02, ...propiedadesHistoricas } = principal.properties;
    const principalHistorico = { ...principal, required: ["usuarioId", "roles"], properties: propiedadesHistoricas };
    const anteriores = { ...doc,
      paths: Object.fromEntries(Object.entries(paths).filter(([ruta]) =>
        !ruta.includes("/configuracion-espacial") && !ruta.includes("/ocupaciones") && !esIncrementoA(ruta) && !esIncrementoB(ruta)
        && !rutasM08.has(ruta) && !rutasUx02.has(ruta) && !rutasAdm01.has(ruta))),
      components: {
        securitySchemes: components.securitySchemes,
        schemas: Object.fromEntries(Object.entries(components.schemas).filter(([nombre]) =>
          !nombre.startsWith("CF01") && !nombre.startsWith("IncrementoAGras") && !nombre.startsWith("IncrementoBGras")
          && !nombre.startsWith("UX02") && !nombre.startsWith("ADM01") && !Object.hasOwn(ESQUEMAS_OPENAPI_PREFERENCIAS_MP, nombre))
          .map(([nombre, forma]) => [nombre, nombre === "Principal" ? principalHistorico : forma])),
      },
    };
    assert.equal(createHash("sha256").update(JSON.stringify(anteriores)).digest("hex"), registro
      ? "4a1e4a65592ca4957d68f396e87555cc240d6bd6271b8c77e6af6888f95a7e4b"
      : "567e895a0edf84e87608f0851dea4f3687e5cfb5814cbdcf91490a7ecde9a43c");
    const baselines = process.env.URBANPULSE_M04_CONTRATO_BASE;
    const modo = registro ? "habilitado" : "deshabilitado";
    if (baselines) {
      const base = JSON.parse(readFileSync(join(baselines, "openapi-m03-https-registro-" + modo + ".json"), "utf8"));
      for (const [path, contrato] of Object.entries(base.paths)) {
        if (path === "/api/v1/establecimientos/{establecimientoId}") {
          const { description, ...get } = doc.paths[path].get;
          assert.match(description, /gras sintético propio y activo/);
          assert.deepEqual({ get }, contrato, path);
        } else {
          assert.deepEqual(doc.paths[path], contrato, path);
        }
      }
      for (const [name, schema] of Object.entries(base.components.schemas)) assert.deepEqual(doc.components.schemas[name], schema, name);
      assert.deepEqual(doc.components.securitySchemes, base.components.securitySchemes);
    }
    const capturas = process.env.URBANPULSE_M04_CAPTURAS;
    if (capturas) writeFileSync(join(capturas, "openapi-m04-https-registro-" + modo + ".json"), res.data);
    assert.match((await enviar("GET", "/docs")).data, /swagger-ui-bundle/);
    assert.match((await enviar("GET", "/docs/iniciar.js")).data, /url: "\/openapi.json"/);
    assert.equal((await enviar("GET", "/docs/swagger-ui-bundle.js")).status, 200);
    const navegador = process.env.URBANPULSE_M04_NAVEGADOR;
    if (navegador && !registro) {
      const spki = createHash("sha256").update(new X509Certificate(ca).publicKey.export({ type: "spki", format: "der" })).digest("base64");
      const { stdout } = await promisify(execFile)(navegador, [
        "--headless", "--no-first-run", "--disable-background-networking", "--disable-extensions",
        "--virtual-time-budget=4000", "--dump-dom", "--user-data-dir=" + join(dir, "chrome"),
        "--ignore-certificate-errors-spki-list=" + spki, origen + "/docs",
      ], { timeout: 20_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
      assert.match(stdout, /obtenerHorarioAtencionM04/);
      assert.match(stdout, /guardarHorarioAtencionM04/);
      assert.match(stdout, /obtenerBloquesConfiguradosM04/);
    }
    assert.equal((await enviar("GET", "/api/v1/usuarios/registro")).status, registro ? 405 : 404);
  }

  await levantar(false, async () => {
    await contrato(false);
    const cookies = [];
    for (const cuenta of cuentas) {
      const login = await enviar("POST", "/api/v1/usuarios/sesion", undefined, cuenta);
      assert.equal(login.status, 200);
      assert.match(login.headers["set-cookie"]?.[0] ?? "", /Secure/i);
      assert.match(login.headers["set-cookie"]?.[0] ?? "", /HttpOnly/i);
      cookies.push(login.headers["set-cookie"]![0].split(";")[0]);
    }
    const [prop, otro, admin] = cookies;
    const raiz = "/api/v1/propietario/establecimientos";
    const alta = async (categoria = "cancha") => {
      const res = await enviar("POST", raiz, prop, { nombrePublico: "Establecimiento aislado de prueba", categoria,
        ubicacion: { distrito: "ayacucho", direccionCivil: "Emplazamiento de prueba" } });
      assert.equal(res.status, 201);
      return JSON.parse(res.data).establecimientoId as string;
    };
    const id = await alta();
    const otroId = await alta();
    const karaoke = await alta("karaoke");
    const p = raiz + "/" + id;
    const rutaH = p + "/horarios-atencion";
    const fecha = hoyLima(Date.now());
    const futura = desplazar(fecha, 1)!;
    const posterior = desplazar(fecha, 2)!;
    const edicion = (desde: string, rev: string | null, horaApertura = "07:00") => ({
      vigenteDesde: desde, revisionEsperada: rev,
      dias: Array.from({ length: 7 }, (_, i) => ({ diaSemana: i + 1,
        intervalos: [{ horaApertura, horaCierre: "23:00", diaSiguiente: false }] })),
    });
    const inicial = edicion(fecha, null);
    const conf = ruta + ".operadores-m04.json";
    assert.equal(correr("consultar").status, 1);
    writeFileSync(conf, JSON.stringify({ entorno: "solo-pruebas-https", revisionOperativa: "ensayo-m04-1",
      operadores: [{ principal: "uid:999999999", referencia: "no autorizada" }] }));
    assert.equal(correr("consultar").status, 1);
    writeFileSync(conf, JSON.stringify({ entorno: "solo-pruebas-https", revisionOperativa: "ensayo-m04-2",
      operadores: [{ principal: principalOperativo(), referencia: "registro-local-de-pruebas" }] }));
    const leer = await enviar("GET", rutaH, prop);
    assert.equal(leer.status, 200);
    assert.equal(leer.headers["cache-control"], "no-store");
    assert.equal(JSON.parse(leer.data).estadoHorario, "ausente");
    assert.equal((await enviar("GET", rutaH, otro)).status, 404);
    assert.equal((await enviar("GET", rutaH, admin)).status, 403);
    const sinSesion = await enviar("GET", rutaH, undefined, undefined, origen, { Authorization: "Bearer demo" });
    assert.equal(sinSesion.status, 401);
    assert.equal(sinSesion.headers["www-authenticate"], 'Session realm="UrbanPulse"');
    assert.equal((await enviar("GET", raiz + "/" + karaoke + "/horarios-atencion", prop)).status, 409);
    assert.equal((await enviar("PUT", rutaH, prop, inicial, "https://otro.example")).status, 403);
    assert.equal((await enviar("PUT", rutaH, prop, inicial, origen, { "Content-Type": "text/plain" })).status, 415);
    assert.equal((await enviar("PUT", rutaH, prop, "x".repeat(65537))).status, 413);
    assert.equal((await enviar("PUT", rutaH, prop, inicial, origen, { "X-Propietario-Id": "falso" })).status, 400);
    assert.equal(JSON.parse((await enviar("PUT", rutaH, prop, inicial)).data).error, "compromisos_no_acreditados");
    assert.deepEqual(snapshot(), { historia: [], selector: [] });

    const instancia = ejecutar("consultar").instancia;
    const archivo = join(dir, "alcance-pruebas.json");
    writeFileSync(archivo, JSON.stringify({ instancia, entorno: "solo-pruebas-https", establecimientoId: id,
      incluirNuevosRecursos: true, venceEn: Date.now() + 600_000, alcanceTemporal: "todo-el-ambito-afectado",
      alcanceEspacial: "fixture-cancha-aislada", aislamiento: "declaracion-solo-base-temporal",
      evidenciaImportaciones: "sin-importacion-en-el-fixture", inventarioFuentes: "inventario-fixture-aislado", fuentesExternas: [] }));
    const acreditacion = ejecutar("emitir", archivo).id;
    assert.equal(ejecutar("consultar", acreditacion).estado, "vigente");
    const altaRecurso = await enviar("POST", p + "/recursos", prop, { nombre: "Cancha nueva de prueba" });
    assert.equal(altaRecurso.status, 201);
    const recurso = JSON.parse(altaRecurso.data).recurso;
    assert.equal(recurso.activo, false);
    const bloques = p + "/recursos/" + recurso.recursoId + "/bloques";
    assert.equal((await enviar("GET", raiz + "/" + otroId + "/recursos/" + recurso.recursoId + "/bloques?fecha=" + fecha, prop)).status, 404);
    assert.equal((await enviar("POST", bloques, prop)).headers.allow, "GET");
    assert.equal((await enviar("POST", rutaH, prop)).headers.allow, "GET, PUT");
    assert.equal((await enviar("GET", bloques + "?fecha=2026-02-29", prop)).status, 400);
    const altas = await Promise.all([enviar("PUT", rutaH, prop, inicial), enviar("PUT", rutaH, prop, inicial)]);
    assert.deepEqual(altas.map(x => x.status).sort(), [201, 409]);
    const primera = altas.find(x => x.status === 201)!;
    assert.equal(primera.headers.location, rutaH);
    const revision1 = JSON.parse(primera.data).revisionHorario;
    assert.equal(JSON.parse((await enviar("GET", bloques + "?fecha=" + fecha, prop)).data).bloques.length, 16);
    const rutaRecurso = p + "/recursos/" + recurso.recursoId;
    assert.equal((await enviar("POST", rutaRecurso + "/activar", prop)).status, 200);
    const desactivar = await enviar("POST", rutaRecurso + "/desactivar", prop);
    assert.equal(desactivar.status, 409);
    assert.equal(JSON.parse(desactivar.data).error, "compromisos_no_acreditados");
    const antes = JSON.parse((await enviar("GET", bloques + "?fecha=" + futura, prop)).data);
    const segunda = edicion(futura, revision1, "06:00");
    const correcciones = await Promise.all([enviar("PUT", rutaH, prop, segunda), enviar("PUT", rutaH, prop, segunda)]);
    assert.deepEqual(correcciones.map(x => x.status).sort(), [200, 409]);
    assert.equal(JSON.parse(correcciones.find(x => x.status === 409)!.data).error, "revision_desactualizada");
    const revision2 = JSON.parse(correcciones.find(x => x.status === 200)!.data).revisionHorario;
    const despues = JSON.parse((await enviar("GET", bloques + "?fecha=" + futura, prop)).data);
    assert.equal(despues.bloques.length, 17);
    assert.deepEqual(despues.bloques.slice(1), antes.bloques);
    assert.equal(JSON.parse((await enviar("GET", rutaH, prop)).data).revisionVigente, revision1);
    assert.equal(JSON.parse((await enviar("PUT", rutaH, prop, edicion(fecha, revision2, "06:00"))).data).error, "vigencia_invalida");
    const estadoPublicacion = "/api/v1/admin/establecimientos/" + id + "/estado-publicacion";
    assert.equal((await enviar("PATCH", estadoPublicacion, admin, {
      estadoEsperado: "borrador", estadoPublicacion: "publicado",
    })).status, 200);
    const agenda = "/api/v1/canchas/" + recurso.recursoId + "/agenda?fecha=" + futura;
    const acreditada = await enviar("GET", agenda);
    assert.equal(acreditada.status, 200);
    assert.equal(ejecutar("consultar", acreditacion).estado, "vigente");
    const bloquesPublicos = JSON.parse(acreditada.data).bloques;
    assert.equal(bloquesPublicos.length, 17);
    assert.ok(bloquesPublicos.every((b: { estadoDisponibilidad: string }) => b.estadoDisponibilidad === "indeterminado"));
    const reemplazo = edicion(futura, revision2, "05:00");
    const reemplazada = await enviar("PUT", rutaH, prop, reemplazo);
    assert.equal(reemplazada.status, 200);
    const revision3 = JSON.parse(reemplazada.data).revisionHorario;
    const espacio = p + "/configuracion-espacial";
    const ocupaciones = p + "/ocupaciones";
    const altaCf = (metodo: string, rutaCf: string, cuerpo: unknown, claveId: string, origenCf = origen) =>
      enviar(metodo, rutaCf, prop, cuerpo, origenCf, { "Idempotency-Key": claveId });
    const propuesta = { vigenciaDesde: futura + "T00:00:00", revisionEsperada: null, altasUnidades: ["a"],
      asignaciones: [{ recursoId: recurso.recursoId, unidades: ["a"] }] };
    assert.equal((await enviar("GET", espacio, otro)).status, 404);
    assert.equal((await enviar("GET", espacio, admin)).status, 403);
    assert.equal((await enviar("GET", espacio, undefined, undefined, origen, { Authorization: "Bearer demo" })).status, 401);
    assert.equal((await altaCf("PUT", espacio, propuesta, "plano-inicial", "https://otro.example")).status, 403);
    assert.equal(JSON.parse((await altaCf("PUT", espacio, propuesta, "plano-inicial")).data).error, "compromisos_no_acreditados");
    const archivoCf = join(dir, "alcance-cf01.json");
    writeFileSync(archivoCf, JSON.stringify(propuesta));
    const calcular = correr("huella-propuesta-cf01", archivoCf);
    assert.equal(calcular.status, 0);
    writeFileSync(archivoCf, JSON.stringify({
      instancia, establecimientoId: id, entorno: "solo-pruebas-https", revisionEspacial: 1,
      desde: propuesta.vigenciaDesde, hasta: posterior + "T00:00:00", zona: "America/Lima", venceEn: Date.now() + 600_000,
      aislamientoFisico: "fixture-cancha-aislada", conciliacionHistorica: "sin-compromisos-en-fixture",
      huellaPropuesta: calcular.stdout.trim(),
      fuentes: ["presencial", "telefono", "whatsapp", "otro"].map(canal => ({ canal, estado: "conciliada", evidencia: "fixture-" + canal })),
    }));
    const acreditacionCf = ejecutar("emitir-cf01", archivoCf).id;
    const planos = await Promise.all([
      altaCf("PUT", espacio, propuesta, "plano-inicial"), altaCf("PUT", espacio, propuesta, "plano-concurrente"),
    ]);
    assert.deepEqual(planos.map(p => p.status).sort(), [201, 409]);
    const [plano, repeticion] = planos[0].status === 201 ? [planos[0], "plano-inicial"] : [planos[1], "plano-concurrente"];
    assert.equal(plano.status, 201);
    assert.equal(JSON.parse(planos.find(p => p.status === 409)!.data).error, "revision_desactualizada");
    assert.equal((await altaCf("PUT", espacio, propuesta, repeticion)).data, plano.data);
    assert.equal(JSON.parse((await enviar("GET", espacio + "?fechaHora=" + futura + "T08:00:00", prop)).data).cobertura, "acreditada");
    const periodo = { inicio: futura + "T09:20:00", fin: futura + "T09:40:00", zona: "America/Lima" };
    const limpia = { tipo: "restriccion", categoria: "limpieza", periodo, recursoId: recurso.recursoId, revisionEspacialEsperada: 1 };
    assert.equal((await altaCf("POST", ocupaciones, { ...limpia, clienteId: "no-permitido" }, "privacidad")).status, 400);
    const creadaCf = await altaCf("POST", ocupaciones, limpia, "limpieza-uno");
    assert.equal(creadaCf.status, 201);
    assert.equal((await altaCf("POST", ocupaciones, limpia, "limpieza-uno")).data, creadaCf.data);
    const { categoria: _categoria, ...datosExterno } = limpia;
    const externo = { ...datosExterno, tipo: "compromiso_externo", canal: "telefono",
      periodo: { ...periodo, inicio: periodo.fin, fin: futura + "T10:00:00" } };
    const creadaExterna = await altaCf("POST", ocupaciones, externo, "externa-uno");
    assert.equal(creadaExterna.status, 201);
    assert.equal(JSON.parse(creadaExterna.data).tipo, "compromiso_externo");
    assert.equal((await altaCf("POST", ocupaciones, externo, "externa-uno")).data, creadaExterna.data);
    assert.equal((await altaCf("POST", ocupaciones, limpia, "colision")).status, 409);
    const publicaConOcupacion = await enviar("GET", agenda);
    assert.equal(publicaConOcupacion.status, 200);
    assert.equal(JSON.parse(publicaConOcupacion.data).bloques.length, 18);
    assert.ok(JSON.parse(publicaConOcupacion.data).bloques.every((b: { estadoDisponibilidad: string }) => b.estadoDisponibilidad === "indeterminado"));
    // D-06 (ADM01): un compromiso futuro ya no bloquea todo cambio de horario; se rechaza el que cierra una hora
    // comprometida (aquí, abrir a las 10:00 cierra la hora del compromiso externo de las 09:40), sin escribir nada
    // y sin datos del cliente.
    const antesIncompatible = snapshot();
    const incompatible = await enviar("PUT", rutaH, prop, edicion(futura, revision3, "10:00"));
    assert.equal(incompatible.status, 409);
    const cuerpoIncompatible = JSON.parse(incompatible.data);
    assert.equal(cuerpoIncompatible.error, "horario_incompatible");
    assert.equal(cuerpoIncompatible.totalConflictos, 1);
    assert.equal(cuerpoIncompatible.conflictos[0].fecha, futura);
    assert.equal(cuerpoIncompatible.conflictos[0].recursoId, recurso.recursoId);
    assert.equal(cuerpoIncompatible.vigenciaSugerida, posterior);
    assert.ok(!incompatible.data.includes("telefono") && !incompatible.data.includes("@"));
    assert.deepEqual(snapshot(), antesIncompatible);
    assert.equal((await enviar("PATCH", estadoPublicacion, admin, {
      estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Proteger ocupación del fixture",
    })).status, 409);
    const ocupacion = ocupaciones + "/" + JSON.parse(creadaCf.data).ocupacionId;
    const { tipo: _tipo, ...datosRevision } = limpia;
    assert.equal((await altaCf("PATCH", ocupacion, { ...datosRevision, revisionEsperada: 1, motivo: "Corrección del fixture" }, "correccion")).status, 200);
    assert.equal((await altaCf("POST", ocupacion + "/revocacion", { revisionEsperada: 2, motivo: "Termina el ensayo" }, "revo")).status, 200);
    const desdeExterna = new URLSearchParams({ desde: externo.periodo.inicio, hasta: externo.periodo.fin, zona: periodo.zona });
    const ventanaExterna = await enviar("GET", ocupaciones + "?" + desdeExterna, prop);
    assert.equal(ventanaExterna.status, 200);
    assert.equal(JSON.parse(ventanaExterna.data).ocupaciones[0].tipo, "compromiso_externo");
    const idExterna = JSON.parse(creadaExterna.data).ocupacionId;
    assert.equal((await altaCf("POST", ocupaciones + "/" + idExterna + "/revocacion",
      { revisionEsperada: 1, motivo: "Finaliza compromiso externo de prueba" }, "revoca-externa")).status, 200);
    ejecutar("revocar-cf01", acreditacionCf, "operador revoca cobertura");
    const query = new URLSearchParams({ desde: periodo.inicio, hasta: periodo.fin, zona: periodo.zona });
    const lista = JSON.parse((await enviar("GET", ocupaciones + "?" + query, prop)).data);
    assert.equal(lista.cobertura, "indeterminada");
    assert.equal(lista.ocupaciones.length, 3);
    assert.equal(lista.ocupaciones.at(-1).estado, "revocada");
    assert.deepEqual(lista.ocupaciones.map((fila: { esRevisionActual: boolean }) => fila.esRevisionActual), [false, false, true]);
    ejecutar("revocar", acreditacion, "fin del ensayo de aislamiento");
    const antes409 = snapshot();
    const revocada = await enviar("PUT", rutaH, prop, edicion(posterior, revision3, "07:00"));
    assert.equal(revocada.status, 409);
    assert.equal(JSON.parse(revocada.data).error, "compromisos_no_acreditados");
    const noop = await enviar("PUT", rutaH, prop, { ...reemplazo, revisionEsperada: revision3 });
    assert.equal(noop.status, 200);
    assert.equal(JSON.parse(noop.data).cambioAplicado, false);
    assert.deepEqual(snapshot(), antes409);
    assert.equal(ejecutar("consultar", acreditacion).estado, "revocada");
    const despuesRevocar = await enviar("GET", agenda);
    assert.equal(despuesRevocar.status, 200);
    const bloquesRevocados = JSON.parse(despuesRevocar.data).bloques;
    assert.equal(bloquesRevocados.length, 18);
    assert.deepEqual(bloquesRevocados.slice(1), bloquesPublicos);
    assert.equal(bloquesRevocados[0].estadoDisponibilidad, "indeterminado");
    assert.equal((await enviar("PATCH", estadoPublicacion, admin, {
      estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Retirada del fixture",
    })).status, 200);
    assert.equal((await enviar("GET", rutaH, prop)).status, 200);
    assert.equal((await enviar("GET", espacio, prop)).status, 200);
    assert.equal((await enviar("GET", ocupaciones + "?" + query, prop)).status, 200);
    assert.equal(JSON.parse((await altaCf("PUT", espacio, propuesta, "en-retirado")).data).error, "establecimiento_retirado");
    assert.equal((await enviar("GET", bloques + "?fecha=" + futura, prop)).status, 200);
    assert.equal(JSON.parse((await enviar("PUT", rutaH, prop, edicion(posterior, revision3))).data).error, "establecimiento_retirado");
    assert.deepEqual(snapshot(), antes409);
    assert.equal((await enviar("DELETE", "/api/v1/usuarios/sesion", prop)).status, 204);
    assert.equal((await enviar("GET", rutaH, prop)).status, 401);
  });
  await levantar(true, () => contrato(true));
});
