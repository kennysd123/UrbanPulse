import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";

const runtime = resolve(".ai-context/pagos-demostracion");
const origen = "https://127.0.0.1:5188";
const certificado = new X509Certificate(readFileSync(join(runtime, "localhost.cert.pem")));
const spki = createHash("sha256").update(certificado.publicKey.export({ type: "spki", format: "der" })).digest("base64");
const perfil = mkdtempSync(join(tmpdir(), "urbanpulse-m08-chrome-"));
const chrome = spawn(process.env.CHROME_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--no-first-run", "--disable-background-networking",
  "--remote-debugging-port=0", "--user-data-dir=" + perfil,
  "--ignore-certificate-errors-spki-list=" + spki, "about:blank",
], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
let socket;
let id = 0;
let estado;
const pendientes = new Map();
const respuestas = [];
let clavePago;
let enviosPago = 0;
const texto = (cadena) => JSON.stringify(cadena);

async function esperarHasta(fn, etiqueta) {
  for (let i = 0; i < 100; i++) {
    const valor = await fn();
    if (valor) return valor;
    await esperar(150);
  }
  throw new Error(etiqueta);
}
function cdp(method, params = {}) {
  return new Promise((ok, fail) => {
    const numero = ++id;
    pendientes.set(numero, { ok, fail });
    socket.send(JSON.stringify({ id: numero, method, params }));
  });
}
async function evaluate(expression) {
  const result = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
async function ver(expresion, etiqueta) {
  return esperarHasta(() => evaluate(expresion), etiqueta);
}
async function ir(path) {
  const resultado = await cdp("Page.navigate", { url: origen + path });
  assert.equal(resultado.errorText, undefined);
}
async function click(expresion, etiqueta) {
  await ver(`(() => { const el = ${expresion}; if (!el || el.disabled) return false; el.click(); return true; })()`, etiqueta);
}
function boton(label, selector = "button") {
  return `[...document.querySelectorAll(${texto(selector)})].find(b => b.textContent.trim().startsWith(${texto(label)}))`;
}
async function login(correo) {
  await ir("/iniciar-sesion");
  await ver("Boolean(document.querySelector('#login-email'))", "Formulario de inicio de sesión");
  await evaluate(`(() => {
    const cambiar = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    for (const [selector, valor] of [["#login-email", ${texto(correo)}], ["#login-password", "DemoUrbanPulse2026!"]]) {
      const campo = document.querySelector(selector);
      cambiar.call(campo, valor);
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    }
  })()`);
  await click("document.querySelector('form button[type=submit]')", "Iniciar sesión");
  await ver("location.pathname !== '/iniciar-sesion'", "Sesión iniciada en la web");
}
async function captura(nombre) {
  const { data } = await cdp("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(runtime, nombre), Buffer.from(data, "base64"));
}
try {
  const depuracion = await new Promise((ok, fail) => {
    chrome.stderr.on("data", chunk => {
      const m = /DevTools listening on ws:\/\/127.0.0.1:(\d+)/.exec(chunk.toString());
      if (m) ok(Number(m[1]));
    });
    chrome.once("exit", code => fail(new Error("Chrome terminó con " + code)));
    chrome.once("error", fail);
  });
  const [tab] = await (await fetch(`http://127.0.0.1:${depuracion}/json/list`)).json();
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    socket.addEventListener("open", ok, { once: true });
    socket.addEventListener("error", fail, { once: true });
  });
  socket.addEventListener("message", event => {
    const m = JSON.parse(event.data);
    if (m.method === "Network.requestWillBeSent") {
      const { url, method, headers } = m.params.request;
      if (url.startsWith(origen) && url.endsWith("/intentos-pago") && method === "POST") {
        enviosPago += 1;
        clavePago ||= Object.entries(headers).find(([nombre]) => nombre.toLowerCase() === "idempotency-key")?.[1];
      }
    }
    if (m.method === "Network.responseReceived" && m.params.response.url.startsWith(origen + "/api/")) {
      respuestas.push({ url: m.params.response.url, estado: m.params.response.status });
    }
    const tarea = pendientes.get(m.id);
    if (tarea) {
      pendientes.delete(m.id);
      if (m.error) tarea.fail(new Error(JSON.stringify(m.error)));
      else tarea.ok(m.result);
    }
  });
  await cdp("Page.enable");
  await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await login(process.env.URBANPULSE_E2E_CLIENTE || "cliente@urbanpulse.test");
  await click(`document.querySelector('a[href="/establecimientos"]')`, "Explorar catálogo");
  await click(`document.querySelector('a[href="/establecimientos/huamanga-demo"]')`, "Complejo Deportivo Huamanga");
  await click(boton("Consultar horarios", "a"), "Cancha Principal");
  const fechaAnterior = await ver("document.querySelector('#fecha-agenda-input')?.value", "Agenda inicial");
  await click(`document.querySelector('button[aria-label="Día siguiente"]')`, "Elegir mañana");
  const fecha = await ver(`(() => {
    const actual = document.querySelector('#fecha-agenda-input')?.value;
    return actual && actual !== ${texto(fechaAnterior)} ? actual : null;
  })()`, "Fecha elegida");
  await esperarHasta(() => respuestas.some(r => r.url.endsWith("/agenda?fecha=" + fecha) && r.estado === 200),
    "Agenda de mañana cargada");
  const hora = process.env.URBANPULSE_E2E_HORARIO || "10:00";
  const bloque = boton(hora, "#seleccion-comercial-gras button[aria-pressed]");
  await ver(`(() => {
    const el = ${bloque};
    if (!el || el.disabled) return false;
    if (el.getAttribute("aria-pressed") === "true") return true;
    el.click();
    return false;
  })()`, "Seleccionar bloque");
  await click(boton("Consultar condiciones"), "Consultar tarifa");
  await click(boton("Iniciar operación temporal"), "Adquirir retención");
  await ver("Boolean(document.querySelector('.m08-demo-note'))", "Checkout de demostración");
  assert.equal(await evaluate("document.querySelector('.m08-demo-note').textContent"), "Entorno de demostración · Sin cargos reales");
  assert.equal(await evaluate("Boolean(document.querySelector('#contenido input[autocomplete^=cc]'))"), false);
  await ver("Boolean(document.querySelector('.m08-place-meta')?.innerText.includes('Cancha Principal'))", "Resumen de establecimiento y cancha");
  assert.ok(await evaluate("document.querySelector('.brand img')?.naturalWidth > 0"));
  await captura("checkout-movil.png");
  const recurso = await evaluate(`fetch("/api/v1"+location.pathname).then(r => r.json().then(b => b.operacion ?? b))`);
  assert.equal(Date.parse(recurso.venceEn) - Date.parse(recurso.adquiridaEn), 600000);
  const operacionUrl = await evaluate("location.pathname");
  const pagar = boton("Pagar S/");
  await ver(`(() => {
    const el = ${pagar};
    if (!el || el.disabled) return false;
    el.click();
    el.click();
    return true;
  })()`, "Pagar desde el checkout con doble clic");
  const reservaUrl = await ver(`document.querySelector('.m08-confirmed-card a[href^="/reservas-gras/"]')?.getAttribute('href')`, "M05 confirmó la reserva");
  const reservaId = reservaUrl.split("/").at(-1);
  assert.equal(enviosPago, 1);
  assert.ok(clavePago);
  const repeticion = await evaluate(`Promise.all([0,1].map(async () => {
    const r = await fetch("/api/v1" + location.pathname + "/intentos-pago", {
      method: "POST", headers: { "Idempotency-Key": ${texto(clavePago)} },
    });
    return [r.status, (await r.json()).intentoId];
  }))`);
  assert.equal(repeticion[0][0], 200);
  assert.deepEqual(repeticion[0], repeticion[1]);
  assert.ok(repeticion[0][1]);
  const repeticionM05 = await evaluate(`fetch("/api/v1" + location.pathname + "/confirmacion",
    { method: "POST" }).then(async r => [r.status, (await r.json()).reservaId])`);
  assert.deepEqual(repeticionM05, [200, reservaId]);
  await captura("confirmada-movil.png");
  await cdp("Page.reload");
  await ver("Boolean(document.querySelector('.m08-confirmed-card'))", "Confirmación después de recargar");
  await esperarHasta(() => respuestas.some(r => r.url.endsWith("/configuracion-pago") && r.estado === 409),
    "Configuración cerrada después de confirmar");
  await click(`document.querySelector('.m08-confirmed-card a[href="/reservas-gras"]')`, "Mis reservas");
  await ver(`document.body.innerText.includes(${texto(reservaId)}) || Boolean(document.querySelector('a[href=' + JSON.stringify(${texto(reservaUrl)}) + ']'))`, "Reserva en lista del cliente");
  await cdp("Network.clearBrowserCookies");
  await login("propietario@urbanpulse.test");
  const estadoAjeno = await evaluate(`fetch("/api/v1" + ${texto(operacionUrl)} + "/estado-financiero").then(r => r.status)`);
  assert.equal(estadoAjeno, 404);
  await ir("/cuenta/establecimientos/huamanga-demo/reservas-gras");
  await ver(`Boolean(document.querySelector('[data-testid="owner-reserva-row-${reservaId}"]'))`, "La misma reserva aparece para el propietario");
  await cdp("Emulation.clearDeviceMetricsOverride");
  await captura("reserva-propietario.png");
  estado = { reservaId, operacionUrl, duracionRetencionMs: 600000, respuestas,
    dobleClic: 1, repeticionConcurrente: repeticion.map(r => r[0]), accesoAjeno: estadoAjeno };
  writeFileSync(join(runtime, "e2e-navegador.json"), JSON.stringify(estado, null, 2));
  console.log(JSON.stringify({ resultado: "ok", reservaId, retencion: 600000 }));
} catch (err) {
  if (socket?.readyState === WebSocket.OPEN) {
    await captura("e2e-fallo.png").catch(() => {});
    console.error(await evaluate("location.href + '\\n' + (document.body?.innerText ?? '').slice(0, 2600)").catch(() => ""));
  }
  console.error(respuestas.slice(-12));
  throw err;
} finally {
  socket?.close();
  chrome.kill();
}
