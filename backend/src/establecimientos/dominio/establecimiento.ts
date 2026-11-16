export const CATEGORIAS_VALIDAS = ["cancha", "karaoke", "salon", "recreo"] as const;
export type CategoriaEstablecimiento = (typeof CATEGORIAS_VALIDAS)[number];

export const DISTRITOS_DEMO_VALIDOS = [
  "ayacucho",
  "san_juan_bautista",
  "carmen_alto",
  "jesus_nazareno",
  "quinua",
  "andres_avelino_caceres",
] as const;
export type DistritoDemoHuamanga = (typeof DISTRITOS_DEMO_VALIDOS)[number];

export const CRITERIOS_TARIFA_VALIDOS = ["por_hora", "por_evento", "por_persona"] as const;
export type CriterioTarifa = (typeof CRITERIOS_TARIFA_VALIDOS)[number];

export type CoordenadasPublicas = Readonly<{
  latitud: number;
  longitud: number;
}>;

export type UbicacionPublicaDto = Readonly<{
  distrito: DistritoDemoHuamanga;
  direccionCivil: string;
  referencia?: string;
  coordenadas?: CoordenadasPublicas;
}>;

export type HorarioAtencionDto = Readonly<{
  dias: string;
  horaApertura: string;
  horaCierre: string;
}>;

export type TarifaReferencialDto = Readonly<{
  concepto: string;
  montoCentimos: number;
  moneda: "PEN";
  criterio: CriterioTarifa;
}>;

export type RecursoInformativoDto = Readonly<{
  recursoId: string;
  nombre: string;
  modalidad: string;
  capacidadReferencial?: number;
  tarifaReferencial?: TarifaReferencialDto;
}>;

export type EstablecimientoResumenDto = Readonly<{
  establecimientoId: string;
  nombrePublico: string;
  categoria: CategoriaEstablecimiento;
  descripcionPublica?: string;
  ubicacion: UbicacionPublicaDto;
  servicios: readonly string[];
  tarifaDesde?: TarifaReferencialDto;
}>;

export type EstablecimientoDetalleDto = Readonly<{
  establecimientoId: string;
  nombrePublico: string;
  categoria: CategoriaEstablecimiento;
  descripcionPublica?: string;
  ubicacion: UbicacionPublicaDto;
  servicios: readonly string[];
  horariosAtencion: readonly HorarioAtencionDto[];
  tarifasReferenciales: readonly TarifaReferencialDto[];
  condicionesPublicas: readonly string[];
  recursos: readonly RecursoInformativoDto[];
}>;

export type NavegacionCatalogoDto = Readonly<{
  limite: number;
  desplazamiento: number;
  hayMas: boolean;
  siguienteDesplazamiento: number | null;
  limiteNavegacionAlcanzado: boolean;
}>;

export type ColeccionEstablecimientosDto = Readonly<{
  estado: "consultada";
  establecimientos: readonly EstablecimientoResumenDto[];
  navegacion: NavegacionCatalogoDto;
}>;
