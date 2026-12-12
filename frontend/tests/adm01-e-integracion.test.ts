// ADM01-E — ajustes de integración: activación de canchas comunicada sin falso éxito (§6 del mandato de integración).
import assert from "node:assert/strict";
import test from "node:test";
import { resumirActivacionCanchas } from "../src/modules/recursos/utils/canchasConfigAssistant";

const base = {
  revisionEspacial: 2,
  vigenteDesde: "2026-12-12T10:00:00",
  declaracionId: "d1",
  compromisosRegistrados: [],
};

test("activación: sin política comercial la cancha queda registrada e inactiva, con lo que falta y su paso", () => {
  const r = resumirActivacionCanchas(
    {
      ...base,
      recursosCreados: [{ ref: "c1", recursoId: "r1", nombre: "Cancha 1" }],
      activados: [],
      noActivados: [{ recursoId: "r1", pendientes: ["politica_comercial"] }],
    },
    [],
  );
  assert.deepEqual(r.activadas, []);
  assert.equal(r.inactivas.length, 1);
  assert.match(r.mensaje, /«Cancha 1» quedó registrada pero inactiva: falta configurar tarifas/);
  assert.doesNotMatch(r.mensaje, /quedó activa/);
  assert.equal(r.pasoPendiente, "registrar_politica_comercial");
});

test("activación: horario pendiente tiene prioridad y se nombran ambas faltas", () => {
  const r = resumirActivacionCanchas(
    {
      ...base,
      recursosCreados: [],
      activados: [],
      noActivados: [{ recursoId: "r9", pendientes: ["horario", "politica_comercial"] }],
    },
    [{ recursoId: "r9", nombre: "Cancha Norte" }],
  );
  assert.match(r.mensaje, /«Cancha Norte» quedó registrada pero inactiva: falta configurar horario y configurar tarifas/);
  assert.equal(r.pasoPendiente, "registrar_horario");
});

test("activación: con política completa solo informa las canchas efectivamente activadas", () => {
  const r = resumirActivacionCanchas(
    {
      ...base,
      recursosCreados: [
        { ref: "a", recursoId: "ra", nombre: "Cancha A" },
        { ref: "b", recursoId: "rb", nombre: "Cancha B" },
      ],
      activados: ["ra", "rb"],
      noActivados: [],
    },
    [],
  );
  assert.equal(r.mensaje, "«Cancha A», «Cancha B» quedaron activas.");
  assert.equal(r.pasoPendiente, null);
  assert.equal(r.inactivas.length, 0);
});

test("activación: sin activación solicitada no hay aviso", () => {
  const r = resumirActivacionCanchas({ ...base, recursosCreados: [], activados: [], noActivados: [] }, []);
  assert.equal(r.mensaje, "");
});

test("asistente móvil: contexto del paso actual («Paso 4 de 6 · Fotografías»)", async () => {
  const { pasoActualTexto } = await import("../src/modules/establecimientos/components/M02Ui");
  assert.equal(pasoActualTexto(3), "Paso 4 de 6 · Fotografías");
  assert.equal(pasoActualTexto(0), "Paso 1 de 6 · Información general");
  assert.equal(pasoActualTexto(9), "Paso 6 de 6 · Confirmación");
});
