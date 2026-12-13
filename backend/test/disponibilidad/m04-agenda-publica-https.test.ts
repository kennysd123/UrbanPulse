import assert from "node:assert/strict";
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { abrirBaseHttps } from "../../src/piloto/infraestructura/base-https.js";
import { RUTAS_OPENAPI_PREFERENCIAS_MP, RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ } from "../../src/pagos/presentacion/openapi-preferencias.js";
import { OPERACIONES_OPENAPI_UX02, RUTAS_OPENAPI_UX02 } from "../../src/disponibilidad/presentacion/openapi-ux02.js";
import { OPERACIONES_OPENAPI_ADM01, RUTAS_OPENAPI_ADM01 } from "../../src/usuarios/presentacion/openapi-adm01.js";
import { OPERACIONES_OPENAPI_ADM01_E, RUTAS_OPENAPI_ADM01_E } from "../../src/multimedia/presentacion/openapi-multimedia.js";
import { MIGRACION_USUARIOS } from "../../src/usuarios/infraestructura/migracion-usuarios.js";
import { MIGRACION_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/migracion-establecimientos.js";
import { MIGRACION_RECURSOS } from "../../src/recursos/infraestructura/migracion-recursos.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { ConsultarAgendaGrasHttps, ErrorAgendaGras } from "../../src/disponibilidad/aplicacion/consultar-agenda-gras-https.js";
import { interpretarSemana, type Dia } from "../../src/disponibilidad/dominio/horarios-https.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";

const fecha = "2028-02-29";
const ahora = Date.parse("2026-12-03T22:00:00Z");
const raizFicha = "/api/v1/establecimientos/";
const raizAgenda = "/api/v1/canchas/";
const rutaAgenda = (id: string, d = fecha) => raizAgenda + id + "/agenda?fecha=" + d;
const calendario = (inicio: string, fin = "23:00") => Array.from({ length: 7 }, (_, i) => ({
  diaSemana: i + 1, intervalos: [{ horaApertura: inicio, horaCierre: fin, diaSiguiente: false }],
}));
const semana = (dias: unknown): readonly Dia[] => {
  const resultado = interpretarSemana(dias);
  assert.ok(resultado);
  return resultado;
};

function fixture(t: TestContext, historico = false) {
  const padre = realpathSync(tmpdir());
  const dir = mkdtempSync(join(padre, "urbanpulse-agenda-gras-"));
  const ruta = join(dir, "piloto.sqlite");
  const primera = historico
    ? abrirBaseHttps(ruta, [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS, MIGRACION_RECURSOS])
    : abrirBaseHttps(ruta);
  const insertarFicha = (id: string, estado = "publicado", categoria = "cancha") => primera.prepare(
    "INSERT INTO establecimientos(id,nombre,categoria,distrito,direccion,estado,autoriza) VALUES (?,? ,?,'ayacucho','Ubicación',?,0)",
  ).run(id, id, categoria, estado);
  primera.prepare("INSERT INTO usuarios_cuenta(id,correo,creada_en) VALUES ('actor-privado','privado@example.test',0)").run();
  insertarFicha("cancha");
  if (historico) {
    primera.prepare("INSERT INTO recursos(id,establecimiento_id,nombre,modalidad,activo) VALUES ('legado','cancha','Legado','gras_sintetico',1)").run();
    primera.close();
  }
  const db = historico ? abrirBaseHttps(ruta) : primera;
  t.after(() => {
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  });
  const horarios = new RepositorioHorariosM04(db);
  const ficha = (id: string, estado = "publicado", categoria = "cancha") => db.prepare(
    "INSERT INTO establecimientos(id,nombre,categoria,distrito,direccion,estado,autoriza) VALUES (?,?,?,'ayacucho','Ubicación',?,0)",
  ).run(id, id, categoria, estado);
  const recurso = (id: string, establecimiento: string, modalidad = "gras_sintetico", activo = 1) => db.prepare(
    "INSERT INTO recursos(id,establecimiento_id,nombre,modalidad,activo,capacidad_referencial,tarifa_concepto,"
    + "tarifa_monto_centimos,tarifa_moneda,tarifa_criterio) VALUES (?,?,?,?,?,12,'privada',9900,'PEN','por_hora')",
  ).run(id, establecimiento, id, modalidad, activo);
  const guardar = (establecimiento: string, id: string, desde: string, dias: unknown, antecedente: string | null = null,
    repo = horarios) => repo.escribir(() => repo.guardar(establecimiento, { id, desde, dias: semana(dias) }, antecedente, "actor-privado", ahora));
  return { dir, ruta, db, horarios, ficha, recurso, guardar };
}

test("Snapshot SQLite v4 bajo cambios concurrentes de visibilidad, actividad y selector", async t => {
  for (const cambio of ["retirada", "actividad", "revision"] as const) {
    await t.test(cambio, caso => {
      const { db, ruta, horarios, guardar, recurso } = fixture(caso);
      db.exec("PRAGMA journal_mode=WAL");
      recurso("gras", "cancha");
      guardar("cancha", "r1", "2028-02-01", calendario("07:00"));
      const otras = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
      const inventario = new RepositorioRecursosHttps(db);
      const fichas = new RepositorioEstablecimientosHttps(db);
      let cambiar = true;
      const consulta = new ConsultarAgendaGrasHttps(id => fichas.publicacion(id), id => {
        const visible = inventario.grasActivoPorId(id);
        if (cambiar) {
          cambiar = false;
          if (cambio === "retirada") otras.exec("UPDATE establecimientos SET estado='retirado' WHERE id='cancha'");
          if (cambio === "actividad") otras.exec("UPDATE recursos SET activo=0 WHERE id='gras'");
          if (cambio === "revision") guardar("cancha", "r2", fecha, calendario("06:00"), "r1", new RepositorioHorariosM04(otras));
        }
        return visible;
      }, horarios, () => ahora);
      try {
        const anterior = consulta.consultar("gras", fecha);
        assert.equal(anterior.bloques.length, 16);
        assert.equal(anterior.consultadaEn, new Date(ahora).toISOString());
        if (cambio === "revision") {
          const posterior = consulta.consultar("gras", fecha);
          assert.equal(posterior.bloques.length, 17);
          assert.deepEqual(posterior.bloques.slice(1), anterior.bloques);
        } else {
          assert.throws(() => consulta.consultar("gras", fecha), { name: "Error", estado: 404 } as Partial<ErrorAgendaGras>);
        }
      } finally { otras.close(); db.close(); }
    });
  }
});

test("Ficha M02 conserva fallo de inventario y la instantánea de publicación y recursos", t => {
  const { db, ruta, horarios, recurso } = fixture(t);
  db.exec("PRAGMA journal_mode=WAL");
  recurso("gras", "cancha");
  const inventario = new RepositorioRecursosHttps(db);
  const fichas = new RepositorioEstablecimientosHttps(db);
  const otras = new DatabaseSync(ruta);
  try {
    const leer = <T>(consulta: () => T) => horarios.leer(consulta);
    let cambia = true;
    const gestion = new GestionEstablecimientos({ resolverPrincipal: () => ({ estado: "credencial-invalida" }), esPropietarioElegible: () => false },
      fichas, randomUUID, Date.now, {
        leer,
        listarGrasActivos: id => {
          if (cambia) {
            cambia = false;
            otras.exec("BEGIN; UPDATE recursos SET activo=0 WHERE id='gras'; UPDATE establecimientos SET estado='retirado' WHERE id='cancha'; COMMIT");
          }
          return inventario.listarGrasActivos(id);
        },
      });
    assert.deepEqual(gestion.detallePublicado("cancha").establecimiento.recursos,
      [{ recursoId: "gras", nombre: "gras", modalidad: "gras_sintetico" }]);
    assert.throws(() => gestion.detallePublicado("cancha"), { estado: 404 });
    otras.exec("UPDATE establecimientos SET estado='publicado' WHERE id='cancha'");
    const fallo = new GestionEstablecimientos({ resolverPrincipal: () => ({ estado: "credencial-invalida" }), esPropietarioElegible: () => false },
      fichas, randomUUID, Date.now, { leer, listarGrasActivos: () => { throw new Error("Lectura fallida"); } });
    assert.throws(() => fallo.detallePublicado("cancha"), /Lectura fallida/);
    assert.deepEqual(gestion.detallePublicado("cancha").establecimiento.recursos, []);
  } finally { otras.close(); db.close(); }
});

function prepararTls(dir: string) {
  const config = join(dir, "openssl.cnf"), extensiones = join(dir, "leaf.cnf");
  const ca = join(dir, "ca.pem"), caKey = join(dir, "ca.key");
  const clave = join(dir, "leaf.key"), cert = join(dir, "leaf.pem"), csr = join(dir, "leaf.csr");
  writeFileSync(config, "[req]\ndistinguished_name = dn\n[dn]\n");
  writeFileSync(extensiones, "[leaf]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:127.0.0.1\n");
  const openssl = (...args: string[]) => assert.equal(spawnSync("openssl", args,
    { stdio: "ignore", windowsHide: true, timeout: 15000 }).status, 0);
  openssl("req", "-config", config, "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=UrbanPulse R2 " + randomUUID(), "-addext", "basicConstraints=critical,CA:TRUE,pathlen:0",
    "-addext", "keyUsage=critical,keyCertSign,cRLSign", "-keyout", caKey, "-out", ca);
  openssl("req", "-config", config, "-new", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=127.0.0.1", "-keyout", clave, "-out", csr);
  openssl("x509", "-req", "-in", csr, "-CA", ca, "-CAkey", caKey, "-CAcreateserial", "-days", "1",
    "-extfile", extensiones, "-extensions", "leaf", "-out", cert);
  return { ca, clave, cert };
}

async function comprobarSwagger(origen: string, ca: string, dir: string, navegador: string) {
  const fingerprint = new X509Certificate(readFileSync(ca)).fingerprint.replaceAll(":", "");
  const certutil = (...args: string[]) => assert.equal(spawnSync("certutil", ["-user", ...args],
    { windowsHide: true, stdio: "ignore", timeout: 15000 }).status, 0);
  certutil("-addstore", "Root", ca);
  try {
    const { stdout } = await promisify(execFile)(navegador, ["--headless", "--no-first-run", "--disable-background-networking",
      "--disable-extensions", "--virtual-time-budget=4000", "--dump-dom", "--user-data-dir=" + join(dir, "chrome"),
      origen + "/docs"], { timeout: 25000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
    assert.match(stdout, /id="operations-[^"]*consultarAgendaPublicaGras"/);
  } finally { certutil("-delstore", "Root", fingerprint); }
}

test("HTTPS real: proyección, validación, privacidad, degradación, calendario y OpenAPI 22/23", async t => {
  const { dir, ruta, db, ficha, recurso, guardar } = fixture(t, true);
  for (const id of ["sin-horario", "noche", "cerrada", "rango", "limite", "vacia", "otra", "corrupta", "arrastre-cierre", "fallo-inventario"]) ficha(id);
  ficha("oculta", "borrador");
  ficha("retirada", "retirado");
  ficha("karaoke", "publicado", "karaoke");
  recurso("z-gras", "cancha");
  recurso("a-gras", "cancha");
  recurso("inactivo", "cancha", "gras_sintetico", 0);
  recurso("otra-modalidad", "cancha", "karaoke_box");
  recurso("otra-ficha", "otra");
  recurso("r-oculta", "oculta");
  recurso("r-retirada", "retirada");
  recurso("r-karaoke", "karaoke", "gras_sintetico");
  for (const id of ["sin-horario", "noche", "cerrada", "rango", "limite", "corrupta"]) recurso("r-" + id, id);
  recurso("r-arrastre", "arrastre-cierre");
  recurso("id fuera de contrato", "fallo-inventario");
  const horarioNoche = calendario("07:00").map(d => ({ ...d, intervalos: d.diaSemana === 1
    ? [{ horaApertura: "22:00", horaCierre: "02:00", diaSiguiente: true }] : [] }));
  const horarioDisjunto = calendario("07:00").map(d => ({ ...d, intervalos: d.diaSemana === 2
    ? [{ horaApertura: "08:00", horaCierre: "09:00", diaSiguiente: false },
      { horaApertura: "10:00", horaCierre: "11:00", diaSiguiente: false }] : [] }));
  const cierre = calendario("07:00").map(d => ({ ...d, intervalos: [] }));
  guardar("cancha", "r1-privada", "2028-02-01", calendario("07:00"));
  guardar("noche", "n1", "2028-02-01", horarioNoche);
  guardar("noche", "n2", fecha, horarioDisjunto, "n1");
  guardar("arrastre-cierre", "a1", "2028-02-01", horarioNoche);
  guardar("cerrada", "c1", "0001-01-01", cierre);
  guardar("rango", "f1", "2028-02-01", calendario("07:00").map(d => ({ ...d, intervalos: [
    { horaApertura: "23:00", horaCierre: "00:00", diaSiguiente: true },
  ] })));
  guardar("limite", "l1", "2028-02-01", calendario("07:00").map(d => ({ ...d, intervalos: [
    { horaApertura: "00:00", horaCierre: "12:00", diaSiguiente: false },
    { horaApertura: "12:00", horaCierre: "00:00", diaSiguiente: true },
  ] })));
  guardar("corrupta", "x1", "2028-02-01", calendario("07:00"));
  db.prepare("DELETE FROM disponibilidad_selector WHERE establecimiento_id='corrupta'").run();
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 5);

  const tls = prepararTls(dir);
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const addr = socket.address();
  assert.ok(addr && typeof addr !== "string");
  await new Promise<void>(ok => socket.close(() => ok()));
  const origen = "https://127.0.0.1:" + addr.port;
  const app = fileURLToPath(new URL("../../src/main.js", import.meta.url));
  const ca = readFileSync(tls.ca);
  const env: NodeJS.ProcessEnv = { ...process.env, URBANPULSE_USUARIOS_SQLITE: ruta, URBANPULSE_USUARIOS_DOCS: "1",
    URBANPULSE_USUARIOS_ORIGEN: origen, URBANPULSE_USUARIOS_PUERTO: String(addr.port),
    URBANPULSE_USUARIOS_TLS_CLAVE: tls.clave, URBANPULSE_USUARIOS_TLS_CERT: tls.cert };
  delete env.URBANPULSE_USUARIOS_REGISTRO;
  const enviar = (path: string, method = "GET", headers: Record<string, string> = {}, cuerpo?: string) =>
    new Promise<{ status?: number; headers: import("node:http").IncomingHttpHeaders; data: string }>((ok, fail) => {
      const req = request(origen, { path, method, headers, ca, agent: false }, res => {
        let data = "";
        res.setEncoding("utf8").on("data", parte => { data += parte; });
        res.on("error", fail).on("end", () => ok({ status: res.statusCode, headers: res.headers, data }));
      });
      req.on("error", fail);
      req.setTimeout(8000, () => req.destroy(new Error("Plazo HTTPS")));
      req.end(cuerpo);
    });
  const levantar = async (registro: boolean, verificar: () => Promise<void>) => {
    const p = spawn(process.execPath, [app], { env: { ...env, ...(registro ? { URBANPULSE_USUARIOS_REGISTRO: "1" } : {}) },
      windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const fin = once(p, "exit");
    let listo = false;
    p.stdout.setEncoding("utf8").on("data", texto => { if (texto.includes(origen)) listo = true; });
    p.stderr.resume();
    try {
      for (let i = 0; i < 120 && !listo && p.exitCode === null; i++) await esperar(50);
      assert.ok(listo, "HTTPS disponible");
      await verificar();
    } finally {
      if (p.exitCode === null) p.kill();
      await fin;
    }
  };
  const leer = async (path: string, status = 200) => {
    const r = await enviar(path);
    assert.equal(r.status, status, path);
    assert.equal(r.headers["cache-control"], "no-store");
    assert.equal(r.headers.etag, undefined);
    return JSON.parse(r.data);
  };
  const confirmarContrato = async (registro: boolean) => {
    const modo = registro ? "habilitado" : "deshabilitado";
    const doc = await enviar("/openapi.json");
    assert.equal(doc.status, 200);
    const api = JSON.parse(doc.data);
    const agenda = api.paths["/api/v1/canchas/{recursoId}/agenda"].get;
    assert.deepEqual(agenda.security, []);
    assert.equal(api.components.schemas.AgendaGrasRespuesta.oneOf.length, 3);
    const estados = api.components.schemas.AgendaGrasBloque.properties.estadoDisponibilidad;
    assert.deepEqual(estados.enum, ["libre", "reservado", "bloqueado", "impedido", "indeterminado"]);
    assert.equal(agenda.responses[200].content["application/json"].examples.jornadaCompleta.value.bloques.length, 16);
    assert.deepEqual(agenda.responses[200].content["application/json"].examples.cruceMedianoche.value.bloques[1].fin,
      { fecha: "2026-12-08", hora: "00:00" });
    // M08 R2: el runtime HTTPS integrado documenta además, exactamente, el contrato R2B; el inventario previo no cambia.
    const rutasM08 = new Set([...Object.keys(RUTAS_OPENAPI_PREFERENCIAS_MP).map(ruta => "/api/v1" + ruta),
      ...Object.keys(RUTAS_OPENAPI_PREFERENCIAS_MP_RAIZ)]);
    assert.deepEqual(Object.keys(api.paths).filter(ruta => rutasM08.has(ruta)).sort(), [...rutasM08].sort());
    // UX02: rutas nuevas documentadas exactamente y excluidas del conteo histórico.
    const rutasUx02 = new Set<string>(RUTAS_OPENAPI_UX02);
    assert.deepEqual(Object.keys(api.paths).filter(ruta => rutasUx02.has(ruta)).sort(), [...rutasUx02].sort());
    assert.ok(OPERACIONES_OPENAPI_UX02 > 0);
    // ADM01: rutas nuevas documentadas exactamente (11 operaciones) y excluidas del conteo histórico.
    const rutasAdm01 = new Set<string>(RUTAS_OPENAPI_ADM01);
    assert.deepEqual(Object.keys(api.paths).filter(ruta => rutasAdm01.has(ruta)).sort(), [...rutasAdm01].sort());
    assert.equal(Object.entries(api.paths as Record<string, object>).filter(([ruta]) => rutasAdm01.has(ruta)).reduce(
      (total, [, rutas]) => total + Object.keys(rutas).filter(k => ["post", "get", "put", "patch", "delete"].includes(k)).length, 0),
    OPERACIONES_OPENAPI_ADM01);
    // ADM01-E: doce operaciones multimedia documentadas exactamente y excluidas del conteo histórico.
    const rutasAdm01E = new Set<string>(RUTAS_OPENAPI_ADM01_E);
    assert.deepEqual(Object.keys(api.paths).filter(ruta => rutasAdm01E.has(ruta)).sort(), [...rutasAdm01E].sort());
    assert.equal(Object.entries(api.paths as Record<string, object>).filter(([ruta]) => rutasAdm01E.has(ruta)).reduce(
      (total, [, rutas]) => total + Object.keys(rutas).filter(k => ["post", "get", "put", "patch", "delete"].includes(k)).length, 0),
    OPERACIONES_OPENAPI_ADM01_E);
    const decision = "/api/v1/admin/establecimientos/{establecimientoId}/correcciones-ubicacion/{solicitudId}";
    assert.deepEqual(Object.keys(api.paths[decision]), ["patch"]);
    assert.equal(api.paths[decision].patch.operationId, "resolverCorreccionUbicacion");
    assert.equal(Object.entries(api.paths as Record<string, object>).filter(([ruta]) => ruta !== decision && !rutasM08.has(ruta) && !rutasUx02.has(ruta)
      && !rutasAdm01.has(ruta) && !rutasAdm01E.has(ruta)).reduce(
      (total, [, rutas]) => total + Object.keys(rutas).filter(k => ["post", "get", "put", "patch", "delete", "head", "options"].includes(k)).length, 0),
    registro ? 40 : 39);
    const baseDir = process.env.URBANPULSE_M04_R2_BASE;
    if (baseDir) {
      const base = JSON.parse(readFileSync(join(baseDir, "openapi-m04-https-registro-" + modo + ".json"), "utf8"));
      const fichaPath = "/api/v1/establecimientos/{establecimientoId}";
      const { description, ...get } = api.paths[fichaPath].get;
      assert.match(description, /gras sintético propio y activo/);
      for (const [ruta, forma] of Object.entries(base.paths)) {
        assert.deepEqual(ruta === fichaPath ? { get } : api.paths[ruta], forma, ruta);
      }
      for (const [nombre, forma] of Object.entries(base.components.schemas)) assert.deepEqual(api.components.schemas[nombre], forma, nombre);
      assert.deepEqual(api.components.securitySchemes, base.components.securitySchemes);
    }
    assert.equal((await enviar("/api/v1/usuarios/registro")).status, registro ? 405 : 404);
    assert.equal((await enviar("/api/v1/demo/canchas/z-gras/agenda?fecha=" + fecha)).status, 404);
    assert.match((await enviar("/docs")).data, /swagger-ui/);
    const capturas = process.env.URBANPULSE_M04_R2_CAPTURAS;
    if (capturas) {
      writeFileSync(join(capturas, "openapi-m04-r2-https-registro-" + modo + ".json"), doc.data);
      t.diagnostic(modo + " SHA-256 " + createHash("sha256").update(doc.data).digest("hex"));
    }
  };

  await levantar(false, async () => {
    await confirmarContrato(false);
    const antes = db.prepare("PRAGMA data_version").get()?.data_version;
    // ADM01-E (ampliación aditiva x-urbanpulse-adm01-e): cada recurso de la ficha incluye su galería pública.
    assert.deepEqual((await leer(raizFicha + "cancha")).establecimiento.recursos, [
      { recursoId: "a-gras", nombre: "a-gras", modalidad: "gras_sintetico", fotografias: [] },
      { recursoId: "legado", nombre: "Legado", modalidad: "gras_sintetico", fotografias: [] },
      { recursoId: "z-gras", nombre: "z-gras", modalidad: "gras_sintetico", fotografias: [] },
    ]);
    assert.deepEqual((await leer(raizFicha + "vacia")).establecimiento.recursos, []);
    assert.deepEqual((await leer(raizFicha + "karaoke")).establecimiento.recursos, []);
    await leer(raizFicha + "retirada", 404);
    assert.equal((await leer(raizFicha + "fallo-inventario", 503)).error, "servicio_no_disponible");
    const neutral = await leer(rutaAgenda("no-existe"), 404);
    for (const id of ["inactivo", "otra-modalidad", "r-oculta", "r-retirada", "r-karaoke"]) {
      assert.deepEqual(await leer(rutaAgenda(id), 404), neutral);
    }

    for (const path of [
      raizAgenda + "%7A-gras/agenda?fecha=" + fecha, raizAgenda + "z-gras/agenda",
      rutaAgenda("z-gras", "2027-02-29"), rutaAgenda("z-gras", "0000-01-01"),
      rutaAgenda("z-gras") + "&fecha=" + fecha, rutaAgenda("z-gras") + "&otro=1",
      rutaAgenda("z-gras", "2028-2-29"),
    ]) assert.equal((await leer(path, 400)).error, "solicitud_invalida");
    const conCuerpo = await enviar(rutaAgenda("z-gras"), "GET", { "Content-Length": "1" }, "x");
    assert.equal(conCuerpo.status, 400);
    for (const method of ["HEAD", "POST", "PUT", "DELETE"]) {
      const r = await enviar(rutaAgenda("z-gras"), method);
      assert.equal(r.status, 405);
      assert.equal(r.headers.allow, "GET");
      assert.equal(r.headers["cache-control"], "no-store");
      if (method === "HEAD") assert.equal(r.data, "");
    }

    const agenda = await leer(rutaAgenda("z-gras"));
    assert.deepEqual(Object.keys(agenda), ["establecimientoId", "recursoId", "fecha", "referenciaTemporal",
      "consultadaEn", "estadoConfiguracion", "bloques"]);
    assert.equal(agenda.estadoConfiguracion, "generada");
    assert.equal(agenda.referenciaTemporal, "America/Lima");
    assert.equal(new Date(agenda.consultadaEn).toISOString(), agenda.consultadaEn);
    assert.equal(agenda.bloques.length, 16);
    assert.equal(new Set(agenda.bloques.map((b: { bloqueId: string }) => b.bloqueId)).size, 16);
    for (const bloque of agenda.bloques) {
      assert.deepEqual(Object.keys(bloque), ["bloqueId", "inicio", "fin", "estadoDisponibilidad"]);
      assert.equal(bloque.estadoDisponibilidad, "indeterminado");
      assert.deepEqual(Object.keys(bloque.inicio), ["fecha", "hora"]);
      assert.deepEqual(Object.keys(bloque.fin), ["fecha", "hora"]);
    }
    const sinCambio = await enviar(rutaAgenda("z-gras"), "GET", { "If-None-Match": "*", "X-Usuario-Id": "actor-privado" });
    assert.equal(sinCambio.status, 200);
    assert.deepEqual(JSON.parse(sinCambio.data).bloques, agenda.bloques);
    assert.doesNotMatch(JSON.stringify(agenda), /actor-privado|r1-privada|acreditacion|tarifa|ubicacion/);

    const motivos = [
      [rutaAgenda("legado"), "procedencia_no_acreditada"], [rutaAgenda("r-sin-horario"), "horario_ausente"],
      [rutaAgenda("z-gras", "2028-01-30"), "sin_revision_aplicable"],
    ];
    for (const [path, motivo] of motivos) {
      const r = await leer(path);
      assert.equal(r.estadoConfiguracion, "indeterminada");
      assert.equal(r.motivoConfiguracion, motivo);
      assert.deepEqual(r.bloques, []);
    }
    const cerrada = await leer(rutaAgenda("r-cerrada", "0001-01-01"));
    assert.equal(cerrada.estadoConfiguracion, "cerrada");
    assert.deepEqual(cerrada.bloques, []);
    assert.equal(Object.hasOwn(cerrada, "motivoConfiguracion"), false);
    const nocturna = await leer(rutaAgenda("r-noche", "2028-02-28"));
    assert.deepEqual(nocturna.bloques[1].fin, { fecha, hora: "00:00" });
    const arrastre = await leer(rutaAgenda("r-noche"));
    assert.deepEqual(arrastre.bloques.map((b: { inicio: { hora: string } }) => b.inicio.hora), ["00:00","01:00","08:00","10:00"]);
    const cierreConArrastre = await leer(rutaAgenda("r-arrastre"));
    assert.equal(cierreConArrastre.estadoConfiguracion, "generada");
    assert.deepEqual(cierreConArrastre.bloques.map((b: { inicio: { hora: string } }) => b.inicio.hora), ["00:00","01:00"]);
    assert.equal((await leer(rutaAgenda("r-limite"))).bloques.length, 24);
    assert.equal((await leer(rutaAgenda("r-rango", "9999-12-31"), 503)).error, "servicio_no_disponible");
    assert.equal((await leer(rutaAgenda("r-corrupta"), 503)).error, "servicio_no_disponible");
    assert.equal(db.prepare("PRAGMA data_version").get()?.data_version, antes, "lecturas no mutan");
    guardar("cancha", "r2-privada", fecha, calendario("06:00"), "r1-privada");
    const nuevo = await leer(rutaAgenda("z-gras"));
    assert.equal(nuevo.bloques.length, 17);
    assert.deepEqual(nuevo.bloques.slice(1), agenda.bloques, "misma fecha, IDs y extremos conservados");
    if (process.env.URBANPULSE_M04_R2_NAVEGADOR) {
      await comprobarSwagger(origen, tls.ca, dir, process.env.URBANPULSE_M04_R2_NAVEGADOR);
      t.diagnostic("Swagger UI R2 renderizado en Chrome con CA temporal validada");
    }
  });
  await levantar(true, () => confirmarContrato(true));
  db.close();
});
