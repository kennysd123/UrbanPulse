import {
  consultarBloquesConfiguradosCancha,
  type PuertoLecturaBloquesCancha,
} from "../aplicacion/consultar-bloques-configurados-cancha.js";
import type {
  FalloTecnico,
  PuertoEvidenciasDisponibilidadCancha,
} from "../aplicacion/puerto-evidencias-disponibilidad-cancha.js";
import type {
  ConfiguracionCancha,
  EntradaEvaluacionCancha,
  Evidencia,
  PaqueteEvidencias,
} from "../dominio/contrato-evaluacion-cancha.js";
import type { EntradaPeriodo } from "../dominio/periodo-temporal.js";

const CONTRATO_INVALIDO: FalloTecnico = {
  tipo: "fallo-tecnico",
  causa: "contrato-de-evidencia-invalido",
};

const LECTURA_FALLIDA: FalloTecnico = {
  tipo: "fallo-tecnico",
  causa: "lectura-fallida",
};

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/**
 * Adapta la lectura SQLite de bloques configurados (G7-F10) al puerto de
 * evidencias de G7-F9 en `naturaleza: "sintetica"`, reutilizando las
 * validaciones de `consultarBloquesConfiguradosCancha` sin fabricar respaldos,
 * concesiones, cortes acreditados ni ocupaciones/espacio inexistentes.
 */
export class AdaptadorEvidenciasBloquesCanchaSql
  implements PuertoEvidenciasDisponibilidadCancha
{
  constructor(private readonly puertoBloques: PuertoLecturaBloquesCancha) {}

  async obtener(
    entrada: EntradaEvaluacionCancha,
  ): Promise<
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico
  > {
    let revisionesObservadas: readonly string[] = [];
    const puertoObservado: PuertoLecturaBloquesCancha = {
      leer: async (consulta) => {
        const lectura = await this.puertoBloques.leer(consulta);
        if (
          esRegistro(lectura) &&
          lectura.tipo === "recurso-leido" &&
          Array.isArray(lectura.revisiones)
        ) {
          revisionesObservadas = lectura.revisiones
            .map((item) =>
              esRegistro(item) && typeof item.revision === "string"
                ? item.revision
                : undefined,
            )
            .filter((rev): rev is string => rev !== undefined);
        }
        return lectura;
      },
    };

    const resultado = await consultarBloquesConfiguradosCancha(
      { recursoId: entrada.recursoId, fecha: entrada.fecha },
      puertoObservado,
    );

    switch (resultado.tipo) {
      case "entrada-invalida":
        return CONTRATO_INVALIDO;
      case "fallo-tecnico":
        return resultado.causa === "lectura-fallida"
          ? LECTURA_FALLIDA
          : CONTRATO_INVALIDO;
      case "recurso-inexistente":
        return {
          tipo: "obtenida",
          paquete: construirPaqueteNoAcreditado(
            { estado: "desconocida", causa: "ausente" },
            { estado: "desconocida", causa: "ausente" },
          ),
        };
      case "modalidad-fuera-de-alcance":
        return {
          tipo: "obtenida",
          paquete: construirPaqueteNoAcreditado(
            { estado: "desconocida", causa: "sin-acreditacion" },
            { estado: "desconocida", causa: "no-inicializada" },
          ),
        };
      case "configuracion-ausente":
        return {
          tipo: "obtenida",
          paquete: construirPaqueteNoAcreditado(
            { estado: "desconocida", causa: "sin-acreditacion" },
            { estado: "desconocida", causa: "ausente" },
          ),
        };
      case "configuracion-registrada":
        return {
          tipo: "obtenida",
          paquete: construirPaqueteNoAcreditado(
            { estado: "desconocida", causa: "sin-acreditacion" },
            { estado: "desconocida", causa: "sin-acreditacion" },
          ),
        };
      case "multiples-revisiones": {
        if (revisionesObservadas.length < 2) {
          return CONTRATO_INVALIDO;
        }
        const [primera, ...resto] = revisionesObservadas;
        return {
          tipo: "obtenida",
          paquete: construirPaqueteNoAcreditado(
            { estado: "desconocida", causa: "sin-acreditacion" },
            { estado: "contradictoria", referencias: [primera, ...resto] },
          ),
        };
      }
    }
  }
}

function construirPaqueteNoAcreditado(
  recurso: PaqueteEvidencias<EntradaPeriodo>["recurso"],
  configuracion: Evidencia<ConfiguracionCancha<EntradaPeriodo>>,
): PaqueteEvidencias<EntradaPeriodo> {
  return {
    naturaleza: "sintetica",
    // Marcadores estructurales no acreditados exigidos por validarEstructuraPaquete;
    // coherencia permanece explícitamente en "no-acreditada".
    baseSintetica: {
      conjuntoId: "sqlite-demo-no-acreditado",
      corte: {
        corteId: "corte-no-acreditado",
        visionId: "vision-no-acreditada",
        versiones: [
          {
            fuenteId: "sqlite-demo-bloques-cancha",
            revision: "sin-acreditacion",
          },
        ],
      },
      concesiones: [],
      universos: [],
      hechos: [],
    },
    referencias: [],
    recurso,
    configuracion,
    espacial: { estado: "desconocida", causa: "no-inicializada" },
    ocupaciones: { estado: "desconocida", causa: "no-inicializada" },
    coherencia: {
      estado: "no-acreditada",
      causa: "cobertura-de-revisiones-insuficiente",
    },
  };
}
