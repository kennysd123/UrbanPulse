import assert from "node:assert/strict";
import { test } from "node:test";
import { APP, entorno, REDIRECT } from "./arnes-preferencias.js";

// Regresión SB01 (06-12-2026): en el sandbox real, una renovación sin test_token devolvió live_mode=true.
// La renovación en modalidad de prueba pide credenciales de sandbox y nunca sustituye una credencial
// vigente por otra rechazada, ni acepta un cambio de ambiente o de identidad.
test("R2B-REN-01 renovación sandbox: test_token, identidad y sin sustitución por credenciales rechazadas", async t => {
  const e = entorno(t);
  let n = 0;
  let cambio: Record<string, unknown> = {};
  e.mp.oauth = () => {
    n++;
    return e.mp.json(200, { access_token: `tok-${n}`, refresh_token: `renov-${n}`, token_type: "bearer",
      expires_in: 15552000, scope: "offline_access payments read write", user_id: 1001, live_mode: false, ...cambio });
  };
  const estado = new URL(e.vinculos.iniciar("hist", "receptor-hist").url).searchParams.get("state")!;
  assert.deepEqual(await e.vinculos.completar("hist", { estado, codigo: "TG-1", redirectUri: REDIRECT }),
    { resultado: "habilitado", version: 1 });
  const vigente = (r: string) => e.ambito.enLectura(c => e.registro.vigente(c, r))!;
  const ultimo = () => JSON.parse(e.mp.llamadas.filter(l => l.ruta === "/oauth/token").at(-1)!.cuerpo!);
  const nuevas = (antes: Set<string>) => [...e.boveda.datos.keys()].filter(k => !antes.has(k));

  // Renovación aceptada: pide sandbox explícitamente y conserva aplicación e identidad.
  assert.deepEqual(await e.vinculos.renovar("receptor-hist"), { resultado: "habilitado", version: 2 });
  const enviada = ultimo();
  assert.equal(enviada.grant_type, "refresh_token");
  assert.equal(enviada.test_token, true, "la renovación de prueba exige test_token");
  assert.equal(enviada.client_id, APP);
  assert.equal(enviada.refresh_token, "renov-1");
  const v2 = vigente("receptor-hist");
  assert.equal(v2.vendedor, "1001");
  const credencialV2 = e.boveda.leer(v2.secretoRef);
  assert.ok(credencialV2?.includes("tok-2"));

  // Escalamiento a producción: suspende, descarta la credencial nueva y conserva la vigente.
  cambio = { live_mode: true };
  let antes = new Set(e.boveda.datos.keys());
  assert.deepEqual(await e.vinculos.renovar("receptor-hist"), { resultado: "bloqueado", motivo: "ambiente_produccion" });
  const tras = vigente("receptor-hist");
  assert.equal(tras.estado, "suspendido");
  assert.equal(tras.version, 2, "no se registra una versión con la credencial rechazada");
  assert.equal(tras.secretoRef, v2.secretoRef);
  assert.equal(e.boveda.leer(v2.secretoRef), credencialV2, "la credencial previa no se sustituye");
  assert.deepEqual(nuevas(antes), [], "la credencial rechazada se descarta");
  assert.equal(ultimo().test_token, true);
  await assert.rejects(e.vinculos.renovar("receptor-hist"), { message: "conflicto" }, "suspendido no renueva");

  // Ambiente ausente y cambio de identidad en otro vínculo: mismo tratamiento conservador.
  for (const [respuesta, motivo] of [
    [{ user_id: 2002, live_mode: undefined }, "ambiente_no_acreditado"],
    [{ user_id: 9009 }, "sujeto_discordante"],
  ] as const) {
    const alta = e.vincular(e, "receptor-b", "2002", `tok-b-${motivo}`);
    cambio = { ...respuesta };
    antes = new Set(e.boveda.datos.keys());
    assert.deepEqual(await e.vinculos.renovar("receptor-b"), { resultado: "bloqueado", motivo });
    const v = vigente("receptor-b");
    assert.equal(v.estado, "suspendido");
    assert.equal(v.vendedor, "2002");
    assert.equal(v.secretoRef, alta.secretoRef);
    assert.ok(e.boveda.leer(alta.secretoRef));
    assert.deepEqual(nuevas(antes), []);
    e.vinculos.revocar("nuevo", "receptor-b");
  }
});
