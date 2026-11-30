import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import type { ColeccionEstablecimientosDto } from "../dominio/establecimiento.js";
import { esIdentificadorEstablecimientoValido } from "./consultar-ficha-establecimiento.js";
import type { BorradorRegistrado } from "./registrar-establecimiento-demo.js";

export const PAGINACION_BORRADORES = {
  limite: { minimo: 1, maximo: 50, predeterminado: 20 },
  desplazamiento: { minimo: 0, maximo: 10000, predeterminado: 0 },
} as const;

export type EntradaPaginacionBorradores = Readonly<{ limite?: number; desplazamiento?: number }>;

export interface PuertoLecturaBorradoresPropios {
  leerBorradoresPropios(
    titularId: string, cantidad: number, desplazamiento: number,
  ): readonly BorradorRegistrado[];
  leerBorradorPropio(establecimientoId: string, titularId: string): BorradorRegistrado | undefined;
}

type AccesoDenegado = { estado: "sin-credencial" | "prohibida" | "fallo-tecnico" };
type ResultadoFicha =
  | { estado: "encontrada"; borrador: BorradorRegistrado }
  | { estado: "entrada-invalida" | "no-encontrada" }
  | AccesoDenegado;

type Resultado = {
  estado: "consultada";
  coleccion: {
    establecimientos: readonly BorradorRegistrado[];
    navegacion: ColeccionEstablecimientosDto["navegacion"];
  };
} | { estado: "entrada-invalida" } | AccesoDenegado;

export class ConsultarBorradoresPropietarioDemo {
  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly lectura: PuertoLecturaBorradoresPropios,
    private readonly permisoConsulta: (usuarioId: string) => boolean,
  ) {}

  consultar(
    credencial: string | undefined,
    leerEntrada: () => EntradaPaginacionBorradores | undefined,
  ): Resultado {
    return this.conPropietario<Resultado>(credencial, (usuarioId) => {
      const entrada = leerEntrada();
      if (!entrada) return { estado: "entrada-invalida" };
      const reglas = PAGINACION_BORRADORES;
      const limite = entrada.limite ?? reglas.limite.predeterminado;
      const desplazamiento = entrada.desplazamiento ?? reglas.desplazamiento.predeterminado;
      if (!Number.isInteger(limite) || limite < reglas.limite.minimo || limite > reglas.limite.maximo
        || !Number.isInteger(desplazamiento) || desplazamiento < reglas.desplazamiento.minimo
        || desplazamiento > reglas.desplazamiento.maximo) {
        return { estado: "entrada-invalida" };
      }

      const filas = this.lectura.leerBorradoresPropios(usuarioId, limite + 1, desplazamiento);
      const hayMas = filas.length > limite;
      const siguiente = desplazamiento + limite;
      const excedeNavegacion = siguiente > reglas.desplazamiento.maximo;
      return {
        estado: "consultada",
        coleccion: {
          establecimientos: filas.slice(0, limite),
          navegacion: {
            limite, desplazamiento, hayMas,
            siguienteDesplazamiento: hayMas && !excedeNavegacion ? siguiente : null,
            limiteNavegacionAlcanzado: hayMas && excedeNavegacion,
          },
        },
      };
    });
  }

  consultarFicha(credencial: string | undefined, leerIdentificador: () => string | undefined): ResultadoFicha {
    return this.conPropietario<ResultadoFicha>(credencial, (usuarioId) => {
      const identificador = leerIdentificador();
      if (!esIdentificadorEstablecimientoValido(identificador)) return { estado: "entrada-invalida" };

      const borrador = this.lectura.leerBorradorPropio(identificador, usuarioId);
      return borrador ? { estado: "encontrada", borrador } : { estado: "no-encontrada" };
    });
  }

  private conPropietario<T>(
    credencial: string | undefined, consultar: (usuarioId: string) => T,
  ): T | AccesoDenegado {
    try {
      const identidad = this.identidad.resolverPrincipal(credencial);
      if (identidad.estado === "credencial-invalida") return { estado: "sin-credencial" };
      if (identidad.estado === "fallo-tecnico") return { estado: "fallo-tecnico" };
      const { usuarioId, roles } = identidad.principal;
      if (!roles.includes("propietario") || !this.permisoConsulta(usuarioId)) {
        return { estado: "prohibida" };
      }
      return consultar(usuarioId);
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }
}
