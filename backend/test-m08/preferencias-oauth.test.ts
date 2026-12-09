import assert from "node:assert/strict";
import { test } from "node:test";
import { desafioS256 } from "../src/pagos/infraestructura/seguridad-preferencias.js";
import { APP, entorno, REDIRECT } from "./arnes-preferencias.js";

type Ent = ReturnType<typeof entorno>;
function respuestaToken(e: Ent, cambio: Record<string, unknown> = {}) {
  let n = 0;
  e.mp.oauth = cuerpo => {
    n++;
    return e.mp.json(200, { access_token: `tok-${n}`, refresh_token: `renov-${n}`, token_type: "bearer",
      expires_in: 15552000, scope: "offline_access payments read write", user_id: 1001, live_mode: false,
      ...(typeof cambio === "function" ? (cambio as (c: unknown) => object)(cuerpo) : cambio) });
  };
}
function iniciar(e: Ent, actor = "hist", receptor = "receptor-hist") {
  const { url } = e.vinculos.iniciar(actor, receptor);
  const u = new URL(url);
  return { u, estado: u.searchParams.get("state")! };
}
const canjes = (e: Ent) => e.mp.llamadas.filter(l => l.ruta === "/oauth/token");

test("R2B-OAUTH-01 inicio: titular autorizado, state opaco custodiado por hash y PKCE S256", t => {
  const e = entorno(t);
  assert.throws(() => e.vinculos.iniciar("nuevo", "receptor-hist"), { message: "no_encontrado" });
  const { u, estado } = iniciar(e);
  assert.equal(u.origin, "https://auth.mercadopago.com.pe");
  assert.equal(u.searchParams.get("client_id"), APP);
  assert.equal(u.searchParams.get("redirect_uri"), REDIRECT);
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.match(estado, /^[A-Za-z0-9_-]{43}$/);
  const [registro] = e.almacen.datos.values();
  assert.ok(registro);
  assert.equal(e.almacen.datos.has(estado), false, "el state no se guarda en claro");
  assert.equal(u.searchParams.get("code_challenge"), desafioS256(e.boveda.leer(registro.verificadorRef)!));
  assert.equal(JSON.stringify(registro).includes(e.boveda.leer(registro.verificadorRef)!), false);
});

test("R2B-OAUTH-02 callback: redirect exacta antes del canje, state de un uso, vigencia y actor", async t => {
  const e = entorno(t);
  respuestaToken(e);
  for (const redirect of [REDIRECT + "/", REDIRECT.toUpperCase(), REDIRECT + "?x=1", REDIRECT.replace("https", "http")]) {
    const { estado } = iniciar(e);
    assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: redirect }),
      { resultado: "rechazado", motivo: "redirect_discordante" });
    assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
      { resultado: "rechazado", motivo: "estado_invalido" }, "el state fallido queda consumido");
  }
  let { estado } = iniciar(e);
  e.estado.ahora += 600_000;
  assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "rechazado", motivo: "estado_invalido" });
  ({ estado } = iniciar(e));
  assert.deepEqual(await e.vinculos.completar("nuevo", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "rechazado", motivo: "estado_invalido" });
  assert.equal(canjes(e).length, 0);
  assert.equal(e.boveda.datos.size, 1, "verifiers descartados; solo queda el secreto de la app");

  ({ estado } = iniciar(e));
  const [a, b] = await Promise.all([
    e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
  ]);
  assert.deepEqual([a, b].map(r => r.resultado).sort(), ["habilitado", "rechazado"]);
  assert.equal(canjes(e).length, 1, "una única solicitud de canje por state");
  const cuerpo = JSON.parse(canjes(e)[0]!.cuerpo!);
  assert.equal(cuerpo.redirect_uri, REDIRECT);
  assert.equal(cuerpo.grant_type, "authorization_code");
  assert.equal(cuerpo.test_token, true);
  assert.equal(desafioS256(cuerpo.code_verifier).length, 43);
});

test("R2B-OAUTH-03 ambiente conservador: live_mode ausente, null, true o sin criterio aprobado bloquean", async t => {
  const e = entorno(t);
  const casos: [Record<string, unknown>, boolean, string, string][] = [
    [{ live_mode: undefined }, true, "bloqueado", "ambiente_no_acreditado"],
    [{ live_mode: null }, true, "bloqueado", "ambiente_no_acreditado"],
    [{ live_mode: "false" }, true, "bloqueado", "ambiente_no_acreditado"],
    [{ live_mode: true }, true, "rechazado", "ambiente_produccion"],
    [{}, false, "bloqueado", "criterio_ambiente_pendiente"],
    [{ user_id: 9000 }, true, "rechazado", "colision_roles"],
    [{ scope: "payments read" }, true, "rechazado", "alcance_insuficiente"],
  ];
  for (const [cambio, criterio, resultado, motivo] of casos) {
    respuestaToken(e, cambio);
    e.estado.criterio = criterio;
    const { estado } = iniciar(e);
    assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
      { resultado, motivo }, JSON.stringify(cambio));
    assert.equal(e.boveda.datos.size, 1, "credencial efímera descartada");
  }
  assert.equal(e.db.prepare("SELECT count(*) n FROM m08_mp_vinculos").get()?.n, 0);
  e.mp.oauth = () => e.mp.json(500, {});
  const { estado } = iniciar(e);
  assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "incierto", motivo: "canje_incierto" });
  assert.equal(canjes(e).length, casos.length + 1, "sin reintento automático del canje");
});

test("R2B-OAUTH-04 vínculos versionados: aislamiento A/B, renovación, suspensión y revocación", async t => {
  const e = entorno(t);
  respuestaToken(e);
  let { estado } = iniciar(e);
  assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "habilitado", version: 1 });
  assert.throws(() => e.vinculos.iniciar("hist", "receptor-hist"), { message: "conflicto" });
  ({ estado } = iniciar(e, "nuevo", "receptor-b"));
  assert.deepEqual(await e.vinculos.completar("nuevo", { estado, codigo: "TG-2", redirectUri: REDIRECT }),
    { resultado: "rechazado", motivo: "vinculo_no_registrado" }, "un vendedor no se vincula a dos receptores");
  respuestaToken(e, { user_id: 2002 });
  ({ estado } = iniciar(e, "nuevo", "receptor-b"));
  assert.deepEqual(await e.vinculos.completar("nuevo", { estado, codigo: "TG-3", redirectUri: REDIRECT }),
    { resultado: "habilitado", version: 1 });

  respuestaToken(e);
  assert.deepEqual(await e.vinculos.renovar("receptor-hist"), { resultado: "habilitado", version: 2 });
  const filas = () => e.db.prepare("SELECT version, estado, vendedor FROM m08_mp_vinculos WHERE receptor_id='receptor-hist' ORDER BY version").all()
    .map(f => `${f.version}:${f.estado}:${f.vendedor}`);
  assert.deepEqual(filas(), ["1:sustituido:1001", "2:activo:1001"]);
  assert.equal(JSON.parse(canjes(e).at(-1)!.cuerpo!).grant_type, "refresh_token");

  respuestaToken(e, { user_id: 3003 });
  assert.deepEqual(await e.vinculos.renovar("receptor-hist"), { resultado: "bloqueado", motivo: "sujeto_discordante" });
  assert.deepEqual(filas(), ["1:sustituido:1001", "2:suspendido:1001"]);
  await assert.rejects(e.vinculos.renovar("receptor-hist"), { message: "conflicto" });
  e.ambito.enLectura((c, ahora) => assert.equal(e.registro.activo(c, "receptor-hist", ahora), null));

  e.vinculos.revocar("hist", "receptor-hist");
  e.vinculos.revocar("hist", "receptor-hist");
  assert.deepEqual(filas(), ["1:sustituido:1001", "2:revocado:1001"]);
  assert.throws(() => e.db.exec("UPDATE m08_mp_vinculos SET estado='activo' WHERE version=2 AND receptor_id='receptor-hist'"), /inmutable/);
  assert.throws(() => e.db.exec("DELETE FROM m08_mp_vinculos"), /inmutable/);
  e.mp.oauth = () => e.mp.json(503, {});
  const b = e.ambito.enLectura(c => e.registro.vigente(c, "receptor-b"))!;
  assert.deepEqual(await e.vinculos.renovar("receptor-b"), { resultado: "bloqueado", motivo: "renovacion_incierta" });
  assert.equal(e.ambito.enLectura(c => e.registro.vigente(c, "receptor-b"))!.estado, "suspendido");
  assert.equal(b.vendedor, "2002");
  assert.throws(() => e.vinculos.revocar("hist", "receptor-b"), { message: "no_encontrado" });
});
