import type { EntradaPeriodo } from "../dominio/periodo-temporal.js";
import type {
  EntradaEvaluacionCancha,
  PaqueteEvidencias,
  ResultadoPuroCancha,
} from "../dominio/contrato-evaluacion-cancha.js";

export type FalloTecnico = Readonly<{
  tipo: "fallo-tecnico";
  causa: "lectura-fallida" | "contrato-de-evidencia-invalido";
}>;

export type ResultadoConsultaDisponibilidadCancha =
  | ResultadoPuroCancha
  | FalloTecnico;

export interface PuertoEvidenciasDisponibilidadCancha {
  obtener(
    entrada: EntradaEvaluacionCancha,
  ): Promise<
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico
  >;
}
