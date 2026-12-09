import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:https";
import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { AccesoUsuarios } from "../../../src/usuarios/aplicacion/acceso-usuarios.js";
import { LimitadorAcceso } from "../../../src/usuarios/aplicacion/limites-acceso.js";
import { abrirBaseUsuarios, RepositorioAccesoSql } from "../../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../../src/usuarios/infraestructura/secretos-acceso.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import { COOKIE_SESION, RUTA_REGISTRO, RUTA_SESION } from "../../../src/usuarios/presentacion/http-usuarios.js";
import { crearHttpUsuarios } from "../../../src/usuarios/presentacion/http-usuarios.js";
import { crearSwaggerUsuarios } from "../../../src/usuarios/presentacion/swagger-usuarios.js";

const datos = { correo: "cliente@example.test", contrasena: "credencial de prueba" };
const alternativa = "otra credencial de prueba";

interface Respuesta {
  estado: number | undefined;
  headers: IncomingHttpHeaders;
  cuerpo: string;
}

async function preparar(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m01-tls-"));
  const servidores: Server[] = [];
  t.after(async () => {
    for (const servidor of servidores) await new Promise<void>(resolve => servidor.close(() => resolve()));
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const db = abrirBaseUsuarios(join(dir, "usuarios.sqlite"));
  const keyPath = join(dir, "clave.pem");
  const certPath = join(dir, "certificado.pem");
  const config = join(dir, "openssl.cnf");
  writeFileSync(config, "[req]\ndistinguished_name = dn\n[dn]\n");
  const generado = spawnSync("openssl", [

    "req", "-config", config, "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
    "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", keyPath, "-out", certPath,
  ], { stdio: "ignore", windowsHide: true });
  assert.equal(generado.status, 0, "OpenSSL debe estar disponible para generar el certificado efímero");
  const key = readFileSync(keyPath);
  const cert = readFileSync(certPath);
  let ahora = Date.now();
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, () => ahora, 3600000);

  async function iniciar(registro: boolean, docs: boolean) {
    const origenAutorizado = "https://127.0.0.1:3443";
    const limite = new LimitadorAcceso({ ventanaMs: 60_000, porRed: 30, porCorreo: 8, simultaneas: 2, global: 30 },
      () => ahora);
    const servidor = createServer({ key, cert }, crearHttpUsuarios(acceso, limite, origenAutorizado, registro,
      docs ? crearSwaggerUsuarios(registro) : undefined));
    await new Promise<void>((resolve, reject) => {
      servidor.once("error", reject);
      servidor.listen(0, "127.0.0.1", resolve);
    });
    servidores.push(servidor);
    const { port } = servidor.address() as AddressInfo;
    const enviar = (method: string, path: string, headers: OutgoingHttpHeaders = {}, cuerpo?: string) =>
      new Promise<Respuesta>((resolve, reject) => {
        const req = request({ host: "127.0.0.1", port, path, method, headers, ca: cert, agent: false }, res => {
          let texto = "";
          res.setEncoding("utf8");
          res.on("data", parte => { texto += parte; });
          res.on("error", reject);
          res.on("end", () => resolve({ estado: res.statusCode, headers: res.headers, cuerpo: texto }));
        });
        req.on("error", reject);
        req.end(cuerpo);
      });
    const escribir = (path: string, entrada: unknown, headers: OutgoingHttpHeaders = {}) =>
      enviar("POST", path, { Origin: origenAutorizado, "Content-Type": "application/json", ...headers },
        JSON.stringify(entrada));
    return { enviar, escribir, origenAutorizado };
  }

  return { db, iniciar, avanzar: (ms: number) => { ahora += ms; } };
}

test("HTTPS: alta única concurrente, autenticación uniforme, cookie y cierre revocable", async t => {
  const { db, iniciar } = await preparar(t);
  const { enviar, escribir, origenAutorizado } = await iniciar(true, true);
  const concurrentes = await Promise.all([escribir(RUTA_REGISTRO, datos),
    escribir(RUTA_REGISTRO, { ...datos, correo: " CLIENTE@EXAMPLE.TEST " })]);
  for (const alta of concurrentes) {
    assert.equal(alta.estado, 202);
    assert.equal(alta.cuerpo, "");
    assert.equal(alta.headers["cache-control"], "no-store");
  }
  assert.equal(await escribir(RUTA_REGISTRO, { ...datos, contrasena: alternativa }).then(r => r.estado), 202);
  assert.equal(db.prepare("SELECT count(*) AS n FROM usuarios_cuenta").get()?.n, 1);
  assert.equal(await escribir(RUTA_REGISTRO, { ...datos, rol: "administrador" }).then(r => r.estado), 400);
  assert.equal(db.prepare("SELECT rol FROM usuarios_rol").get()?.rol, "cliente");

  const invalida = await escribir(RUTA_SESION, { ...datos, contrasena: alternativa });
  const inexistente = await escribir(RUTA_SESION, { ...datos, correo: "nadie@example.test" });
  db.exec("UPDATE usuarios_cuenta SET habilitada=0");
  const deshabilitada = await escribir(RUTA_SESION, datos);
  for (const negativa of [invalida, inexistente, deshabilitada]) {
    assert.equal(negativa.estado, 401);
    assert.equal(negativa.cuerpo, invalida.cuerpo);
    assert.equal(negativa.headers["www-authenticate"], 'Session realm="UrbanPulse"');
    assert.equal(negativa.headers["set-cookie"], undefined);
  }
  db.exec("UPDATE usuarios_cuenta SET habilitada=1");
  const login = await escribir(RUTA_SESION, datos);
  assert.equal(login.estado, 200);
  const principal = JSON.parse(login.cuerpo);
  // DH-UX02-05: el principal añade el correo de la propia cuenta, sin secretos ni datos ajenos.
  assert.deepEqual(Object.keys(principal).sort(), ["correo", "roles", "usuarioId"]);
  assert.equal(principal.correo, db.prepare("SELECT correo FROM usuarios_cuenta WHERE id=?").get(principal.usuarioId)?.correo);
  assert.deepEqual(principal.roles, ["cliente"]);
  const cookie = login.headers["set-cookie"]?.[0];
  assert.ok(cookie);
  const [par, ...atributos] = cookie.split("; ");
  assert.ok(par.startsWith(COOKIE_SESION + "="));
  assert.deepEqual(atributos.slice(0, 4), ["Path=/", "Secure", "HttpOnly", "SameSite=Lax"]);
  assert.ok(atributos[4].startsWith("Expires="));
  assert.equal(cookie.includes("Domain="), false);
  const secreto = par.slice(COOKIE_SESION.length + 1);
  for (const r of [login, invalida, inexistente, deshabilitada]) {
    assert.equal(r.cuerpo.includes(secreto) || r.cuerpo.includes(datos.contrasena), false);
  }
  const consulta = await enviar("GET", RUTA_SESION, { Cookie: par });
  assert.equal(consulta.estado, 200);
  assert.equal(consulta.cuerpo, login.cuerpo);
  assert.equal((await enviar("DELETE", RUTA_SESION, { Cookie: par })).estado, 403);
  assert.equal((await enviar("GET", RUTA_SESION, { Cookie: par })).estado, 200);
  db.exec(`CREATE TRIGGER revocacion_falla BEFORE UPDATE ON usuarios_sesion
    BEGIN SELECT RAISE(ABORT, 'diagnostico privado fixture'); END;`);
  const fallo = await enviar("DELETE", RUTA_SESION, { Origin: origenAutorizado, Cookie: par });
  assert.equal(fallo.estado, 503);
  assert.equal(fallo.headers["set-cookie"], undefined);
  assert.equal(fallo.cuerpo.includes("fixture"), false);
  db.exec("DROP TRIGGER revocacion_falla");
  for (let i = 0; i < 2; i++) {
    const cierre = await enviar("DELETE", RUTA_SESION, { Origin: origenAutorizado, Cookie: par });
    assert.equal(cierre.estado, 204);
    assert.equal(cierre.cuerpo, "");
    assert.match(cierre.headers["set-cookie"]?.[0] ?? "", /; Secure; HttpOnly; SameSite=Lax; Max-Age=0$/);
  }
  assert.equal((await enviar("GET", RUTA_SESION, { Cookie: par })).estado, 401);
});

test("HTTPS: contrato OpenAPI corresponde a rutas, errores y Swagger optativos", async t => {
  const { iniciar, db } = await preparar(t);
  const { enviar, escribir, origenAutorizado } = await iniciar(true, true);
  const openapi = await enviar("GET", "/openapi.json");
  assert.equal(openapi.estado, 200);
  assert.equal((await enviar("GET", "/docs")).estado, 200);
  assert.equal((await enviar("GET", "/docs/swagger-ui-bundle.js")).estado, 200);
  assert.equal((await enviar("GET", "/docs/iniciar.js")).estado, 200);
  const spec = JSON.parse(openapi.cuerpo);
  assert.deepEqual(Object.keys(spec.paths).sort(), [RUTA_REGISTRO, RUTA_SESION]);
  assert.equal(spec.components.securitySchemes.sesion.name, COOKIE_SESION);
  assert.equal(spec.components.schemas.Credenciales.additionalProperties, false);
  // DH-UX02-05: el principal documenta el correo de la propia cuenta como campo obligatorio.
  assert.deepEqual(spec.components.schemas.Principal.required, ["usuarioId", "correo", "roles"]);
  assert.equal(spec.components.schemas.Principal.properties.correo.type, "string");

  const metodo = await enviar("PATCH", RUTA_SESION);
  assert.equal(metodo.estado, 405);
  assert.equal(metodo.headers.allow, "GET, POST, DELETE");
  const credencial = JSON.stringify(datos);
  const estatus = [
    await enviar("POST", RUTA_SESION, { Origin: origenAutorizado, "Content-Type": "text/plain" }, credencial),
    await enviar("POST", RUTA_SESION, { Origin: origenAutorizado, "Content-Type": "application/json" }, "{"),
    await enviar("POST", RUTA_SESION, { Origin: origenAutorizado, "Content-Type": "application/json" }, "x".repeat(4097)),
    await enviar("POST", RUTA_SESION, { Origin: "https://ajeno.example.test", "Content-Type": "application/json" }, credencial),
    await enviar("POST", RUTA_SESION, { "Content-Type": "application/json" }, credencial),
    await escribir(RUTA_SESION, datos),
  ];
  assert.deepEqual(estatus.map(r => r.estado), [400, 400, 400, 403, 403, 401]);
  for (const r of estatus) {
    const respuesta = spec.paths[RUTA_SESION].post.responses[r.estado!];
    assert.deepEqual(JSON.parse(r.cuerpo), respuesta.content["application/json"].example);
    assert.equal(r.headers["cache-control"], "no-store");
  }
  for (let i = 0; i < 7; i++) assert.equal((await escribir(RUTA_SESION, datos)).estado, 401);
  const limitado = await escribir(RUTA_SESION, { ...datos, correo: " CLIENTE@EXAMPLE.TEST " },
    { "X-Forwarded-For": "198.51.100.3" });
  assert.equal(limitado.estado, 429);
  assert.ok(Number(limitado.headers["retry-after"]) > 0);
  db.close();
  const error = await escribir(RUTA_SESION, { ...datos, correo: "otro@example.test" });
  assert.equal(error.estado, 503);
  assert.deepEqual(JSON.parse(error.cuerpo), spec.paths[RUTA_SESION].post.responses[503].content["application/json"].example);
});

test("HTTPS: rutas privadas de demo excluidas, bearer rechazado y registro/documentación cerrados por configuración", async t => {
  const { iniciar } = await preparar(t);
  const { enviar } = await iniciar(false, false);
  for (const ruta of [RUTA_REGISTRO, "/docs", "/openapi.json", "/api/v1/propietario/establecimientos",
    "/api/v1/solicitudes-evento", "/api/v1/demo/establecimientos"]) {
    assert.equal((await enviar("GET", ruta)).estado, 404);
  }
  const operador = Symbol();
  const demo = new ServicioIdentidadDemo({
    guardarCredencialSiCuentaHabilitada: () => true, revocarCredencial: () => false,
    esPropietarioElegible: () => true, buscarCuentaPorCredencial: () => undefined,
  }, operador);
  const emision = demo.emitir(operador, "sintetica");
  assert.equal(emision.estado, "emitida");
  if (emision.estado !== "emitida") throw new Error("Falta credencial demo");
  assert.equal((await enviar("GET", RUTA_SESION, { Authorization: `Bearer ${emision.credencial}` })).estado, 401);
  assert.equal((await enviar("GET", RUTA_SESION, { Cookie: `${COOKIE_SESION}=${emision.credencial}` })).estado, 401);
  const documentado = await iniciar(false, true);
  const spec = JSON.parse((await documentado.enviar("GET", "/openapi.json")).cuerpo);
  assert.deepEqual(Object.keys(spec.paths), [RUTA_SESION]);
});

test("HTTPS R2: alta e inicio cuentan puntos de código Unicode sin truncar", async t => {
  const { iniciar } = await preparar(t);
  const { escribir } = await iniciar(true, true);
  const simbolo = "\u{1F680}";

  for (const [longitud, valida] of [[7, false], [8, true], [128, true], [129, false]] as const) {
    const credenciales = {
      correo: `limite-${longitud}@example.test`,
      contrasena: simbolo.repeat(longitud),
    };
    const alta = await escribir(RUTA_REGISTRO, credenciales);
    assert.equal(alta.estado, valida ? 202 : 400, `alta: ${longitud} puntos de código`);
    const inicio = await escribir(RUTA_SESION, credenciales);
    assert.equal(inicio.estado, valida ? 200 : 400, `inicio: ${longitud} puntos de código`);
    assert.equal(Boolean(inicio.headers["set-cookie"]), valida);
  }

  const exacta = { correo: "exacta@example.test", contrasena: "  abcdé\u{1F680}" };
  assert.equal((await escribir(RUTA_REGISTRO, exacta)).estado, 202);
  assert.equal((await escribir(RUTA_SESION, exacta)).estado, 200);
  assert.equal((await escribir(RUTA_SESION, { ...exacta, contrasena: exacta.contrasena.normalize("NFD") })).estado, 401);
  assert.equal((await escribir(RUTA_REGISTRO, { ...exacta, contrasena: "1234567\uD800" })).estado, 400);
});
