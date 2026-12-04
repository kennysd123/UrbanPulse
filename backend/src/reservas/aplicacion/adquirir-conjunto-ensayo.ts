import { acreditarAmbito, seleccionarBloques } from "../dominio/seleccion-gras-ensayo.js";
import type { AmbitoOcupacion, AutoridadesEnsayo, PeriodoGras, PeticionEnsayo } from "../dominio/seleccion-gras-ensayo.js";

export type AdquisicionEnsayo = Readonly<{
  id: number;
  periodo: PeriodoGras;
  espacio: AmbitoOcupacion;
}>;
export type ResultadoEnsayo =
  | { estado: "adquirida" | "recuperada"; adquisicion: AdquisicionEnsayo }
  | { estado: "entrada-invalida" | "sin-acreditacion" | "incompatible" | "colision" | "indisponible" };

type Clave = Pick<PeticionEnsayo, "actor" | "clave" | "ambito">;
export interface TransaccionEnsayo {
  anterior(clave: Clave): { canonica: string; adquisicion: AdquisicionEnsayo } | undefined;
  autoridad(ambito: string, recurso: string): AutoridadesEnsayo | undefined;
  interfiere(ambito: string, unidades: readonly string[], periodo: PeriodoGras): boolean;
  persistir(clave: Clave, canonica: string, periodo: PeriodoGras, espacio: AmbitoOcupacion): AdquisicionEnsayo;
}

export interface UnidadDeTrabajoEnsayo {
  escribir(operacion: (tx: TransaccionEnsayo) => ResultadoEnsayo): Promise<ResultadoEnsayo>;
}

export async function adquirirConjuntoEnsayo(peticion: PeticionEnsayo, trabajo: UnidadDeTrabajoEnsayo): Promise<ResultadoEnsayo> {
  const seleccion = seleccionarBloques(peticion);
  if (!seleccion) return { estado: "entrada-invalida" };
  const clave = { actor: peticion.actor, clave: peticion.clave, ambito: peticion.ambito };
  const solicitud = { ...peticion, bloques: seleccion.bloques };
  return trabajo.escribir(tx => {
    const previa = tx.anterior(clave);
    if (previa) {
      return previa.canonica === seleccion.canonica
        ? { estado: "recuperada", adquisicion: previa.adquisicion }
        : { estado: "colision" };
    }
    const espacio = acreditarAmbito(solicitud, seleccion, tx.autoridad(clave.ambito, solicitud.recurso));
    if (!espacio) return { estado: "sin-acreditacion" };
    if (tx.interfiere(clave.ambito, espacio.unidades, seleccion.periodo)) return { estado: "incompatible" };
    return { estado: "adquirida", adquisicion: tx.persistir(clave, seleccion.canonica, seleccion.periodo, espacio) };
  });
}
