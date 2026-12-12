import type {
  EstadoFotografia, FormatoOrigen, ImagenProcesada, ReferenciaGaleria,
} from "../dominio/fotografias.js";

/** Proveedor de almacenamiento de objetos registrado en cada fotografía (`memoria` solo en pruebas). */
export type ProveedorAlmacen = "local" | "r2" | "memoria";

/**
 * Falla del almacenamiento de objetos. `incierto` indica que la mutación pudo aplicarse o no (tiempo agotado,
 * conexión cortada): nunca se reintenta a ciegas; se registra una obligación de limpieza y se reconcilia.
 */
export class ErrorAlmacen extends Error {
  constructor(readonly tipo: "no-disponible" | "incierto" | "configuracion", detalle = "") {
    super(`Almacenamiento multimedia ${tipo}${detalle ? `: ${detalle}` : ""}`);
  }
}

/** Interfaz mínima y sustituible del almacenamiento de objetos (local persistente, Cloudflare R2 o memoria). */
export interface AlmacenObjetos {
  readonly proveedor: ProveedorAlmacen;
  guardar(clave: string, datos: Buffer, tipoContenido: string): Promise<void>;
  /** `undefined` si el objeto no existe. */
  leer(clave: string): Promise<Buffer | undefined>;
  /** Idempotente: eliminar un objeto inexistente no es un error. */
  eliminar(clave: string): Promise<void>;
}

export type ArchivoRecibido = Readonly<{ datos: Buffer; mime: string; nombre: string }>;

/** Valida el contenido real, corrige la orientación, elimina metadatos y genera principal y miniatura WebP. */
export interface ProcesadorImagenes {
  procesar(archivo: ArchivoRecibido): Promise<ImagenProcesada>;
}

export type FilaFotografia = Readonly<{
  id: string;
  galeria: string;
  establecimientoId: string;
  recursoId: string | null;
  estado: EstadoFotografia;
  proveedor: ProveedorAlmacen;
  clavePrincipal: string;
  claveMiniatura: string;
  ancho: number;
  alto: number;
  bytes: number;
  anchoMiniatura: number;
  altoMiniatura: number;
  bytesMiniatura: number;
  formatoOrigen: FormatoOrigen;
  bytesOrigen: number;
  huellaOrigen: string;
  orden: number | null;
  portada: boolean;
  reemplazaId: string | null;
  claveIdempotencia: string | null;
  creadaPor: string;
  creadaEn: number;
}>;

export type MotivoLimpieza = "eliminacion" | "reemplazo" | "carga_fallida" | "carga_vencida";

export type ObligacionLimpieza = Readonly<{ clave: string; proveedor: ProveedorAlmacen; fotografiaId: string; intentos: number }>;

/** Persistencia SQLite de los metadatos de las galerías y de las obligaciones de limpieza. */
export interface RepositorioFotografias {
  leer<T>(consulta: () => T): T;
  escribir<T>(efecto: () => T): T;
  listar(galeria: string): FilaFotografia[];
  buscar(id: string): FilaFotografia | undefined;
  /** Disponibles más cargas nuevas en curso (los reemplazos en curso no ocupan cupo). */
  ocupadas(galeria: string): number;
  cargasEnCurso(galeria: string): number;
  porIdempotencia(galeria: string, clave: string): FilaFotografia | undefined;
  insertarPendiente(fila: FilaFotografia): void;
  /** Pendiente → disponible al final del orden; es portada si la galería no tenía. */
  publicar(id: string, ahora: number): FilaFotografia | undefined;
  /** Sustituye la anterior (orden y portada) por la nueva y registra la limpieza de la anterior. */
  sustituir(nuevaId: string, anteriorId: string, actor: string, ahora: number): FilaFotografia | undefined;
  /** Pendiente → fallida con obligación de limpieza de sus dos objetos. */
  marcarFallida(id: string, motivo: MotivoLimpieza, ahora: number): void;
  /** Disponible → eliminada; renumera, reasigna la portada y registra la limpieza. */
  eliminar(id: string, actor: string, ahora: number): void;
  organizar(galeria: string, orden: readonly string[] | undefined, portadaId: string | undefined, actor: string, ahora: number): void;
  /** Portada disponible por establecimiento (catálogo), solo del proveedor indicado. */
  portadas(establecimientoIds: readonly string[], proveedor: ProveedorAlmacen): Map<string, FilaFotografia>;
  pendientesVencidas(antesDe: number): string[];
  limpiezasPendientes(proveedor: ProveedorAlmacen, ahora: number, maximo: number): ObligacionLimpieza[];
  /** Una clave todavía referenciada por una fotografía pendiente o disponible no se borra nunca. */
  claveEnUso(clave: string): boolean;
  resolverLimpieza(clave: string, ahora: number): void;
  aplazarLimpieza(clave: string, ahora: number, error: string): void;
}

/** Puertos que aportan M02 y M03: titularidad, publicación y estado de cada entidad. */
export type PuertosEntidades = Readonly<{
  /** M02: ficha propia del titular (estado de publicación), o `undefined`. */
  establecimientoPropio(establecimientoId: string, titularId: string): { estadoPublicacion: string } | undefined;
  /** M02: existe el establecimiento (revisión administrativa). */
  establecimientoExiste(establecimientoId: string): boolean;
  /** M02: publicado y no suspendido administrativamente. */
  establecimientoVisible(establecimientoId: string): boolean;
  /** M03: recurso del establecimiento, o `undefined`. */
  recurso(establecimientoId: string, recursoId: string): { activo: boolean } | undefined;
}>;

export type ReferenciaConFila = Readonly<{ ref: ReferenciaGaleria; fila: FilaFotografia }>;
