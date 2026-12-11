// Arnés E2E de la integración conjunta UX02 (37 comprobaciones), incorporado al repositorio en la consolidación.
// Uso: node scripts/e2e/e2e-api-ux02.mjs <ca.pem> [url web]. Requiere una base de demostración recién sembrada:
// registra cuentas sintéticas fijas (cliente2..4@urbanpulse.test), que en una base reutilizada ya existen.
// Las credenciales son las sintéticas de la demostración (sembrar-pagos-demostracion.mjs); no hay secretos reales.
// E2E por la web integrada (https://127.0.0.1:5388) → proxy Vite → API 5643.
// Ejercita sesión con cookie, Origin, Idempotency-Key y rutas UX02, M02–M05 y CF01.
import https from "node:https";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const [, , caRuta, web = "https://127.0.0.1:5388"] = process.argv;
const ca = readFileSync(caRuta);
const resultados = [];
const anotar = (id, ok, detalle) => { resultados.push({ id, ok, detalle }); console.log(`${ok ? "OK " : "FALLO"} ${id}${detalle ? " · " + detalle : ""}`); };

function cliente() {
  let cookie = "";
  return async function pedir(metodo, ruta, cuerpo, { clave, sinOrigin } = {}) {
    const u = new URL(ruta, web);
    const datos = cuerpo === undefined ? undefined : JSON.stringify(cuerpo);
    const cab = { Accept: "application/json" };
    if (cookie) cab.Cookie = cookie;
    if (metodo !== "GET" && !sinOrigin) cab.Origin = web;
    if (datos !== undefined) { cab["Content-Type"] = "application/json"; cab["Content-Length"] = Buffer.byteLength(datos); }
    if (clave) cab["Idempotency-Key"] = clave;
    return new Promise((ok, ko) => {
      const req = https.request(u, { method: metodo, headers: cab, ca }, (res) => {
        let b = ""; res.setEncoding("utf8"); res.on("data", (d) => (b += d));
        res.on("end", () => {
          const sc = res.headers["set-cookie"];
          if (sc) cookie = sc.map((c) => c.split(";")[0]).join("; ");
          let j = null; try { j = b ? JSON.parse(b) : null; } catch {}
          ok({ status: res.statusCode, body: j, headers: res.headers });
        });
      });
      req.on("error", ko); if (datos !== undefined) req.write(datos); req.end();
    });
  };
}

const lima = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const hoy = lima(Date.now());
const manana = lima(Date.now() + 86_400_000);
const EST = "huamanga-demo";

const prop = cliente();
const cli = cliente();
const cli2 = cliente();
const PASS = "DemoUrbanPulse2026!";

// ---------- Conjunto A ----------
let r = await prop("POST", "/api/v1/usuarios/sesion", { correo: "propietario@urbanpulse.test", contrasena: PASS });
anotar("A1 login propietario", r.status === 200 && r.body?.principal?.correo === "propietario@urbanpulse.test" || r.body?.correo === "propietario@urbanpulse.test", `${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
r = await cli("POST", "/api/v1/usuarios/sesion", { correo: "cliente@urbanpulse.test", contrasena: PASS });
anotar("A1 login cliente", r.status === 200, `${r.status}`);
r = await cli("GET", "/api/v1/usuarios/sesion");
const principalCli = r.body?.principal ?? r.body;
anotar("A2 sesión cliente con correo propio", r.status === 200 && principalCli?.correo === "cliente@urbanpulse.test" && principalCli?.roles?.includes("cliente"), JSON.stringify(principalCli));
r = await cli("POST", "/api/v1/usuarios/sesion", { correo: "cliente@urbanpulse.test", contrasena: "incorrecta" });
anotar("A1 credenciales inválidas rechazadas", r.status === 401 || r.status === 400, `${r.status} ${r.body?.error}`);
// segundo cliente sintético (reservas simultáneas: M05 admite una retención activa por cliente)
r = await cli2("POST", "/api/v1/usuarios/registro", { correo: "cliente2@urbanpulse.test", contrasena: PASS });
// Contrato aprobado (identidad-acceso-usuarios-web, «Registro nuevo y repetido uniforme (HTTP 202)»): 202 sin cuerpo,
// tanto si la cuenta es nueva como si ya existe (antienumeración). Corrección FINAL-REMEDIATION-M05-01 §7.1.
anotar("A1 registro cliente2: 202 sin cuerpo", r.status === 202 && r.body === null, `${r.status} ${JSON.stringify(r.body)}`);
const repetido = await cli2("POST", "/api/v1/usuarios/registro", { correo: "cliente2@urbanpulse.test", contrasena: PASS });
anotar("A1 registro repetido de cliente2: mismo 202 sin cuerpo", repetido.status === 202 && repetido.body === null, `${repetido.status} ${JSON.stringify(repetido.body)}`);
r = await cli2("POST", "/api/v1/usuarios/sesion", { correo: "cliente2@urbanpulse.test", contrasena: PASS });
anotar("A1 login cliente2", r.status === 200, `${r.status}`);

// ---------- Conjunto C4 (autorización) ----------
r = await cli("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`);
anotar("C4 cliente no accede a configuración (403)", r.status === 403, `${r.status}`);
r = await prop("GET", `/api/v1/propietario/establecimientos/no-es-mio/configuracion-canchas`);
anotar("C4 establecimiento ajeno/inexistente (404)", r.status === 404, `${r.status}`);
r = await cli("GET", `/api/v1/establecimientos/${EST}/reservas-gras`);
anotar("C4 cliente no ve agenda del propietario", r.status === 403 || r.status === 404, `${r.status}`);
r = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, { revisionEsperada: 1, declaracion: { tipo: "sin_compromisos_pendientes" } }, { clave: randomUUID(), sinOrigin: true });
anotar("C4 mutación sin Origin rechazada", r.status === 403, `${r.status}`);

// ---------- Conjunto B ----------
r = await prop("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`);
anotar("B1 estado de canchas", r.status === 200, `${r.status} siguientePaso=${r.body?.siguientePaso} rev=${r.body?.revisionEspacial} estadoRevision=${r.body?.estadoRevision}`);
console.log(JSON.stringify(r.body, null, 1).slice(0, 1500));
const estado0 = r.body;
export { prop, cli, cli2, anotar, resultados, hoy, manana, EST, estado0 };

const nombres = new Set(estado0.canchas.map((c) => c.nombre));
const sufijo = Date.now().toString(36).slice(-4);
const n2 = nombres.has("Cancha 2") ? `Cancha 2-${sufijo}` : "Cancha 2";
const clave1 = randomUUID();
const cuerpo1 = { revisionEsperada: estado0.revisionEspacial, altas: [{ ref: "c2", nombre: n2 }], activar: ["c2"], declaracion: { tipo: "sin_compromisos_pendientes" } };
r = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, cuerpo1, { clave: clave1 });
anotar("B1 alta de cancha independiente activada (201)", r.status === 201 && r.body?.resultado?.activados?.length === 1, `${r.status} ${JSON.stringify(r.body?.resultado ?? r.body).slice(0, 220)}`);
const c2 = r.body?.resultado?.recursosCreados?.[0]?.recursoId;
const rep = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, cuerpo1, { clave: clave1 });
anotar("B1 repetición idempotente (200, mismo recurso)", rep.status === 200 && rep.body?.resultado?.recursosCreados?.[0]?.recursoId === c2, `${rep.status}`);
const otro = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, { ...cuerpo1, altas: [{ ref: "c2", nombre: n2 + "x" }] }, { clave: clave1 });
anotar("B1 misma clave con otro cuerpo → 409 clave_idempotencia_reutilizada", otro.status === 409 && otro.body?.error === "clave_idempotencia_reutilizada", `${otro.status} ${otro.body?.error}`);
const dup = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, { ...cuerpo1, revisionEsperada: r.body?.resultado?.revisionEspacial }, { clave: randomUUID() });
anotar("B1 nombre duplicado → 409 nombre_duplicado", dup.status === 409 && dup.body?.error === "nombre_duplicado", `${dup.status} ${dup.body?.error}`);

// Divisible en escenario separado: nueva principal con divisiones A y B
let est = (await prop("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`)).body;
const nP = `Cancha 3-${sufijo}`, nA = `Cancha 3A-${sufijo}`, nB = `Cancha 3B-${sufijo}`;
r = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, {
  revisionEsperada: est.revisionEspacial,
  altas: [{ ref: "p", nombre: nP }, { ref: "a", nombre: nA }, { ref: "b", nombre: nB }],
  divisiones: [{ principal: "p", partes: ["a", "b"] }], activar: ["p", "a", "b"],
  declaracion: { tipo: "sin_compromisos_pendientes" },
}, { clave: randomUUID() });
anotar("B2 alta divisible (principal + A + B) atómica", r.status === 201 && r.body?.resultado?.recursosCreados?.length === 3, `${r.status} ${JSON.stringify(r.body?.resultado ?? r.body).slice(0, 200)}`);
const ids = Object.fromEntries((r.body?.resultado?.recursosCreados ?? []).map((x) => [x.ref, x.recursoId]));
est = r.body?.estado;
const fila = (id) => est?.canchas.find((c) => c.recursoId === id);
anotar("B2 papeles divisible/division", fila(ids.p)?.tipo === "divisible" && fila(ids.a)?.tipo === "division" && fila(ids.a)?.principalId === ids.p, `p=${fila(ids.p)?.tipo} a=${fila(ids.a)?.tipo}`);
anotar("B3 estadoRevision/revisionVigente/papelVigente presentes", ["vigente", "programada"].includes(est?.estadoRevision) && "revisionVigente" in est && est.canchas.every((c) => "papelVigente" in c), `estadoRevision=${est?.estadoRevision} revisionVigente=${JSON.stringify(est?.revisionVigente)}`);
const inval = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`, { revisionEsperada: est.revisionEspacial, divisiones: [{ principal: ids.a, partes: [ids.b, ids.p] }], declaracion: { tipo: "sin_compromisos_pendientes" } }, { clave: randomUUID() });
anotar("B2 reorganizar división → 409 division_invalida", inval.status === 409 && inval.body?.error === "division_invalida", `${inval.status} ${inval.body?.error}`);

// Esperar a que la última revisión rija (vigencia en el primer segundo seguro)
for (let i = 0; i < 20; i++) {
  est = (await prop("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`)).body;
  if (est.estadoRevision === "vigente") break;
  await new Promise((s) => setTimeout(s, 1000));
}
anotar("B3 la revisión pasa a vigente", est.estadoRevision === "vigente" && est.revisionVigente?.revisionEspacial === est.revisionEspacial, `${est.estadoRevision} siguientePaso=${est.siguientePaso}`);
console.log("canchas:", est.canchas.map((c) => `${c.nombre}[${c.tipo}/${c.papelVigente} act=${c.activo} pub=${c.publicable} pend=${c.pendientes.join("|")}]`).join("  "));

// Horarios y tarifas públicos (mañana)
const ht = async (id, quien = cli) => (await quien("GET", `/api/v1/canchas/${id}/horarios-tarifas?fecha=${manana}`)).body;
const bloque = (h, hora) => h?.bloques?.find((b) => b.inicio.hora === hora);
let hc1 = await ht("cancha-demo"); let hc2 = await ht(c2);
anotar("B4 horarios-tarifas cancha-demo y nueva (generada)", hc1?.estadoConfiguracion === "generada" && hc2?.estadoConfiguracion === "generada", `c1=${hc1?.estadoConfiguracion} c2=${hc2?.estadoConfiguracion} ${hc2?.motivoConfiguracion ?? ""}`);
anotar("B4 tarifas por franja (10:00 diurna 8000, 19:00 nocturna 10000)", bloque(hc2, "10:00")?.tarifaCentimos === 8000 && bloque(hc2, "19:00")?.tarifaCentimos === 10000, `10:00=${JSON.stringify(bloque(hc2, "10:00"))}`);
const sinAuth = await cliente()("GET", `/api/v1/canchas/${c2}/horarios-tarifas?fecha=${manana}`);
anotar("B4 horarios-tarifas es pública y sin datos personales", sinAuth.status === 200 && !JSON.stringify(sinAuth.body).includes("cliente"), `${sinAuth.status}`);

// Condiciones + retenciones simultáneas en canchas independientes (19:00 y 20:00 consecutivos)
async function retener(quien, recursoId, horas, opcion = "adelanto") {
  const h = await ht(recursoId, quien);
  const claves = horas.map((x) => bloque(h, x)?.bloqueId);
  const qs = new URLSearchParams({ fecha: manana }); claves.forEach((c) => qs.append("clavesDeBloque", c)); qs.set("opcion", opcion);
  const cond = await quien("GET", `/api/v1/recursos/${recursoId}/condiciones-gras?${qs}`);
  const ini = await quien("POST", "/api/v1/operaciones-gras", { establecimientoId: EST, recursoId, clavesDeBloque: claves, condicionesVersion: cond.body?.condicionesVersion, opcion }, { clave: randomUUID() });
  return { cond, ini, claves };
}
const ra = await retener(cli, "cancha-demo", ["19:00", "20:00"]);
anotar("B5 condiciones 2 bloques consecutivos (total, adelanto, versión)", ra.cond.status === 200 && ra.cond.body?.condicionesVersion, `${ra.cond.status} ${JSON.stringify(ra.cond.body).slice(0, 260)}`);
anotar("B5 retención M05 cliente en cancha-demo", ra.ini.status === 201, `${ra.ini.status} ${JSON.stringify(ra.ini.body).slice(0, 160)}`);
const rb = await retener(cli2, c2, ["19:00", "20:00"]);
anotar("B1 retención simultánea cliente2 en cancha independiente", rb.ini.status === 201, `${rb.ini.status} ${rb.ini.body?.error ?? ""}`);
const rdup = await retener(cli, c2, ["16:00"]);
anotar("B5 segunda retención del mismo cliente → RETENCION_ACTIVA_EXISTENTE", rdup.ini.status === 409 && rdup.ini.body?.error === "RETENCION_ACTIVA_EXISTENTE", `${rdup.ini.status} ${rdup.ini.body?.error}`);
hc1 = await ht("cancha-demo", cli2);
anotar("B4 bloque retenido por otro se ve no_disponible/en_proceso", bloque(hc1, "19:00")?.estado === "no_disponible" && bloque(hc1, "19:00")?.motivo === "en_proceso", JSON.stringify(bloque(hc1, "19:00")));

// Incompatibilidad divisible: retener la división A bloquea la principal y no B
const cli3 = cliente();
await cli3("POST", "/api/v1/usuarios/registro", { correo: "cliente3@urbanpulse.test", contrasena: PASS });
await cli3("POST", "/api/v1/usuarios/sesion", { correo: "cliente3@urbanpulse.test", contrasena: PASS });
const rA = await retener(cli3, ids.a, ["10:00"]);
anotar("B2 retención en división A", rA.ini.status === 201, `${rA.ini.status} ${rA.ini.body?.error ?? ""}`);
const hp = await ht(ids.p), hb = await ht(ids.b), hc = await ht(c2);
anotar("B2 A ocupada bloquea la principal", bloque(hp, "10:00")?.estado !== "libre", JSON.stringify(bloque(hp, "10:00")));
anotar("B2 A ocupada permite B", bloque(hb, "10:00")?.estado === "libre", JSON.stringify(bloque(hb, "10:00")));
anotar("B2 cancha independiente ajena sigue libre", bloque(hc, "10:00")?.estado === "libre", JSON.stringify(bloque(hc, "10:00")));

// ---------- Conjunto C3: compromiso externo CF01 en la división B a las 11:00 ----------
est = (await prop("GET", `/api/v1/propietario/establecimientos/${EST}/configuracion-canchas`)).body;
const ocup = await prop("POST", `/api/v1/propietario/establecimientos/${EST}/ocupaciones`, {
  tipo: "compromiso_externo", recursoId: ids.b, revisionEspacialEsperada: est.revisionEspacial,
  periodo: { inicio: `${manana}T11:00:00`, fin: `${manana}T12:00:00`, zona: "America/Lima" },
  canal: "whatsapp", motivo: "Reserva por WhatsApp E2E sintetico",
}, { clave: randomUUID() });
anotar("C3 registrar compromiso externo (WhatsApp) en B", ocup.status === 201, `${ocup.status} ${JSON.stringify(ocup.body).slice(0, 200)}`);
const hb2 = await ht(ids.b), hp2 = await ht(ids.p), ha2 = await ht(ids.a);
anotar("C3 compromiso bloquea B públicamente", bloque(hb2, "11:00")?.estado === "bloqueado", JSON.stringify(bloque(hb2, "11:00")));
anotar("C3 compromiso en B bloquea la principal y no A", bloque(hp2, "11:00")?.estado !== "libre" && bloque(ha2, "11:00")?.estado === "libre", `p=${bloque(hp2, "11:00")?.estado} a=${bloque(ha2, "11:00")?.estado}`);
const cli4 = cliente();
await cli4("POST", "/api/v1/usuarios/registro", { correo: "cliente4@urbanpulse.test", contrasena: PASS });
await cli4("POST", "/api/v1/usuarios/sesion", { correo: "cliente4@urbanpulse.test", contrasena: PASS });
const rInc = await retener(cli4, ids.p, ["11:00"]);
anotar("C3 retención incompatible con compromiso rechazada", rInc.ini.status === 409 || rInc.cond.status !== 200 || rInc.cond.body?.cobertura !== "Libre", `cond=${rInc.cond.status}/${rInc.cond.body?.cobertura} ini=${rInc.ini.status} ${rInc.ini.body?.error ?? ""}`);

console.log("\nIDS", JSON.stringify({ c2, ...ids, procesoCli: ra.ini.body?.procesoId, procesoCli2: rb.ini.body?.procesoId, manana }));
console.log(`\nRESUMEN ${resultados.filter((x) => x.ok).length}/${resultados.length}`);
