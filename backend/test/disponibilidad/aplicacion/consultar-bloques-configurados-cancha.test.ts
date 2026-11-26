import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consultarBloquesConfiguradosCancha,
  type EntradaConsultaBloquesCancha,
  type LecturaBloquesCancha,
} from "../../../src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.js";

const entrada = {
  recursoId: "cancha-1",
  fecha: { anio: 2028, mes: 2, dia: 29 },
};
const inicio = { fecha: entrada.fecha, hora: { hora: 9, minuto: 0 } };
const fin = { fecha: entrada.fecha, hora: { hora: 10, minuto: 0 } };
const bloque = { bloqueId: "b1", inicio, fin };
const cabecera = { revision: "r1", fecha: entrada.fecha, bloques: [bloque] };
const datosInvalidos = { tipo: "fallo-tecnico", causa: "datos-invalidos" };
const lecturaFallida = { tipo: "fallo-tecnico", causa: "lectura-fallida" } as const;

function recurso(
  revisiones: Extract<LecturaBloquesCancha, { tipo: "recurso-leido" }>["revisiones"],
): Extract<LecturaBloquesCancha, { tipo: "recurso-leido" }> {
  return { tipo: "recurso-leido", recursoId: entrada.recursoId, modalidad: "cancha", revisiones };
}

test("Entrada inválida: omite el puerto para ID vacío, espacios o fecha imposible", async () => {
  let llamadas = 0;
  for (const consulta of [
    { ...entrada, recursoId: "" },
    { ...entrada, recursoId: " \t " },
    { ...entrada, fecha: { ...entrada.fecha, anio: 2025 } },
  ]) {
    assert.deepEqual(
      await consultarBloquesConfiguradosCancha(consulta, {
        async leer() {
          llamadas++;
          return recurso([]);
        },
      }),
      { tipo: "entrada-invalida" },
    );
  }
  assert.equal(llamadas, 0);
});

test("consulta una fecha bisiesta con el identificador exacto en una sola llamada", async () => {
  const consulta = { ...entrada, recursoId: " Cancha-1 " };
  const llamadas: EntradaConsultaBloquesCancha[] = [];
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(consulta, {
      async leer(recibida) {
        llamadas.push(recibida);
        return { ...recurso([cabecera]), recursoId: recibida.recursoId };
      },
    }),
    {
      tipo: "configuracion-registrada",
      revision: "r1",
      bloques: [{ ...bloque, referencia: "America/Lima" }],
    },
  );
  assert.deepEqual(llamadas, [consulta]);
});

test("Identidad y modalidad: distingue recurso inexistente y otra modalidad", async () => {
  const inexistente = await consultarBloquesConfiguradosCancha(entrada, {
    leer: async () => ({ tipo: "recurso-inexistente" }),
  });
  const otra = await consultarBloquesConfiguradosCancha(entrada, {
    leer: async () => ({ ...recurso([{ ...cabecera, revision: " " }]), modalidad: "otra" }),
  });
  assert.deepEqual(inexistente, { tipo: "recurso-inexistente" });
  assert.deepEqual(otra, { tipo: "modalidad-fuera-de-alcance" });
});

test("Configuración ausente y registrada vacía tienen resultados distintos", async () => {
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, { leer: async () => recurso([]) }),
    { tipo: "configuracion-ausente" },
  );
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, {
      leer: async () => recurso([{ ...cabecera, bloques: [] }]),
    }),
    { tipo: "configuracion-registrada", revision: "r1", bloques: [] },
  );
});

test("Dos revisiones registradas: lee las cabeceras sin inspeccionar el detalle", async () => {
  let lecturasDeBloques = 0;
  const revisiones = [
    {
      ...cabecera,
      get bloques() {
        lecturasDeBloques++;
        return [null];
      },
    },
    { ...cabecera, revision: "r2", bloques: [] },
  ];
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, { leer: async () => recurso(revisiones) }),
    { tipo: "multiples-revisiones" },
  );
  assert.equal(lecturasDeBloques, 0);
});

test("Configuración inconsistente: rechaza completos los conjuntos con detalle inválido", async (t) => {
  const variantes = [
    ["ID duplicado con extremos idénticos", bloque],
    ["ID vacío", { ...bloque, bloqueId: " " }],
    ["extremo ausente", { bloqueId: "b2", inicio }],
    ["hora fuera de rango", { ...bloque, bloqueId: "b2", fin: { ...fin, hora: { hora: 24, minuto: 0 } } }],
    ["fecha imposible", { ...bloque, bloqueId: "b2", fin: { ...fin, fecha: { ...entrada.fecha, dia: 30 } } }],
    ["inicio de otra fecha", { ...bloque, bloqueId: "b2", inicio: { ...inicio, fecha: { ...entrada.fecha, dia: 28 } } }],
    ["fin igual al inicio", { ...bloque, bloqueId: "b2", fin: inicio }],
    ["fin anterior al inicio", { ...bloque, bloqueId: "b2", fin: { ...fin, hora: { hora: 8, minuto: 59 } } }],
  ] as const;
  for (const [nombre, variante] of variantes) {
    await t.test(nombre, async () => {
      assert.deepEqual(
        await consultarBloquesConfiguradosCancha(entrada, {
          leer: async () => recurso([{ ...cabecera, bloques: [bloque, variante] }]),
        }),
        datosInvalidos,
      );
    });
  }
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, {
      leer: async () => recurso([{ ...cabecera, bloques: null }]),
    }),
    datosInvalidos,
  );
});

test("Fuente inaccesible: distingue fallo devuelto o excepción de la ausencia", async () => {
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, { leer: async () => lecturaFallida }),
    lecturaFallida,
  );
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, {
      async leer() {
        throw new Error("fuente inaccesible");
      },
    }),
    lecturaFallida,
  );
});

test("Encabezado inválido: rechaza identidad ajena, revisión vacía, fecha ajena y revisiones duplicadas", async () => {
  const lecturas = [
    { ...recurso([cabecera]), recursoId: "CANCHA-1" },
    recurso([{ ...cabecera, revision: " \t" }]),
    recurso([{ ...cabecera, fecha: { ...entrada.fecha, dia: 28 } }]),
    recurso([cabecera, cabecera]),
    recurso([cabecera, { ...cabecera, revision: " " }]),
  ];
  for (const lectura of lecturas) {
    assert.deepEqual(
      await consultarBloquesConfiguradosCancha(entrada, { leer: async () => lectura }),
      datosInvalidos,
    );
  }
});
