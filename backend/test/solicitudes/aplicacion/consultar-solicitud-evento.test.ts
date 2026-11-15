import assert from "node:assert/strict";
import { test } from "node:test";
import { consultarSolicitudEvento } from "../../../src/solicitudes/aplicacion/consultar-solicitud-evento.js";
import type { SolicitudInicialEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";

function solicitud(modalidad: "salon" | "recreo", mascara: number): SolicitudInicialEvento {
  return {
    solicitudId: " ID/á%2F ", clienteId: "cliente-demo", unidadId: "unidad-demo", modalidad,
    fechaEvento: { anio: 2026, mes: 12, dia: 20 }, cantidadPersonas: 4,
    serviciosSolicitados: ["decoración", "sonido", "sonido"],
    ...(mascara & 1 ? { horaInicio: { hora: 23, minuto: 0 } } : {}),
    ...(mascara & 2 ? { horaFin: { hora: 1, minuto: 0 } } : {}),
    ...(mascara & 4 ? { fechaFin: { anio: 2026, mes: 12, dia: 21 } } : {}),
  };
}

for (const solicitudId of ["", " \t", null, 1, undefined]) {
  test(`F4-01: ID inválido ${String(solicitudId)} no consulta`, async () => {
    assert.deepEqual(await consultarSolicitudEvento({ solicitudId: solicitudId as string }, {
      buscarPorId() { assert.fail("no debe consultar"); },
    }), { estado: "identificador-invalido" });
  });
}
for (const modalidad of ["salon", "recreo"] as const) {
  for (let mascara = 0; mascara < 8; mascara++) {
    test(`F4-02/04/12: ${modalidad}, opcionales ${mascara}`, async () => {
      const dato = { ...solicitud(modalidad, mascara),
        ...(mascara === 0 ? { serviciosSolicitados: [] } : {}) };
      const antes = structuredClone(dato);
      let llamadas = 0;
      const resultado = await consultarSolicitudEvento({ solicitudId: dato.solicitudId }, {
        buscarPorId(id) { llamadas++; assert.equal(id, dato.solicitudId); return dato; },
      });
      assert.equal(llamadas, 1);
      assert.deepEqual(resultado, { estado: "encontrada", solicitud: antes });
      assert.deepEqual(dato, antes);
    });
  }
}
test("F4-03: puerto inmediato/promesa, ausencia/excepción/rechazo", async () => {
  const dato = solicitud("salon", 0);
  assert.deepEqual(await consultarSolicitudEvento({ solicitudId: dato.solicitudId }, {
    buscarPorId: async () => dato,
  }), { estado: "encontrada", solicitud: dato });
  for (const buscarPorId of [() => null, async () => null]) {
    assert.deepEqual(await consultarSolicitudEvento({ solicitudId: "x" }, { buscarPorId }), { estado: "inexistente" });
  }
  for (const buscarPorId of [() => { throw Error("secreto"); }, async () => { throw Error("secreto"); }]) {
    assert.deepEqual(await consultarSolicitudEvento({ solicitudId: "x" }, { buscarPorId }), { estado: "lectura-no-acreditada" });
  }
});
test("F4-15: Aplicación conserva IDs punto admitidos por A-04", async () => {
  for (const solicitudId of [".", ".."]) {
    await consultarSolicitudEvento({ solicitudId }, { buscarPorId(id) { assert.equal(id, solicitudId); return null; } });
  }
});
