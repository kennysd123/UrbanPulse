/**
 * MAIN-CONSOLIDATION-UNIFIED-STARTUP-01 · composición y arranque oficiales del backend.
 *
 * - Configuración validada por entorno (`configuracion.ts`), compatible con las variables históricas.
 * - Montaje efectivo: cada operación del OpenAPI único la atiende su módulo (ninguna cae en el 404 de Identidad).
 * - Paridad con la lista blanca del proxy HTTPS del frontend (`frontend/vite.config.ts`).
 * - Punto de entrada `main.js`: errores de configuración explícitos, escucha local y cierre ordenado por señal.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingMessage } from "node:http";
import { request as requestHttps } from "node:https";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { componerAplicacion, type ModuloHttp } from "../../src/app.js";
import { ErrorConfiguracion, leerConfiguracion, leerConfiguracionBase } from "../../src/configuracion.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_VIGENTES } from "../../src/piloto/infraestructura/base-https.js";
import { RUTAS_OPENAPI_ADM01 } from "../../src/usuarios/presentacion/openapi-adm01.js";
import { OPERACIONES_OPENAPI_ADM01_E, RUTAS_OPENAPI_ADM01_E } from "../../src/multimedia/presentacion/openapi-multimedia.js";

const ORIGEN = "https://127.0.0.1:5388";
const MINIMO = {
  URBANPULSE_USUARIOS_SQLITE: "base.sqlite",
  URBANPULSE_USUARIOS_ORIGEN: ORIGEN,
  URBANPULSE_USUARIOS_TLS_CLAVE: "clave.pem",
  URBANPULSE_USUARIOS_TLS_CERT: "cert.pem",
} as const;

test("configuración: entorno deducido del modo de pagos histórico y valores por defecto", () => {
  const c = leerConfiguracion(MINIMO);
  assert.equal(c.entorno, "desarrollo");
  assert.equal(c.modoPagos, "deshabilitado");
  assert.equal(c.host, "127.0.0.1");
  assert.equal(c.puerto, 3443);
  assert.equal(c.documentacion, false);
  assert.equal(c.registroClientes, false);
  assert.equal(c.vigenciaSesionMs, 3_600_000);
  assert.equal(c.senalDetener, null);
  assert.deepEqual(c.limites, { ventanaMs: 60_000, porRed: 20, porCorreo: 5, global: 120, simultaneas: 2 });
  assert.equal(leerConfiguracion({ ...MINIMO, URBANPULSE_PAGOS_MODO: "demostracion" }).entorno, "demostracion");
  assert.equal(leerConfiguracion({ ...MINIMO, URBANPULSE_PAGOS_MODO: "sandbox" }).entorno, "sandbox");
  const demo = leerConfiguracion({ ...MINIMO, URBANPULSE_ENTORNO: "demostracion", URBANPULSE_USUARIOS_DOCS: "1",
    URBANPULSE_USUARIOS_REGISTRO: "1", URBANPULSE_USUARIOS_PUERTO: "5643", URBANPULSE_USUARIOS_HOST: "::1" });
  assert.deepEqual([demo.modoPagos, demo.documentacion, demo.registroClientes, demo.puerto, demo.host],
    ["demostracion", true, true, 5643, "::1"]);
  assert.equal(leerConfiguracion({ ...MINIMO, URBANPULSE_ENTORNO: "pruebas" }).modoPagos, "deshabilitado");
});

test("configuración: guardas de entorno, pagos, escucha y origen", () => {
  const falla = (env: Record<string, string>, patron: RegExp) =>
    assert.throws(() => leerConfiguracion(env), (e: unknown) => e instanceof ErrorConfiguracion && patron.test(e.message));
  falla({ ...MINIMO, URBANPULSE_ENTORNO: "produccion" }, /produccion aún no está habilitado/);
  falla({ ...MINIMO, URBANPULSE_ENTORNO: "otro" }, /URBANPULSE_ENTORNO debe ser/);
  // El proveedor de demostración solo existe en su entorno; ningún entorno mezcla modos.
  falla({ ...MINIMO, URBANPULSE_ENTORNO: "desarrollo", URBANPULSE_PAGOS_MODO: "demostracion" }, /no corresponde al entorno desarrollo/);
  falla({ ...MINIMO, URBANPULSE_ENTORNO: "demostracion", URBANPULSE_PAGOS_MODO: "sandbox" }, /no corresponde/);
  falla({ ...MINIMO, URBANPULSE_PAGOS_MODO: "real" }, /URBANPULSE_PAGOS_MODO debe ser/);
  falla({ ...MINIMO, URBANPULSE_USUARIOS_HOST: "0.0.0.0" }, /solo admite 127\.0\.0\.1 o ::1/);
  falla({ ...MINIMO, URBANPULSE_USUARIOS_ORIGEN: "http://127.0.0.1:5388" }, /origen HTTPS exacto/);
  falla({ ...MINIMO, URBANPULSE_USUARIOS_ORIGEN: "https://127.0.0.1:5388/" }, /origen HTTPS exacto/);
  falla({ ...MINIMO, URBANPULSE_USUARIOS_PUERTO: "0" }, /URBANPULSE_USUARIOS_PUERTO debe ser un entero/);
  falla({ ...MINIMO, URBANPULSE_USUARIOS_DOCS: "si" }, /URBANPULSE_USUARIOS_DOCS debe ser 0 o 1/);
  const { URBANPULSE_USUARIOS_TLS_CERT: _c, ...sinCert } = MINIMO;
  falla(sinCert, /Falta la variable URBANPULSE_USUARIOS_TLS_CERT/);
  // El aprovisionamiento solo necesita la base: no exige TLS ni origen.
  assert.equal(leerConfiguracionBase({ URBANPULSE_USUARIOS_SQLITE: "b.sqlite" }).rutaBase, "b.sqlite");
  assert.throws(() => leerConfiguracionBase({}), /Falta la variable URBANPULSE_USUARIOS_SQLITE/);
});

function pedir(puerto: number, metodo: string, ruta: string, id: string) {
  return new Promise<{ status: number; cuerpo: string }>((ok, ko) => {
    const req = request({ host: "127.0.0.1", port: puerto, method: metodo, path: ruta,
      headers: { "x-prueba": id, Origin: ORIGEN, "Content-Type": "application/json" } }, res => {
      let cuerpo = "";
      res.setEncoding("utf8").on("data", d => { cuerpo += d; });
      res.on("end", () => ok({ status: res.statusCode ?? 0, cuerpo }));
    });
    req.on("error", ko);
    req.end(metodo === "GET" ? undefined : "{}");
  });
}

test("composición oficial: cada operación del OpenAPI único está montada en su módulo", async () => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-composicion-"));
  const rutaBase = join(dir, "composicion.sqlite");
  const db = abrirBaseHttps(rutaBase, MIGRACIONES_HTTPS_VIGENTES);
  const app = componerAplicacion(db, { modoPagos: "deshabilitado", rutaBase, vigenciaSesionMs: 3_600_000,
    origen: ORIGEN, documentacion: true, registroClientes: true,
    limites: { ventanaMs: 60_000, porRed: 10_000, porCorreo: 1000, global: 10_000, simultaneas: 2 } });
  const atendidas = new Map<string, ModuloHttp>();
  const servidor = createServer(async (req: IncomingMessage, res) => {
    const modulo = await app.enrutar(req, res);
    atendidas.set(String(req.headers["x-prueba"]), modulo);
  });
  try {
    servidor.listen(0, "127.0.0.1");
    await once(servidor, "listening");
    const direccion = servidor.address();
    if (!direccion || typeof direccion === "string") throw new Error("Puerto ausente");
    const puerto = direccion.port;
    const doc = await pedir(puerto, "GET", "/openapi.json", "doc");
    assert.equal(doc.status, 200);
    const spec = JSON.parse(doc.cuerpo) as { paths: Record<string, Record<string, unknown>> };
    const verbos = new Set(["get", "post", "put", "patch", "delete"]);
    const operaciones = Object.entries(spec.paths).flatMap(([ruta, ops]) =>
      Object.keys(ops).filter(v => verbos.has(v)).map(v => [v.toUpperCase(), ruta] as const));
    // Inventario mínimo de capacidades vigentes del backend oficial (no se pierden al consolidar).
    for (const esperada of [
      "/api/v1/usuarios/sesion", "/api/v1/establecimientos", "/api/v1/propietario/establecimientos/{establecimientoId}/recursos",
      "/api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion", "/api/v1/canchas/{recursoId}/agenda",
      "/api/v1/propietario/establecimientos/{establecimientoId}/configuracion-espacial",
      "/api/v1/propietario/establecimientos/{establecimientoId}/ocupaciones",
      "/api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas",
      "/api/v1/propietario/establecimientos/{establecimientoId}/declaraciones-compromisos",
      "/api/v1/propietario/establecimientos/{establecimientoId}/agenda-operativa",
      "/api/v1/establecimientos/{establecimientoId}/politica-comercial-gras", "/api/v1/recursos/{recursoId}/condiciones-gras",
      "/api/v1/canchas/{recursoId}/horarios-tarifas", "/api/v1/operaciones-gras", "/api/v1/operaciones-gras/{procesoId}/confirmacion",
      "/api/v1/operaciones-gras/{procesoId}/intentos-pago", "/api/v1/reservas-gras",
      "/api/v1/establecimientos/{establecimientoId}/reservas-gras", "/api/v1/propietarios/me/vinculo-mercado-pago",
    ]) assert.ok(esperada in spec.paths, `Falta ${esperada} en el OpenAPI oficial`);
    // UX03 añade la resolución administrativa a las 79 operaciones de ADM01-E.
    assert.ok(spec.paths["/api/v1/admin/establecimientos/{establecimientoId}/correcciones-ubicacion/{solicitudId}"].patch);
    assert.equal(operaciones.length, 67 + OPERACIONES_OPENAPI_ADM01_E + 1, `Operaciones documentadas: ${operaciones.length}`);
    assert.equal(operaciones.filter(([, ruta]) => RUTAS_OPENAPI_ADM01_E.includes(ruta)).length, OPERACIONES_OPENAPI_ADM01_E);

    for (const [i, [metodo, ruta]] of operaciones.entries()) {
      const id = `op-${i}`;
      await pedir(puerto, metodo, ruta.replace(/\{[^}]+\}/g, "x1"), id);
      for (let espera = 0; espera < 50 && !atendidas.has(id); espera++) await new Promise(s => setTimeout(s, 5));
      const modulo = atendidas.get(id);
      // ADM01: las solicitudes del rol propietario (bajo /usuarios/) y las cuentas las atiende la administración de
      // cuentas; el estado administrativo y las observaciones de un establecimiento, el módulo de establecimientos.
      if (RUTAS_OPENAPI_ADM01_E.includes(ruta)) assert.equal(modulo, "multimedia", `${metodo} ${ruta}`);
      else if (RUTAS_OPENAPI_ADM01.includes(ruta)) {
        assert.equal(modulo, ruta.startsWith("/api/v1/admin/establecimientos/") ? "establecimientos" : "administracion-usuarios",
          `${metodo} ${ruta}`);
      }
      else if (ruta.startsWith("/api/v1/usuarios/")) assert.equal(modulo, "identidad", `${metodo} ${ruta}`);
      else assert.ok(modulo && modulo !== "identidad", `${metodo} ${ruta} no está montada (cae en ${modulo})`);
    }
    const inexistente = await pedir(puerto, "GET", "/api/v1/no-existe", "inexistente");
    assert.equal(inexistente.status, 404);
    assert.equal(atendidas.get("inexistente"), "identidad");

    // Paridad con el proxy HTTPS del frontend: toda ruta /api/v1 documentada está en su lista blanca. El callback
    // OAuth y el webhook del proveedor no pasan por la web (y siguen cerrados sin habilitación financiera).
    const vite = readFileSync(resolve(raizRepositorio(), "frontend", "vite.config.ts"), "utf8");
    const bloque = vite.slice(vite.indexOf('if (profile === "https"'), vite.indexOf("} else {"));
    const patrones = [...bloque.matchAll(/proxy\["(.+?)"\] = httpsProxy;/g)]
      .map(m => new RegExp(m[1].replaceAll("\\\\", "\\")));
    assert.ok(patrones.length >= 20);
    const sinProxy = Object.keys(spec.paths).filter(ruta => !patrones.some(p => p.test(ruta.replace(/\{[^}]+\}/g, "x1"))));
    assert.deepEqual(sinProxy.sort(), ["/notificaciones/mercado-pago", "/oauth/mercadopago/callback"]);
  } finally {
    servidor.close();
    app.cerrar();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

function raizRepositorio(): string {
  let actual = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(actual, "frontend", "vite.config.ts")) && existsSync(join(actual, "backend"))) return actual;
    actual = dirname(actual);
  }
  throw new Error("No se encontró la raíz del repositorio");
}

const MAIN = fileURLToPath(new URL("../../src/main.js", import.meta.url));

test("main.js: errores de configuración explícitos y sin valores", () => {
  const ejecutar = (env: Record<string, string>) => {
    const limpio: NodeJS.ProcessEnv = { ...process.env };
    for (const clave of Object.keys(limpio)) if (clave.startsWith("URBANPULSE_")) delete limpio[clave];
    return spawnSync(process.execPath, [MAIN], { env: { ...limpio, ...env }, encoding: "utf8", windowsHide: true, timeout: 20_000 });
  };
  const sinBase = ejecutar({});
  assert.equal(sinBase.status, 1);
  assert.match(sinBase.stderr, /Configuración inválida: Falta la variable URBANPULSE_USUARIOS_SQLITE\./);
  const produccion = ejecutar({ ...MINIMO, URBANPULSE_ENTORNO: "produccion" });
  assert.equal(produccion.status, 1);
  assert.match(produccion.stderr, /produccion aún no está habilitado/);
  const secreto = ejecutar({ ...MINIMO, URBANPULSE_USUARIOS_PUERTO: "valor-secreto-123" });
  assert.equal(secreto.status, 1);
  assert.doesNotMatch(secreto.stderr, /valor-secreto-123/);
});

test("main.js: arranque HTTPS en loopback, Swagger único, base de entorno y cierre ordenado por señal", async () => {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-main-"));
  try {
    const cert = join(dir, "cert.pem");
    const clave = join(dir, "key.pem");
    const config = join(dir, "openssl.cnf");
    writeFileSync(config, "[req]\ndistinguished_name = dn\n[dn]\n");
    assert.equal(spawnSync("openssl", ["req", "-config", config, "-x509", "-newkey", "rsa:2048", "-nodes",
      "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
      "-keyout", clave, "-out", cert], { stdio: "ignore", windowsHide: true }).status, 0);
    const libre = createServer().listen(0, "127.0.0.1");
    await once(libre, "listening");
    const direccion = libre.address();
    if (!direccion || typeof direccion === "string") throw new Error("Puerto ausente");
    await new Promise<void>(ok => libre.close(() => ok()));
    const puerto = direccion.port;
    const origen = `https://127.0.0.1:${puerto}`;
    const senal = join(dir, "detener");
    const base = join(dir, "main.sqlite");
    const env: NodeJS.ProcessEnv = { ...process.env, URBANPULSE_USUARIOS_SQLITE: base, URBANPULSE_ENTORNO: "desarrollo",
      URBANPULSE_USUARIOS_ORIGEN: origen, URBANPULSE_USUARIOS_PUERTO: String(puerto), URBANPULSE_USUARIOS_DOCS: "1",
      URBANPULSE_USUARIOS_TLS_CLAVE: clave, URBANPULSE_USUARIOS_TLS_CERT: cert, URBANPULSE_SENAL_DETENER: senal };
    delete env.URBANPULSE_PAGOS_MODO;
    delete env.URBANPULSE_USUARIOS_HOST;

    const proceso = spawn(process.execPath, [MAIN], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const salida = once(proceso, "exit");
    let stdout = "";
    proceso.stdout.setEncoding("utf8").on("data", d => { stdout += d; });
    proceso.stderr.resume();
    const ca = readFileSync(cert);
    const obtener = (ruta: string) => new Promise<{ status: number; cuerpo: string }>((ok, ko) => {
      const req = requestHttps(origen + ruta, { ca, agent: false }, res => {
        let cuerpo = "";
        res.setEncoding("utf8").on("data", d => { cuerpo += d; });
        res.on("end", () => ok({ status: res.statusCode ?? 0, cuerpo }));
      });
      req.on("error", ko);
      req.setTimeout(3000, () => req.destroy(new Error("Plazo HTTPS")));
      req.end();
    });
    let doc: { status: number; cuerpo: string } | undefined;
    for (let i = 0; i < 120 && !doc; i++) {
      try { doc = await obtener("/openapi.json"); } catch { await new Promise(s => setTimeout(s, 250)); }
    }
    assert.ok(doc, "El backend no respondió");
    assert.equal(doc.status, 200);
    assert.ok(Object.keys((JSON.parse(doc.cuerpo) as { paths: object }).paths).length >= 40);
    assert.match((await obtener("/docs")).cuerpo, /swagger-ui-bundle/);
    assert.match(stdout, new RegExp(`UrbanPulse backend \\(desarrollo, pagos deshabilitado\\) en https://127\\.0\\.0\\.1:${puerto}`));
    assert.match(stdout, /Swagger UI en https:\/\/127\.0\.0\.1:\d+\/docs/);

    writeFileSync(senal, "");
    const resultado = await Promise.race([salida, new Promise(s => setTimeout(() => s("plazo"), 15_000))]);
    assert.notEqual(resultado, "plazo", "El backend no se detuvo con la señal del lanzador");
    assert.equal(proceso.exitCode, 0);
    assert.match(stdout, /Cierre ordenado del backend \(señal del lanzador\)/);
    // La base queda cerrada y consistente; una base de desarrollo no se acepta como demostración.
    const db = abrirBaseHttps(base, MIGRACIONES_HTTPS_VIGENTES);
    assert.equal((db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check, "ok");
    assert.equal((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 11); // UX03-GEO01
    db.close();
    const cruzado = spawnSync(process.execPath, [MAIN], { env: { ...env, URBANPULSE_ENTORNO: "demostracion" },
      encoding: "utf8", windowsHide: true, timeout: 20_000 });
    assert.equal(cruzado.status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
