import {
  CRITERIOS_TARIFA_VALIDOS, type CategoriaEstablecimiento, type TarifaReferencialDto,
} from "../../establecimientos/dominio/establecimiento.js";

export const MODALIDAD_POR_CATEGORIA: Readonly<Record<CategoriaEstablecimiento, string>> = {
  cancha: "gras_sintetico", karaoke: "karaoke_box", salon: "salon", recreo: "recreo",
};

export type DatosReferencialesRecurso = Readonly<{
  nombre: string;
  capacidadReferencial?: number;
  tarifaReferencial?: TarifaReferencialDto;
}>;

export type RecursoPrivadoDemo = DatosReferencialesRecurso & Readonly<{
  recursoId: string;
  establecimientoId: string;
  modalidad: string;
  activo: boolean;
}>;

export type ParcheRecurso = Readonly<{
  nombre?: string;
  capacidadReferencial?: number | null;
  tarifaReferencial?: TarifaReferencialDto | null;
}>;

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

export function leerTarifaReferencial(valor: unknown): TarifaReferencialDto | undefined {
  if (!esObjeto(valor) || Object.keys(valor).length !== 4) return undefined;
  const { concepto, montoCentimos, moneda, criterio } = valor;
  const criterioValido = CRITERIOS_TARIFA_VALIDOS.find(item => item === criterio);
  if (typeof concepto !== "string" || concepto.trim() === "" || typeof montoCentimos !== "number" ||
      !Number.isSafeInteger(montoCentimos) || montoCentimos < 0 || moneda !== "PEN" || !criterioValido) return undefined;
  return { concepto: concepto.trim(), montoCentimos, moneda, criterio: criterioValido };
}

export function leerCambiosRecurso(valor: unknown, alta: boolean): ParcheRecurso | undefined {
  if (!esObjeto(valor)) return undefined;
  const claves = Object.keys(valor);
  if (!claves.length || claves.some(clave => !["nombre", "capacidadReferencial", "tarifaReferencial"].includes(clave))) {
    return undefined;
  }

  const cambios: { nombre?: string; capacidadReferencial?: number | null; tarifaReferencial?: TarifaReferencialDto | null } = {};
  if (alta || Object.hasOwn(valor, "nombre")) {
    if (typeof valor.nombre !== "string" || valor.nombre.trim() === "") return undefined;
    cambios.nombre = valor.nombre.trim();
  }
  if (Object.hasOwn(valor, "capacidadReferencial")) {
    const capacidad = valor.capacidadReferencial;
    if (capacidad === null && !alta) cambios.capacidadReferencial = null;
    else if (typeof capacidad === "number" && Number.isSafeInteger(capacidad) && capacidad > 0) cambios.capacidadReferencial = capacidad;
    else return undefined;
  }
  if (Object.hasOwn(valor, "tarifaReferencial")) {
    if (valor.tarifaReferencial === null && !alta) cambios.tarifaReferencial = null;
    else {
      const tarifa = leerTarifaReferencial(valor.tarifaReferencial);
      if (!tarifa) return undefined;
      cambios.tarifaReferencial = tarifa;
    }
  }
  return cambios;
}

export function aplicarCambiosRecurso(datos: DatosReferencialesRecurso, cambios: ParcheRecurso): DatosReferencialesRecurso {
  const capacidad = cambios.capacidadReferencial === undefined ? datos.capacidadReferencial : cambios.capacidadReferencial;
  const tarifa = cambios.tarifaReferencial === undefined ? datos.tarifaReferencial : cambios.tarifaReferencial;
  return {
    nombre: cambios.nombre ?? datos.nombre,
    ...(capacidad == null ? {} : { capacidadReferencial: capacidad }),
    ...(tarifa == null ? {} : { tarifaReferencial: tarifa }),
  };
}
