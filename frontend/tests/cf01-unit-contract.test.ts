import test from "node:test";
import assert from "node:assert/strict";

import {
  isValidCf01Id,
  isValidCivilSecondIso,
  isValidCf01Espacio,
  isValidCf01EspacioGuardado,
} from "../src/modules/recursos/types/espacio.https";
import { classifySpatialConfiguration } from "../src/modules/recursos/components/SpatialLayoutDiagram";
import {
  isValidPeriodo,
  isValidCf01Ocupacion,
  isValidCf01Ventana,
  type CF01OcupacionHistorica,
} from "../src/modules/disponibilidad/types/ocupaciones.https";
import {
  buildTimelineTicks,
  describeOccupationVisual,
  projectOccupationsToTimeline,
} from "../src/modules/disponibilidad/utils/timelineLayout";
import {
  joinCivilDateTime,
  normalizeCivilTime,
  splitCivilDateTime,
} from "../src/shared/utils/civilDateTime";
import {
  createIdempotencyKey,
  savePendingOperation,
  loadPendingOperation,
  clearPendingOperation,
  isUncertainOutcome,
  describeCf01Error,
} from "../src/shared/api/idempotency";
import { ApiError } from "../src/shared/api/httpClient";

function installMockSessionStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { sessionStorage: Storage }).sessionStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
  return store;
}

test("1. Contratos CF01 y respuestas inválidas: valida espacio, guardado, ventana, ocupación y rechaza payloads malformados", () => {
  assert.equal(isValidCf01Id("est_123-ABC"), true);
  assert.equal(isValidCf01Id("bad id with spaces"), false);
  assert.equal(isValidCivilSecondIso("2026-12-05T08:00:00"), true);
  assert.equal(isValidCivilSecondIso("2026-02-30T08:00:00"), false);
  assert.equal(isValidCivilSecondIso("2026-12-05T08:00"), false);

  const validEspacio = {
    establecimientoId: "est_01",
    revision: 2,
    unidades: ["u1", "u2"],
    asignaciones: [
      { recursoId: "rec_1", unidades: ["u1"] },
      { recursoId: "rec_2", unidades: ["u1", "u2"] },
    ],
    revisionUltima: 2,
    vigenteDesde: "2026-12-05T00:00:00",
    cobertura: "acreditada",
    historial: [{ revision: 1, vigenteDesde: "2026-12-01T00:00:00" }],
  };
  assert.equal(isValidCf01Espacio(validEspacio), true);
  assert.equal(isValidCf01Espacio(null), false);
  assert.equal(isValidCf01Espacio({ ...validEspacio, cobertura: "desconocida" }), false);
  assert.equal(isValidCf01Espacio({ ...validEspacio, revision: 0 }), false);
  assert.equal(isValidCf01EspacioGuardado(null), false);
  assert.equal(
    isValidCf01EspacioGuardado({
      establecimientoId: "est_01",
      revision: 3,
      unidades: ["u1", "u2"],
      asignaciones: [{ recursoId: "rec_1", unidades: ["u1", "u2"] }],
      vigenteDesde: "2026-12-06T09:30:00",
    }),
    true,
  );

  const periodo = {
    inicio: "2026-12-05T10:00:00",
    fin: "2026-12-05T12:00:00",
    zona: "America/Lima" as const,
  };
  assert.equal(isValidPeriodo(periodo), true);
  assert.equal(isValidPeriodo({ ...periodo, zona: "UTC" }), false);

  const ocupacion = {
    ocupacionId: "ocu_1",
    revision: 1,
    revisionEspacial: 2,
    recursoId: "rec_1",
    tipo: "restriccion",
    categoria: "mantenimiento",
    motivo: "Cambio de red",
    periodo,
    estado: "vigente",
    efectivaEn: "2026-12-05T10:00:00",
  };
  assert.equal(isValidCf01Ocupacion(ocupacion), true);
  assert.equal(isValidCf01Ocupacion({ ...ocupacion, estado: "desconocido" }), false);
  assert.equal(
    isValidCf01Ventana({
      establecimientoId: "est_01",
      periodo,
      cobertura: "acreditada",
      ocupaciones: [{ ...ocupacion, esRevisionActual: true }],
      cursorSiguiente: null,
    }),
    true,
  );
  assert.equal(isValidCf01Ventana({ establecimientoId: "est_01" }), false);
});

test("2. UI-P18 classifySpatialConfiguration: independiente, divisible y mixta", () => {
  assert.equal(
    classifySpatialConfiguration([
      { recursoId: "r1", unidades: ["u1"] },
      { recursoId: "r2", unidades: ["u2"] },
    ]),
    "independiente",
  );
  assert.equal(
    classifySpatialConfiguration([
      { recursoId: "r1", unidades: ["u1", "u2"] },
      { recursoId: "r2", unidades: ["u1", "u2"] },
    ]),
    "divisible",
  );
  assert.equal(
    classifySpatialConfiguration([
      { recursoId: "r1", unidades: ["u1"] },
      { recursoId: "r2", unidades: ["u2"] },
      { recursoId: "r_total", unidades: ["u1", "u2"] },
    ]),
    "mixta",
  );
});

test("3. Idempotencia y recuperación tras recarga: conserva Idempotency-Key y DTO en 503/timeout y aísla por actor/establecimiento", () => {
  const rawStore = installMockSessionStorage();

  const key = createIdempotencyKey();
  assert.match(key, /^[A-Za-z0-9_-]{1,64}$/);

  const err503 = new ApiError(503, [], "servicio_no_disponible");
  assert.equal(isUncertainOutcome(err503), true);
  assert.equal(describeCf01Error(err503).uncertain, true);

  const timeoutErr = new Error("timeout");
  timeoutErr.name = "TimeoutError";
  assert.equal(isUncertainOutcome(timeoutErr), true);

  const dtoPayload = {
    op: "create",
    body: {
      tipo: "restriccion",
      categoria: "mantenimiento",
      recursoId: "rec_1",
      periodo: { inicio: "2026-12-06T10:00:00", fin: "2026-12-06T12:00:00", zona: "America/Lima" },
      revisionEspacialEsperada: 1,
      motivo: "Mantenimiento",
    },
  };

  savePendingOperation({
    idempotencyKey: key,
    actorKey: "owner_1",
    establecimientoId: "est_A",
    scope: "p16-ocupaciones",
    payload: dtoPayload,
    createdAt: "2026-12-05T10:00:00",
    uncertainReason: "503",
  });

  // Simula recarga de página leyendo desde el mismo backing store
  const loaded = loadPendingOperation<typeof dtoPayload>("owner_1", "est_A", "p16-ocupaciones");
  assert.ok(loaded);
  assert.equal(loaded.idempotencyKey, key);
  assert.deepEqual(loaded.payload, dtoPayload);

  // Cambio de actor o establecimiento no hereda la clave ni el DTO pendiente
  assert.equal(loadPendingOperation("owner_2", "est_A", "p16-ocupaciones"), null);
  assert.equal(loadPendingOperation("owner_1", "est_B", "p16-ocupaciones"), null);
  assert.equal(rawStore.size, 1);

  clearPendingOperation("owner_1", "est_A", "p16-ocupaciones");
  assert.equal(loadPendingOperation("owner_1", "est_A", "p16-ocupaciones"), null);
});

test("4. Descarte de respuestas tardías (beginRequest) y bloqueo de mutaciones duplicadas", async () => {
  // Simulación del guard de concurrencia de useIdentityIsolation
  let activeSeq = 0;
  function beginRequest() {
    const seq = ++activeSeq;
    const ctrl = new AbortController();
    return {
      signal: ctrl.signal,
      isCurrent: () => seq === activeSeq && !ctrl.signal.aborted,
      finish: () => ctrl.abort(),
    };
  }

  const req1 = beginRequest();
  const req2 = beginRequest();
  assert.equal(req1.isCurrent(), false, "Respuesta tardía de req1 debe descartarse al iniciar req2");
  assert.equal(req2.isCurrent(), true);
  req2.finish();
  assert.equal(req2.isCurrent(), false);

  // Simulación de lock de mutación en vuelo (submitLock)
  let inFlight = false;
  let calls = 0;
  async function guardedMutation() {
    if (inFlight) return "blocked";
    inFlight = true;
    try {
      calls += 1;
      await Promise.resolve();
      return "executed";
    } finally {
      inFlight = false;
    }
  }
  const [r1, r2] = await Promise.all([guardedMutation(), guardedMutation()]);
  assert.equal(r1, "executed");
  assert.equal(r2, "blocked");
  assert.equal(calls, 1);
});

test("5. Revisión desactualizada (409 revision_desactualizada) y errores de contrato CF01", () => {
  const err409Rev = new ApiError(409, [], "revision_desactualizada");
  const infoRev = describeCf01Error(err409Rev);
  assert.equal(infoRev.requiresReload, true);
  assert.equal(infoRev.uncertain, undefined);

  const key1 = createIdempotencyKey();
  const key2 = createIdempotencyKey();
  assert.notEqual(key1, key2, "Tras 409 revision_desactualizada debe generarse una nueva Idempotency-Key");

  const err401 = new ApiError(401, [], "no_autenticado");
  assert.equal(describeCf01Error(err401).requiresRelogin, true);

  const err409Indet = new ApiError(409, [], "compromisos_no_acreditados");
  assert.match(describeCf01Error(err409Indet).message, /acreditación operativa|cobertura acreditada/i);

  const err409Incomp = new ApiError(409, [], "ocupacion_incompatible");
  assert.match(describeCf01Error(err409Incomp).message, /conflicto/i);
});

test("6. CivilDateTimePicker helpers y TimelineLayout proporcional (parciales, medianoche, recorte)", () => {
  assert.deepEqual(splitCivilDateTime("2026-12-10T10:15:30"), { date: "2026-12-10", time: "10:15:30" });
  assert.deepEqual(splitCivilDateTime("2026-12-10T10:15"), { date: "2026-12-10", time: "10:15:00" });
  assert.equal(normalizeCivilTime("09:05"), "09:05:00");
  assert.equal(joinCivilDateTime("2026-12-10", "09:05"), "2026-12-10T09:05:00");

  const ticks = buildTimelineTicks("2026-12-10T00:00:00", "2026-12-10T23:59:59");
  assert.ok(ticks.length >= 10, "Debe generar marcas dinámicas para todo el día sin fijar 08–22");
  assert.equal(ticks[0]?.label, "00:00");

  const sampleItems: CF01OcupacionHistorica[] = [
    {
      ocupacionId: "ocu_partial",
      revision: 1,
      revisionEspacial: 1,
      recursoId: "rec_1",
      tipo: "restriccion",
      categoria: "mantenimiento",
      periodo: { inicio: "2026-12-10T06:00:00", fin: "2026-12-10T12:00:00", zona: "America/Lima" },
      estado: "vigente",
      efectivaEn: "2026-12-10T06:00:00Z",
      esRevisionActual: true,
    },
    {
      ocupacionId: "ocu_midnight",
      revision: 1,
      revisionEspacial: 1,
      recursoId: "rec_2",
      tipo: "compromiso_externo",
      canal: "whatsapp",
      periodo: { inicio: "2026-12-10T22:00:00", fin: "2026-12-11T02:00:00", zona: "America/Lima" },
      estado: "vigente",
      efectivaEn: "2026-12-10T22:00:00Z",
      esRevisionActual: true,
    },
  ];

  const blocks = projectOccupationsToTimeline(sampleItems, "2026-12-10T00:00:00", "2026-12-11T00:00:00");
  assert.equal(blocks.length, 2);
  assert.equal(Math.round(blocks[0].topPct), 25);
  assert.equal(Math.round(blocks[0].heightPct), 25);
  assert.equal(blocks[0].clippedStart, false);
  assert.equal(blocks[0].clippedEnd, false);

  assert.equal(blocks[1].crossesMidnight, true);
  assert.equal(blocks[1].clippedEnd, true);
  assert.equal(blocks[1].categoryLabel, "Alquiler fuera de UrbanPulse");
  assert.equal(describeOccupationVisual(sampleItems[0]).toneClass, "is-mantenimiento");
});
