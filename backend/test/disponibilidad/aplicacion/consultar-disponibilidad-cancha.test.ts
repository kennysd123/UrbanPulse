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
import { evaluarDisponibilidadCancha } from "../../../src/disponibilidad/dominio/evaluar-disponibilidad-cancha.js";
import {
  casosBloqueAusenteRem11,
  casosBloqueAusenteRem12,
  crearPaqueteBase,
  prepararBloqueAusenteRem11,
  prepararBloqueAusenteRem12,
  prepararC2Independiente,
  prepararFaltanteAcreditado,
} from "../dominio/evaluar-disponibilidad-cancha.test.js";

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



// La validación también lee los extremos. El primer map de concesiones pertenece a prepararPaquete.
function observarPreparacion(recibido: PaqueteEvidencias<EntradaPeriodo>) {
  let accesos = 0;
  const concesiones = new Proxy(recibido.baseSintetica.concesiones, {
    get(lista, propiedad, receptor) {
      if (propiedad === "map") accesos++;
      return Reflect.get(lista, propiedad, receptor);
    },
  });
  Object.assign(recibido.baseSintetica, { concesiones });
  return () => accesos;
}

describe("Aceptación R4 — D5", () => {
  function consultar(entrada: EntradaEvaluacionCancha, recibido: PaqueteEvidencias<EntradaPeriodo>) {
    return consultarDisponibilidadCancha(entrada, {
      async obtener() { return { tipo: "obtenida", paquete: recibido }; },
    });
  }

  it("Aceptación D5: con ambos discriminantes válidos el impedimento es concluyente", async () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), {
      tipo: "impedido", motivo: "uso-incompatible",
    });
  });

  for (const [campo, valor] of [
    ["relacion", "independencia-no-prevista"],
    ["relacion", false],
    ["estado", "estado-no-previsto"],
    ["estado", 42],
  ] as const) {
    it(`Aceptación D5: ${campo} ilegible (${typeof valor}) falla antes de preparar`, async () => {
      const { entrada, paquete } = prepararFaltanteAcreditado();
      const efectoSeleccionado = paquete.ocupaciones.contenido.efectos.at(-1);
      if (campo === "relacion") {
        paquete.espacial.contenido.relaciones[0].relacion = valor;
      } else {
        efectoSeleccionado.estado = valor;
      }
      const recibido = desconvertirPeriodos(paquete);
      const preparaciones = observarPreparacion(recibido);
      const resultado = await consultar(entrada, recibido);
      assert.deepEqual({ resultado, preparaciones: preparaciones() }, {
        resultado: { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
        preparaciones: 0,
      });
    });
  }

  it("Aceptación D5: un efecto desconocido según el contrato conserva la insuficiencia", async () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    paquete.ocupaciones.contenido.efectos.splice(-1, 1, { estado: "desconocida", causa: "ausente" });
    assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), {
      tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
  });

  it("Aceptación D5: un efecto contradictorio legible llega a Dominio", async () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    paquete.ocupaciones.contenido.efectos.splice(-1, 1, {
      estado: "contradictoria", referencias: ["ref-i-remediacion"],
    });
    assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), {
      tipo: "no-determinable", motivos: ["evidencia-contradictoria"],
    });
  });

  for (const [caso, efecto] of [
    ["desconocido sin causa", { estado: "desconocida" }],
    ["desconocido con causa ajena al contrato", { estado: "desconocida", causa: "otra" }],
    ["contradictorio sin referencias", { estado: "contradictoria" }],
    ["contradictorio con referencias vacías", { estado: "contradictoria", referencias: [] }],
    ["contradictorio con referencia ilegible", { estado: "contradictoria", referencias: [3] }],
  ] as const) {
    it(`Aceptación D5: el efecto ${caso} no satisface su variante`, async () => {
      const { entrada, paquete } = prepararFaltanteAcreditado();
      paquete.ocupaciones.contenido.efectos.splice(-1, 1, efecto);
      assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), {
        tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido",
      });
    });
  }
});

describe("Remediación 03 H2 — frontera estructural del paquete", () => {
  type Campo = "recurso" | "configuracion" | "espacial" | "ocupaciones" | "coherencia";
  const invalido = { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" };

  function preparar() {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    const recibido = desconvertirPeriodos(paquete);
    const consultar = () => consultarDisponibilidadCancha(entrada, {
      async obtener() { return { tipo: "obtenida", paquete: recibido }; },
    });
    return { recibido, consultar };
  }

  function reemplazar(
    recibido: PaqueteEvidencias<EntradaPeriodo>, campo: Campo, variante: unknown,
  ) {
    Object.assign(recibido, { [campo]: variante });
  }

  const negativos: readonly (readonly [string, Campo, unknown])[] = [
    ["recurso desconocido sin causa", "recurso", { estado: "desconocida" }],
    ["configuración desconocida sin causa", "configuracion", { estado: "desconocida" }],
    ["espacial desconocida sin causa", "espacial", { estado: "desconocida" }],
    ["ocupaciones desconocidas sin causa", "ocupaciones", { estado: "desconocida" }],
    ["recurso contradictorio sin referencias", "recurso", { estado: "contradictoria" }],
    ["configuración contradictoria con referencias vacías", "configuracion", {
      estado: "contradictoria", referencias: [],
    }],
    ["espacial contradictoria con referencia de tipo inválido", "espacial", {
      estado: "contradictoria", referencias: [3],
    }],
    ["coherencia acreditada con revisiones vacías", "coherencia", {
      estado: "acreditada", visionId: "vis-1", mecanismoRef: "ref-mec",
      respaldoRef: "ref-coh", revisiones: [],
    }],
    ["coherencia no acreditada sin causa", "coherencia", { estado: "no-acreditada" }],
  ];

  for (const [caso, campo, variante] of negativos) {
    it("Remediación 03 H2: " + caso, async () => {
      const { recibido, consultar } = preparar();
      reemplazar(recibido, campo, variante);
      const preparaciones = observarPreparacion(recibido);
      assert.deepEqual({ resultado: await consultar(), preparaciones: preparaciones() }, {
        resultado: invalido, preparaciones: 0,
      });
    });
  }

  for (const campo of ["ocupaciones", "recurso"] as const) {
    it("Remediación 03 H2: " + campo + " conocida sin respaldo", async () => {
      const { recibido, consultar } = preparar();
      Reflect.deleteProperty(recibido[campo], "respaldo");
      const preparaciones = observarPreparacion(recibido);
      assert.deepEqual({ resultado: await consultar(), preparaciones: preparaciones() }, {
        resultado: invalido, preparaciones: 0,
      });
    });
  }

  it("Remediación 03 H2: una clave adicional no participa en la preparación", async () => {
    const { recibido, consultar } = preparar();
    assert.equal(recibido.ocupaciones.estado, "conocida");
    Object.assign(recibido.ocupaciones.contenido.cobertura, { auxiliar: null });
    assert.deepEqual(await consultar(), { tipo: "impedido", motivo: "uso-incompatible" });
  });

  const legibles: readonly (readonly [Campo, unknown, string])[] = [
    ["recurso", { estado: "desconocida", causa: "ausente" }, "recurso-sin-acreditar"],
    ["configuracion", { estado: "desconocida", causa: "ausente" }, "configuracion-desconocida"],
    ["espacial", { estado: "desconocida", causa: "sin-acreditacion" }, "evidencia-espacial-insuficiente"],
    ["ocupaciones", { estado: "desconocida", causa: "no-inicializada" }, "cobertura-de-ocupaciones-insuficiente"],
    ["ocupaciones", { estado: "contradictoria", referencias: ["ref-i-remediacion"] }, "evidencia-contradictoria"],
    ["coherencia", { estado: "no-acreditada", causa: "cambio-detectado" }, "vision-no-coherente"],
  ];

  for (const [campo, variante, motivo] of legibles) {
    it("Remediación 03 H2: variante legible de " + campo + " conserva " + motivo, async () => {
      const { recibido, consultar } = preparar();
      reemplazar(recibido, campo, variante);
      assert.deepEqual(await consultar(), { tipo: "no-determinable", motivos: [motivo] });
    });
  }

  it("Remediación 03 H2: paquete conocido y coherencia acreditada conservan el impedimento", async () => {
    const { consultar } = preparar();
    assert.deepEqual(await consultar(), { tipo: "impedido", motivo: "uso-incompatible" });
  });
});

describe("Remediación R4 — Aplicación", () => {

  const falloEstructural = { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" };
  const insuficiente = { tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"] };

  function consultar(entrada: EntradaEvaluacionCancha, recibido: PaqueteEvidencias<EntradaPeriodo>) {
    return consultarDisponibilidadCancha(entrada, {
      async obtener() { return { tipo: "obtenida", paquete: recibido }; },
    });
  }

  for (const [caso, danar] of [
    ["hecho sin limite", (datos: Record<string, unknown>) => Reflect.deleteProperty(datos, "limite")],
    ["afectados ausente", (_: unknown, limite: Record<string, unknown>) => Reflect.deleteProperty(limite, "afectados")],
    ["afectados con tipo incorrecto", (_: unknown, limite: Record<string, unknown>) => { limite.afectados = {}; }],
    ["objetivo con discriminante inválido", (_: unknown, limite: Record<string, unknown>) => {
      limite.objetivosAfectados = [{ tipo: "evidencia", id: "h-id" }];
    }],
    ["objetivo sin identificador", (_: unknown, limite: Record<string, unknown>) => {
      limite.objetivosAfectados = [{ tipo: "referencia" }];
    }],
  ] as const) {
    it(`R4 B2/D5: ${caso} falla antes de preparar o evaluar`, async () => {
      const { entrada, paquete } = prepararFaltanteAcreditado();
      const datos = paquete.baseSintetica.hechos.at(-1).datos;
      danar(datos, datos.limite);
      const recibido = desconvertirPeriodos(paquete);
      const accesosDePreparacion = observarPreparacion(recibido);
      assert.deepEqual(await consultar(entrada, recibido), falloEstructural);
      assert.equal(accesosDePreparacion(), 0);
    });
  }

  for (const [caso, ponerCobertura] of [
    ["configuración", (paquete: any, faltante: unknown) => {
      paquete.configuracion.contenido.cobertura = { estado: "parcial", faltantes: [faltante] };
    }],
    ["relaciones espaciales", (paquete: any, faltante: unknown) => {
      paquete.espacial.contenido.coberturaRelaciones = { estado: "parcial", relacionesPendientes: [faltante] };
    }],
    ["ocupaciones", (paquete: any, faltante: unknown) => {
      paquete.ocupaciones.contenido.cobertura["tiempo-operativo"] = { estado: "parcial", faltantes: [faltante] };
    }],
  ] as const) {
    it(`R4 B2/D5: la delimitación de ${caso} exige afectados no vacíos`, async () => {
      const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
      ponerCobertura(paquete, {
        ...faltante,
        delimitacion: {
          ...faltante.delimitacion,
          limite: { ...faltante.delimitacion.limite, afectados: [] },
        },
      });
      assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), falloEstructural);
    });
  }

  it("R4 B2: duración cero es insuficiencia temporal semántica", async () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    const ambito = faltante.delimitacion.limite.afectados[0];
    const limite = {
      ...faltante.delimitacion.limite,
      afectados: [{ ...ambito, periodo: { estado: "no-acreditado" } }],
    };
    paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].faltantes = [{
      ...faltante, delimitacion: { ...faltante.delimitacion, limite },
    }];
    assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), insuficiente);
  });

  it("R4 B2: referencia colgante legible conserva la insuficiencia", async () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    Object.assign(faltante.delimitacion.respaldo, { acreditacionRef: "inexistente" });
    assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), insuficiente);
  });

  it("R4 B2: desacuerdo legible entre el límite y su testigo conserva la contradicción", async () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    paquete.baseSintetica.hechos.at(-1).datos.limite = {
      ...faltante.delimitacion.limite, objetivosAfectados: [{ tipo: "seleccion" }],
    };
    assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), {
      tipo: "no-determinable", motivos: ["evidencia-contradictoria"],
    });
  });

  for (const [caso, danar] of [
    ["respaldo de la relación con tipo incorrecto", (paquete: any) => {
      paquete.espacial.contenido.relaciones[0].respaldo = false;
    }],
    ["discriminante de alcance desconocido", (paquete: any) => {
      paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance").clase = "otra";
    }],
    ["pareja seleccionada con tipo incorrecto", (paquete: any) => {
      paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance").hechosEspaciales = ["h-esp-c1", 2];
    }],
    ["pareja seleccionada de cardinalidad incorrecta", (paquete: any) => {
      paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance").hechosEspaciales = ["h-esp-c1"];
    }],
  ] as const) {
    it(`R4 B4/D5: ${caso} produce fallo técnico`, async () => {
      const { entrada, paquete } = prepararC2Independiente();
      danar(paquete);
      assert.deepEqual(await consultar(entrada, desconvertirPeriodos(paquete)), falloEstructural);
    });
  }
  it("R4 aislado B2: acepta el hecho de límite anidado y prepara sus periodos", async () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    const recibido = desconvertirPeriodos(paquete);
    assert.deepEqual(await consultarDisponibilidadCancha(entrada, {
      async obtener() { return { tipo: "obtenida", paquete: recibido }; },
    }), { tipo: "impedido", motivo: "uso-incompatible" });
  });

  it("R4 aislado B2: delimitar sin límite devuelve fallo técnico", async () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    paquete.baseSintetica.hechos.pop();
    Reflect.deleteProperty(faltante.delimitacion, "limite");
    const recibido = desconvertirPeriodos(paquete);
    assert.deepEqual(await consultarDisponibilidadCancha(entrada, {
      async obtener() { return { tipo: "obtenida", paquete: recibido }; },
    }), { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" });
  });
});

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
        const preparaciones = observarPreparacion(recibido);
        const resultado = await consultarDisponibilidadCancha(seleccion, {
          async obtener() {
            return { tipo: "obtenida", paquete: recibido };
          },
        });
        assert.deepEqual(resultado, falloEstructural);
        assert.equal(preparaciones(), 0);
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

describe("REM04 — Reproducción H3.5 Aplicación", () => {
  const invalido = { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" };
  const insuficiente = { tipo: "no-determinable", motivos: ["configuracion-desconocida"] };
  const ausente = { tipo: "impedido", motivo: "bloque-no-configurado" };
  for (const [caso, cambio, esperado, preparaciones] of [
    ["hora cadena", { inicio: { fecha: { anio: 2026, mes: 11, dia: 18 }, hora: "09:00" } }, invalido, 0],
    ["dia cadena", { inicio: { ...extremoCompleto(), fecha: { anio: 2026, mes: 11, dia: "18" } } }, invalido, 0],
    ["fecha interna incompleta", { inicio: { ...extremoCompleto(), fecha: { anio: 2026, mes: 11 } } }, invalido, 0],
    ["versiones vacías", {}, invalido, 0],
    ["clases vacías", {}, invalido, 0],
    ["período válido", {}, ausente, 1],
    ["duración cero", { fin: extremoCompleto() }, insuficiente, 1],
    ["referencia ambigua", { referencia: { estado: "ambigua" } }, insuficiente, 1],
    ["extremo parcial legible", { inicio: { fecha: extremoCompleto().fecha } }, insuficiente, 1],
  ] as const) {
    it("H3.5 " + caso, async () => {
      const { entrada, paquete } = crearPaqueteBase();
      const recibido = desconvertirPeriodos(paquete);
      const referencia = recibido.referencias.find(r => r.ref === "ref-fund-bloques");
      assert.ok(referencia);
      Object.assign(referencia.ambito.periodo, cambio);
      if (caso === "versiones vacías") Object.assign(recibido.baseSintetica.corte, { versiones: [] });
      if (caso === "clases vacías") Object.assign(recibido.baseSintetica.concesiones[0], { clases: [] });

      // prepararPaquete inicia el mapeo de concesiones después de validar el paquete completo.
      let inicios = 0;
      const concesiones = new Proxy(recibido.baseSintetica.concesiones, {
        get(lista, propiedad, receptor) {
          if (propiedad === "map") inicios++;
          return Reflect.get(lista, propiedad, receptor);
        },
      });
      Object.assign(recibido.baseSintetica, { concesiones });
      const resultado = await consultarDisponibilidadCancha(
        { ...entrada, bloque: { ...entrada.bloque, bloqueId: "sin-bloque" } },
        { async obtener() { return { tipo: "obtenida", paquete: recibido }; } },
      );
      assert.deepEqual({ resultado, inicios }, { resultado: esperado, inicios: preparaciones });
    });
  }

  function extremoCompleto() {
    return { fecha: { anio: 2026, mes: 11, dia: 18 }, hora: { hora: 0, minuto: 0 } };
  }
});

describe("REM05 — Reproducción H4.4–H4.5 Aplicación", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const excluida = { tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida" };
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  const invalido = { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" };

  async function observar(entrada: EntradaEvaluacionCancha, recibido: PaqueteEvidencias<EntradaPeriodo>) {
    const contar = observarPreparacion(recibido);
    const resultado = await consultarDisponibilidadCancha(entrada, {
      obtener: async () => ({ tipo: "obtenida", paquete: recibido }),
    });
    return { resultado, preparaciones: contar() };
  }

  for (const [caso, interior, exterior, uso, resultado, preparaciones] of [
    ["cancha y uso cancha", "cancha", "cancha", "cancha", compatible, 1],
    ["karaoke", "karaoke", "karaoke", "cancha", excluida, 1],
    ["salon", "salon", "salon", "cancha", excluida, 1],
    ["recreo", "recreo", "recreo", "cancha", excluida, 1],
    ["modalidad desconocida", "otra", "otra", "cancha", invalido, 0],
    ["uso desconocido", "cancha", "cancha", "otro", invalido, 0],
    ["modalidades válidas discordantes", "cancha", "karaoke", "cancha", contradiccion, 1],
  ] as const) {
    it("H4.4 " + caso, async () => {
      const { entrada, paquete } = crearPaqueteBase();
      const recibido = desconvertirPeriodos(paquete);
      const hecho = recibido.baseSintetica.hechos.find(h => h.datos.clase === "identidad");
      const concesion = recibido.baseSintetica.concesiones.find(c => c.concesionId === "conc-id");
      assert.ok(hecho && concesion && recibido.recurso.estado === "conocida");
      Object.assign(hecho.datos, { modalidad: interior });
      Object.assign(recibido.recurso.contenido, { modalidad: exterior });
      Object.assign(concesion.ambito, { uso });
      assert.deepEqual(await observar(entrada, recibido), { resultado, preparaciones });
    });
  }

  for (const [caso, relacionado, unidades, resultado, preparaciones] of [
    ["una unidad", false, ["u1"], compatible, 1],
    ["varias unidades", false, ["u1", "u3"], compatible, 1],
    ["seleccionado vacío sin relaciones", false, [], invalido, 0],
    ["relacionado válido", true, ["u2"], compatible, 1],
    ["relacionado vacío", true, [], invalido, 0],
    ["miembro numérico", false, [7], invalido, 0],
    ["colección ilegible", false, "u1", invalido, 0],
  ] as const) {
    it("H4.5 " + caso, async () => {
      const { entrada, paquete } = relacionado ? prepararC2Independiente() : crearPaqueteBase();
      const recibido = desconvertirPeriodos(paquete);
      const id = relacionado ? "h-esp-c2" : "h-esp-c1";
      const hecho = recibido.baseSintetica.hechos.find(h => h.hechoId === id);
      assert.ok(hecho && hecho.datos.clase === "espacio");
      Object.assign(hecho.datos, { unidadesUso: unidades });
      assert.deepEqual(await observar(entrada, recibido), { resultado, preparaciones });
    });
  }
});

describe("REM05 complementaria — modalidad en cada declaración", () => {
  for (const lado of ["hecho", "exterior"]) {
    it("modalidad ilegible solo en " + lado, async () => {
      const { entrada, paquete } = crearPaqueteBase();
      const recibido = desconvertirPeriodos(paquete);
      const hecho = recibido.baseSintetica.hechos.find(h => h.datos.clase === "identidad");
      assert.ok(hecho && recibido.recurso.estado === "conocida");
      Object.assign(lado === "hecho" ? hecho.datos : recibido.recurso.contenido, { modalidad: "otra" });
      const contar = observarPreparacion(recibido);
      const resultado = await consultarDisponibilidadCancha(entrada, {
        obtener: async () => ({ tipo: "obtenida", paquete: recibido }),
      });
      assert.deepEqual({ resultado, preparaciones: contar() }, {
        resultado: { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" }, preparaciones: 0,
      });
    });
  }
});

describe("REM06 — Reproducción en Aplicación", () => {
  function prepararConsulta() {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    const recibido = desconvertirPeriodos(paquete);
    const preparaciones = observarPreparacion(recibido);
    let adquisiciones = 0;
    const puerto: PuertoEvidenciasDisponibilidadCancha = {
      async obtener() {
        adquisiciones++;
        return { tipo: "obtenida", paquete: recibido };
      },
    };
    return {
      entrada, recibido, puerto,
      contar: () => ({ adquisiciones, preparaciones: preparaciones() }),
    };
  }

  it("H5.5/H5.6 control: entrada completa y universo con identificadores válidos", async () => {
    const { entrada, puerto, contar } = prepararConsulta();
    const resultado = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual({ resultado, ...contar() }, {
      resultado: { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" },
      adquisiciones: 1,
      preparaciones: 1,
    });
  });

  for (const campo of ["fecha", "periodoSeleccionado"] as const) {
    it(`H5.5: ausencia de ${campo} se clasifica sin adquirir evidencia`, async t => {
      const { entrada, puerto, contar } = prepararConsulta();
      Reflect.deleteProperty(entrada, campo);
      assert.equal(Object.hasOwn(entrada, campo), false);

      // D5, paso 1: la entrada intrínsecamente inválida se devuelve antes del puerto.
      try {
        const resultado = await consultarDisponibilidadCancha(entrada, puerto);
        t.diagnostic(JSON.stringify(resultado));
        assert.equal(resultado.tipo, "entrada-invalida");
      } finally {
        t.diagnostic(JSON.stringify(contar()));
        assert.deepEqual(contar(), { adquisiciones: 0, preparaciones: 0 });
      }
    });
  }

  it("H5.6: un identificador vacío del universo se rechaza antes de preparar", async t => {
    const { entrada, recibido, puerto, contar } = prepararConsulta();
    const universo = recibido.baseSintetica.universos.find(candidato => candidato.universoId === "u-bloques");
    assert.ok(universo);
    // B1.5 y diseño §§4–5: los miembros son identificadores no vacíos.
    Object.assign(universo, { miembros: [""] });

    const resultado = await consultarDisponibilidadCancha(entrada, puerto);
    const observado = { resultado, ...contar() };
    t.diagnostic(JSON.stringify(observado));
    assert.deepEqual(observado, {
      resultado: { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
      adquisiciones: 1,
      preparaciones: 0,
    });
  });

  it("H5.6: un identificador del universo compuesto solo de espacios se rechaza antes de preparar", async () => {
    const { entrada, recibido, puerto, contar } = prepararConsulta();
    const universo = recibido.baseSintetica.universos.find(candidato => candidato.universoId === "u-bloques");
    assert.ok(universo);
    Object.assign(universo, { miembros: ["  "] });

    const resultado = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual({ resultado, ...contar() }, {
      resultado: { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
      adquisiciones: 1,
      preparaciones: 0,
    });
  });
});

describe("REM07 — Reproducción en Aplicación", () => {
  function prepararConsulta() {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    const recibido = desconvertirPeriodos(paquete);
    const preparaciones = observarPreparacion(recibido);
    let adquisiciones = 0;
    return {
      recibido,
      async consultar() {
        const resultado = await consultarDisponibilidadCancha(entrada, {
          async obtener() {
            adquisiciones++;
            return { tipo: "obtenida", paquete: recibido };
          },
        });
        return { resultado, adquisiciones, preparaciones: preparaciones() };
      },
    };
  }

  function obtenerInventarioBloques(recibido: PaqueteEvidencias<EntradaPeriodo>) {
    const hecho = recibido.baseSintetica.hechos.find(
      candidato => candidato.datos.clase === "inventario" && candidato.datos.consulta === "bloques",
    );
    assert.ok(hecho?.datos.clase === "inventario");
    return hecho.datos;
  }

  function obtenerCoberturaBloques(recibido: PaqueteEvidencias<EntradaPeriodo>) {
    const cobertura = recibido.referencias.find(
      referencia => referencia.clase === "cobertura" && referencia.consulta === "bloques",
    );
    assert.ok(cobertura?.clase === "cobertura");
    return cobertura;
  }

  const compatible = {
    resultado: { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" },
    adquisiciones: 1, preparaciones: 1,
  };
  const invalido = {
    resultado: { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" },
    adquisiciones: 1, preparaciones: 0,
  };

  it("H6.4 A control: el hecho de inventario recibe el identificador B1", async () => {
    const { recibido, consultar } = prepararConsulta();
    assert.deepEqual(obtenerInventarioBloques(recibido).miembros, ["B1"]);
    assert.deepEqual(await consultar(), compatible);
  });

  it("H6.4 B control: la afirmación de cobertura recibe el identificador B1", async () => {
    const { recibido, consultar } = prepararConsulta();
    assert.deepEqual(obtenerCoberturaBloques(recibido).elementosIds, ["B1"]);
    assert.deepEqual(await consultar(), compatible);
  });

  for (const [caso, id] of [["vacío", ""], ["solo espacios (adicional)", "  "]] as const) {
    // Diseño §§4–5 y D5: los identificadores inválidos se rechazan antes de preparar.
    it(`H6.4 A: miembro ${caso} en el hecho de inventario`, async t => {
      const { recibido, consultar } = prepararConsulta();
      Object.assign(obtenerInventarioBloques(recibido), { miembros: [id] });
      const resultado = await consultar();
      t.diagnostic(JSON.stringify(resultado));
      assert.deepEqual(resultado, invalido);
    });

    it(`H6.4 B: identificador ${caso} en la afirmación de cobertura`, async t => {
      const { recibido, consultar } = prepararConsulta();
      Object.assign(obtenerCoberturaBloques(recibido), { elementosIds: [id] });
      const resultado = await consultar();
      t.diagnostic(JSON.stringify(resultado));
      assert.deepEqual(resultado, invalido);
    });
  }
});

describe("REM08 H7.2 — Identificadores de unidades de uso en B4 A", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const invalido = { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" };

  for (const [caso, unidades, resultado, preparaciones] of [
    ["Grupo A — B4 A: unidades válidas y disjuntas", ["u2"], compatible, 1],
    ["Grupo A — D5: colección vacía rechazada por cardinalidad", [], invalido, 0],
    ["Grupo B — H7.2-A: identificador vacío", [""], invalido, 0],
    ["Grupo B — H7.2-B: identificador de solo espacios", ["  "], invalido, 0],
  ] as const) {
    it(caso, async t => {
      // B4 conserva ambos respaldos y la pareja. Solo se sustituye unidadesUso de C2.
      // D5 exige detenerse ante una colección ilegible. Para sus miembros se aplica
      // el criterio de identificador no vacío, incluido el tratamiento de solo espacios.
      const { entrada, paquete } = prepararC2Independiente();
      const recibido = desconvertirPeriodos(paquete);
      const hecho = recibido.baseSintetica.hechos.find(h => h.hechoId === "h-esp-c2");
      assert.ok(hecho?.datos.clase === "espacio");
      Object.assign(hecho.datos, { unidadesUso: [...unidades] });

      const contarPreparaciones = observarPreparacion(recibido);
      let adquisiciones = 0;
      const observado = await consultarDisponibilidadCancha(entrada, {
        async obtener() {
          adquisiciones++;
          return { tipo: "obtenida", paquete: recibido };
        },
      });

      const esperado = { resultado, adquisiciones: 1, preparaciones };
      const actual = { resultado: observado, adquisiciones, preparaciones: contarPreparaciones() };
      t.diagnostic(JSON.stringify({ esperado, actual }));
      assert.deepEqual(actual, esperado);
    });
  }
});

describe("REM09 — B4 unidades repetidas en Aplicación", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const contradictoria = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  const dependenciaCompartida = { tipo: "no-determinable", motivos: ["dependencia-fuera-del-alcance"] };

  for (const [caso, unidadesC1, unidadesC2, esperado] of [
    ["control válido con unidades disjuntas", ["u1"], ["u2"], compatible],
    ["duplicado dentro de C1", ["u1", "u1"], ["u2"], contradictoria],
    ["duplicado dentro de C2", ["u1"], ["u2", "u2"], contradictoria],
    ["duplicados dentro de ambas asignaciones", ["u1", "u1"], ["u2", "u2"], contradictoria],
    ["control con una unidad compartida entre C1 y C2", ["u1"], ["u1"], dependenciaCompartida],
  ] as const) {
    it(caso, async t => {
      const { entrada, paquete } = prepararC2Independiente([...unidadesC2]);
      const recibido = desconvertirPeriodos(paquete);
      const seleccionado = recibido.baseSintetica.hechos.find(hecho => hecho.hechoId === "h-esp-c1");
      assert.ok(seleccionado?.datos.clase === "espacio");
      Object.assign(seleccionado.datos, { unidadesUso: [...unidadesC1] });

      const antes = JSON.stringify({ entrada, recibido });
      const contarPreparaciones = observarPreparacion(recibido);

      let adquisiciones = 0;
      const puerto: PuertoEvidenciasDisponibilidadCancha = Object.freeze({
        async obtener(solicitud: EntradaEvaluacionCancha) {
          adquisiciones++;
          assert.deepEqual(solicitud, entrada);
          return { tipo: "obtenida", paquete: recibido } as const;
        },
      });
      const observado = await consultarDisponibilidadCancha(entrada, puerto);
      const preparaciones = contarPreparaciones();

      t.diagnostic(JSON.stringify({ esperado, observado, adquisiciones, preparaciones }));
      assert.equal(adquisiciones, 1);
      assert.equal(preparaciones, 1);
      assert.equal(JSON.stringify({ entrada, recibido }), antes);
      // La igualdad completa también descarta datos privados o detalles del paquete en la salida.
      assert.deepEqual(observado, esperado);
    });
  }
});

describe("REM10 — D2 inventario de relaciones vacío en Aplicación", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };

  for (const [variante, unidades, esperado] of [
    ["control con una unidad", ["u1"], compatible],
    ["duplicado simple", ["u1", "u1"], contradiccion],
    ["duplicado no adyacente", ["u1", "u2", "u1"], contradiccion],
    ["control con varias unidades únicas", ["u1", "u2"], compatible],
  ] as const) {
    it(variante, async t => {
      const { entrada, paquete } = crearPaqueteBase();
      const recibido = desconvertirPeriodos(paquete);
      assert.ok(recibido.espacial.estado === "conocida");
      assert.equal(recibido.espacial.contenido.coberturaRelaciones.estado, "completa");
      assert.deepEqual(recibido.espacial.contenido.relaciones, []);
      const seleccionado = recibido.baseSintetica.hechos.find(hecho => hecho.hechoId === "h-esp-c1");
      assert.ok(seleccionado?.datos.clase === "espacio");
      Object.assign(seleccionado.datos, { unidadesUso: [...unidades] });

      const antes = JSON.stringify({ entrada, recibido });
      const contarPreparaciones = observarPreparacion(recibido);
      let adquisiciones = 0;
      const puerto: PuertoEvidenciasDisponibilidadCancha = Object.freeze({
        async obtener(solicitud: EntradaEvaluacionCancha) {
          adquisiciones++;
          assert.deepEqual(solicitud, entrada);
          return { tipo: "obtenida", paquete: recibido } as const;
        },
      });

      const observado = await consultarDisponibilidadCancha(entrada, puerto);
      const preparaciones = contarPreparaciones();
      t.diagnostic(JSON.stringify({ esperado, observado, adquisiciones, preparaciones }));
      assert.equal(adquisiciones, 1);
      assert.equal(preparaciones, 1);
      assert.equal(JSON.stringify({ entrada, recibido }), antes);
      assert.deepEqual(observado, esperado);
    });
  }
});

describe("REM11 — B2 bloque ausente en Aplicación", () => {
  for (const [variante, efectos, esperado] of casosBloqueAusenteRem11) {
    it(variante, async t => {
      const { entrada, paquete } = prepararBloqueAusenteRem11(efectos);
      const recibido = desconvertirPeriodos(paquete);
      assert.ok(recibido.ocupaciones.estado === "conocida");
      const desconocidos = recibido.ocupaciones.contenido.efectos.filter(e => e.estado === "desconocida");
      assert.deepEqual(desconocidos, Array.from(
        { length: efectos === "ajeno" ? 0 : efectos },
        () => ({ estado: "desconocida", causa: "ausente" }),
      ));
      const antes = JSON.stringify({ entrada, recibido });
      const contarPreparaciones = observarPreparacion(recibido);
      let adquisiciones = 0;
      const puerto: PuertoEvidenciasDisponibilidadCancha = Object.freeze({
        async obtener(solicitud: EntradaEvaluacionCancha) {
          adquisiciones++;
          assert.deepEqual(solicitud, entrada);
          return { tipo: "obtenida", paquete: recibido } as const;
        },
      });

      const observado = await consultarDisponibilidadCancha(entrada, puerto);
      const dominio = evaluarDisponibilidadCancha(entrada, paquete);
      const preparaciones = contarPreparaciones();
      t.diagnostic(JSON.stringify({ esperado, observado, dominio, adquisiciones, preparaciones }));
      assert.equal(adquisiciones, 1);
      assert.equal(preparaciones, 1);
      assert.equal(JSON.stringify({ entrada, recibido }), antes);
      assert.deepEqual(observado, dominio);
      assert.deepEqual(observado, esperado);
    });
  }
});

describe("REM12 — B2/B3.4 bloque ausente en Aplicación", () => {
  for (const [variante, referencia, desconocido, esperado] of casosBloqueAusenteRem12) {
    it(variante, async t => {
      const { entrada, paquete } = prepararBloqueAusenteRem12(referencia, desconocido);
      const recibido = desconvertirPeriodos(paquete);
      assert.ok(recibido.ocupaciones.estado === "conocida");
      const contenido = recibido.ocupaciones.contenido;
      const efectos = contenido.efectos;
      const efectosEsperados = paquete.ocupaciones.contenido.efectos;
      assert.deepEqual(efectos, efectosEsperados);

      // Observar la salida del map de preparación, manteniendo el paquete y su guarda reales.
      const efectosPreparados: unknown[][] = [];
      Object.assign(contenido, {
        efectos: new Proxy(efectos, {
          get(lista, propiedad, receptor) {
            if (propiedad !== "map") return Reflect.get(lista, propiedad, receptor);
            return (transformar: Parameters<typeof efectos.map>[0]) => {
              const resultado = lista.map(transformar);
              efectosPreparados.push(resultado);
              return resultado;
            };
          },
        }),
      });
      const contarPreparaciones = observarPreparacion(recibido);
      const antes = JSON.stringify({ entrada, recibido });
      let adquisiciones = 0;
      const puerto: PuertoEvidenciasDisponibilidadCancha = Object.freeze({
        async obtener(solicitud: EntradaEvaluacionCancha) {
          adquisiciones++;
          assert.deepEqual(solicitud, entrada);
          return { tipo: "obtenida", paquete: recibido } as const;
        },
      });

      const observado = await consultarDisponibilidadCancha(entrada, puerto);
      const dominio = evaluarDisponibilidadCancha(entrada, paquete);
      const preparaciones = contarPreparaciones();

      t.diagnostic(JSON.stringify({
        referencia, esperado, observado, dominio, adquisiciones, preparaciones, efectosPreparados,
      }));
      assert.equal(adquisiciones, 1);
      assert.equal(preparaciones, 1);
      assert.deepEqual(efectosPreparados, [efectosEsperados]);
      assert.equal(JSON.stringify({ entrada, recibido }), antes);
      assert.notEqual(observado.tipo, "fallo-tecnico");
      assert.deepEqual(observado, dominio);
      assert.deepEqual(observado, esperado);
    });
  }
});

describe("REM12 — control adicional de ajenidad acreditada en Aplicación", () => {
  it("excluye contradicción ajena acreditada y preserva bloque-no-configurado", async () => {
    const { entrada, paquete } = prepararC2Independiente();
    Object.assign(entrada.bloque, { bloqueId: "B_AUSENTE" });
    const procExt = {
      naturaleza: "sintetica" as const,
      conjuntoId: "conj-1",
      visionId: "vis-1",
      fuenteId: "fuente-ajena-rem12",
      revision: "r1",
    };
    const periodoC2 = paquete.configuracion.contenido.bloques[0].periodo;
    const ambitoC2 = {
      recursoId: "C2",
      uso: "cancha" as const,
      fecha: { anio: 2026, mes: 11, dia: 18 },
      periodo: periodoC2,
    };
    paquete.baseSintetica.corte.versiones.push({ fuenteId: "fuente-ajena-rem12", revision: "r1" });
    if (paquete.coherencia.estado === "acreditada") {
      paquete.coherencia.revisiones.push({ fuenteId: "fuente-ajena-rem12", revision: "r1" });
    }
    paquete.baseSintetica.hechos.push({
      hechoId: "h-ef-c2-ajeno",
      procedencia: procExt,
      ambito: ambitoC2,
      emisorId: "emisor-ext",
      vigencia: { estado: "vigente", periodo: periodoC2 },
      datos: {
        clase: "efecto",
        efectoId: "ef-c2-ajeno",
        claseEfecto: "compromiso-externo",
        recursoAfectadoId: "C2",
        periodo: periodoC2,
      },
    });
    paquete.referencias.push({
      ref: "ref-incomp-c2-ajeno",
      clase: "incompatibilidad",
      hechoId: "h-ef-c2-ajeno",
      efectoId: "ef-c2-ajeno",
      ambito: ambitoC2,
      procedencia: procExt,
    });
    paquete.ocupaciones.contenido.efectos.push({
      estado: "contradictoria",
      referencias: ["ref-incomp-c2-ajeno"],
    });
    const recibido = desconvertirPeriodos(paquete);
    const puerto: PuertoEvidenciasDisponibilidadCancha = Object.freeze({
      async obtener() {
        return { tipo: "obtenida", paquete: recibido } as const;
      },
    });
    const observado = await consultarDisponibilidadCancha(entrada, puerto);
    assert.deepEqual(observado, { tipo: "impedido", motivo: "bloque-no-configurado" });
  });
});
