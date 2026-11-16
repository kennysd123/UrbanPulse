import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  consultarCatalogoEstablecimientos,
  type PaginaLeidaEstablecimientos,
  type ParametrosConsultaCatalogo,
  type PuertoLecturaCatalogoEstablecimientos,
} from "../../../src/establecimientos/aplicacion/consultar-catalogo-establecimientos.js";
import type { EstablecimientoResumenDto } from "../../../src/establecimientos/dominio/establecimiento.js";

const resumenEjemplo: EstablecimientoResumenDto = {
  establecimientoId: "demo-est-01",
  nombrePublico: "Cancha Sintética Demo",
  categoria: "cancha",
  ubicacion: {
    distrito: "ayacucho",
    direccionCivil: "Av. Demo 123",
  },
  servicios: ["Estacionamiento"],
  tarifaDesde: {
    concepto: "Hora diurna",
    montoCentimos: 4000,
    moneda: "PEN",
    criterio: "por_hora",
  },
};

describe("consultarCatalogoEstablecimientos — Aplicación", () => {
  it("retorna colección vacía cuando el puerto devuelve cero establecimientos", async () => {
    const puerto: PuertoLecturaCatalogoEstablecimientos = {
      leerPagina: async () => ({ establecimientos: [], hayMas: false }),
    };

    const resultado = await consultarCatalogoEstablecimientos({}, puerto);
    assert.equal(resultado.estado, "consultada");
    if (resultado.estado === "consultada") {
      assert.deepEqual(resultado.coleccion.establecimientos, []);
      assert.equal(resultado.coleccion.navegacion.limite, 20);
      assert.equal(resultado.coleccion.navegacion.desplazamiento, 0);
      assert.equal(resultado.coleccion.navegacion.hayMas, false);
      assert.equal(resultado.coleccion.navegacion.siguienteDesplazamiento, null);
      assert.equal(resultado.coleccion.navegacion.limiteNavegacionAlcanzado, false);
    }
  });

  it("calcula navegación con siguienteDesplazamiento cuando hayMas es true", async () => {
    const puerto: PuertoLecturaCatalogoEstablecimientos = {
      leerPagina: async (p) => {
        assert.equal(p.limite, 10);
        assert.equal(p.desplazamiento, 20);
        return { establecimientos: [resumenEjemplo], hayMas: true };
      },
    };

    const resultado = await consultarCatalogoEstablecimientos(
      { limite: 10, desplazamiento: 20 },
      puerto,
    );
    assert.equal(resultado.estado, "consultada");
    if (resultado.estado === "consultada") {
      assert.equal(resultado.coleccion.navegacion.siguienteDesplazamiento, 30);
      assert.equal(resultado.coleccion.navegacion.limiteNavegacionAlcanzado, false);
    }
  });

  it("marca limiteNavegacionAlcanzado cuando siguienteDesplazamiento superaría 10000", async () => {
    const puerto: PuertoLecturaCatalogoEstablecimientos = {
      leerPagina: async () => ({ establecimientos: [resumenEjemplo], hayMas: true }),
    };

    const resultado = await consultarCatalogoEstablecimientos(
      { limite: 20, desplazamiento: 9990 },
      puerto,
    );
    assert.equal(resultado.estado, "consultada");
    if (resultado.estado === "consultada") {
      assert.equal(resultado.coleccion.navegacion.siguienteDesplazamiento, null);
      assert.equal(resultado.coleccion.navegacion.limiteNavegacionAlcanzado, true);
    }
  });

  it("rechaza parámetros inválidos fuera de rango o tipo incorrecto", async () => {
    const puerto: PuertoLecturaCatalogoEstablecimientos = {
      leerPagina: async () => ({ establecimientos: [], hayMas: false }),
    };

    const r1 = await consultarCatalogoEstablecimientos({ limite: 0 }, puerto);
    assert.equal(r1.estado, "parametros-invalidos");

    const r2 = await consultarCatalogoEstablecimientos({ limite: 51 }, puerto);
    assert.equal(r2.estado, "parametros-invalidos");

    const r3 = await consultarCatalogoEstablecimientos({ limite: 10.5 }, puerto);
    assert.equal(r3.estado, "parametros-invalidos");

    const r4 = await consultarCatalogoEstablecimientos({ desplazamiento: -1 }, puerto);
    assert.equal(r4.estado, "parametros-invalidos");

    const r5 = await consultarCatalogoEstablecimientos({ desplazamiento: 10001 }, puerto);
    assert.equal(r5.estado, "parametros-invalidos");

    const r6 = await consultarCatalogoEstablecimientos({ categoria: "cine" }, puerto);
    assert.equal(r6.estado, "parametros-invalidos");

    const r7 = await consultarCatalogoEstablecimientos({ distrito: "lima" }, puerto);
    assert.equal(r7.estado, "parametros-invalidos");
  });

  it("pasa filtros válidos de categoría y distrito al puerto", async () => {
    let capturados: ParametrosConsultaCatalogo | undefined;
    const puerto: PuertoLecturaCatalogoEstablecimientos = {
      leerPagina: async (p) => {
        capturados = p;
        return { establecimientos: [resumenEjemplo], hayMas: false };
      },
    };

    const resultado = await consultarCatalogoEstablecimientos(
      { categoria: "cancha", distrito: "ayacucho" },
      puerto,
    );
    assert.equal(resultado.estado, "consultada");
    assert.equal(capturados?.categoria, "cancha");
    assert.equal(capturados?.distrito, "ayacucho");
  });

  it("devuelve lectura-no-acreditada cuando el puerto lanza una excepción", async () => {
    const puerto: PuertoLecturaCatalogoEstablecimientos = {
      leerPagina: async () => {
        throw new Error("Fallo simulado de base de datos");
      },
    };

    const resultado = await consultarCatalogoEstablecimientos({}, puerto);
    assert.equal(resultado.estado, "lectura-no-acreditada");
  });
});
