import {
  CATEGORIAS_VALIDAS,
  DISTRITOS_DEMO_VALIDOS,
  type CategoriaEstablecimiento,
  type ColeccionEstablecimientosDto,
  type DistritoDemoHuamanga,
  type EstablecimientoResumenDto,
} from "../dominio/establecimiento.js";

export type EntradaConsultaCatalogoEstablecimientos = Readonly<{
  limite?: number;
  desplazamiento?: number;
  categoria?: string;
  distrito?: string;
  q?: string;
  servicio?: string;
}>;

export type ParametrosConsultaCatalogo = Readonly<{
  limite: number;
  desplazamiento: number;
  categoria?: CategoriaEstablecimiento;
  distrito?: DistritoDemoHuamanga;
  /** Clave validada por Aplicación; no volver a decodificar. */
  q?: string;
  servicio?: string;
}>;

export type PaginaLeidaEstablecimientos = Readonly<{
  establecimientos: readonly EstablecimientoResumenDto[];
  hayMas: boolean;
}>;

export interface PuertoLecturaCatalogoEstablecimientos {
  leerPagina(parametros: ParametrosConsultaCatalogo): Promise<PaginaLeidaEstablecimientos>;
}

export type ResultadoConsultaCatalogo =
  | Readonly<{ estado: "consultada"; coleccion: ColeccionEstablecimientosDto }>
  | Readonly<{ estado: "parametros-invalidos"; motivos: readonly string[] }>
  | Readonly<{ estado: "lectura-no-acreditada" }>;

export function crearClaveBusquedaCatalogo(texto: string): string {
  return texto.normalize("NFC").toLowerCase().normalize("NFC");
}

export async function consultarCatalogoEstablecimientos(
  entrada: EntradaConsultaCatalogoEstablecimientos,
  lectura: PuertoLecturaCatalogoEstablecimientos,
): Promise<ResultadoConsultaCatalogo> {
  const limite = entrada.limite === undefined ? 20 : entrada.limite;
  const desplazamiento = entrada.desplazamiento === undefined ? 0 : entrada.desplazamiento;
  const motivos: string[] = [];
  let claveQ: string | undefined;
  if (entrada.q !== undefined) {
    if (typeof entrada.q !== "string" || /[\ud800-\udfff]/u.test(entrada.q) ||
        /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(entrada.q)) {
      motivos.push("q");
    } else {
      const texto = entrada.q.normalize("NFC").trim();
      const longitud = [...texto].length;
      if (longitud < 1 || longitud > 100) motivos.push("q");
      else claveQ = crearClaveBusquedaCatalogo(texto);
    }
  }

  let claveServicio: string | undefined;
  if (entrada.servicio !== undefined) {
    if (typeof entrada.servicio !== "string" || /[\ud800-\udfff]/u.test(entrada.servicio) ||
        /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(entrada.servicio)) {
      motivos.push("servicio");
    } else {
      const texto = entrada.servicio.normalize("NFC").trim();
      const longitud = [...texto].length;
      if (longitud < 1 || longitud > 100) motivos.push("servicio");
      else claveServicio = crearClaveBusquedaCatalogo(texto);
    }
  }

  if (!Number.isInteger(limite) || limite < 1 || limite > 50) {
    motivos.push("limite");
  }
  if (!Number.isInteger(desplazamiento) || desplazamiento < 0 || desplazamiento > 10000) {
    motivos.push("desplazamiento");
  }

  let categoriaValida: CategoriaEstablecimiento | undefined;
  if (entrada.categoria !== undefined) {
    if (CATEGORIAS_VALIDAS.includes(entrada.categoria as CategoriaEstablecimiento)) {
      categoriaValida = entrada.categoria as CategoriaEstablecimiento;
    } else {
      motivos.push("categoria");
    }
  }

  let distritoValido: DistritoDemoHuamanga | undefined;
  if (entrada.distrito !== undefined) {
    if (DISTRITOS_DEMO_VALIDOS.includes(entrada.distrito as DistritoDemoHuamanga)) {
      distritoValido = entrada.distrito as DistritoDemoHuamanga;
    } else {
      motivos.push("distrito");
    }
  }

  if (motivos.length > 0) {
    return { estado: "parametros-invalidos", motivos };
  }

  try {
    const parametros: ParametrosConsultaCatalogo = {
      limite,
      desplazamiento,
      ...(claveQ !== undefined ? { q: claveQ } : {}),
      ...(claveServicio !== undefined ? { servicio: claveServicio } : {}),
      ...(categoriaValida !== undefined ? { categoria: categoriaValida } : {}),
      ...(distritoValido !== undefined ? { distrito: distritoValido } : {}),
    };

    const pagina = await lectura.leerPagina(parametros);
    const siguiente = desplazamiento + limite;
    const hayMas = pagina.hayMas;
    const siguienteDesplazamiento = hayMas && siguiente <= 10000 ? siguiente : null;
    const limiteNavegacionAlcanzado = hayMas && siguiente > 10000;

    return {
      estado: "consultada",
      coleccion: {
        estado: "consultada",
        establecimientos: pagina.establecimientos,
        navegacion: {
          limite,
          desplazamiento,
          hayMas,
          siguienteDesplazamiento,
          limiteNavegacionAlcanzado,
        },
      },
    };
  } catch {
    return { estado: "lectura-no-acreditada" };
  }
}
