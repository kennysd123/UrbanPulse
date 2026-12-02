import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { DISTRITOS_DEMO_VALIDOS, type CoordenadasPublicas, type DistritoDemoHuamanga } from "../dominio/establecimiento.js";
import { autorizarPropietario, type AccesoPropietarioDenegado } from "./autorizacion-propietario.js";
import type { PuertoLecturaBorradoresPropios } from "./consultar-borradores-propietario-demo.js";
import { esIdentificadorEstablecimientoValido } from "./consultar-ficha-establecimiento.js";
import {
  coordenadas, objetoConCampos, texto, ubicacionPermitida,
  type BorradorRegistrado, type EntradaRegistro,
} from "./registrar-establecimiento-demo.js";

export type CambiosBorrador = Readonly<{
  nombrePublico?: string;
  descripcionPublica?: string | null;
  ubicacion?: Readonly<{
    distrito?: DistritoDemoHuamanga;
    direccionCivil?: string;
    referencia?: string | null;
    coordenadas?: CoordenadasPublicas | null;
  }>;
}>;

type ResultadoEscritura =
  | { estado: "editado"; borrador: BorradorRegistrado }
  | { estado: "no-encontrada" | "prohibida" };

export interface PuertoEscrituraEdicionBorrador {
  editarBorrador(establecimientoId: string, titularId: string, cambios: CambiosBorrador): ResultadoEscritura;
}

type ResultadoEdicion = ResultadoEscritura | AccesoPropietarioDenegado
  | { estado: "entrada-invalida" | "tipo-no-admitido" | "demasiado-grande" };

function ubicacionValidada(entrada: unknown): CambiosBorrador["ubicacion"] {
  if (!objetoConCampos(entrada, ubicacionPermitida) || !Object.keys(entrada).length) return undefined;

  const distrito = DISTRITOS_DEMO_VALIDOS.find((valor) => valor === entrada.distrito);
  const direccionCivil = texto(entrada.direccionCivil);
  const referencia = entrada.referencia === null ? null : texto(entrada.referencia);
  const par = entrada.coordenadas === null ? null : coordenadas(entrada.coordenadas);
  if ((Object.hasOwn(entrada, "distrito") && distrito === undefined)
    || (Object.hasOwn(entrada, "direccionCivil") && direccionCivil === undefined)
    || (Object.hasOwn(entrada, "referencia") && referencia === undefined)
    || (Object.hasOwn(entrada, "coordenadas") && par === undefined)) {
    return undefined;
  }
  return { distrito, direccionCivil, referencia, coordenadas: par };
}

export function cambiosValidados(entrada: unknown): CambiosBorrador | undefined {
  if (!objetoConCampos(entrada, ["nombrePublico", "descripcionPublica", "ubicacion"])
    || !Object.keys(entrada).length) return undefined;

  const nombrePublico = texto(entrada.nombrePublico);
  const descripcionPublica = entrada.descripcionPublica === null ? null : texto(entrada.descripcionPublica);
  const ubicacion = ubicacionValidada(entrada.ubicacion);
  if ((Object.hasOwn(entrada, "nombrePublico") && nombrePublico === undefined)
    || (Object.hasOwn(entrada, "descripcionPublica") && descripcionPublica === undefined)
    || (Object.hasOwn(entrada, "ubicacion") && ubicacion === undefined)) {
    return undefined;
  }
  return { nombrePublico, descripcionPublica, ubicacion };
}

export class EditarBorradorPropietarioDemo {
  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly borradores: Pick<PuertoLecturaBorradoresPropios, "leerBorradorPropio">
      & PuertoEscrituraEdicionBorrador,
    private readonly permisoEdicion: (usuarioId: string) => boolean,
  ) {}

  async editar(
    credencial: string | undefined,
    leerIdentificador: () => string | undefined,
    leerEntrada: () => Promise<EntradaRegistro>,
  ): Promise<ResultadoEdicion> {
    try {
      const acceso = autorizarPropietario(this.identidad, credencial, this.permisoEdicion);
      if (acceso.estado !== "permitida") return acceso;
      const { usuarioId } = acceso;
      const id = leerIdentificador();
      if (!esIdentificadorEstablecimientoValido(id)) return { estado: "entrada-invalida" };
      if (!this.borradores.leerBorradorPropio(id, usuarioId)) return { estado: "no-encontrada" };

      const entrada = await leerEntrada();
      if (entrada.estado !== "recibida") return { estado: entrada.estado };
      const cambios = cambiosValidados(entrada.contenido);
      if (!cambios) return { estado: "entrada-invalida" };
      return this.borradores.editarBorrador(id, usuarioId, cambios);
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }
}
