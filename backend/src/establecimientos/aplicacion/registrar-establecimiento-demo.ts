import { randomUUID } from "node:crypto";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import {
  CATEGORIAS_VALIDAS,
  DISTRITOS_DEMO_VALIDOS,
  type EstablecimientoResumenDto,
  type CoordenadasPublicas,
} from "../dominio/establecimiento.js";

export type DatosRegistro = Pick<
  EstablecimientoResumenDto, "nombrePublico" | "categoria" | "descripcionPublica" | "ubicacion"
>;
export type BorradorRegistrado = DatosRegistro & {
  readonly establecimientoId: string;
  readonly estadoPublicacion: "borrador";
};

export interface PuertoEscrituraRegistroEstablecimiento {
  registrarBorrador(
    borrador: BorradorRegistrado,
    usuarioId: string,
    fecha: number,
  ): "registrado" | "id-duplicado" | "prohibida";
}

export type EntradaRegistro =
  | { estado: "recibida"; contenido: unknown }
  | { estado: "entrada-invalida" | "tipo-no-admitido" | "demasiado-grande" };

export type ResultadoRegistro =
  | { estado: "registrado"; borrador: BorradorRegistrado }
  | { estado: "sin-credencial" | "prohibida" | "id-duplicado" | "fallo-tecnico"
      | "entrada-invalida" | "tipo-no-admitido" | "demasiado-grande" };

const raiz = ["nombrePublico", "categoria", "descripcionPublica", "ubicacion"];
export const ubicacionPermitida = ["distrito", "direccionCivil", "referencia", "coordenadas"];

export function objetoConCampos(valor: unknown, campos: readonly string[]): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor)
    && Object.keys(valor).every((campo) => campos.includes(campo));
}

export function texto(valor: unknown): string | undefined {
  if (typeof valor !== "string") return undefined;
  return valor.trim() || undefined;
}

export function coordenadas(valor: unknown): CoordenadasPublicas | undefined {
  if (!objetoConCampos(valor, ["latitud", "longitud"])) return undefined;
  const { latitud, longitud } = valor;
  if (typeof latitud !== "number" || !Number.isFinite(latitud) || latitud < -90 || latitud > 90
    || typeof longitud !== "number" || !Number.isFinite(longitud) || longitud < -180 || longitud > 180) {
    return undefined;
  }
  return { latitud, longitud };
}

export function datosValidados(entrada: unknown): DatosRegistro | undefined {
  if (!objetoConCampos(entrada, raiz) || !objetoConCampos(entrada.ubicacion, ubicacionPermitida)) {
    return undefined;
  }
  const ubicacion = entrada.ubicacion;
  const nombrePublico = texto(entrada.nombrePublico);
  const direccionCivil = texto(ubicacion.direccionCivil);
  const categoria = CATEGORIAS_VALIDAS.find((valor) => valor === entrada.categoria);
  const distrito = DISTRITOS_DEMO_VALIDOS.find((valor) => valor === ubicacion.distrito);
  if (!nombrePublico || !direccionCivil || !categoria || !distrito) return undefined;

  const descripcionPublica = texto(entrada.descripcionPublica);
  const referencia = texto(ubicacion.referencia);
  const par = coordenadas(ubicacion.coordenadas);
  if ((Object.hasOwn(entrada, "descripcionPublica") && !descripcionPublica)
    || (Object.hasOwn(ubicacion, "referencia") && !referencia)
    || (Object.hasOwn(ubicacion, "coordenadas") && !par)) {
    return undefined;
  }
  return {
    nombrePublico, categoria,
    ...(descripcionPublica ? { descripcionPublica } : {}),
    ubicacion: {
      distrito, direccionCivil,
      ...(referencia ? { referencia } : {}),
      ...(par ? { coordenadas: par } : {}),
    },
  };
}

export class RegistrarEstablecimientoDemo {
  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly escritura: PuertoEscrituraRegistroEstablecimiento,
    private readonly permisoRegistro: (usuarioId: string) => boolean,
    private readonly generarId: () => string = () => `demo-est-${randomUUID()}`,
    private readonly ahora: () => number = Date.now,
  ) {}

  async registrar(
    credencial: string | undefined, leerEntrada: () => Promise<EntradaRegistro>,
  ): Promise<ResultadoRegistro> {
    try {
      const identidad = this.identidad.resolverPrincipal(credencial);
      if (identidad.estado === "credencial-invalida") return { estado: "sin-credencial" };
      if (identidad.estado === "fallo-tecnico") return { estado: "fallo-tecnico" };
      const { usuarioId, roles } = identidad.principal;
      if (!roles.includes("propietario") || !this.permisoRegistro(usuarioId)) return { estado: "prohibida" };

      const entrada = await leerEntrada();
      if (entrada.estado !== "recibida") return { estado: entrada.estado };
      const datos = datosValidados(entrada.contenido);
      if (!datos) return { estado: "entrada-invalida" };

      const fecha = this.ahora();
      if (!Number.isSafeInteger(fecha) || fecha < 0) return { estado: "fallo-tecnico" };
      const borrador: BorradorRegistrado = {
        establecimientoId: this.generarId(), estadoPublicacion: "borrador", ...datos,
      };
      const estado = this.escritura.registrarBorrador(borrador, usuarioId, fecha);
      return estado === "registrado" ? { estado, borrador } : { estado };
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }
}
