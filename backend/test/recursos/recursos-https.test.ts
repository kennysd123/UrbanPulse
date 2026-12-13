import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { abrirBaseHttps } from "../../src/piloto/infraestructura/base-https.js";
import { MIGRACION_USUARIOS } from "../../src/usuarios/infraestructura/migracion-usuarios.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { MIGRACION_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/migracion-establecimientos.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { ErrorRecursosHttps, GestionRecursosHttps, type PermisoRecurso } from "../../src/recursos/aplicacion/gestion-https.js";
import { MIGRACION_RECURSOS } from "../../src/recursos/infraestructura/migracion-recursos.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m03-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const credenciales = (nombre: string) => ({
  correo: `${nombre}@example.test`,
  contrasena: randomBytes(24).toString("base64url"),
});

function crearUsuarios(db: DatabaseSync) {
  return new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, Date.now, 3_600_000);
}

const datosEst = (categoria: "cancha" | "karaoke" | "salon" | "recreo", nombrePublico = "Local M03") => ({
  nombrePublico,
  categoria,
  ubicacion: { distrito: "ayacucho", direccionCivil: "Jirón M03 100" },
});

const TARIFA_VALIDA = { concepto: "Alquiler hora", montoCentimos: 7500, moneda: "PEN", criterio: "por_hora" } as const;

test("SQLite v3: nueva, actualización v2, FK, copia/restauración, rollback y rechazo de bases incompatibles", async t => {
  const dir = temporal(t);
  const ruta = join(dir, "piloto.sqlite");
  const respaldoV2 = join(dir, "respaldo-v2.sqlite");

  let db = abrirBaseHttps(ruta, [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS]);
  const acceso = crearUsuarios(db);
  const prop = credenciales("prop-v2");
  await acceso.aprovisionar(prop, "propietario", "operador");
  const sesion = await acceso.iniciar(prop);
  assert.ok(sesion);
  const estRepo = new RepositorioEstablecimientosHttps(db);
  const gestionEst = new GestionEstablecimientos(acceso, estRepo, randomUUID);
  const ficha = gestionEst.alta(sesion.token, datosEst("cancha", "Cancha v2"));
  db.close();

  const lectura = new DatabaseSync(ruta, { readOnly: true });
  try { await backup(lectura, respaldoV2); } finally { lectura.close(); }

  assert.throws(() => abrirBaseHttps(ruta, [
    MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS, "CREATE TABLE fallida(x); SELECT * FROM inexistente",
  ]));
  db = abrirBaseHttps(ruta, [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS]);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 2);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='fallida'").get(), undefined);
  assert.equal(new GestionEstablecimientos(crearUsuarios(db), new RepositorioEstablecimientosHttps(db), randomUUID)
    .propia(ficha.establecimientoId, sesion.principal.usuarioId).nombrePublico, "Cancha v2");
  db.close();

  const v3 = [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS, MIGRACION_RECURSOS];
  db = abrirBaseHttps(ruta, v3);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 3);
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.deepEqual(crearUsuarios(db).resolverPrincipal(sesion.token), { estado: "autenticado", principal: sesion.principal });
  assert.equal(new RepositorioEstablecimientosHttps(db).propia(ficha.establecimientoId, sesion.principal.usuarioId)?.nombrePublico, "Cancha v2");
  assert.throws(() => db.exec(
    "INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo) VALUES ('r1','inexistente','X','gras_sintetico',0)",
  ));
  db.close();

  assert.throws(() => abrirBaseHttps(ruta, [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS]), /Versión/);
  copyFileSync(respaldoV2, ruta);
  db = abrirBaseHttps(ruta, [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS]);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 2);
  assert.equal(crearUsuarios(db).resolverPrincipal(sesion.token).estado, "autenticado");
  db.close();

  const nueva = abrirBaseHttps(join(dir, "nueva-v3.sqlite"), v3);
  assert.equal(nueva.prepare("PRAGMA user_version").get()?.user_version, 3);
  assert.equal(nueva.prepare("SELECT count(*) AS n FROM recursos").get()?.n, 0);
  nueva.close();

  const ajena = join(dir, "demo.sqlite");
  const demo = new DatabaseSync(ajena);
  demo.exec("CREATE TABLE demo_recursos_establecimiento(recurso_id TEXT)");
  demo.close();
  const antes = readFileSync(ajena);
  assert.throws(() => abrirBaseHttps(ajena), /ajena/);
  assert.deepEqual(readFileSync(ajena), antes);
});

test("M03 aplicación y unidad atómica: revalidación, rollback, modalidad incompatible y concurrencia", async t => {
  const dir = temporal(t);
  const db = abrirBaseHttps(join(dir, "atomico.sqlite"));
  try {
    const acceso = crearUsuarios(db);
  const prop = credenciales("titular");
  await acceso.aprovisionar(prop, "propietario", "operador");
  const admin = credenciales("admin");
  await acceso.aprovisionar(admin, "administrador", "operador");
  const sProp = await acceso.iniciar(prop);
  const sAdmin = await acceso.iniciar(admin);
  assert.ok(sProp && sAdmin);

  const estRepo = new RepositorioEstablecimientosHttps(db);
  const gestionEst = new GestionEstablecimientos(acceso, estRepo, randomUUID);
  const ficha = gestionEst.alta(sProp.token, datosEst("cancha"));

  let denegarPermiso: PermisoRecurso | undefined;
  const gestionRec = new GestionRecursosHttps(
    acceso,
    estRepo,
    new RepositorioRecursosHttps(db),
    randomUUID,
    (_u, p) => p !== denegarPermiso,
  );

  const creado = gestionRec.alta(sProp.token, ficha.establecimientoId, { nombre: "Cancha 1", capacidadReferencial: 10 });
  assert.equal(creado.recurso.activo, false);
  assert.equal(creado.recurso.modalidad, "gras_sintetico");

  // Pérdida de permiso
  denegarPermiso = "recursos:editar";
  assert.throws(
    () => gestionRec.editar(sProp.token, ficha.establecimientoId, creado.recurso.recursoId, { nombre: "No" }),
    { estado: 403 } satisfies Partial<ErrorRecursosHttps>,
  );
  denegarPermiso = undefined;

  // Trigger de fallo -> rollback completo
  db.exec("CREATE TRIGGER falla_edicion BEFORE UPDATE ON recursos BEGIN SELECT RAISE(ABORT, 'fixture'); END");
  assert.throws(() => gestionRec.editar(sProp.token, ficha.establecimientoId, creado.recurso.recursoId, { nombre: "Fallido" }));
  db.exec("DROP TRIGGER falla_edicion");
  assert.equal(gestionRec.detalle(sProp.token, ficha.establecimientoId, creado.recurso.recursoId).recurso.nombre, "Cancha 1");

  // Modalidad persistida incompatible: lectura 200, mutación y desactivación 409 modalidad_incompatible
  db.prepare("UPDATE recursos SET modalidad = 'karaoke_box' WHERE id = ?").run(creado.recurso.recursoId);
  assert.equal(gestionRec.detalle(sProp.token, ficha.establecimientoId, creado.recurso.recursoId).recurso.modalidad, "karaoke_box");
  for (const op of [
    () => gestionRec.editar(sProp.token, ficha.establecimientoId, creado.recurso.recursoId, { nombre: "X" }),
    () => gestionRec.activar(sProp.token, ficha.establecimientoId, creado.recurso.recursoId),
    () => gestionRec.desactivar(sProp.token, ficha.establecimientoId, creado.recurso.recursoId),
  ]) {
    assert.throws(op, { estado: 409, codigo: "modalidad_incompatible" } satisfies Partial<ErrorRecursosHttps>);
  }
  db.prepare("UPDATE recursos SET modalidad = 'gras_sintetico' WHERE id = ?").run(creado.recurso.recursoId);

  // Pérdida de vínculo antes de escribir -> 404
  const otroEst = gestionEst.alta(sProp.token, datosEst("salon", "Salón temporal"));
  const otroRec = gestionRec.alta(sProp.token, otroEst.establecimientoId, { nombre: "Salón 1" });
  db.prepare("DELETE FROM establecimientos_titularidad WHERE establecimiento_id = ?").run(otroEst.establecimientoId);
  assert.throws(
    () => gestionRec.activar(sProp.token, otroEst.establecimientoId, otroRec.recurso.recursoId),
    { estado: 404 } satisfies Partial<ErrorRecursosHttps>,
  );

  // Revocación de sesión antes de escribir -> 401
  const sTemp = await acceso.iniciar(prop);
  assert.ok(sTemp);
  acceso.cerrar(sTemp.token);
  assert.throws(
    () => gestionRec.activar(sTemp.token, ficha.establecimientoId, creado.recurso.recursoId),
    { estado: 401 } satisfies Partial<ErrorRecursosHttps>,
  );
  } finally {
    if (db.isOpen) db.close();
  }
});

test("HTTPS real M03: 6 operaciones, 4 categorías, paginación, retirada, concurrencia, OpenAPI y aislamiento", async t => {
  const dir = temporal(t);
  const ruta = join(dir, "piloto.sqlite");
  const clave = join(dir, "key.pem");
  const cert = join(dir, "cert.pem");
  const config = join(dir, "openssl.cnf");
  writeFileSync(config, "[req]\ndistinguished_name = dn\n[dn]\n");
  assert.equal(spawnSync("openssl", [
    "req", "-config", config, "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", clave, "-out", cert,
  ], { stdio: "ignore", windowsHide: true }).status, 0);

  const reserva = createServer().listen(0, "127.0.0.1");
  await once(reserva, "listening");
  const addr = reserva.address();
  if (!addr || typeof addr === "string") throw new Error("Puerto ausente");
  const port = addr.port;
  await new Promise<void>(ok => reserva.close(() => ok()));

  const origen = `https://127.0.0.1:${port}`;
  const ca = readFileSync(cert);
  const app = fileURLToPath(new URL("../../src/main.js", import.meta.url));
  const env = {
    ...process.env,
    URBANPULSE_USUARIOS_SQLITE: ruta,
    URBANPULSE_USUARIOS_DOCS: "1",
    URBANPULSE_USUARIOS_ORIGEN: origen,
    URBANPULSE_USUARIOS_TLS_CLAVE: clave,
    URBANPULSE_USUARIOS_TLS_CERT: cert,
    URBANPULSE_USUARIOS_PUERTO: String(port),
  };
  delete (env as NodeJS.ProcessEnv).URBANPULSE_USUARIOS_REGISTRO;

  const cuentas = [credenciales("prop-a"), credenciales("prop-b"), credenciales("admin")];
  cuentas.forEach(({ correo, contrasena }, i) => {
    const p = spawnSync(process.execPath, [app, "--aprovisionar", i === 2 ? "administrador" : "propietario", correo], {
      env, input: contrasena, encoding: "utf8", windowsHide: true,
    });
    assert.equal(p.status, 0);
  });

  const proceso = spawn(process.execPath, [app], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  const salida = once(proceso, "exit");
  let listo = false;
  proceso.stdout.setEncoding("utf8").on("data", s => { if (s.includes(origen)) listo = true; });
  proceso.stderr.resume();

  const enviar = (
    method: string, path: string, cookie?: string, body?: unknown,
    origin = origen, tipo = "application/json", extraHeaders: Record<string, string> = {},
  ) => new Promise<{ status: number | undefined; headers: import("node:http").IncomingHttpHeaders; data: string }>((ok, fail) => {
    const req = request(origen + path, {
      method, ca, agent: false,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(origin ? { Origin: origin } : {}),
        ...(body !== undefined ? { "Content-Type": tipo } : {}),
        ...extraHeaders,
      },
    }, res => {
      let data = "";
      res.setEncoding("utf8").on("data", s => { data += s; });
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, data }));
      res.on("error", fail);
    });
    req.on("error", fail);
    req.setTimeout(8000, () => req.destroy(new Error("Plazo HTTPS")));
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });

  try {
    for (let i = 0; i < 120 && !listo && proceso.exitCode === null; i++) await esperar(50);
    assert.ok(listo, "Servidor HTTPS disponible");

    const cookies: string[] = [];
    for (const cuenta of cuentas) {
      const login = await enviar("POST", "/api/v1/usuarios/sesion", undefined, cuenta);
      assert.equal(login.status, 200);
      cookies.push((login.headers["set-cookie"]?.[0] ?? "").split(";")[0]);
    }
    const [a, b, admin] = cookies;

    const estProp = "/api/v1/propietario/establecimientos";
    const estAdmin = "/api/v1/admin/establecimientos";
    const estPub = "/api/v1/establecimientos";

    // Crear 4 establecimientos en las 4 categorías para prop A
    const categorias = [
      ["cancha", "gras_sintetico"],
      ["karaoke", "karaoke_box"],
      ["salon", "salon"],
      ["recreo", "recreo"],
    ] as const;
    const estIds: Record<string, string> = {};
    for (const [cat] of categorias) {
      const r = await enviar("POST", estProp, a, datosEst(cat, `Local ${cat}`));
      assert.equal(r.status, 201);
      estIds[cat] = JSON.parse(r.data).establecimientoId;
    }

    const baseCancha = `${estProp}/${estIds.cancha}/recursos`;

    // 401 sin sesión y con Bearer demo, 403 admin u origen ajeno, 405 Allow, 413, 415, cabeceras de identidad
    const sinSesion = await enviar("GET", baseCancha);
    assert.equal(sinSesion.status, 401);
    assert.equal(sinSesion.headers["www-authenticate"], 'Session realm="UrbanPulse"');
    assert.equal(sinSesion.headers["cache-control"], "no-store");
    assert.equal((await enviar("GET", baseCancha, undefined, undefined, origen, "application/json", {
      Authorization: "Bearer " + "x".repeat(43),
    })).status, 401);
    assert.equal((await enviar("GET", baseCancha, admin)).status, 403);
    assert.equal((await enviar("POST", baseCancha, a, { nombre: "X" }, "https://ajeno.example.test")).status, 403);
    assert.equal((await enviar("POST", baseCancha, a, { nombre: "X" }, "")).status, 403);
    const metodoInvalido = await enviar("DELETE", baseCancha, a);
    assert.equal(metodoInvalido.status, 405);
    assert.equal(metodoInvalido.headers.allow, "GET, POST");
    assert.equal((await enviar("POST", baseCancha, a, { nombre: "X" }, origen, "text/plain")).status, 415);
    assert.equal((await enviar("POST", baseCancha, a, { nombre: "x".repeat(65536) })).status, 413);
    assert.equal((await enviar("GET", baseCancha, a, undefined, origen, "application/json", { "x-titular-id": "otro" })).status, 400);

    // 404 neutral para inexistente y ajeno
    const ajeno = await enviar("GET", baseCancha, b);
    const inexistente = await enviar("GET", `${estProp}/no-existe/recursos`, a);
    assert.equal(ajeno.status, 404);
    assert.equal(ajeno.data, inexistente.data);

    // Lista vacía
    const vacio = await enviar("GET", baseCancha, a);
    assert.equal(vacio.status, 200);
    assert.deepEqual(JSON.parse(vacio.data), {
      recursos: [],
      navegacion: { limite: 20, desplazamiento: 0, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false },
    });

    // Alta en las 4 categorías + rechazo de campos protegidos/inválidos
    for (const bad of [
      {},
      { nombre: "   " },
      { nombre: "Cancha", modalidad: "gras_sintetico" },
      { nombre: "Cancha", recursoId: "id-manual" },
      { nombre: "Cancha", establecimientoId: estIds.cancha },
      { nombre: "Cancha", propietarioId: "u1" },
      { nombre: "Cancha", activo: false },
      { nombre: "Cancha", extra: 1 },
      { nombre: "Cancha", capacidadReferencial: 0 },
      { nombre: "Cancha", capacidadReferencial: null },
      { nombre: "Cancha", tarifaReferencial: { ...TARIFA_VALIDA, moneda: "USD" } },
    ]) {
      assert.equal((await enviar("POST", baseCancha, a, bad)).status, 400);
    }

    const recursosPorCat: Record<string, string> = {};
    for (const [cat, mod] of categorias) {
      const base = `${estProp}/${estIds[cat]}/recursos`;
      const alta = await enviar("POST", base, a, {
        nombre: `  Recurso ${cat}  `,
        capacidadReferencial: 12,
        tarifaReferencial: TARIFA_VALIDA,
      });
      assert.equal(alta.status, 201);
      assert.equal(alta.headers["cache-control"], "no-store");
      const cuerpo = JSON.parse(alta.data);
      assert.equal(cuerpo.recurso.modalidad, mod);
      assert.equal(cuerpo.recurso.activo, false);
      assert.equal(cuerpo.recurso.nombre, `Recurso ${cat}`);
      assert.equal(alta.headers.location, `${base}/${cuerpo.recurso.recursoId}`);
      recursosPorCat[cat] = cuerpo.recurso.recursoId;
    }

    // Asociación cruzada -> mismo 404
    const cruzado = await enviar("GET", `${baseCancha}/${recursosPorCat.karaoke}`, a);
    const recAusente = await enviar("GET", `${baseCancha}/rec-ausente`, a);
    assert.equal(cruzado.status, 404);
    assert.equal(cruzado.data, recAusente.data);

    // Segundo recurso en cancha para probar paginación determinista
    const alta2 = await enviar("POST", baseCancha, a, { nombre: "Cancha 2" });
    assert.equal(alta2.status, 201);
    const id2 = JSON.parse(alta2.data).recurso.recursoId;
    const ordenados = [recursosPorCat.cancha, id2].sort();

    const p1 = await enviar("GET", `${baseCancha}?limite=1&desplazamiento=0`, a);
    assert.equal(p1.status, 200);
    const j1 = JSON.parse(p1.data);
    assert.equal(j1.recursos.length, 1);
    assert.equal(j1.recursos[0].recursoId, ordenados[0]);
    assert.equal(j1.navegacion.hayMas, true);
    assert.equal(j1.navegacion.siguienteDesplazamiento, 1);
    const p2 = await enviar("GET", `${baseCancha}?limite=1&desplazamiento=1`, a);
    assert.equal(JSON.parse(p2.data).recursos[0].recursoId, ordenados[1]);
    assert.equal(JSON.parse(p2.data).navegacion.hayMas, false);
    assert.equal((await enviar("GET", `${baseCancha}?limite=0`, a)).status, 400);
    assert.equal((await enviar("GET", `${baseCancha}?limite=1&limite=2`, a)).status, 400);
    assert.equal((await enviar("GET", `${baseCancha}?otro=1`, a)).status, 400);

    // Activación concurrente -> exactamente un cambioAplicado=true y uno false
    const actUrl = `${baseCancha}/${recursosPorCat.cancha}/activar`;
    const carrera = await Promise.all([enviar("POST", actUrl, a), enviar("POST", actUrl, a)]);
    assert.deepEqual(carrera.map(r => r.status), [200, 200]);
    assert.deepEqual(carrera.map(r => JSON.parse(r.data).cambioAplicado).sort(), [false, true]);
    assert.equal(JSON.parse(carrera[0].data).recurso.activo, true);

    // Desactivar activo -> 409 compromisos_no_acreditados; desactivar inactivo -> 200 cambioAplicado=false
    const desActivo = await enviar("POST", `${baseCancha}/${recursosPorCat.cancha}/desactivar`, a);
    assert.equal(desActivo.status, 409);
    assert.equal(JSON.parse(desActivo.data).error, "compromisos_no_acreditados");
    const desInactivo = await enviar("POST", `${baseCancha}/${id2}/desactivar`, a);
    assert.equal(desInactivo.status, 200);
    assert.equal(JSON.parse(desInactivo.data).cambioAplicado, false);

    // PATCH: omisión conserva, null limpia, conserva activo/modalidad/ID
    const patch = await enviar("PATCH", `${baseCancha}/${recursosPorCat.cancha}`, a, {
      nombre: "Cancha Renovada",
      capacidadReferencial: null,
    });
    assert.equal(patch.status, 200);
    const editado = JSON.parse(patch.data).recurso;
    assert.equal(editado.nombre, "Cancha Renovada");
    assert.equal(editado.activo, true);
    assert.equal(editado.modalidad, "gras_sintetico");
    assert.equal(Object.hasOwn(editado, "capacidadReferencial"), false);
    assert.deepEqual(editado.tarifaReferencial, TARIFA_VALIDA);
    assert.equal((await enviar("PATCH", `${baseCancha}/${recursosPorCat.cancha}`, a, {})).status, 400);

    // R2: la ficha publicada proyecta solo gras activo y omite datos referenciales privados.
    assert.equal((await enviar("PATCH", `${estAdmin}/${estIds.cancha}/estado-publicacion`, admin, {
      estadoEsperado: "borrador", estadoPublicacion: "publicado",
    })).status, 200);
    const fichaPub = await enviar("GET", `${estPub}/${estIds.cancha}`);
    assert.equal(fichaPub.status, 200);
    assert.deepEqual(JSON.parse(fichaPub.data).establecimiento.recursos, [{
      recursoId: recursosPorCat.cancha, nombre: "Cancha Renovada", modalidad: "gras_sintetico",
      fotografias: [], // ADM01-E: ampliación aditiva de la ficha con la galería pública del recurso.
    }]);

    // Retirar establecimiento M02 -> lectura M03 200, mutaciones/acciones 409 establecimiento_retirado (incluso sobre inactivo/activo)
    assert.equal((await enviar("PATCH", `${estAdmin}/${estIds.cancha}/estado-publicacion`, admin, {
      estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Cierre temporal",
    })).status, 200);
    assert.equal((await enviar("GET", baseCancha, a)).status, 200);
    assert.equal((await enviar("GET", `${baseCancha}/${recursosPorCat.cancha}`, a)).status, 200);
    for (const reqRet of [
      enviar("POST", baseCancha, a, { nombre: "Nuevo" }),
      enviar("PATCH", `${baseCancha}/${recursosPorCat.cancha}`, a, { nombre: "X" }),
      enviar("POST", `${baseCancha}/${recursosPorCat.cancha}/activar`, a),
      enviar("POST", `${baseCancha}/${id2}/desactivar`, a),
    ]) {
      const r = await reqRet;
      assert.equal(r.status, 409);
      assert.equal(JSON.parse(r.data).error, "establecimiento_retirado");
    }

    // OBS02: Competencia real M02 retirada vs M03 mutación (órdenes A y B)
    // Orden B: mutación M03 confirma primero y retirada M02 conserva recursos y actividad
    const baseKaraoke = `${estProp}/${estIds.karaoke}/recursos`;
    assert.equal((await enviar("PATCH", `${estAdmin}/${estIds.karaoke}/estado-publicacion`, admin, {
      estadoEsperado: "borrador", estadoPublicacion: "publicado",
    })).status, 200);
    const actKaraoke = await enviar("POST", `${baseKaraoke}/${recursosPorCat.karaoke}/activar`, a);
    assert.equal(actKaraoke.status, 200);
    assert.equal(JSON.parse(actKaraoke.data).recurso.activo, true);
    const retKaraoke = await enviar("PATCH", `${estAdmin}/${estIds.karaoke}/estado-publicacion`, admin, {
      estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Orden B",
    });
    assert.equal(retKaraoke.status, 200);
    const consultaPostRet = await enviar("GET", `${baseKaraoke}/${recursosPorCat.karaoke}`, a);
    assert.equal(consultaPostRet.status, 200);
    assert.equal(JSON.parse(consultaPostRet.data).recurso.activo, true);
    assert.equal((await enviar("GET", `${estPub}/${estIds.karaoke}`)).status, 404);

    // Carrera concurrente real entre retirada M02 y edición M03 sobre salon publicado
    const baseSalon = `${estProp}/${estIds.salon}/recursos`;
    assert.equal((await enviar("PATCH", `${estAdmin}/${estIds.salon}/estado-publicacion`, admin, {
      estadoEsperado: "borrador", estadoPublicacion: "publicado",
    })).status, 200);
    const [resRetSalon, resEditSalon] = await Promise.all([
      enviar("PATCH", `${estAdmin}/${estIds.salon}/estado-publicacion`, admin, {
        estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Carrera M02-M03",
      }),
      enviar("PATCH", `${baseSalon}/${recursosPorCat.salon}`, a, { nombre: "Salón concurrente" }),
    ]);
    assert.equal(resRetSalon.status, 200);
    assert.ok([200, 409].includes(resEditSalon.status!));
    if (resEditSalon.status === 409) {
      assert.equal(JSON.parse(resEditSalon.data).error, "establecimiento_retirado");
    }
    assert.equal((await enviar("GET", `${baseSalon}/${recursosPorCat.salon}`, a)).status, 200);

    // OBS04: M03 no captura las rutas todavía fuera del perfil HTTPS
    for (const rutaFutura of [
      `${baseCancha}/${recursosPorCat.cancha}/horarios`,
      `${baseCancha}/${recursosPorCat.cancha}/revisiones`,
      `${estPub}/${estIds.cancha}/disponibilidad`,
      "/api/v1/reservas",
    ]) {
      assert.equal((await enviar("GET", rutaFutura, a)).status, 404);
    }

    // OpenAPI combinado + exclusión de demo
    assert.equal((await enviar("GET", "/api/v1/demo/establecimientos")).status, 404);
    const docResp = await enviar("GET", "/openapi.json");
    assert.equal(docResp.status, 200);
    const api = JSON.parse(docResp.data);
    assert.equal((await enviar("GET", "/docs")).status, 200);
    assert.equal(Object.hasOwn(api.paths, "/api/v1/usuarios/registro"), false);
    const operaciones = Object.values(api.paths as Record<string, Record<string, { tags?: string[] }>>)
      .flatMap(ruta => Object.values(ruta));
    const decision = api.paths["/api/v1/admin/establecimientos/{establecimientoId}/correcciones-ubicacion/{solicitudId}"];
    assert.deepEqual(Object.keys(decision), ["patch"]);
    assert.equal(decision.patch.operationId, "resolverCorreccionUbicacion");
    const m02 = operaciones.filter(operacion => operacion.tags?.includes("Establecimientos"));
    assert.ok(m02.includes(decision.patch));
    assert.equal(m02.filter(op => op !== decision.patch).length, 9);
    assert.equal(operaciones.filter(operacion => operacion.tags?.includes("Recursos")).length, 6);
    assert.ok(api.paths[`${estProp}/{establecimientoId}/recursos`].post.responses["201"].headers.Location);
    assert.ok(api.paths[`${estProp}/{establecimientoId}/recursos/{recursoId}/desactivar`].post.responses["409"].content["application/json"].examples.compromisos_no_acreditados);
  } finally {
    if (proceso.exitCode === null) proceso.kill();
    await salida;
  }
});
