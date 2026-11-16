import type {
  CategoriaEstablecimiento,
  EstablecimientoDetalleDto,
  HorarioAtencionDto,
  RecursoInformativoDto,
  TarifaReferencialDto,
  UbicacionPublicaDto,
} from "../dominio/establecimiento.js";
import type { PuertoLecturaRecursosPublicos } from "./puerto-lectura-recursos-publicos.js";

export type DatosBaseEstablecimientoPublico = Readonly<{
  establecimientoId: string;
  nombrePublico: string;
  categoria: CategoriaEstablecimiento;
  descripcionPublica?: string;
  ubicacion: UbicacionPublicaDto;
  servicios: readonly string[];
  horariosAtencion: readonly HorarioAtencionDto[];
  tarifasReferenciales: readonly TarifaReferencialDto[];
  condicionesPublicas: readonly string[];
}>;

export interface PuertoLecturaFichaEstablecimiento {
  leerFichaPublica(establecimientoId: string): Promise<DatosBaseEstablecimientoPublico | null>;
}

export interface PuertoCoordinacionLectura {
  ejecutarEnTransaccionLectura<T>(operacion: () => Promise<T>): Promise<T>;
}

export type EntradaConsultaFichaEstablecimiento = Readonly<{
  establecimientoId: string;
}>;

export type ResultadoConsultaFicha =
  | Readonly<{ estado: "encontrada"; establecimiento: EstablecimientoDetalleDto }>
  | Readonly<{ estado: "inexistente" }>
  | Readonly<{ estado: "identificador-invalido" }>
  | Readonly<{ estado: "lectura-no-acreditada" }>;

const PATRON_ID_CANONICO = /^[a-zA-Z0-9_-]{1,64}$/;

export function esIdentificadorEstablecimientoValido(id: unknown): id is string {
  if (typeof id !== "string") return false;
  if (!PATRON_ID_CANONICO.test(id)) return false;
  if (id === "." || id === "..") return false;
  return true;
}

export async function consultarFichaEstablecimiento(
  entrada: EntradaConsultaFichaEstablecimiento,
  puertoFicha: PuertoLecturaFichaEstablecimiento,
  puertoRecursos: PuertoLecturaRecursosPublicos,
  coordinadorLectura?: PuertoCoordinacionLectura,
): Promise<ResultadoConsultaFicha> {
  if (!esIdentificadorEstablecimientoValido(entrada.establecimientoId)) {
    return { estado: "identificador-invalido" };
  }

  const id = entrada.establecimientoId;

  const lectura = async (): Promise<ResultadoConsultaFicha> => {
    const base = await puertoFicha.leerFichaPublica(id);
    if (!base) {
      return { estado: "inexistente" };
    }

    const recursos = await puertoRecursos.obtenerRecursosPublicosPorEstablecimiento(id);

    const establecimiento: EstablecimientoDetalleDto = {
      establecimientoId: base.establecimientoId,
      nombrePublico: base.nombrePublico,
      categoria: base.categoria,
      ...(base.descripcionPublica ? { descripcionPublica: base.descripcionPublica } : {}),
      ubicacion: base.ubicacion,
      servicios: base.servicios,
      horariosAtencion: base.horariosAtencion,
      tarifasReferenciales: base.tarifasReferenciales,
      condicionesPublicas: base.condicionesPublicas,
      recursos,
    };

    return { estado: "encontrada", establecimiento };
  };

  try {
    if (coordinadorLectura) {
      return await coordinadorLectura.ejecutarEnTransaccionLectura(lectura);
    }
    return await lectura();
  } catch {
    return { estado: "lectura-no-acreditada" };
  }
}
