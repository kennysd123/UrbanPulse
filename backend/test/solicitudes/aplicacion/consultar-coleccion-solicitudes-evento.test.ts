import assert from "node:assert/strict";
import { test } from "node:test";
import { consultarColeccionSolicitudesEvento as consultar } from "../../../src/solicitudes/aplicacion/consultar-coleccion-solicitudes-evento.js";
for (const [entrada, esperado] of [[{}, { limite: 20, desplazamiento: 0 }], [{ limite: 1, desplazamiento: 0 }, { limite: 1, desplazamiento: 0 }], [{ limite: 50, desplazamiento: 10000 }, { limite: 50, desplazamiento: 10000 }]] as const) {
  test(`parámetros válidos ${JSON.stringify(entrada)}`, async () => {
    let llamadas = 0;
    const r = await consultar(entrada, { async leerPagina(p) { llamadas++; assert.deepEqual(p, esperado); return { solicitudes: [], hayMas: false }; } });
    assert.deepEqual(r, { estado: "consultada", solicitudes: [], navegacion: { ...esperado, hayMas: false, siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false } });
    assert.equal(llamadas, 1);
  });
}
for (const campo of ["limite", "desplazamiento"] as const) for (const valor of [null, "2", NaN, Infinity, -1, 1.5, campo === "limite" ? 51 : 10001]) {
  test(`rechaza ${campo} ${String(valor)}`, async () => {
    assert.deepEqual(await consultar({ [campo]: valor } as any, { async leerPagina() { assert.fail(); } }), { estado: "parametros-invalidos", campos: [campo] });
  });
}
test("orden de errores y límite cero", async () => {
  assert.deepEqual(await consultar({ limite: 0, desplazamiento: -1 }, { async leerPagina() { assert.fail(); } }), { estado: "parametros-invalidos", campos: ["limite", "desplazamiento"] });
});
for (const desplazamiento of [0, 9950, 9999, 10000]) test(`navegación ${desplazamiento}`, async () => {
  const r = await consultar({ limite: 50, desplazamiento }, { async leerPagina() { return { solicitudes: [], hayMas: true }; } });
  assert.equal(r.estado, "consultada"); if (r.estado !== "consultada") return;
  assert.equal(r.navegacion.siguienteDesplazamiento, desplazamiento + 50 <= 10000 ? desplazamiento + 50 : null);
  assert.equal(r.navegacion.limiteNavegacionAlcanzado, desplazamiento + 50 > 10000);
});
test("error del puerto no equivale a colección vacía", async () => {
  assert.deepEqual(await consultar({}, { async leerPagina() { throw Error("privado"); } }), { estado: "lectura-no-acreditada" });
});
