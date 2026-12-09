import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isM08PaymentsFeatureEnabled } from "../src/modules/pagos/api/m08Payments.https.api";
import { createIsolatedM08MockPort } from "../src/modules/pagos/mocks/m08Payments.isolatedMock";
import {
  canMountCardBrick,
  canStartNewAttempt,
  computePollDelayMs,
  createIdempotencyKey,
  deriveVisualStateFromBackend,
  formatCountdownMmSs,
  getBrickAmountSoles,
  isRetencionVigente,
  isValid3dsUrl,
  mapResultadoTarjetaToVisualState,
  sanitizeUiPaymentReason,
} from "../src/modules/pagos/utils/m08CheckoutState";
import type { M08ConfiguracionPago, M08EstadoFinanciero } from "../src/modules/pagos/types/m08Payments.types";

function makeEstado(overrides: Partial<M08EstadoFinanciero> = {}): M08EstadoFinanciero {
  return {
    procesoId: "proc-1",
    moneda: "PEN",
    opcion: "adelanto",
    totalCentimos: 8000,
    requeridoCentimos: 2501,
    retencion: { venceEnMs: 2_000_000, vigente: true },
    reservaId: null,
    pagoElectronicoDisponible: true,
    intento: null,
    incidencia: false,
    aplicado: false,
    ...overrides,
  };
}

function makeConfig(overrides: Partial<M08ConfiguracionPago> = {}): M08ConfiguracionPago {
  return {
    publicKey: "TEST-00000000-0000-4000-8000-000000001001",
    importeCentimos: 2501,
    moneda: "PEN",
    locale: "es-PE",
    maxCuotas: 1,
    venceEnMs: 2_000_000,
    ...overrides,
  };
}

test("V01 y V02: configuración ausente o sin publicKey bloquea Brick; configuración válida calcula importe en soles", () => {
  const ahora = 1_000_000;
  const estado = makeEstado();

  assert.equal(canMountCardBrick(null, estado, ahora), false);
  assert.equal(canMountCardBrick(makeConfig({ publicKey: "   " }), estado, ahora), false);
  assert.equal(canMountCardBrick(makeConfig({ importeCentimos: 0 }), estado, ahora), false);
  assert.equal(canMountCardBrick(makeConfig(), makeEstado({ pagoElectronicoDisponible: false }), ahora), false);

  const cfg = makeConfig();
  assert.equal(canMountCardBrick(cfg, estado, ahora), true);
  assert.equal(getBrickAmountSoles(cfg), 25.01);
  assert.equal(
    deriveVisualStateFromBackend({
      loading: false,
      estadoFinanciero: estado,
      configPago: cfg,
      inFlight: false,
      uncertainNetwork: false,
      ahoraMs: ahora,
    }),
    "listo",
  );
});

test("UX-01 y FE-M08-01: procesamiento deshabilita Brick y bloquea doble envío; recarga sin segundo POST", () => {
  const ahora = 1_000_000;
  const estado = makeEstado();
  const cfg = makeConfig();

  // UX-01: inFlight fuerza estado procesando y deshabilita montaje/envío
  assert.equal(
    deriveVisualStateFromBackend({
      loading: false,
      estadoFinanciero: estado,
      configPago: cfg,
      inFlight: true,
      uncertainNetwork: false,
      ahoraMs: ahora,
    }),
    "procesando",
  );
  assert.equal(
    canStartNewAttempt({ visualState: "procesando", estadoFinanciero: estado, configPago: cfg, inFlight: true, ahoraMs: ahora }),
    false,
  );

  // Recarga con intento pendiente o incierto impide segundo POST
  assert.equal(
    canStartNewAttempt({
      visualState: "pendiente",
      estadoFinanciero: makeEstado({ intento: { intentoId: "int-1", estado: "pendiente", electronico: true } }),
      configPago: cfg,
      inFlight: false,
      ahoraMs: ahora,
    }),
    false,
  );
  assert.equal(
    canStartNewAttempt({
      visualState: "incierto",
      estadoFinanciero: makeEstado({ intento: { intentoId: "int-1", estado: "incierto", electronico: true } }),
      configPago: cfg,
      inFlight: false,
      ahoraMs: ahora,
    }),
    false,
  );

  // Repetición 200 (motivo: repeticion) mapea a incierto
  assert.equal(
    mapResultadoTarjetaToVisualState({ intentoId: "int-1", estado: "incierto", motivo: "repeticion" }),
    "incierto",
  );

  // Cero persistencia de tokens/CVV/creq en storage
  const checkoutSrc = readFileSync(resolve("src/modules/pagos/components/CheckoutPagosPanel.tsx"), "utf8");
  const brickSrc = readFileSync(resolve("src/modules/pagos/components/CardPaymentBrickHost.tsx"), "utf8");
  const threeDsSrc = readFileSync(resolve("src/modules/pagos/components/ThreeDsChallengeFrame.tsx"), "utf8");
  for (const src of [checkoutSrc, brickSrc, threeDsSrc]) {
    assert.equal(src.includes("localStorage"), false);
    assert.equal(src.includes("sessionStorage"), false);
  }
});

test("UX-02 y FE-M08-02: operativo rechaza destinos 3DS sin política de hosts; valida sandbox y reconsulta", () => {
  // Sin política de hosts, el modo operativo NO acepta destinos arbitrarios
  assert.equal(isValid3dsUrl("https://acs.mercadopago.com/v2/challenge"), false);
  assert.equal(isValid3dsUrl("https://acs.mercadopago.com/v2/challenge", []), false);

  // Con política explícita de hosts autorizados
  const hosts = ["acs.mercadopago.com", "3ds.emisor.pe"];
  assert.equal(isValid3dsUrl("https://acs.mercadopago.com/v2/challenge", hosts), true);
  assert.equal(isValid3dsUrl("https://evil-acs.example.com/challenge", hosts), false);
  assert.equal(isValid3dsUrl("https://user:pass@acs.mercadopago.com/v2/challenge", hosts), false);
  assert.equal(isValid3dsUrl("http://acs.mercadopago.com/v2/challenge", hosts), false);

  const threeDsSrc = readFileSync(resolve("src/modules/pagos/components/ThreeDsChallengeFrame.tsx"), "utf8");
  assert.match(threeDsSrc, /referrerPolicy="no-referrer"/);
  assert.match(threeDsSrc, /onVerifyResult/);
});

test("UX-04, UX-05, UX-06, UX-08 y V04..V10: expiración, cuenta regresiva, tardío, confirmada y sin comprobantes", () => {
  const vence = 2_000_000;
  assert.equal(formatCountdownMmSs(vence, vence - 65_000), "01:05");
  assert.equal(formatCountdownMmSs(vence, vence), "00:00");
  assert.equal(isRetencionVigente(vence, vence), false);
  assert.equal(canMountCardBrick(makeConfig(), makeEstado(), vence), false);

  // UX-04: tardío separado de incidencia genérica
  assert.equal(mapResultadoTarjetaToVisualState({ estado: "verificado", aplicable: false }), "tardio");
  assert.equal(
    deriveVisualStateFromBackend({
      loading: false,
      estadoFinanciero: makeEstado({ tardio: true, retencion: { venceEnMs: 1_000, vigente: false } }),
      configPago: null,
      inFlight: false,
      uncertainNetwork: false,
      ahoraMs: 2_000,
    }),
    "tardio",
  );

  // V07 / V08: verificado aplicable sin reservaId vs con reservaId
  assert.equal(mapResultadoTarjetaToVisualState({ estado: "verificado", aplicable: true }), "aprobado");
  assert.equal(
    mapResultadoTarjetaToVisualState({ estado: "verificado", aplicable: true, reservaId: "res-123" }),
    "confirmada",
  );

  // UX-05, UX-08 y UX-FINAL-04/05/06: mensajes exactos, stepper 3 pasos, sin comprobantes, terminología propietario
  const checkoutSrc = readFileSync(resolve("src/modules/pagos/components/CheckoutPagosPanel.tsx"), "utf8");
  const vinculoSrc = readFileSync(resolve("src/modules/pagos/components/OwnerVinculoFinancieroPanel.tsx"), "utf8");
  assert.equal(checkoutSrc.toLowerCase().includes("comprobante"), false);
  assert.match(checkoutSrc, /Procesando tu pago/);
  assert.match(checkoutSrc, /Verificando resultado/);
  assert.match(checkoutSrc, /Todavía no podemos confirmar el resultado\. No vuelvas a pagar/);
  assert.match(checkoutSrc, /No se pudo completar el pago/);
  assert.match(checkoutSrc, /¡Tu reserva está confirmada!/);
  assert.match(checkoutSrc, /Ver mi reserva/);
  assert.match(checkoutSrc, /Mis reservas/);
  assert.match(checkoutSrc, /Saldo restante/);
  assert.match(vinculoSrc, /Cobros electrónicos/);
  assert.match(vinculoSrc, /Mercado Pago/);
  assert.match(vinculoSrc, /Cuenta conectada/);
  assert.match(vinculoSrc, /Comprobar conexión/);
  assert.match(vinculoSrc, /Actualizar conexión/);
  assert.match(vinculoSrc, /Desconectar cuenta/);
  assert.match(vinculoSrc, /ConfirmModal/);
});

test("V17: paridad contractual con rutas y DTO definitivos de OpenAPI 2.20", async () => {
  const apiSrc = readFileSync(resolve("src/modules/pagos/api/m08Payments.https.api.ts"), "utf8");
  assert.match(apiSrc, /\/v1\/operaciones-gras\/\$\{encodeURIComponent\(procesoId\)\}\/estado-financiero/);
  assert.match(apiSrc, /\/v1\/operaciones-gras\/\$\{encodeURIComponent\(procesoId\)\}\/configuracion-pago/);
  assert.match(apiSrc, /\/v1\/operaciones-gras\/\$\{encodeURIComponent\(procesoId\)\}\/intentos-pago/);
  assert.match(apiSrc, /\/recuperacion/);
  assert.match(apiSrc, /\/confirmacion/);
  assert.match(apiSrc, /\/v1\/propietarios\/me\/vinculo-mercado-pago/);
  assert.match(apiSrc, /\/v1\/propietarios\/me\/vinculo-mercado-pago\/autorizaciones/);
  assert.match(apiSrc, /\[201, 200\]/);

  const mockPort = createIsolatedM08MockPort();
  const est = await mockPort.getEstadoFinanciero("proc-demo");
  const cfg = await mockPort.getConfiguracionPago("proc-demo");
  const ini = await mockPort.iniciarIntentoPago("proc-demo", createIdempotencyKey(), {
    token: "ff8080814c11e237014c1ff593b57b4d",
    medioPago: "visa",
    identificacion: { tipo: "DNI", numero: "12345678" },
  });
  const rec = await mockPort.recuperarIntentoPago("proc-demo", ini.intentoId!);
  const vin = await mockPort.getVinculoFinanciero();
  const auth = await mockPort.iniciarVinculoOAuth();

  assert.equal(est.opcion, "adelanto");
  assert.equal(cfg.importeCentimos, 2000);
  assert.equal(rec.estado, "verificado");
  assert.equal(rec.aplicable, true);
  assert.equal(vin.cuenta, "4321");
  assert.ok(auth.urlAutorizacion.startsWith("https://"));
  assert.equal(isM08PaymentsFeatureEnabled(), false);
  assert.equal(computePollDelayMs({ retryAfterSeconds: 4 }), 4000);
  assert.equal(sanitizeUiPaymentReason("  "), null);
});
