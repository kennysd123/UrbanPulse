import assert from "node:assert/strict";
import { test } from "node:test";
import { registrarSolicitudEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";
import type {
  CampoSolicitudEvento,
  PuertoRegistroSolicitudEvento,
  SolicitudInicialEvento,
} from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";

function solicitud(): SolicitudInicialEvento {
  return {
    solicitudId: "solicitud-1", clienteId: "cliente-1", unidadId: "ambiente-1",
    modalidad: "salon", fechaEvento: { anio: 2026, mes: 11, dia: 20 },
    cantidadPersonas: 30, serviciosSolicitados: [],
  };
}

class RegistroMemoria implements PuertoRegistroSolicitudEvento {
  readonly solicitudes = new Map<string, SolicitudInicialEvento>();
  llamadas = 0;
  async guardarNueva(entrada: SolicitudInicialEvento): Promise<"guardada" | "id-duplicado"> {
    this.llamadas++;
    if (this.solicitudes.has(entrada.solicitudId)) return "id-duplicado";
    this.solicitudes.set(entrada.solicitudId, entrada);
    return "guardada";
  }
}

for (const [caso, modalidad] of [["A04-01", "salon"], ["A04-02", "recreo"]] as const) {
  test(`${caso}: ${modalidad} sin horas, servicios explícitos vacíos`, async () => {
    const entrada = { ...solicitud(), modalidad };
    const registro = new RegistroMemoria();
    const resultado = await registrarSolicitudEvento(entrada, registro);
    assert.equal(resultado.estado, "registrada");
    assert.equal(registro.llamadas, 1);
    if (resultado.estado !== "registrada") assert.fail();
    assert.deepEqual(resultado.solicitud, entrada);
    assert.notEqual(resultado.solicitud, entrada);
    assert.notEqual(resultado.solicitud.fechaEvento, entrada.fechaEvento);
    assert.notEqual(resultado.solicitud.serviciosSolicitados, entrada.serviciosSolicitados);
    for (const campo of ["horaInicio", "horaFin", "fechaFin"]) {
      assert.equal(campo in resultado.solicitud, false);
    }
  });
}

for (const [caso, campo] of [["A04-03", "horaInicio"], ["A04-04", "horaFin"]] as const) {
  test(`${caso}: solo ${campo}`, async () => {
    const entrada = { ...solicitud(), [campo]: { hora: 18, minuto: 30 } };
    const registro = new RegistroMemoria();
    const resultado = await registrarSolicitudEvento(entrada, registro);
    assert.deepEqual(resultado, { estado: "registrada", solicitud: entrada });
    assert.equal(registro.llamadas, 1);
    assert.deepEqual(registro.solicitudes.get(entrada.solicitudId), entrada);
  });
}

test("A04-05: conserva período completo con fecha final explícita al día siguiente", async () => {
  const entrada = { ...solicitud(), horaInicio: { hora: 23, minuto: 0 },
    horaFin: { hora: 1, minuto: 0 }, fechaFin: { anio: 2026, mes: 11, dia: 21 },
    serviciosSolicitados: ["sonido"] };
  const registro = new RegistroMemoria();
  assert.deepEqual(await registrarSolicitudEvento(entrada, registro),
    { estado: "registrada", solicitud: entrada });
  assert.equal(registro.llamadas, 1);
});

for (const campo of ["fechaEvento", "cantidadPersonas", "serviciosSolicitados",
  "solicitudId", "clienteId", "unidadId"] as const) {
  test(`A04-06: falta ${campo}`, async () => {
    const entrada: { -readonly [K in keyof SolicitudInicialEvento]?: SolicitudInicialEvento[K] } = { ...solicitud() };
    delete entrada[campo];
    const registro = new RegistroMemoria();
    const resultado = await registrarSolicitudEvento(entrada as SolicitudInicialEvento, registro);
    assert.deepEqual(resultado, { estado: "rechazada", motivos: [{ tipo: "dato-ausente", campo }] });
    assert.equal(registro.llamadas, 0);
  });
}

const invalidos: readonly [CampoSolicitudEvento, unknown][] = [
  ["fechaEvento", { anio: 2026, mes: 2, dia: 29 }],
  ["fechaEvento", { anio: 1900, mes: 2, dia: 29 }],
  ["fechaEvento", { anio: 2026, mes: 4, dia: 31 }],
  ["fechaEvento", { anio: 0, mes: 1, dia: 1 }],
  ["fechaEvento", { anio: 10000, mes: 1, dia: 1 }],
  ["fechaEvento", { anio: 2026, mes: 13, dia: 1 }],
  ["fechaEvento", null],
  ["cantidadPersonas", 0], ["cantidadPersonas", -1], ["cantidadPersonas", 1.5],
  ["cantidadPersonas", Number.MAX_SAFE_INTEGER + 1], ["cantidadPersonas", NaN],
  ["cantidadPersonas", Infinity], ["cantidadPersonas", "30"],
  ["horaInicio", { hora: 24, minuto: 0 }],
  ["horaInicio", { hora: 18, minuto: -1 }],
  ["horaFin", { hora: 22, minuto: 60 }],
  ["horaFin", { hora: 22.5, minuto: 0 }],
  ["horaFin", null],
  ["fechaFin", { anio: 2026, mes: 2, dia: 30 }],
  ["fechaFin", null],
  ["solicitudId", ""], ["clienteId", " "], ["unidadId", ""],
  ["serviciosSolicitados", [""]], ["serviciosSolicitados", [" "]],
  ["serviciosSolicitados", "sonido"], ["serviciosSolicitados", [1]],
  ["serviciosSolicitados", Array(1)],
];
for (const [indice, [campo, valor]] of invalidos.entries()) {
  test(`A04-07.${indice + 1}: ${campo} presente inválido`, async () => {
    const entrada = { ...solicitud(), [campo]: valor } as SolicitudInicialEvento;
    const registro = new RegistroMemoria();
    assert.deepEqual(await registrarSolicitudEvento(entrada, registro),
      { estado: "rechazada", motivos: [{ tipo: "dato-invalido", campo }] });
    assert.equal(registro.llamadas, 0);
  });
}

test("A04-07: fecha bisiesta válida y límites civiles compatibles con el núcleo", async () => {
  for (const fechaEvento of [{ anio: 2000, mes: 2, dia: 29 },
    { anio: 1, mes: 1, dia: 1 }, { anio: 9999, mes: 12, dia: 31 }]) {
    const registro = new RegistroMemoria();
    const resultado = await registrarSolicitudEvento({ ...solicitud(), fechaEvento,
      cantidadPersonas: Number.MAX_SAFE_INTEGER,
      horaInicio: { hora: 0, minuto: 0 }, horaFin: { hora: 23, minuto: 59 } }, registro);
    assert.equal(resultado.estado, "registrada");
    assert.equal(registro.llamadas, 1);
  }
});

test("A04-08: registra solo solicitud parcial y aísla la copia de la entrada", async () => {
  const entrada = { ...solicitud(), horaInicio: { hora: 18, minuto: 0 },
    fechaEvento: { anio: 2026, mes: 11, dia: 20 },
    serviciosSolicitados: ["sonido"] };
  const registro = new RegistroMemoria();
  const resultado = await registrarSolicitudEvento(entrada, registro);
  assert.deepEqual(resultado, { estado: "registrada", solicitud: entrada });
  assert.equal(registro.llamadas, 1);
  const guardada = registro.solicitudes.get(entrada.solicitudId)!;
  assert.deepEqual(Object.keys(guardada).sort(), Object.keys(entrada).sort());
  assert.deepEqual(Object.keys(resultado).sort(), ["estado", "solicitud"]);
  entrada.horaInicio.hora = 19;
  entrada.fechaEvento.dia = 22;
  entrada.serviciosSolicitados.push("comida");
  assert.equal(guardada.horaInicio?.hora, 18);
  assert.equal(guardada.fechaEvento.dia, 20);
  assert.deepEqual(guardada.serviciosSolicitados, ["sonido"]);
});

for (const modalidad of ["cancha", "karaoke"] as const) {
  test(`A04-09: excluye ${modalidad}`, async () => {
    const registro = new RegistroMemoria();
    // @ts-expect-error La selección directa no pertenece al contrato de eventos.
    const entrada: SolicitudInicialEvento = { ...solicitud(), modalidad };
    assert.deepEqual(await registrarSolicitudEvento(entrada, registro), {
      estado: "rechazada", motivos: [{ tipo: "modalidad-no-admitida", campo: "modalidad" }],
    });
    assert.equal(registro.llamadas, 0);
  });
}

test("A04-10: ID duplicado no reemplaza la solicitud", async () => {
  const registro = new RegistroMemoria();
  await registrarSolicitudEvento(solicitud(), registro);
  const original = registro.solicitudes.get("solicitud-1");
  assert.deepEqual(await registrarSolicitudEvento({ ...solicitud(), cantidadPersonas: 100 }, registro),
    { estado: "id-duplicado" });
  assert.equal(registro.llamadas, 2);
  assert.equal(registro.solicitudes.size, 1);
  assert.equal(registro.solicitudes.get("solicitud-1"), original);
  assert.equal(original?.cantidadPersonas, 30);
});

test("A04-11: fallo del puerto no acredita persistencia ni reintenta", async () => {
  let llamadas = 0;
  const registro: PuertoRegistroSolicitudEvento = {
    async guardarNueva() { llamadas++; throw new Error("fallo de prueba"); },
  };
  assert.deepEqual(await registrarSolicitudEvento(solicitud(), registro),
    { estado: "persistencia-no-acreditada" });
  assert.equal(llamadas, 1);
});
