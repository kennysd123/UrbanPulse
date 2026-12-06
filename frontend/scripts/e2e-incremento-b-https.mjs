import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { dirname, extname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = resolve(__dirname, "..");
const REPO_ROOT = resolve(FRONTEND_DIR, "..");
const FRONTEND_DIST = resolve(FRONTEND_DIR, "dist");

const RUNTIME_DIR = process.env.URBANPULSE_E2E_RUNTIME_DIR || "D:/UrbanPulse-Worktrees/_runtime/Incremento-B-Frontend";
const BACKEND_DIST = pathToFileURL(process.env.URBANPULSE_BACKEND_DIST || join(RUNTIME_DIR, "backend-dist")).href;
const EVIDENCES_DIR = join(RUNTIME_DIR, "evidencias");
const CHROME = process.env.CHROME_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const TLS_KEY = process.env.URBANPULSE_TLS_KEY || "D:/UrbanPulse-Worktrees/_runtime/A4/local-startup/server.key.pem";
const TLS_CERT = process.env.URBANPULSE_TLS_CERT || "D:/UrbanPulse-Worktrees/_runtime/A4/local-startup/server.cert.pem";
const DB_PATH = join(RUNTIME_DIR, "e2e-v7.sqlite");
const CHROME_PROFILE = join(RUNTIME_DIR, "chrome-e2e-profile");
const CHROME_CACHE = join(RUNTIME_DIR, "chrome-cache");

mkdirSync(EVIDENCES_DIR, { recursive: true });
mkdirSync(CHROME_CACHE, { recursive: true });
rmSync(DB_PATH, { force: true });
rmSync(`${DB_PATH}-wal`, { force: true });
rmSync(`${DB_PATH}-shm`, { force: true });
rmSync(CHROME_PROFILE, { recursive: true, force: true });
mkdirSync(CHROME_PROFILE, { recursive: true });

const { abrirBaseHttps, MIGRACIONES_HTTPS_V7 } = await import(`${BACKEND_DIST}/src/piloto/infraestructura/base-https.js`);
const { AccesoUsuarios } = await import(`${BACKEND_DIST}/src/usuarios/aplicacion/acceso-usuarios.js`);
const { RepositorioAccesoSql } = await import(`${BACKEND_DIST}/src/usuarios/infraestructura/repositorio-acceso-sql.js`);
const { SecretosUsuarios } = await import(`${BACKEND_DIST}/src/usuarios/infraestructura/secretos-acceso.js`);
const { COOKIE_SESION, crearHttpUsuarios } = await import(`${BACKEND_DIST}/src/usuarios/presentacion/http-usuarios.js`);
const { GestionEstablecimientos } = await import(`${BACKEND_DIST}/src/establecimientos/aplicacion/gestion-https.js`);
const { RepositorioEstablecimientosHttps } = await import(`${BACKEND_DIST}/src/establecimientos/infraestructura/repositorio-establecimientos-https.js`);
const { crearHttpEstablecimientos } = await import(`${BACKEND_DIST}/src/establecimientos/presentacion/http-establecimientos-https.js`);
const { GestionRecursosHttps } = await import(`${BACKEND_DIST}/src/recursos/aplicacion/gestion-https.js`);
const { RepositorioRecursosHttps } = await import(`${BACKEND_DIST}/src/recursos/infraestructura/repositorio-recursos-https.js`);
const { crearHttpRecursos } = await import(`${BACKEND_DIST}/src/recursos/presentacion/http-recursos-https.js`);
const { AutoridadPilotoM04 } = await import(`${BACKEND_DIST}/src/disponibilidad/infraestructura/autoridad-piloto-m04.js`);
const { huellaJson } = await import(`${BACKEND_DIST}/src/disponibilidad/infraestructura/identidad-base-disponibilidad.js`);
const { revisionTitularDe } = await import(`${BACKEND_DIST}/src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js`);
const { componerInicioComercialGras } = await import(`${BACKEND_DIST}/src/reservas/infraestructura/composicion-inicio-gras.js`);

const db = abrirBaseHttps(DB_PATH, MIGRACIONES_HTTPS_V7);
const ahoraMs = Date.now();
const mananaLima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date(ahoraMs + 86_400_000));
const pasadoLima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date(ahoraMs + 2 * 86_400_000));

const estId = "est-e2e-01";
const est2Id = "est-e2e-02";
const recId = "gras-e2e-01";
const propId = "prop-e2e-01";
const propOtherId = "prop-e2e-02";
const cli1Id = "cli-e2e-01";
const cli2Id = "cli-e2e-02";
const cliBothId = "cli-both-01";

for (const [id, mail, roles] of [
  [propId, "prop1@e2e.test", ["propietario"]],
  [propOtherId, "prop2@e2e.test", ["propietario"]],
  [cli1Id, "cli1@e2e.test", ["cliente"]],
  [cli2Id, "cli2@e2e.test", ["cliente"]],
  [cliBothId, "both@e2e.test", ["cliente", "propietario"]],
]) {
  db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)").run(id, mail, ahoraMs);
  for (const rol of roles) {
    db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, ?)").run(id, rol);
  }
}

db.prepare(`INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
  VALUES (?, 'Complejo Deportivo Huamanga', 'cancha', 'ayacucho', 'Av. Independencia 240', -13.16, -74.22, 'publicado', NULL, 0)`).run(estId);
db.prepare(`INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
  VALUES (?, ?, ?, 'alta-https', ?, ?)`).run(estId, propId, estId, propId, ahoraMs);

db.prepare(`INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
  VALUES (?, 'Complejo Anexo San Juan', 'cancha', 'san_juan_bautista', 'Jr. Libertad 110', -13.17, -74.21, 'publicado', NULL, 0)`).run(est2Id);
db.prepare(`INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
  VALUES (?, ?, ?, 'alta-https', ?, ?)`).run(est2Id, propId, est2Id, propId, ahoraMs);

db.prepare(`INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo) VALUES (?, ?, 'Cancha Principal', 'gras_sintetico', 1)`).run(recId, estId);

const semana = JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((d) => ({
  diaSemana: d,
  intervalos: [{ horaApertura: "06:00", horaCierre: "23:00", diaSiguiente: false }],
})));
db.prepare(`INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
  VALUES ('hor-e2e-1', ?, '2026-12-01', ?, ?, ?, NULL)`).run(estId, semana, propId, ahoraMs);
db.prepare(`INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES (?, 'hor-e2e-1')`).run(estId);
db.prepare(`INSERT INTO cf01_unidades (id, establecimiento_id) VALUES ('unidad-e2e-1', ?)`).run(estId);
const asignaciones = JSON.stringify([{ recursoId: recId, unidades: ["unidad-e2e-1"] }]);
db.prepare(`INSERT INTO cf01_espacio (establecimiento_id, revision, desde, asignaciones, huella_propuesta, actor, registrada_en)
  VALUES (?, 1, ?, ?, ?, ?, ?)`).run(estId, ahoraMs - 86_400_000, asignaciones, huellaJson(asignaciones), propId, ahoraMs);

const revTit = revisionTitularDe({ establecimiento_id: estId, titular_id: propId, referencia: estId, origen: "alta-https", actor: propId, fecha: ahoraMs });
db.prepare(`INSERT INTO m02_a_politicas_gras (establecimiento_id, revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms)
  VALUES (?, 1, ?, NULL, ?, ?, ?)`).run(estId, ahoraMs - 86_400_000, JSON.stringify({
    v: 1, revisionTitular: revTit, modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 },
    franjas: [
      { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
      { tipo: "nocturna", inicioHora: "18:00", finHora: "23:00", cruceMedianoche: false, tarifaCentimos: 10000 },
    ],
  }), propId, ahoraMs);
db.prepare(`INSERT INTO m03_a_configuraciones_gras (recurso_id, revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms)
  VALUES (?, 1, ?, NULL, ?, ?, ?)`).run(recId, ahoraMs - 86_400_000, JSON.stringify({ v: 1, modalidadPago: null, adelanto: null, franjas: null }), propId, ahoraMs);

const politicaObs = { entorno: "piloto-e2e-b", revisionOperativa: "rev-e2e-01", operadores: [{ principal: "op-e2e", referencia: "ref-e2e" }] };
const instancia = db.prepare("SELECT instancia FROM disponibilidad_instancia WHERE unica = 1").get().instancia;
const autoridadM04 = new AutoridadPilotoM04(db, "comp-e2e-b", () => politicaObs);
autoridadM04.emitir("op-e2e", {
  instancia, entorno: politicaObs.entorno, establecimientoId: estId, incluirNuevosRecursos: false,
  venceEn: ahoraMs + 7 * 86_400_000, alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "todas-las-unidades",
  aislamiento: "piloto-sqlite", evidenciaImportaciones: "sin-importacion", inventarioFuentes: "cf01,m04,m05,m08",
  fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta", evidencia: "estado-cubierta" }],
});

const secretos = new SecretosUsuarios();
const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, Date.now, 3_600_000);
const crearTok = (uid) => {
  const t = secretos.emitirToken();
  db.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en, revocada_en) VALUES (?, ?, ?, ?, NULL)")
    .run(secretos.huellaToken(t), uid, ahoraMs, ahoraMs + 3_600_000);
  return t;
};
const tokCli1 = crearTok(cli1Id);
const tokCli2 = crearTok(cli2Id);
const tokProp = crearTok(propId);
const tokPropOther = crearTok(propOtherId);
const tokBoth = crearTok(cliBothId);

let evtSeq = 0;
const proveedorAislado = {
  async iniciar(ref) {
    evtSeq += 1;
    return {
      tipo: "acreditado",
      evidencia: {
        proveedor: "doble-e2e", entorno: "piloto", eventoId: `evt-e2e-${evtSeq}`,
        pagoId: `pago-${ref.intentoId}`, correlacion: ref.correlacion, estado: "aprobado_verificado",
        operacionId: ref.operacionId, receptorId: ref.receptorId, importeCentimos: ref.importeCentimos, moneda: ref.moneda,
      },
    };
  },
  async consultar(ref) { return this.iniciar(ref); },
  async verificarNotificacion() { return { tipo: "incierto" }; },
};

const PORT = 8449;
const ORIGIN = `https://127.0.0.1:${PORT}`;
const comp = componerInicioComercialGras({
  db, acceso, secretos, origen: ORIGIN, autoridadM04, claveReferenciaOpaca: randomBytes(32),
  proveedorPagos: proveedorAislado, ambientePagos: { proveedor: "doble-e2e", entorno: "piloto" },
});
const atenderUsuarios = crearHttpUsuarios(acceso, undefined, ORIGIN, false);
// FE-B01: Real M02 and M03 HTTP adapters from backend composition
const repoEst = new RepositorioEstablecimientosHttps(db);
const gestionEst = new GestionEstablecimientos(acceso, repoEst, randomUUID, () => Date.now());
const atenderEstablecimientos = crearHttpEstablecimientos(gestionEst, ORIGIN);
const gestionRec = new GestionRecursosHttps(acceso, repoEst, new RepositorioRecursosHttps(db), randomUUID);
const atenderRecursos = crearHttpRecursos(gestionRec, ORIGIN);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

// TLS bypass strictly isolated inside this local E2E test harness
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const srv = createServer({ key: readFileSync(TLS_KEY), cert: readFileSync(TLS_CERT), minVersion: "TLSv1.2" }, async (req, res) => {
  const urlPath = (req.url ?? "/").split("?")[0];
  if (urlPath.startsWith("/api/")) {
    if (!comp.atenderCondicionesGras(req, res)
      && !await comp.atenderOperacionGrasB(req, res)
      && !await comp.atenderOperacionesGras(req, res)
      && !await comp.atenderReservasGras(req, res)
      && !await atenderRecursos(req, res)
      && !await atenderEstablecimientos(req, res)) {
      await atenderUsuarios(req, res);
    }
    return;
  }
  let filePath = resolve(FRONTEND_DIST, urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, ""));
  if (!existsSync(filePath) || extname(filePath) === "") {
    filePath = resolve(FRONTEND_DIST, "index.html");
  }
  const ext = extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream", "Cache-Control": "no-store" });
  res.end(readFileSync(filePath));
});
await new Promise((r) => srv.listen(PORT, "127.0.0.1", r));

const actorCli1 = await comp.autenticarActor(tokCli1);
async function crearYConfirmar(fecha, hora, opcion, key) {
  const clave = `g1.${recId}.${fecha}.${String(hora).padStart(2, "0")}`;
  const cond = comp.coordinador.leer((c) => comp.cf02.consultar(c, { recursoId: recId, fecha, clavesDeBloque: [clave], opcion }));
  assert.equal(cond.ok && cond.valor.cobertura === "Libre", true, `cond ${clave}: ${JSON.stringify(cond)}`);
  const ini = await comp.operacionesM05.iniciar(actorCli1, key, {
    establecimientoId: estId, recursoId: recId, clavesDeBloque: [clave], opcion,
    condicionesVersion: cond.valor.condicionesVersion,
  });
  assert.equal(ini.ok, true, `ini ${clave}: ${JSON.stringify(ini)}`);
  const op = ini.valor.operacion ?? ini.valor;
  const idA3 = { procesoId: op.procesoId, retencionId: op.retencionId, obligacionId: op.obligacionId, operacionId: op.operacionId };
  const intentoId = await comp.continuidadM08.despachar(actorCli1, idA3, `desp-${key}`);
  await comp.continuidadM08.recuperar(actorCli1, idA3, intentoId);
  const confResp = await fetch(`${ORIGIN}/api/v1/operaciones-gras/${encodeURIComponent(op.procesoId)}/confirmacion`, {
    method: "POST",
    headers: { Cookie: `${COOKIE_SESION}=${tokCli1}` },
  });
  assert.equal(confResp.status, 201, `conf ${clave}: status=${confResp.status}`);
  const confJson = await confResp.json();
  db.prepare("UPDATE m05_a_retenciones_gras SET adquirida_en_ms = ?, vence_en_ms = ? WHERE proceso_id = ?").run(ahoraMs - 700_000, ahoraMs - 100_000, op.procesoId);
  return { procesoId: op.procesoId, reservaId: confJson.reservaId, obligacionId: op.obligacionId };
}

const rAdelanto = await crearYConfirmar(mananaLima, 8, "adelanto", "e2e-key-00000001");
const rTotal = await crearYConfirmar(mananaLima, 19, "total", "e2e-key-00000002");
const horasManana = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21];
for (let i = 0; i < horasManana.length; i++) {
  await crearYConfirmar(mananaLima, horasManana[i], "adelanto", `e2e-key-m-${String(i).padStart(6, "0")}`);
}
const horasPasado = [8, 9, 10, 11, 12, 13, 14, 15];
for (let i = 0; i < horasPasado.length; i++) {
  await crearYConfirmar(pasadoLima, horasPasado[i], "total", `e2e-key-p-${String(i).padStart(6, "0")}`);
}

const rNoVerif = await crearYConfirmar(pasadoLima, 16, "adelanto", "e2e-key-noverif1");
db.prepare("UPDATE m08_a_obligaciones SET total_centimos = total_centimos + 100 WHERE obligacion_id = ?").run(rNoVerif.obligacionId);

const claveExp = `g1.${recId}.${pasadoLima}.19`;
const condExp = comp.coordinador.leer((c) => comp.cf02.consultar(c, { recursoId: recId, fecha: pasadoLima, clavesDeBloque: [claveExp], opcion: "total" }));
const opExpRes = await comp.operacionesM05.iniciar(actorCli1, "e2e-key-expirad1", {
  establecimientoId: estId, recursoId: recId, clavesDeBloque: [claveExp], opcion: "total",
  condicionesVersion: condExp.valor.condicionesVersion,
});
const procExpId = (opExpRes.valor.operacion ?? opExpRes.valor).procesoId;
db.prepare("UPDATE m05_a_retenciones_gras SET adquirida_en_ms = ?, vence_en_ms = ? WHERE proceso_id = ?").run(ahoraMs - 700_000, ahoraMs - 100_000, procExpId);
const instRow = db.prepare("SELECT instantanea_json FROM m05_a_instantaneas_gras WHERE proceso_id = ?").get(procExpId);
if (instRow) {
  const inst = JSON.parse(instRow.instantanea_json);
  inst.adquiridaEnMs = ahoraMs - 700_000;
  inst.venceEnMs = ahoraMs - 100_000;
  if ("adquiridaEn" in inst) inst.adquiridaEn = new Date(ahoraMs - 700_000).toISOString();
  if ("venceEn" in inst) inst.venceEn = new Date(ahoraMs - 100_000).toISOString();
  db.prepare("UPDATE m05_a_instantaneas_gras SET instantanea_json = ? WHERE proceso_id = ?").run(JSON.stringify(inst), procExpId);
}

const claveRet = `g1.${recId}.${pasadoLima}.18`;
const condRet = comp.coordinador.leer((c) => comp.cf02.consultar(c, { recursoId: recId, fecha: pasadoLima, clavesDeBloque: [claveRet], opcion: "adelanto" }));
const opRetRes = await comp.operacionesM05.iniciar(actorCli1, "e2e-key-retenid1", {
  establecimientoId: estId, recursoId: recId, clavesDeBloque: [claveRet], opcion: "adelanto",
  condicionesVersion: condRet.valor.condicionesVersion,
});
const procRetId = (opRetRes.valor.operacion ?? opRetRes.valor).procesoId;

const CDP_PORT = 9231;
const chromeProc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--ignore-certificate-errors", `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${CHROME_PROFILE}`, `--disk-cache-dir=${CHROME_CACHE}`,
  "--window-size=1280,900", "about:blank",
], { stdio: "pipe" });

class Cdp {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); this.listeners = new Map(); }
  async connect() {
    await new Promise((ok, fail) => { this.ws.addEventListener("open", ok, { once: true }); this.ws.addEventListener("error", fail, { once: true }); });
    this.ws.addEventListener("message", (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.id && this.pending.has(m.id)) {
        const { ok, fail } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) fail(new Error(m.error.message)); else ok(m.result);
      } else if (m.method && this.listeners.has(m.method)) {
        for (const fn of this.listeners.get(m.method)) fn(m.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          fail(new Error(`CDP timeout en ${method}`));
        }
      }, 15_000);
      this.pending.set(id, {
        ok: (v) => { clearTimeout(timer); ok(v); },
        fail: (e) => { clearTimeout(timer); fail(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  async setViewport(width, height) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  }
  async shot(filename) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(EVIDENCES_DIR, filename), Buffer.from(data, "base64"));
  }
  async setCookie(token) {
    await this.send("Network.setCookie", {
      name: COOKIE_SESION, value: token, url: ORIGIN, path: "/", httpOnly: true, secure: true, sameSite: "Lax",
    });
  }
  async clearCookies() {
    await this.send("Network.clearBrowserCookies");
  }
  async goto(path, waitSel) {
    const targetPath = path.split("?")[0];
    await this.send("Page.navigate", { url: "about:blank" });
    await sleep(50);
    await this.send("Page.navigate", { url: `${ORIGIN}${path}` });
    for (let i = 0; i < 50; i++) {
      await sleep(150);
      const ok = await this.eval(`location.pathname === ${JSON.stringify(targetPath)} && Boolean(document.querySelector(${JSON.stringify(waitSel)}))`);
      if (ok) return;
    }
    const diag = await this.eval(`({ href: location.href, text: document.body.innerText.slice(0, 400) })`);
    throw new Error(`Timeout esperando ${waitSel} en ${path}: ${JSON.stringify(diag)}`);
  }
  async checkResponsiveAll(prefix) {
    for (const [w, h] of [[360, 780], [390, 844], [768, 1024], [1280, 900]]) {
      await this.setViewport(w, h);
      await sleep(100);
      const res = await this.eval(`({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })`);
      assert.ok(res.sw <= res.iw, `Overflow horizontal en ${prefix}-${w}: scrollWidth=${res.sw} > innerWidth=${res.iw}`);
    }
  }
  close() { try { this.ws.close(); } catch {} }
}

let cdp;
const globalTimeout = setTimeout(() => {
  console.error("E2E_GLOBAL_TIMEOUT");
  if (cdp) cdp.close();
  try { chromeProc.kill(); } catch {}
  srv.close();
  db.close();
  process.exit(1);
}, 120_000);
globalTimeout.unref();

try {
  let wsUrl;
  for (let i = 0; i < 30; i++) {
    await sleep(250);
    try {
      const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const page = targets.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
  }
  assert.ok(wsUrl, "CDP no disponible");
  cdp = new Cdp(wsUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Network.enable");
  await cdp.setViewport(1280, 900);

  // --- F1: retenida, expirada, confirmada ---
  await cdp.setCookie(tokCli1);
  await cdp.goto(`/operaciones-gras/${procRetId}`, "[data-testid='operacion-gras-detail']");
  const retText = await cdp.eval(`document.body.innerText`);
  assert.match(retText, /Retención activa/);
  assert.ok(await cdp.eval(`Boolean(document.querySelector("[data-testid='operacion-countdown']"))`));
  assert.equal(await cdp.eval(`Boolean(document.querySelector("[data-testid='operacion-ver-reserva']"))`), false);

  await cdp.goto(`/operaciones-gras/${procExpId}`, "[data-testid='operacion-gras-detail']");
  const expText = await cdp.eval(`document.body.innerText`);
  assert.match(expText, /Expirada/);
  assert.equal(await cdp.eval(`Boolean(document.querySelector("[data-testid='operacion-countdown']"))`), false);
  assert.equal(await cdp.eval(`Boolean(document.querySelector("[data-testid='operacion-ver-reserva']"))`), false);

  await cdp.goto(`/operaciones-gras/${rAdelanto.procesoId}`, "[data-testid='operacion-ver-reserva']");
  const confText = await cdp.eval(`document.body.innerText`);
  assert.match(confText, /Reserva confirmada/);
  assert.match(confText, /Ver mi reserva/);
  assert.equal(await cdp.eval(`Boolean(document.querySelector("[data-testid='operacion-countdown']"))`), false);
  await cdp.shot("f1-confirmada-1280.png");
  await cdp.checkResponsiveAll("f1");
  await cdp.setViewport(390, 844);
  await sleep(120);
  await cdp.shot("f1-confirmada-390.png");

  // Click Ver mi reserva -> F3 detail
  await cdp.setViewport(1280, 900);
  await cdp.eval(`document.querySelector("[data-testid='operacion-ver-reserva']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await cdp.eval(`Boolean(document.querySelector("[data-testid='detalle-reserva-page']"))`)) break;
  }
  const detAdelText = await cdp.eval(`document.body.innerText`);
  assert.match(detAdelText, /S\/\s*80\.00/);
  assert.match(detAdelText, /S\/\s*24\.00/);
  assert.match(detAdelText, /S\/\s*56\.00/);
  await cdp.shot("f3-detalle-1280.png");
  await cdp.checkResponsiveAll("f3");
  await cdp.setViewport(390, 844);
  await sleep(120);
  await cdp.shot("f3-detalle-390.png");

  await cdp.setViewport(1280, 900);
  await cdp.goto(`/reservas-gras/${rTotal.reservaId}`, "[data-testid='detalle-reserva-page']");
  const detTotText = await cdp.eval(`document.body.innerText`);
  assert.match(detTotText, /S\/\s*100\.00/);
  assert.match(detTotText, /S\/\s*0\.00/);

  await cdp.goto(`/reservas-gras/${rNoVerif.reservaId}`, "[data-testid='detalle-reserva-error']");
  const err503Text = await cdp.eval(`document.body.innerText`);
  assert.match(err503Text, /Espera sugerida por el servidor: 1 s/);
  await cdp.shot("f3-error-503-1280.png");

  await cdp.goto(`/reservas-gras/res-inexistente-999`, "[data-testid='detalle-reserva-not-found']");

  // --- F2: Mis reservas + FE-B03 Paginación + no_verificable ---
  await cdp.goto("/reservas-gras", "[data-testid='mis-reservas-list']");
  const p1Ids = await cdp.eval(`Array.from(document.querySelectorAll("[data-testid^='reserva-card-']")).map(el => el.dataset.testid)`);
  assert.equal(p1Ids.length, 20, "Página 1 debe mostrar 20 reservas");
  await cdp.shot("f2-mis-reservas-1280.png");
  await cdp.checkResponsiveAll("f2");
  await cdp.setViewport(390, 844);
  await sleep(120);
  await cdp.shot("f2-mis-reservas-390.png");

  await cdp.setViewport(1280, 900);
  await cdp.eval(`document.querySelector("[data-testid='paginacion-siguiente']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await cdp.eval(`document.querySelectorAll("[data-testid^='reserva-card-']").length`) === 3) break;
  }
  const p2Text = await cdp.eval(`document.body.innerText`);
  assert.match(p2Text, /Resumen financiero no verificable/);
  await cdp.shot("f2-no-verificable-1280.png");

  // FE-B03: Anterior restores exact 20 page-1 reservations with zero duplicates
  await cdp.eval(`document.querySelector("[data-testid='paginacion-anterior']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await cdp.eval(`document.querySelectorAll("[data-testid^='reserva-card-']").length`) === 20) break;
  }
  const p1BackIds = await cdp.eval(`Array.from(document.querySelectorAll("[data-testid^='reserva-card-']")).map(el => el.dataset.testid)`);
  assert.equal(p1BackIds.length, 20);
  assert.equal(new Set(p1BackIds).size, 20, "FE-B03: Sin duplicados tras volver a página 1");
  assert.deepEqual(p1BackIds, p1Ids, "FE-B03: Página 1 restaurada exactamente");

  // FE-B02 (cliente): in-flight GET /api/v1/reservas-gras paused, identity invalidated in-app without reload, late response discarded
  let pausedClientReqId = null;
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/v1/reservas-gras*", requestStage: "Request" }] });
  const onClientPause = (p) => { if (!pausedClientReqId) pausedClientReqId = p.requestId; };
  cdp.on("Fetch.requestPaused", onClientPause);
  await cdp.eval(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Actualizar vista"))?.click()`);
  for (let i = 0; i < 20 && !pausedClientReqId; i++) await sleep(50);
  assert.ok(pausedClientReqId, "FE-B02: Petición de cli1 debe estar en vuelo");
  // Navigate in-app to Mi cuenta and trigger logout without full page reload
  await cdp.eval(`document.querySelector("a[href='/cuenta']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    if (await cdp.eval(`Boolean(Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Cerrar sesión")))`)) break;
  }
  await cdp.eval(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Cerrar sesión")).click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    if (await cdp.eval(`document.body.innerText.includes("Inicia sesión")`)) break;
  }
  // Release delayed cli1 response (if not already aborted by AbortController) and navigate back in-app to /reservas-gras
  await cdp.send("Fetch.continueRequest", { requestId: pausedClientReqId }).catch(() => {});
  await cdp.send("Fetch.disable");
  await cdp.eval(`history.pushState(null, "", "/reservas-gras"); window.dispatchEvent(new PopStateEvent("popstate"));`);
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    if (await cdp.eval(`Boolean(document.querySelector("[data-testid='mis-reservas-auth-required']"))`)) break;
  }
  const afterLogoutText = await cdp.eval(`document.body.innerText`);
  assert.match(afterLogoutText, /Sesión requerida/, "FE-B02: Tras invalidar identidad sin recarga, no muestra reservas de cli1");
  assert.equal(await cdp.eval(`document.querySelectorAll("[data-testid^='reserva-card-']").length`), 0);

  // F2 empty & 401
  await cdp.setCookie(tokCli2);
  await cdp.goto("/reservas-gras", "[data-testid='mis-reservas-empty']");
  await cdp.shot("f2-empty-1280.png");
  await cdp.clearCookies();
  await cdp.goto("/reservas-gras", "[data-testid='mis-reservas-auth-required']");

  // Coexisting roles (cliBoth)
  await cdp.setCookie(tokBoth);
  await cdp.goto("/reservas-gras", "[data-testid='mis-reservas-empty']");
  const navText = await cdp.eval(`document.querySelector(".main-nav").innerText`);
  assert.match(navText, /Mis reservas/);
  assert.match(navText, /Área del propietario/);

  // --- F4: Propietario selector + listado contra composición real M02/M03 (FE-B01) + FE-B03 ---
  await cdp.setCookie(tokProp);
  await cdp.goto("/cuenta/reservas-gras", `[data-testid='owner-reservas-open-${estId}']`);
  const selectorText = await cdp.eval(`document.body.innerText`);
  assert.equal(selectorText.includes("CanchaPublicado"), false, "F4 selector no debe concatenar CanchaPublicado");
  await cdp.shot("f4-selector-1280.png");
  await cdp.checkResponsiveAll("f4-selector");
  await cdp.setViewport(390, 844);
  await sleep(120);
  await cdp.shot("f4-selector-390.png");

  // FE-B04 mobile drawer access to Reservas de gras at 390px
  await cdp.eval(`document.querySelector(".up-portal-menu-btn").click()`);
  await sleep(100);
  const drawerHasReservas = await cdp.eval(`Array.from(document.querySelectorAll(".up-portal-mobile-drawer a")).some(a => a.textContent.includes("Reservas de gras"))`);
  assert.equal(drawerHasReservas, true, "Navegación móvil debe incluir Reservas de gras");
  await cdp.eval(`document.querySelector(".up-portal-menu-btn").click()`);

  await cdp.setViewport(1280, 900);
  await cdp.eval(`document.querySelector("[data-testid='owner-reservas-open-${estId}']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await cdp.eval(`Boolean(document.querySelector("[data-testid='owner-reservas-list']"))`)) break;
  }
  const ownerListText = await cdp.eval(`document.body.innerText`);
  assert.match(ownerListText, /Complejo Deportivo Huamanga/);
  assert.match(ownerListText, /Cancha Principal/);
  assert.match(ownerListText, /cli_[A-Za-z0-9_-]{22}/);
  assert.equal(ownerListText.includes("cli1@e2e.test"), false);
  assert.equal(ownerListText.includes(cli1Id), false);
  await cdp.shot("f4-listado-1280.png");
  await cdp.checkResponsiveAll("f4-listado");
  await cdp.setViewport(390, 844);
  await sleep(120);
  await cdp.shot("f4-listado-390.png");

  // FE-B03 E5 pagination
  await cdp.setViewport(1280, 900);
  const p1OwnerIds = await cdp.eval(`Array.from(document.querySelectorAll("[data-testid^='owner-reserva-row-']")).map(el => el.dataset.testid)`);
  assert.equal(p1OwnerIds.length, 20, "FE-B03 E5: Página 1 debe mostrar 20 reservas");
  await cdp.eval(`document.querySelector("[data-testid='owner-paginacion-siguiente']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await cdp.eval(`document.querySelectorAll("[data-testid^='owner-reserva-row-']").length`) === 3) break;
  }
  await cdp.eval(`document.querySelector("[data-testid='owner-paginacion-anterior']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await cdp.eval(`document.querySelectorAll("[data-testid^='owner-reserva-row-']").length`) === 20) break;
  }
  const p1OwnerBackIds = await cdp.eval(`Array.from(document.querySelectorAll("[data-testid^='owner-reserva-row-']")).map(el => el.dataset.testid)`);
  assert.equal(p1OwnerBackIds.length, 20);
  assert.equal(new Set(p1OwnerBackIds).size, 20, "FE-B03 E5: Sin duplicados tras volver a página 1");
  assert.deepEqual(p1OwnerBackIds, p1OwnerIds, "FE-B03 E5: Página 1 restaurada exactamente");

  // FE-B01 Fallback when resource enrichment is unavailable (empty/error resources response via CDP Fetch)
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: `*/api/v1/propietario/establecimientos/${estId}/recursos*`, requestStage: "Request" }] });
  cdp.on("Fetch.requestPaused", async (p) => {
    if (p.request.url.includes(`/propietario/establecimientos/${estId}/recursos`)) {
      await cdp.send("Fetch.fulfillRequest", {
        requestId: p.requestId,
        responseCode: 200,
        responseHeaders: [{ name: "Content-Type", value: "application/json" }],
        body: Buffer.from(JSON.stringify({ recursos: [], navegacion: { limite: 50, desplazamiento: 0, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false } })).toString("base64"),
      }).catch(() => {});
    }
  });
  await cdp.goto(`/cuenta/establecimientos/${estId}/reservas-gras`, "[data-testid='owner-reservas-list']");
  const fallbackText = await cdp.eval(`document.body.innerText`);
  assert.match(fallbackText, /Reserva de cancha/, "FE-B01: Fallback legible si el recurso ya no está disponible");
  await cdp.send("Fetch.disable");

  // FE-B02 Mounted app in-flight stale response discard (scope change est-e2e-01 -> est-e2e-02 without page reload)
  let pausedReqId = null;
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: `*/api/v1/establecimientos/${estId}/reservas-gras*`, requestStage: "Request" }] });
  cdp.on("Fetch.requestPaused", (p) => { pausedReqId = p.requestId; });
  await cdp.eval(`document.querySelector("button[onclick], .m02-hero button")?.click()`); // click Actualizar to start est-e2e-01 request
  for (let i = 0; i < 20 && !pausedReqId; i++) await sleep(50);
  assert.ok(pausedReqId, "FE-B02: Petición de est-e2e-01 debe estar en vuelo");
  // Navigate in-app via Cambiar establecimiento -> est-e2e-02 without reloading page
  await cdp.eval(`document.querySelector("a[href='/cuenta/reservas-gras']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    if (await cdp.eval(`Boolean(document.querySelector("[data-testid='owner-reservas-open-${est2Id}']"))`)) break;
  }
  await cdp.eval(`document.querySelector("[data-testid='owner-reservas-open-${est2Id}']").click()`);
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    if (await cdp.eval(`Boolean(document.querySelector("[data-testid='owner-reservas-empty']"))`)) break;
  }
  // Release delayed est-e2e-01 response (if not already aborted) and verify est-e2e-02 stays empty
  await cdp.send("Fetch.continueRequest", { requestId: pausedReqId }).catch(() => {});
  await sleep(300);
  const est2Text = await cdp.eval(`document.body.innerText`);
  assert.match(est2Text, /Sin reservas de gras registradas/, "FE-B02: Respuesta tardía de ámbito anterior descartada");
  assert.equal(est2Text.includes("Cancha Principal"), false);
  await cdp.send("Fetch.disable");

  // Non-owner 404 neutral
  await cdp.setCookie(tokPropOther);
  await cdp.goto(`/cuenta/establecimientos/${estId}/reservas-gras`, "[data-testid='owner-reservas-not-found']");

  console.log("E2E_INC_B_FINAL_OK", {
    totalSeeded: 23,
    feB01RealM02M03: true,
    feB02StaleResponseDiscarded: true,
    feB03PaginationE3AndE5: true,
    feB04ResponsiveAll360_390_768_1280: true,
    evidencesDir: EVIDENCES_DIR,
  });
} finally {
  if (cdp) cdp.close();
  try { chromeProc.kill(); } catch {}
  srv.close();
  db.close();
}
