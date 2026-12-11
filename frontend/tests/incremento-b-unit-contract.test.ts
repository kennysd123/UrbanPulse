import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getOperacionGrasHttps,
  postIniciarOperacionGrasHttps,
} from "../src/modules/disponibilidad/api/operacionesGras.https.api";
import {
  detalleReservaGrasRoute,
  formatClaveBloqueLegible,
  formatPeriodoReserva,
  getDetalleReservaGrasHttps,
  listEstablecimientoReservasGrasHttps,
  listMisReservasGrasHttps,
  ownerReservasGrasRoute,
} from "../src/modules/reservas/api/reservasGras.https.api";
import { ReservaResumenFinanciero } from "../src/modules/reservas/components/ReservaResumenFinanciero";
import { ApiError } from "../src/shared/api/httpClient";

test("Incremento B rutas y formateo de periodo", () => {
  assert.equal(detalleReservaGrasRoute("res 01"), "/reservas-gras/res%2001");
  assert.equal(ownerReservasGrasRoute("est/01"), "/cuenta/establecimientos/est%2F01/reservas-gras");

  // Formato vigente desde d452b13 (UX02, decisión 14 de approval.md, «Horarios AM/PM»): 12 h es-PE en America/Lima.
  // Sustituye la expectativa histórica de 6a9a669 («10:00 – 11:00 · Hora de Lima», 24 h); la conversión a Lima sigue
  // comprobándose: 15:00Z son las 10:00 AM.
  const periodo = formatPeriodoReserva("2026-12-06T15:00:00.000Z", "2026-12-06T16:00:00.000Z");
  assert.match(periodo.horarioLabel, /^10:00\sAM\s–\s11:00\sAM$/);
  assert.match(formatClaveBloqueLegible("g1.rec1.2026-12-07.08"), /^7 de diciembre de 2026 ·\s0?8:00\sAM\s–\s0?9:00\sAM$/);
});

test("FE-B05 Incremento A preservado: postIniciarOperacionGrasHttps mantiene Idempotency-Key sin duplicación y recupera tras respuesta perdida", async () => {
  const originalFetch = globalThis.fetch;
  const capturedKeys: (string | undefined)[] = [];
  let attempt = 0;
  const bodyOperacion = {
    procesoId: "proc-a-1",
    retencionId: "ret-a-1",
    obligacionId: "obl-a-1",
    operacionId: "op-a-1",
    estado: "retenida",
    estadoObligacion: "pendiente",
    adquiridaEn: "2026-12-06T14:00:00.000Z",
    venceEn: "2026-12-06T14:10:00.000Z",
    moneda: "PEN",
    totalCentimos: 8000,
    adelantoCentimos: null,
    modalidadPago: "total",
    opcion: "total",
    requeridoCentimos: 8000,
    condicionesVersion: "v1",
    clavesDeBloque: ["g1.rec.2026-12-06.10"],
    desglose: [{ claveDeBloque: "g1.rec.2026-12-06.10", franja: "diurna", tarifaCentimos: 8000 }],
  };
  try {
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      attempt += 1;
      const hdrs = (init?.headers ?? {}) as Record<string, string>;
      capturedKeys.push(hdrs["Idempotency-Key"]);
      if (attempt === 1) {
        return new Response(
          JSON.stringify({ error: "RESULTADO_INCIERTO", mensaje: "Respuesta perdida temporalmente" }),
          { status: 503, headers: { "Content-Type": "application/json", "Retry-After": "1" } },
        );
      }
      return new Response(JSON.stringify(bodyOperacion), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const payload = {
      establecimientoId: "est-1",
      recursoId: "rec-1",
      clavesDeBloque: ["g1.rec.2026-12-06.10"],
      condicionesVersion: "v1",
      opcion: "total" as const,
    };

    await assert.rejects(
      () => postIniciarOperacionGrasHttps(payload, "idem-key-00000001"),
      (err: unknown) => err instanceof ApiError && err.status === 503,
    );

    const recovered = await postIniciarOperacionGrasHttps(payload, "idem-key-00000001");
    assert.deepEqual(capturedKeys, ["idem-key-00000001", "idem-key-00000001"]);
    assert.equal(recovered.procesoId, "proc-a-1");
    assert.equal(recovered.estado, "retenida");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Incremento B consumidores HTTP: rutas exactas E2-B/E3/E4/E5 y parseo de 503 Retry-After", async () => {
  const originalFetch = globalThis.fetch;
  const calls: { url: string; method?: string; credentials?: RequestCredentials }[] = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push({ url, method: init?.method, credentials: init?.credentials });
      if (url.includes("/reservas-gras/res-503")) {
        return new Response(
          JSON.stringify({ error: "RESULTADO_INCIERTO", mensaje: "No verificable" }),
          { status: 503, headers: { "Content-Type": "application/json", "Retry-After": "4" } },
        );
      }
      if (url.includes("/operaciones-gras/proc-1")) {
        return new Response(
          JSON.stringify({
            procesoId: "proc-1",
            retencionId: "ret-1",
            obligacionId: "obl-1",
            operacionId: "op-1",
            estado: "confirmada",
            reservaId: "res-1",
            estadoObligacion: "pendiente",
            adquiridaEn: "2026-12-06T14:00:00.000Z",
            venceEn: "2026-12-06T14:10:00.000Z",
            moneda: "PEN",
            totalCentimos: 8000,
            adelantoCentimos: null,
            modalidadPago: "total",
            opcion: "total",
            requeridoCentimos: 8000,
            condicionesVersion: "v1",
            clavesDeBloque: ["g1.rec.2026-12-06.10"],
            desglose: [{ claveDeBloque: "g1.rec.2026-12-06.10", franja: "diurna", tarifaCentimos: 8000 }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ reservas: [], siguienteCursor: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const op = await getOperacionGrasHttps("proc-1");
    assert.equal(op.estado, "confirmada");
    assert.equal(op.reservaId, "res-1");

    await listMisReservasGrasHttps({ limite: 20, cursor: "cur_abc" });
    await listEstablecimientoReservasGrasHttps("est-1", { limite: 10 });

    await assert.rejects(
      () => getDetalleReservaGrasHttps("res-503"),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 503);
        assert.equal(err.code, "RESULTADO_INCIERTO");
        assert.equal(err.retryAfterSeconds, 4);
        return true;
      },
    );

    assert.equal(calls[0].url, "/api/v1/operaciones-gras/proc-1");
    assert.equal(calls[1].url, "/api/v1/reservas-gras?limite=20&cursor=cur_abc");
    assert.equal(calls[2].url, "/api/v1/establecimientos/est-1/reservas-gras?limite=10");
    assert.equal(calls[3].url, "/api/v1/reservas-gras/res-503");
    assert.ok(calls.every((c) => c.credentials === "include"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Incremento B ReservaResumenFinanciero: verificado, null -> No disponible y no_verificable sin S/ 0.00", () => {
  const htmlVerificado = renderToStaticMarkup(
    createElement(ReservaResumenFinanciero, {
      totalCentimos: 8000,
      requeridoCentimos: 2400,
      opcion: "adelanto",
      modalidadPago: "eleccion",
      resumenFinanciero: {
        estado: "verificado",
        aplicadoCentimos: 2400,
        pendienteCentimos: 5600,
        recepcionPosterior: null,
      },
    }),
  );
  assert.match(htmlVerificado, /S\/\s*80\.00/);
  assert.match(htmlVerificado, /S\/\s*24\.00/);
  assert.match(htmlVerificado, /S\/\s*56\.00/);

  const htmlNull = renderToStaticMarkup(
    createElement(ReservaResumenFinanciero, {
      totalCentimos: 8000,
      requeridoCentimos: 8000,
      opcion: "total",
      modalidadPago: "total",
      resumenFinanciero: {
        estado: "verificado",
        aplicadoCentimos: null,
        pendienteCentimos: null,
        recepcionPosterior: null,
      },
    }),
  );
  assert.match(htmlNull, /No disponible/);
  assert.doesNotMatch(htmlNull, /S\/\s*0\.00/);

  const htmlNoVerificable = renderToStaticMarkup(
    createElement(ReservaResumenFinanciero, {
      totalCentimos: 8000,
      requeridoCentimos: 8000,
      opcion: "total",
      modalidadPago: "total",
      compact: true,
      resumenFinanciero: { estado: "no_verificable" },
    }),
  );
  assert.match(htmlNoVerificable, /Resumen financiero no verificable/);
  assert.doesNotMatch(htmlNoVerificable, /Aplicado:/);
});
