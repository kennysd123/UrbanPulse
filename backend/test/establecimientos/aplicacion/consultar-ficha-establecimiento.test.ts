import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  consultarFichaEstablecimiento,
  type DatosBaseEstablecimientoPublico,
  type PuertoCoordinacionLectura,
  type PuertoLecturaFichaEstablecimiento,
} from "../../../src/establecimientos/aplicacion/consultar-ficha-establecimiento.js";
import type { PuertoLecturaRecursosPublicos } from "../../../src/establecimientos/aplicacion/puerto-lectura-recursos-publicos.js";
import type { RecursoInformativoDto } from "../../../src/establecimientos/dominio/establecimiento.js";

const baseEjemplo: DatosBaseEstablecimientoPublico = {
  establecimientoId: "demo-est-01",
  nombrePublico: "Cancha Sintética Demo",
  categoria: "cancha",
  descripcionPublica: "Descripción pública válida",
  ubicacion: {
    distrito: "ayacucho",
    direccionCivil: "Av. Demo 123",
  },
  servicios: ["Estacionamiento"],
  horariosAtencion: [
    { dias: "Lunes a Viernes", horaApertura: "08:00", horaCierre: "22:00" },
  ],
  tarifasReferenciales: [],
  condicionesPublicas: ["Uso obligatorio de zapatillas."],
};

const recursoEjemplo: RecursoInformativoDto = {
  recursoId: "demo-rec-01",
  nombre: "Cancha 1",
  modalidad: "gras_sintetico",
  capacidadReferencial: 14,
  tarifaReferencial: {
    concepto: "Hora de juego",
    montoCentimos: 4000,
    moneda: "PEN",
    criterio: "por_hora",
  },
};

describe("consultarFichaEstablecimiento — Aplicación", () => {
  it("rechaza identificadores inválidos, vacíos, puntos o con caracteres no permitidos", async () => {
    const puertoFicha: PuertoLecturaFichaEstablecimiento = { leerFichaPublica: async () => null };
    const puertoRecursos: PuertoLecturaRecursosPublicos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => [],
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    };

    const idsInvalidos = ["", "  ", ".", "..", "est/123", "est\\123", "est id", "a".repeat(65)];
    for (const id of idsInvalidos) {
      const res = await consultarFichaEstablecimiento({ establecimientoId: id }, puertoFicha, puertoRecursos);
      assert.equal(res.estado, "identificador-invalido", `Debe rechazar id: '${id}'`);
    }
  });

  it("retorna inexistente cuando el puerto de ficha devuelve null", async () => {
    const puertoFicha: PuertoLecturaFichaEstablecimiento = { leerFichaPublica: async () => null };
    const puertoRecursos: PuertoLecturaRecursosPublicos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => [],
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    };

    const res = await consultarFichaEstablecimiento(
      { establecimientoId: "demo-est-inexistente" },
      puertoFicha,
      puertoRecursos,
    );
    assert.equal(res.estado, "inexistente");
  });

  it("retorna encontrada componiendo la ficha con recursos asociados", async () => {
    const puertoFicha: PuertoLecturaFichaEstablecimiento = {
      leerFichaPublica: async () => baseEjemplo,
    };
    const puertoRecursos: PuertoLecturaRecursosPublicos = {
      obtenerRecursosPublicosPorEstablecimiento: async (id) => {
        assert.equal(id, "demo-est-01");
        return [recursoEjemplo];
      },
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    };

    const res = await consultarFichaEstablecimiento(
      { establecimientoId: "demo-est-01" },
      puertoFicha,
      puertoRecursos,
    );
    assert.equal(res.estado, "encontrada");
    if (res.estado === "encontrada") {
      assert.equal(res.establecimiento.establecimientoId, "demo-est-01");
      assert.equal(res.establecimiento.nombrePublico, "Cancha Sintética Demo");
      assert.equal(res.establecimiento.recursos.length, 1);
      assert.equal(res.establecimiento.recursos[0].recursoId, "demo-rec-01");
    }
  });

  it("compone exitosamente un establecimiento sin recursos asociados", async () => {
    const puertoFicha: PuertoLecturaFichaEstablecimiento = {
      leerFichaPublica: async () => baseEjemplo,
    };
    const puertoRecursos: PuertoLecturaRecursosPublicos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => [],
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    };

    const res = await consultarFichaEstablecimiento(
      { establecimientoId: "demo-est-01" },
      puertoFicha,
      puertoRecursos,
    );
    assert.equal(res.estado, "encontrada");
    if (res.estado === "encontrada") {
      assert.deepEqual(res.establecimiento.recursos, []);
    }
  });

  it("retorna lectura-no-acreditada si falla el puerto de recursos (no oculta el fallo)", async () => {
    const puertoFicha: PuertoLecturaFichaEstablecimiento = {
      leerFichaPublica: async () => baseEjemplo,
    };
    const puertoRecursos: PuertoLecturaRecursosPublicos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => {
        throw new Error("Fallo de conexión en Recursos");
      },
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    };

    const res = await consultarFichaEstablecimiento(
      { establecimientoId: "demo-est-01" },
      puertoFicha,
      puertoRecursos,
    );
    assert.equal(res.estado, "lectura-no-acreditada");
  });

  it("ejecuta la lectura bajo el coordinador transaccional cuando se proporciona", async () => {
    let ejecutoTransaccion = false;
    const coordinador: PuertoCoordinacionLectura = {
      ejecutarEnTransaccionLectura: async (op) => {
        ejecutoTransaccion = true;
        return await op();
      },
    };
    const puertoFicha: PuertoLecturaFichaEstablecimiento = {
      leerFichaPublica: async () => baseEjemplo,
    };
    const puertoRecursos: PuertoLecturaRecursosPublicos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => [recursoEjemplo],
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    };

    const res = await consultarFichaEstablecimiento(
      { establecimientoId: "demo-est-01" },
      puertoFicha,
      puertoRecursos,
      coordinador,
    );
    assert.equal(res.estado, "encontrada");
    assert.equal(ejecutoTransaccion, true);
  });
});
