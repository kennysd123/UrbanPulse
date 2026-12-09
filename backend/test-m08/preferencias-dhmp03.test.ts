import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { CheckoutPreferencias, type PuertoNivelFinanciero } from "../src/pagos/aplicacion/preferencias.js";
import { VinculosPreferencias, type CampanaIdentidad } from "../src/pagos/aplicacion/vinculos-preferencias.js";
import { AcreditacionFinancieraMp, AdaptadorOAuthHttp,
  type AtestacionFinanciera } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { campanaDesdeEntorno, PUERTAS_CERRADAS, puertasDesdeEntorno } from "../src/pagos/infraestructura/composicion-preferencias.js";
import { adaptadorPreferencias, APP as APP_ARNES, entorno, identidad, REDIRECT } from "./arnes-preferencias.js";

// Aplicación numérica (forma real de Mercado Pago): la estructura del token embebe app y usuario.
const APP = "7224594212135642";

// Adenda DH-MP-03 sobre OAUTH-03: tres niveles independientes (identidad, ambiente financiero, operación).
const A = "19000302";
const tokenMp = (usuario: string, v: string, tipo = "TEST", app = APP) => `${tipo}-${app}-120612-${v}-${usuario}`;

function preparar(t: TestContext) {
  const e = entorno(t);
  const s = { cambio: {} as Record<string, unknown>, cuerpo: {} as Record<string, unknown>, n: 0 };
  e.mp.oauth = cuerpo => {
    s.n++;
    s.cuerpo = cuerpo;
    const acceso = String(s.cambio.access_token ?? tokenMp(A, `v${s.n}`));
    e.mp.tokens.set(acceso, String(s.cambio.user_id ?? A));
    // live_mode ausente salvo que el caso lo fije (comportamiento observado en SB01 con test_token=true).
    return e.mp.json(200, { access_token: acceso, refresh_token: `renov-${s.n}`, token_type: "bearer",
      expires_in: 15552000, scope: "offline_access payments read write", user_id: Number(A), ...s.cambio });
  };
  const oauth = new AdaptadorOAuthHttp(e.mp.transporte, e.boveda, { app: APP, secretoApp: () => "secreto-app-sintetico",
    limiteMs: 200, limiteBytes: 64 * 1024 });
  const vinculos = (campana: CampanaIdentidad | null, criterioAmbienteAprobado = false) => new VinculosPreferencias<string>(
    e.ambito, e.registro, e.almacen, oauth,
    (_c, actor, receptor) => receptor === "receptor-hist" && actor === "hist" ? { actorId: "hist", propietario: "hist" } : null,
    { app: APP, redirectUri: REDIRECT, integradorId: "9000", alcancesRequeridos: ["offline_access"], ttlEstadoMs: 600_000,
      prueba: true, criterioAmbienteAprobado, campanaIdentidad: campana });
  const vigente = () => e.ambito.enLectura(c => e.registro.vigente(c, "receptor-hist"));
  return { e, s, vinculos, vigente };
}

const CAMPANA: CampanaIdentidad = { vendedores: { hist: A }, sitio: "MPE" };

test("R2B-DHMP03-01 nivel 1: sin campaña autorizada OAUTH-03 se conserva", async t => {
  const { e, vinculos, vigente } = preparar(t);
  for (const v of [vinculos(null), e.vinculos]) {
    const estado = new URL(v.iniciar("hist", "receptor-hist").url).searchParams.get("state")!;
    assert.deepEqual(await v.completar("hist", { estado, codigo: "TG-0", redirectUri: REDIRECT }),
      { resultado: "bloqueado", motivo: "ambiente_no_acreditado" });
  }
  assert.equal(vigente(), null);
});

test("R2B-DHMP03-02 nivel 1 con campaña: identidad exacta, /users/me, negativos y sin sustitución", async t => {
  const { e, s, vinculos, vigente } = preparar(t);
  const v = vinculos(CAMPANA);
  const intento = async (codigo: string, cambio: Record<string, unknown> = {}, vin = v) => {
    s.cambio = cambio;
    const estado = new URL(vin.iniciar("hist", "receptor-hist").url).searchParams.get("state")!;
    const antes = new Set(e.boveda.datos.keys());
    const r = await vin.completar("hist", { estado, codigo, redirectUri: REDIRECT });
    if (r.resultado !== "habilitado") {
      assert.equal(vigente(), null, `${codigo}: no persiste`);
      const nuevas = [...e.boveda.datos.keys()].filter(k => !antes.has(k) && e.boveda.datos.get(k)!.includes("renov-"));
      assert.deepEqual(nuevas, [], `${codigo}: la credencial rechazada se descarta`);
    }
    return r;
  };

  assert.deepEqual(await intento("TG-PROD", { live_mode: true }), { resultado: "rechazado", motivo: "ambiente_produccion" });
  for (const ambiguo of [null, "false", 0]) {
    assert.deepEqual(await intento("TG-AMB", { live_mode: ambiguo }), { resultado: "bloqueado", motivo: "ambiente_no_acreditado" });
  }
  // false explícito se distingue de ausente: sigue exigiendo su propio criterio.
  assert.deepEqual(await intento("TG-FALSE", { live_mode: false }), { resultado: "bloqueado", motivo: "criterio_ambiente_pendiente" });
  assert.deepEqual(await intento("TG-OPACO", { access_token: "opaco-sin-estructura" }),
    { resultado: "bloqueado", motivo: "identidad_no_verificable" });
  assert.deepEqual(await intento("TG-APP", { access_token: tokenMp(A, "x", "TEST", "1757305669031084") }),
    { resultado: "rechazado", motivo: "identidad_contradictoria" });
  assert.deepEqual(await intento("TG-USR", { access_token: tokenMp("19000399", "x") }),
    { resultado: "rechazado", motivo: "identidad_contradictoria" });
  assert.deepEqual(await intento("TG-DESC", { user_id: 19000399, access_token: tokenMp("19000399", "x") }),
    { resultado: "rechazado", motivo: "identidad_no_autorizada" }, "identidad desconocida");
  assert.deepEqual(await intento("TG-CRUZ", {}, vinculos({ vendedores: { otro: A }, sitio: "MPE" })),
    { resultado: "rechazado", motivo: "identidad_no_autorizada" }, "identidad cruzada de otro propietario");
  e.mp.perfiles.set(A, { id: Number(A), site_id: "MPE", tags: ["normal"] });
  assert.deepEqual(await intento("TG-REAL"), { resultado: "rechazado", motivo: "identidad_no_sintetica" }, "cuenta real");
  e.mp.perfiles.set(A, { id: Number(A), site_id: "MLA", tags: ["test_user"] });
  assert.deepEqual(await intento("TG-MLA"), { resultado: "rechazado", motivo: "identidad_no_sintetica" });
  e.mp.perfiles.set(A, { id: 19000303, site_id: "MPE", tags: ["test_user"] });
  assert.deepEqual(await intento("TG-PERF"), { resultado: "rechazado", motivo: "identidad_contradictoria" });
  e.mp.perfiles.delete(A);
  e.mp.fallaPerfil = true;
  assert.deepEqual(await intento("TG-503"), { resultado: "incierto", motivo: "identidad_incierta" });
  e.mp.fallaPerfil = false;

  const perfiles = () => e.mp.llamadas.filter(l => l.ruta === "/users/me").length;
  const antes = perfiles();
  assert.deepEqual(await intento("TG-OK"), { resultado: "habilitado", version: 1 });
  assert.equal(s.cuerpo.test_token, true, "canje con test_token");
  assert.equal(perfiles(), antes + 1, "consulta autenticada /users/me");
  const v1 = vigente()!;
  assert.equal(v1.ambiente, "identidad_sintetica", "ausente acreditado se distingue de false explícito");
  assert.equal(v1.vendedor, A);

  // Renovación: conserva el nivel, envía test_token y vuelve a consultar /users/me.
  s.cambio = {};
  assert.deepEqual(await v.renovar("receptor-hist"), { resultado: "habilitado", version: 2 });
  assert.equal(s.cuerpo.grant_type, "refresh_token");
  assert.equal(s.cuerpo.test_token, true);
  assert.equal(perfiles(), antes + 2);
  const v2 = vigente()!;
  assert.equal(v2.ambiente, "identidad_sintetica");
  assert.equal(e.boveda.leer(v1.secretoRef), null, "la generación sustituida se descarta");

  // Señal contradictoria en la renovación (false explícito sobre un vínculo de identidad): suspende.
  s.cambio = { live_mode: false };
  const credencialV2 = e.boveda.leer(v2.secretoRef);
  const antesB = new Set(e.boveda.datos.keys());
  assert.deepEqual(await vinculos(CAMPANA, true).renovar("receptor-hist"), { resultado: "bloqueado", motivo: "ambiente_discordante" });
  const v3 = vigente()!;
  assert.equal(v3.estado, "suspendido");
  assert.equal(v3.version, 2, "sin versión con la credencial rechazada");
  assert.equal(e.boveda.leer(v2.secretoRef), credencialV2, "la credencial válida no se sustituye");
  assert.deepEqual([...e.boveda.datos.keys()].filter(k => !antesB.has(k)), []);
});

test("R2B-DHMP03-03 nivel 2: TEST- con atestación y perfil vigente; ninguna duda acredita", async t => {
  const { e } = preparar(t);
  const reloj = () => 1_000_000;
  const acceso = tokenMp(A, "n2");
  e.mp.tokens.set(acceso, A);
  const ref = (token: string) => { e.mp.tokens.set(token, A); return e.boveda.guardar(JSON.stringify({ acceso: token, renovacion: "r" })); };
  const v = { receptor: "r", propietario: "hist", app: APP, vendedor: A, version: 1, secretoRef: ref(acceso), vence: 2_000_000,
    ambiente: "identidad_sintetica" as const };
  const at: AtestacionFinanciera = { vendedor: A, preflightConforme: true, compradorAcreditado: true, venceMs: 1_500_000 };
  const nivel = (criterio: boolean, a: AtestacionFinanciera | null = at) => new AcreditacionFinancieraMp(
    e.mp.transporte, e.boveda, { app: APP, criterioFinanciero: criterio, atestacion: () => a, limiteMs: 200,
      limiteBytes: 64 * 1024, reloj });
  assert.equal(await nivel(true).acreditado(v), true);
  assert.equal(await nivel(false).acreditado(v), false, "sin criterio DH-MP-02");
  assert.equal(await nivel(true, null).acreditado(v), false, "sin atestación de preflight y comprador");
  assert.equal(await nivel(true, { ...at, compradorAcreditado: false }).acreditado(v), false);
  assert.equal(await nivel(true, { ...at, preflightConforme: false }).acreditado(v), false);
  assert.equal(await nivel(true, { ...at, venceMs: 900_000 }).acreditado(v), false, "atestación vencida");
  assert.equal(await nivel(true, { ...at, vendedor: "19000303" }).acreditado(v), false);
  assert.equal(await nivel(true).acreditado({ ...v, ambiente: "sandbox_explicito" }), false);
  assert.equal(await nivel(true).acreditado({ ...v, secretoRef: ref(tokenMp(A, "p", "APP_USR")) }), false, "APP_USR rechazado");
  assert.equal(await nivel(true).acreditado({ ...v, secretoRef: ref(tokenMp(A, "o", "TEST", "1757305669031084")) }), false);
  assert.equal(await nivel(true).acreditado({ ...v, secretoRef: ref("opaco") }), false);
  e.mp.perfiles.set(A, { id: Number(A), site_id: "MPE", tags: ["normal"] });
  assert.equal(await nivel(true).acreditado(v), false, "identidad sintética no vigente");
  e.mp.perfiles.delete(A);
  e.mp.fallaPerfil = true;
  assert.equal(await nivel(true).acreditado(v), false, "duda remota");
});

test("R2B-DHMP03-04 nivel 3 independiente: checkout de identidad sintética sin nivel 2 no compromete guarda ni POST", async t => {
  const { e } = preparar(t);
  const acceso = tokenMp(A, "chk");
  e.mp.tokens.set(acceso, A);
  const secretoRef = e.boveda.guardar(JSON.stringify({ acceso, renovacion: "r" }));
  e.ambito.enEscritura((s, ahora) => e.registro.vincular(s, { receptor: "receptor-hist", propietario: "hist", app: APP_ARNES,
    vendedor: A, secretoRef, vence: ahora + 86_400_000, ambiente: "identidad_sintetica" },
  { alcances: "offline_access payments", creado: ahora }));
  const intentos = () => Number(e.db.prepare("SELECT count(*) n FROM m08_mp_checkout").get()?.n);
  const posts = () => e.mp.llamadas.filter(l => l.metodo === "POST" && l.ruta === "/checkout/preferences").length;
  const checkout = (nivel?: PuertoNivelFinanciero) => new CheckoutPreferencias(e.ambito, e.repo, e.registro, e.m05,
    e.autorizar, adaptadorPreferencias(e.mp, e.boveda), () => e.estado.politica, randomUUID,
    { margenMinimoMs: 0, leaseAvisoMs: 60_000, ...(nivel ? { nivelFinanciero: nivel } : {}) });

  await assert.rejects(checkout().iniciar("cliente", identidad(), "k"), { codigo: "indisponible" }, "sin puerto de nivel 2");
  await assert.rejects(checkout({ acreditado: async () => false }).iniciar("cliente", identidad(), "k"), { codigo: "indisponible" });
  await assert.rejects(checkout({ acreditado: async () => { throw new Error("red"); } }).iniciar("cliente", identidad(), "k"),
    { codigo: "indisponible" });
  assert.equal(intentos(), 0, "sin guarda ni intento");
  assert.equal(posts(), 0);
  // Con nivel 2 acreditado la operación continúa por el camino normal (las puertas de creación son de la composición).
  let consultado = 0;
  const intento = await checkout({ acreditado: async v => { consultado++; return v.vendedor === A; } }).iniciar("cliente", identidad(), "k");
  assert.ok(intento);
  assert.equal(consultado, 1);
  assert.equal(intentos(), 1);
  assert.equal(posts(), 1);
});

test("R2B-DHMP03-05 configuración: criterios alternativos cerrados por defecto y campaña estricta", () => {
  assert.equal(PUERTAS_CERRADAS.campanaIdentidad, null);
  assert.equal(PUERTAS_CERRADAS.criterioFinanciero, false);
  const cerradas = puertasDesdeEntorno({});
  assert.equal(cerradas.campanaIdentidad, null);
  assert.equal(cerradas.criterioFinanciero, false);
  assert.equal(campanaDesdeEntorno(false, `hist:${A}`), null);
  assert.equal(campanaDesdeEntorno(true, undefined), null);
  assert.equal(campanaDesdeEntorno(true, `hist:${A},otro:${A}`), null, "un vendedor para dos propietarios");
  assert.equal(campanaDesdeEntorno(true, `hist:${A},hist:19000303`), null);
  assert.equal(campanaDesdeEntorno(true, "hist:abc"), null);
  assert.deepEqual({ ...campanaDesdeEntorno(true, `hist:${A}, nuevo:19000303`)!.vendedores }, { hist: A, nuevo: "19000303" });
  const abiertas = puertasDesdeEntorno({ URBANPULSE_MP_DH_MP_03_IDENTIDAD: "true", URBANPULSE_MP_VENDEDORES_SINTETICOS: `hist:${A}`,
    URBANPULSE_MP_DH_MP_02_FINANCIERO: "true" });
  assert.equal(abiertas.campanaIdentidad?.vendedores.hist, A);
  assert.equal(abiertas.criterioFinanciero, true);
  assert.equal(abiertas.permitirCreacion, false, "el nivel 3 sigue cerrado");
  assert.equal(abiertas.sandboxConfirmado, false);
});
