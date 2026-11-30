import { check, sleep } from "k6";
import exec from "k6/execution";
import http from "k6/http";

const base = __ENV.BASE_URL ?? "http://127.0.0.1:3000";
const profile = __ENV.PROFILE ?? "smoke";
const mix = (__ENV.EQ01_MIX ?? "40,40,20").split(",").map(Number);
const ids = (__ENV.EQ01_FICHA_IDS ?? "demo-est-cancha-01").split(",");
const catalog = "/api/v1/demo/establecimientos";
const targets = [50, 200, 500, 1000, 2000];
const stages = targets.flatMap((target) => [
  { duration: "60s", target },
  { duration: "120s", target },
]).concat({ duration: "60s", target: 0 });

if (!/^http:\/\/127\.0\.0\.1:(?:[1-9]\d{0,4})$/.test(base) || Number(base.split(":").pop()) > 65535) {
  throw new Error("BASE_URL debe ser una URL loopback HTTP con puerto válido.");
}
if (!["smoke", "ramp"].includes(profile)) throw new Error("PROFILE debe ser smoke o ramp.");
if (mix.length !== 3 || mix.some((weight) => !Number.isInteger(weight) || weight < 0) ||
    mix.reduce((total, weight) => total + weight, 0) !== 100) {
  throw new Error("EQ01_MIX debe tener tres pesos enteros que sumen 100.");
}
if (ids.some((id) => !/^[a-zA-Z0-9_-]+$/.test(id))) throw new Error("ID de ficha de laboratorio inválido.");

export const options = {
  scenarios: {
    eq01: profile === "smoke"
      ? { executor: "constant-vus", vus: 1, duration: "30s", gracefulStop: "5s" }
      : { executor: "ramping-vus", startVUs: 1, stages, gracefulRampDown: "5s", gracefulStop: "5s" },
  },
  summaryTrendStats: ["min", "med", "p(50)", "p(95)", "p(99)", "max"],
  systemTags: ["status", "method", "name", "error_code", "expected_response", "check", "scenario"],
  thresholds: profile === "smoke"
    ? { checks: ["rate==1"], http_req_failed: ["rate==0"] }
    : { http_req_failed: [{ threshold: "rate<0.10", abortOnFail: true, delayAbortEval: "45s" }] },
};

function phaseAt(elapsed) {
  if (profile === "smoke") return "smoke";
  const stage = Math.floor(elapsed / 180000);
  if (stage >= targets.length) return "descenso";
  const phase = elapsed % 180000 < 60000 ? "rampa" : "meseta";
  return phase + "-" + targets[stage];
}

export default function () {
  const elapsed = Math.max(0, Date.now() - exec.scenario.startTime);
  const phase = phaseAt(elapsed);
  const iteration = exec.scenario.iterationInTest;
  const slot = (iteration * 37) % 100;
  const id = ids[Math.floor(iteration / 100 + slot) % ids.length];
  const operation = slot < mix[0] ? "catalogo-base" : slot < mix[0] + mix[1] ? "catalogo-filtrado" : "ficha";
  const path = operation === "ficha" ? catalog + "/" + id
    : operation === "catalogo-filtrado" ? catalog + "?limite=20&categoria=cancha&ubicacion=parque%20sint%C3%A9tico"
      : catalog + "?limite=20";
  const tags = { name: operation, operation, phase };
  const response = http.get(base + path, { tags, redirects: 0, timeout: "5s" });
  check(response, {
    "HTTP 200": (res) => res.status === 200,
    "forma de respuesta": (res) => {
      if (res.status !== 200) return false;
      try {
        const body = res.json();
        return operation === "ficha"
          ? body.estado === "encontrada" && body.establecimiento?.establecimientoId === id
          : Array.isArray(body.establecimientos) && body.establecimientos.length > 0;
      } catch {
        return false;
      }
    },
  }, tags);
  sleep(1);
}
