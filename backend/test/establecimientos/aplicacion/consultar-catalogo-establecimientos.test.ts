import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  consultarCatalogoEstablecimientos,
  type PaginaLeidaEstablecimientos,
  type ParametrosConsultaCatalogo,
  type PuertoLecturaCatalogoEstablecimientos,
} from "../../../src/establecimientos/aplicacion/consultar-catalogo-establecimientos.js";
import type { EstablecimientoResumenDto } from "../../../src/establecimientos/dominio/establecimiento.js";

describe("Ubicación en aplicación (U05, U07, U08)", () => {
  it("entrega una clave NFC con tildes y valida por puntos de código", async () => {
    const largo = "😀".repeat(99) + "O\u0301";
    const claves: (string | undefined)[] = [];
    const lectura: PuertoLecturaCatalogoEstablecimientos = {
      async leerPagina(parametros) {
        claves.push(parametros.ubicacion);
        return { establecimientos: [], hayMas: false };
      },
    };
    for (const ubicacion of ["  JIRO\u0301N  PEÑA ", largo, undefined]) {
      assert.equal((await consultarCatalogoEstablecimientos({ ubicacion }, lectura)).estado, "consultada");
    }
    assert.deepEqual(claves, ["jirón  peña", "😀".repeat(99) + "ó", undefined]);
  });

  it("rechaza valores inválidos sin consultar el puerto", async () => {
    for (const ubicacion of ["", "   ", "\0a", "\u0085", "\u2028", "\u2029", "\ud800", "😀".repeat(101)]) {
      assert.deepEqual(
        await consultarCatalogoEstablecimientos({ ubicacion }, { async leerPagina() { assert.fail("lectura"); } }),
        { estado: "parametros-invalidos", motivos: ["ubicacion"] },
      );
    }
  });
});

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


describe("G7-F7 — validación textual", () => {
  for (const [nombre, q, esperado] of [
    ["ausente", undefined, undefined], ["un punto", "A", "a"],
    ["cien suplementarios", "😀".repeat(100), "😀".repeat(100)],
    ["NFC y recorte", "  SALO\u0301N  ", "salón"],
    ["ñ y espacios interiores", " PEÑA  CENTRAL ", "peña  central"],
    ["expansión posterior al límite", "İ".repeat(100), "i\u0307".repeat(100)],
    ["ZWJ", "👩‍💻", "👩‍💻"],
  ] as const) {
    it(nombre, async () => {
      let parametros: ParametrosConsultaCatalogo | undefined;
      const r = await consultarCatalogoEstablecimientos({ q }, { leerPagina: async p => {
        parametros = p; return { establecimientos: [], hayMas: false };
      } });
      assert.equal(r.estado, "consultada");
      assert.equal(parametros?.q, esperado);
      if (q === undefined) assert.equal(Object.hasOwn(parametros!, "q"), false);
    });
  }
  for (const [nombre, q] of [
    ["vacío", ""], ["espacios", "   "], ["101 puntos", "😀".repeat(101)],
    ["NUL", "a\0"], ["tab exterior", "\ta"], ["C1", "a\u0085"],
    ["separador línea", "a\u2028"], ["separador párrafo", "a\u2029"],
    ["sustituto alto", "\ud800"], ["sustituto bajo", "\udfff"],
    ["null", null], ["número", 12],
  ] as const) {
    it(`rechaza ${nombre} sin lectura`, async () => {
      const r = await consultarCatalogoEstablecimientos({ q: q as string }, {
        leerPagina: async () => { assert.fail("no debe leer"); },
      });
      assert.equal(r.estado, "parametros-invalidos");
      if (r.estado === "parametros-invalidos") assert.ok(r.motivos.includes("q"));
    });
  }
});

describe("G7-F8 — validación de servicio", () => {
  for (const [nombre, servicio, esperado] of [
    ["ausente", undefined, undefined], ["un punto", "A", "a"],
    ["cien suplementarios", "😀".repeat(100), "😀".repeat(100)],
    ["NFC y recorte", "  SALO\u0301N  ", "salón"],
    ["ñ y espacios interiores", " PEÑA  CENTRAL ", "peña  central"],
    ["expansión posterior al límite", "İ".repeat(100), "i\u0307".repeat(100)],
    ["ZWJ", "👩‍💻", "👩‍💻"],
  ] as const) {
    it(nombre, async () => {
      let parametros: ParametrosConsultaCatalogo | undefined;
      const r = await consultarCatalogoEstablecimientos({ servicio }, { leerPagina: async p => {
        parametros = p; return { establecimientos: [], hayMas: false };
      } });
      assert.equal(r.estado, "consultada");
      assert.equal(parametros?.servicio, esperado);
      if (servicio === undefined) assert.equal(Object.hasOwn(parametros!, "servicio"), false);
    });
  }
  for (const [nombre, servicio] of [
    ["vacío", ""], ["espacios", "   "], ["101 puntos", "😀".repeat(101)],
    ["NUL", "a\0"], ["tab exterior", "\ta"], ["C1", "a\u0085"],
    ["separador línea", "a\u2028"], ["separador párrafo", "a\u2029"],
    ["sustituto alto", "\ud800"], ["sustituto bajo", "\udfff"],
    ["null", null], ["número", 12],
  ] as const) {
    it(`rechaza ${nombre} sin lectura`, async () => {
      const r = await consultarCatalogoEstablecimientos({ servicio: servicio as string }, {
        leerPagina: async () => { assert.fail("no debe leer"); },
      });
      assert.equal(r.estado, "parametros-invalidos");
      if (r.estado === "parametros-invalidos") assert.ok(r.motivos.includes("servicio"));
    });
  }
});


it("G7-F8 conserva navegación y transmite filtros independientes", async () => {
  const resultado = await consultarCatalogoEstablecimientos({
    q: " CANCHA ", servicio: " PISCINA ", categoria: "cancha", distrito: "ayacucho", limite: 20, desplazamiento: 9990,
  }, {leerPagina: async p => {
    assert.deepEqual(p, {q: "cancha", servicio: "piscina", categoria: "cancha", distrito: "ayacucho", limite: 20, desplazamiento: 9990});
    return {establecimientos: [], hayMas: true};
  }});
  assert.equal(resultado.estado, "consultada");
  if (resultado.estado === "consultada") {
    assert.equal(resultado.coleccion.navegacion.siguienteDesplazamiento, null);
    assert.equal(resultado.coleccion.navegacion.limiteNavegacionAlcanzado, true);
  }
});
