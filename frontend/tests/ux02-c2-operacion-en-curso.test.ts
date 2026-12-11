import test from "node:test";
import assert from "node:assert/strict";
import {
  cargarOperacionEnCurso,
  descartarOperacionEnCurso,
  describirBloqueoInicio,
  guardarOperacionEnCurso,
  rutaOperacion,
  type OperacionEnCurso,
} from "../src/modules/disponibilidad/utils/operacionEnCurso";

function almacenMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
    datos,
  };
}

// 2026-12-10 19:00 America/Lima = 2026-12-11T00:00:00Z; la retención vence a las 6:17 PM del 9 (23:17Z).
const OP: OperacionEnCurso = {
  procesoId: "756e282b-9a67-4d40-88da-750da1436a68",
  recursoId: "aaa6fc86-4175-4643-9bac-377a6fddbdd8",
  recursoNombre: "Cancha Grande A",
  fecha: "2026-12-10",
  horaInicio: 19,
  horaFin: 21,
  venceEn: "2026-12-09T23:17:08.000Z",
};
const ANTES = Date.parse("2026-12-09T23:10:00.000Z");
const DESPUES = Date.parse("2026-12-09T23:17:08.000Z");

test("C2: la operación en curso se recuerda por cliente y se descarta al vencer su retención", () => {
  const almacen = almacenMemoria();
  guardarOperacionEnCurso("cliente-1", OP, almacen);
  assert.deepEqual(cargarOperacionEnCurso("cliente-1", ANTES, almacen), OP);
  assert.equal(cargarOperacionEnCurso("cliente-2", ANTES, almacen), null, "no se comparte entre cuentas");
  assert.equal(cargarOperacionEnCurso("cliente-1", DESPUES, almacen), null, "vencida a igualdad");
  assert.equal(almacen.datos.size, 0, "la vencida se elimina");
  guardarOperacionEnCurso("cliente-1", OP, almacen);
  descartarOperacionEnCurso("cliente-1", almacen);
  assert.equal(cargarOperacionEnCurso("cliente-1", ANTES, almacen), null);
});

test("C2: datos corruptos o incompletos no se usan", () => {
  const almacen = almacenMemoria();
  almacen.setItem("urbanpulse:ux02:operacion-en-curso:cliente-1", "{no es json");
  assert.equal(cargarOperacionEnCurso("cliente-1", ANTES, almacen), null);
  almacen.setItem("urbanpulse:ux02:operacion-en-curso:cliente-1", JSON.stringify({ ...OP, venceEn: "mañana" }));
  assert.equal(cargarOperacionEnCurso("cliente-1", ANTES, almacen), null);
});

test("C2: RETENCION_ACTIVA_EXISTENTE con retención sin Reserva lleva a esa misma operación", () => {
  const aviso = describirBloqueoInicio(OP, { estado: "retenida", reservaId: null, venceEn: OP.venceEn });
  assert.equal(aviso.tipo, "retenida");
  assert.match(aviso.mensaje, /Cancha Grande A/);
  assert.match(aviso.mensaje, /7:00 PM – 9:00 PM/);
  assert.match(aviso.mensaje, /6:17 PM/, "hora de vencimiento en America/Lima, 12 h");
  assert.deepEqual(aviso.accion, { etiqueta: "Continuar con mi reserva", ruta: rutaOperacion(OP.procesoId) });
  assert.doesNotMatch(aviso.mensaje, /reintent/i, "no promete reintentos");
});

test("C2 (M05-01): con la Reserva de esta pestaña confirmada, el bloqueo procede de otra operación pendiente", () => {
  const aviso = describirBloqueoInicio(OP, { estado: "retenida", reservaId: "5c96da44", venceEn: OP.venceEn });
  assert.equal(aviso.tipo, "confirmada");
  assert.match(aviso.mensaje, /ya está confirmada/);
  // La retención de una Reserva confirmada ya no cuenta: no se promete esperar a su vencimiento.
  assert.doesNotMatch(aviso.mensaje, /a partir de las|6:17 PM/);
  assert.match(aviso.mensaje, /otra pestaña o dispositivo/);
  assert.match(aviso.mensaje, /10 minutos/);
  assert.deepEqual(aviso.accion, { etiqueta: "Ver Mis reservas", ruta: "/reservas-gras" });
});

test("C2: sin operación conocida (otra pestaña o dispositivo) el aviso es genérico y acotado", () => {
  for (const [op, consulta] of [
    [null, null],
    [OP, null],
    [OP, { estado: "expirada", reservaId: null, venceEn: OP.venceEn }],
  ] as const) {
    const aviso = describirBloqueoInicio(op, consulta);
    assert.equal(aviso.tipo, "desconocida");
    assert.match(aviso.mensaje, /10 minutos/);
    assert.equal(aviso.accion?.ruta, "/reservas-gras");
  }
});
