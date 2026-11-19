import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { consultarDisponibilidadCancha } from "../../../src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.js";
import type { PuertoEvidenciasDisponibilidadCancha } from "../../../src/disponibilidad/aplicacion/puerto-evidencias-disponibilidad-cancha.js";
import type {
  EntradaEvaluacionCancha,
  PaqueteEvidencias,
} from "../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js";
import type { EntradaPeriodo } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";
import { crearPaqueteBase } from "../dominio/evaluar-disponibilidad-cancha.test.js";

const refLima = { estado: "acreditada", zona: REFERENCIA_FUNCIONAL } as const;

function desconvertirPeriodos(paquete: any): PaqueteEvidencias<EntradaPeriodo> {
  const json = JSON.stringify(paquete, (k, v) => {
    if (v && v.estado === "valido" && v.periodo) {
      return {
        inicio: v.periodo.inicio,
        fin: v.periodo.fin,
        referencia: refLima,
      };
    }
    if (v && v.estado === "no-acreditado") {
      return {
        inicio: { fecha: { anio: 2026, mes: 11, dia: 18 }, hora: { hora: 10, minuto: 0 } },
        fin: { fecha: { anio: 2026, mes: 11, dia: 18 }, hora: { hora: 10, minuto: 0 } },
        referencia: refLima,
      };
    }
    return v;
  });
  return JSON.parse(json);
}

describe("Consultar Disponibilidad Cancha — Aplicación", () => {
  it("Scenario: Compatibilidad completa (adquisición única y exitosa)", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);

    let llamadasPuerto = 0;
    const puertoMock: PuertoEvidenciasDisponibilidadCancha = {
      async obtener(e) {
        llamadasPuerto++;
        assert.deepEqual(e, entrada);
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };

    const res = await consultarDisponibilidadCancha(entrada, puertoMock);
    assert.equal(llamadasPuerto, 1);
    assert.deepEqual(res, {
      tipo: "compatible-segun-evidencia",
      recursoId: "C1",
      bloqueId: "B1",
    });
  });

  it("Scenario: Entrada inválida y puerto fallido (no llama al puerto)", async () => {
    const { entrada } = crearPaqueteBase();
    const entradaInv: EntradaEvaluacionCancha = {
      ...entrada,
      fecha: { anio: 2026, mes: 11, dia: 99 }, // fecha inválida
    };

    let puertoInvocado = false;
    const puertoMock: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        puertoInvocado = true;
        throw new Error("El puerto no debió invocarse");
      },
    };

    const res = await consultarDisponibilidadCancha(entradaInv, puertoMock);
    assert.equal(puertoInvocado, false);
    assert.equal(res.tipo, "entrada-invalida");
  });

  it("Scenario: Fallo de adquisición (puerto devuelve fallo o excepción)", async () => {
    const { entrada } = crearPaqueteBase();

    const puertoFallo: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "fallo-tecnico", causa: "lectura-fallida" };
      },
    };
    const res1 = await consultarDisponibilidadCancha(entrada, puertoFallo);
    assert.deepEqual(res1, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });

    const puertoExcepcion: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        throw new Error("Fallo de red o base de datos");
      },
    };
    const res2 = await consultarDisponibilidadCancha(entrada, puertoExcepcion);
    assert.deepEqual(res2, {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    });
  });

  it("Scenario: Paquete mal formado (no es objeto o campos raíz faltantes)", async () => {
    const { entrada } = crearPaqueteBase();

    const puertoMalFormado: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: null as any };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puertoMalFormado);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  it("Scenario: R2 H2 — Estructura frente a semántica (tipo de campo incorrecto)", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);
    (paqueteEntrada as any).referencias = "no-es-un-array";

    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  it("Scenario: B3 B — Estructura inválida en respaldo de cobertura", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);
    const refFund = paqueteEntrada.referencias.find(
      (r) => r.ref === "ref-fund-bloques",
    )!;
    // Omitir campo obligatorio en respaldoInventario presente
    (refFund as any).respaldoInventario = { hechoId: "h-inv-bloques" }; // incompleto

    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  it("Scenario: B4 B — Estructura inválida en respaldo espacial seleccionado", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);
    (paqueteEntrada.espacial as any).respaldo = {
      evidenciaId: "ev-esp", // faltan campos obligatorios
    };

    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  it("Scenario: B4 C — Estructura inválida por omisión de relacion.respaldo", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);
    (paqueteEntrada.espacial as any).contenido.relaciones = [
      {
        otroRecursoId: "C2",
        alcanceRef: "ref-alcance",
        // omite respaldo
      },
    ];

    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  it("Scenario: B4 F — Criterio con discriminante desconocido produce fallo técnico", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);
    const refCrit = paqueteEntrada.referencias.find(
      (r) => r.ref === "ref-c-igualdad",
    )!;
    (refCrit as any).regla = "regla-desconocida-inexistente";

    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  it("Scenario: B4 G — Alcance con cardinalidad distinta de 2 produce fallo técnico", async () => {
    const { entrada, paquete } = crearPaqueteBase();
    const paqueteEntrada = desconvertirPeriodos(paquete);
    (paqueteEntrada as any).referencias = [
      ...paqueteEntrada.referencias,
      {
        ref: "ref-alcance-invalido",
        ambito: paqueteEntrada.referencias[0].ambito,
        procedencia: paqueteEntrada.referencias[0].procedencia,
        clase: "alcance",
        hechosEspaciales: ["h-esp-c1"] as any, // 1 elemento en vez de 2
      },
    ];

    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        return { tipo: "obtenida", paquete: paqueteEntrada };
      },
    };
    const res = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(res, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  });

  describe("H5 — Robustez de validación runtime y contrato de puerto", () => {
    describe("Estructura de miembros de cobertura", () => {
      function prepararCobertura() {
        const { entrada, paquete } = crearPaqueteBase();
        const recibido = desconvertirPeriodos(paquete);
        const afirmacion = recibido.referencias.find(
          (ref) => ref.ref === "ref-fund-bloques" && ref.clase === "cobertura",
        );
        assert.ok(afirmacion && afirmacion.clase === "cobertura");
        const seleccion = {
          ...entrada,
          bloque: { ...entrada.bloque, bloqueId: "B_AUSENTE" },
        };
        return { seleccion, recibido, afirmacion };
      }

      const falloEstructural = {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      };

      for (const [caso, elementosIds] of [
        ["F — número", [7]],
        ["G — string y null", ["B1", null]],
        ["H — objeto", { id: "B1" }],
      ] as const) {
        it(`Cobertura ${caso}: resultado técnico por estructura inválida`, async () => {
          const { seleccion, recibido, afirmacion } = prepararCobertura();
          Object.assign(afirmacion, { elementosIds });
          const resultado = await consultarDisponibilidadCancha(seleccion, {
            async obtener() {
              return { tipo: "obtenida", paquete: recibido };
            },
          });
          assert.deepEqual(resultado, falloEstructural);
        });
      }

      it("Cobertura I — la referencia colgante legible conserva el resultado semántico", async () => {
        const { seleccion, recibido, afirmacion } = prepararCobertura();
        Object.assign(afirmacion.respaldoInventario!, { acreditacionRef: "ref-colgante" });
        const resultado = await consultarDisponibilidadCancha(seleccion, {
          async obtener() {
            return { tipo: "obtenida", paquete: recibido };
          },
        });
        assert.deepEqual(resultado, {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      });

      it("Cobertura — discriminante de consulta desconocido", async () => {
        const { seleccion, recibido, afirmacion } = prepararCobertura();
        Object.assign(afirmacion, { consulta: "consulta-desconocida" });
        const resultado = await consultarDisponibilidadCancha(seleccion, {
          async obtener() {
            return { tipo: "obtenida", paquete: recibido };
          },
        });
        assert.deepEqual(resultado, falloEstructural);
      });

      for (const [coleccion, preparar] of [
        ["miembros del universo", (p: PaqueteEvidencias<EntradaPeriodo>) =>
          Object.assign(p.baseSintetica.universos[0], { miembros: [7] })],
        ["miembros del inventario", (p: PaqueteEvidencias<EntradaPeriodo>) =>
          Object.assign(p.baseSintetica.hechos.find((h) => h.datos.clase === "inventario")!.datos,
            { miembros: [7] })],
        ["unidades de uso", (p: PaqueteEvidencias<EntradaPeriodo>) =>
          Object.assign(p.baseSintetica.hechos.find((h) => h.datos.clase === "espacio")!.datos,
            { unidadesUso: [7] })],
        ["clases de la concesión", (p: PaqueteEvidencias<EntradaPeriodo>) =>
          Object.assign(p.baseSintetica.concesiones[0], { clases: [7] })],
      ] as const) {
        it(`Cobertura — rechaza un miembro no string en ${coleccion}`, async () => {
          const { seleccion, recibido } = prepararCobertura();
          preparar(recibido);
          const resultado = await consultarDisponibilidadCancha(seleccion, {
            async obtener() {
              return { tipo: "obtenida", paquete: recibido };
            },
          });
          assert.deepEqual(resultado, falloEstructural);
        });
      }

      it("Cobertura J — el rechazo estructural precede a la preparación y a Dominio", async () => {
        const { seleccion, recibido, afirmacion } = prepararCobertura();
        Object.assign(afirmacion, { elementosIds: [7] });
        let preparaciones = 0;
        Object.defineProperty(afirmacion.ambito.periodo, "inicio", {
          get() {
            preparaciones++;
            return undefined;
          },
        });
        const resultado = await consultarDisponibilidadCancha(seleccion, {
          async obtener() {
            return { tipo: "obtenida", paquete: recibido };
          },
        });
        assert.deepEqual(resultado, falloEstructural);
        assert.equal(preparaciones, 0);
      });
    });

    it("Scenario: Puerto devuelve null o primitivo", async () => {
      const { entrada } = crearPaqueteBase();
      const puertoNull: any = {
        async obtener() {
          return null;
        },
      };
      const res = await consultarDisponibilidadCancha(entrada, puertoNull);
      assert.deepEqual(res, {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    });

    it("Scenario: Puerto devuelve objeto sin tipo o con tipo desconocido", async () => {
      const { entrada } = crearPaqueteBase();
      const puertoTipoInvalido: any = {
        async obtener() {
          return { algo: "inesperado" };
        },
      };
      const res = await consultarDisponibilidadCancha(entrada, puertoTipoInvalido);
      assert.deepEqual(res, {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    });

    it("Scenario: Puerto devuelve tipo 'obtenida' pero paquete ausente o null", async () => {
      const { entrada } = crearPaqueteBase();
      const puertoSinPaquete: any = {
        async obtener() {
          return { tipo: "obtenida", paquete: undefined };
        },
      };
      const res = await consultarDisponibilidadCancha(entrada, puertoSinPaquete);
      assert.deepEqual(res, {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    });

    it("Scenario: Paquete con hecho que tiene periodo mal formado a nivel estructural", async () => {
      const { entrada, paquete } = crearPaqueteBase();
      const paqueteEntrada = desconvertirPeriodos(paquete);
      (paqueteEntrada.baseSintetica.hechos[0] as any).vigencia.periodo = "no-es-objeto";

      const puerto: PuertoEvidenciasDisponibilidadCancha = {
        async obtener() {
          return { tipo: "obtenida", paquete: paqueteEntrada };
        },
      };
      const res = await consultarDisponibilidadCancha(entrada, puerto);
      assert.deepEqual(res, {
        tipo: "fallo-tecnico",
        causa: "contrato-de-evidencia-invalido",
      });
    });
  });
});
