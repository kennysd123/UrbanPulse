/**
 * ADM01-E: reglas de las galerías de fotografías de establecimientos (M02) y recursos (M03).
 *
 * `multimedia` es una capacidad técnica compartida por M02 y M03, no un módulo funcional nuevo: las reglas de
 * titularidad, publicación y estado siguen siendo de cada módulo, que las aporta mediante puertos.
 */

export type EntidadGaleria = "establecimiento" | "recurso";
export type VarianteFotografia = "principal" | "miniatura";
export type FormatoOrigen = "jpeg" | "png" | "webp";
export type EstadoFotografia = "pendiente" | "disponible" | "fallida" | "eliminada";

/** Referencia de una galería: un establecimiento o un recurso de ese establecimiento. */
export type ReferenciaGaleria = Readonly<{ entidad: EntidadGaleria; establecimientoId: string; recursoId?: string }>;

export const LIMITES_MULTIMEDIA = Object.freeze({
  /** Fotografías disponibles o en carga por establecimiento. */
  maximoEstablecimiento: 10,
  /** Fotografías disponibles o en carga por recurso. */
  maximoRecurso: 5,
  /** Tamaño máximo del archivo recibido. */
  bytesMaximos: 5 * 1024 * 1024,
  /** Holgura del cuerpo multipart (cabeceras y delimitadores) sobre el archivo. */
  holguraMultipart: 64 * 1024,
  /** Píxeles máximos de la imagen de origen (p. ej. 8000 × 5000). */
  pixelesMaximos: 40_000_000,
  /** Lado máximo de la imagen de origen. */
  ladoMaximo: 10_000,
  /** Lado mínimo admitido: evita iconos o píxeles de rastreo. */
  ladoMinimo: 32,
  /** Lado mayor de la imagen principal optimizada. */
  ladoPrincipal: 1920,
  /** Lado mayor de la miniatura. */
  ladoMiniatura: 480,
  calidadPrincipal: 82,
  calidadMiniatura: 76,
  /** Procesamientos simultáneos y en espera; por encima se responde 503 con Retry-After. */
  procesamientosSimultaneos: 2,
  procesamientosEnEspera: 6,
  /** Tiempo máximo de procesamiento de una imagen. */
  segundosProcesamiento: 20,
  /** Una carga pendiente más antigua se da por fallida y sus objetos se limpian. */
  vencimientoPendienteMs: 15 * 60_000,
});

export const TIPOS_ADMITIDOS: Readonly<Record<FormatoOrigen, { mime: readonly string[]; extensiones: readonly string[] }>> = {
  jpeg: { mime: ["image/jpeg", "image/jpg", "image/pjpeg"], extensiones: ["jpg", "jpeg", "jfif"] },
  png: { mime: ["image/png"], extensiones: ["png"] },
  webp: { mime: ["image/webp"], extensiones: ["webp"] },
};

export function maximoDe(entidad: EntidadGaleria): number {
  return entidad === "establecimiento" ? LIMITES_MULTIMEDIA.maximoEstablecimiento : LIMITES_MULTIMEDIA.maximoRecurso;
}

/** Clave de galería persistida: `establecimientoId/` o `establecimientoId/recursoId`. */
export function claveGaleria(ref: ReferenciaGaleria): string {
  return `${ref.establecimientoId}/${ref.recursoId ?? ""}`;
}

export const PATRON_ID_MULTIMEDIA = /^[A-Za-z0-9_-]{1,64}$/;
export const PATRON_CLAVE_IDEMPOTENCIA = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Formato real por firma binaria (no por extensión ni MIME declarado). Solo JPEG, PNG y WebP.
 * SVG, documentos, ejecutables y cualquier otro contenido devuelven `undefined`.
 */
export function formatoPorFirma(datos: Uint8Array): FormatoOrigen | undefined {
  if (datos.length >= 3 && datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff) return "jpeg";
  if (datos.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => datos[i] === b)) return "png";
  if (datos.length >= 12 && ascii(datos, 0, 4) === "RIFF" && ascii(datos, 8, 4) === "WEBP") return "webp";
  return undefined;
}

function ascii(datos: Uint8Array, desde: number, largo: number): string {
  return String.fromCharCode(...datos.subarray(desde, desde + largo));
}

/** Animación detectable en la estructura del archivo: APNG (`acTL` antes de `IDAT`) o WebP con `ANIM`/bit de animación. */
export function esAnimadaPorEstructura(datos: Uint8Array, formato: FormatoOrigen): boolean {
  if (formato === "png") {
    let i = 8;
    while (i + 8 <= datos.length) {
      const largo = ((datos[i] << 24) >>> 0) + (datos[i + 1] << 16) + (datos[i + 2] << 8) + datos[i + 3];
      const tipo = ascii(datos, i + 4, 4);
      if (tipo === "acTL") return true;
      if (tipo === "IDAT" || tipo === "IEND") return false;
      i += 12 + largo;
    }
    return false;
  }
  if (formato === "webp") {
    if (ascii(datos, 12, 4) === "VP8X" && datos.length > 20 && (datos[20] & 0x02) !== 0) return true;
    for (let i = 12; i + 8 <= datos.length;) {
      const tipo = ascii(datos, i, 4);
      if (tipo === "ANIM" || tipo === "ANMF") return true;
      const largo = datos[i + 4] + (datos[i + 5] << 8) + (datos[i + 6] << 16) + ((datos[i + 7] << 24) >>> 0);
      i += 8 + largo + (largo % 2);
    }
  }
  return false;
}

/** Coherencia entre el formato real y lo declarado por el cliente (MIME de la parte y extensión del nombre). */
export function declaracionCoherente(formato: FormatoOrigen, mime: string, nombre: string): boolean {
  const tipos = TIPOS_ADMITIDOS[formato];
  const mimeNormalizado = mime.split(";")[0].trim().toLowerCase();
  if (mimeNormalizado && mimeNormalizado !== "application/octet-stream" && !tipos.mime.includes(mimeNormalizado)) return false;
  const punto = nombre.lastIndexOf(".");
  if (punto < 0) return true;
  return tipos.extensiones.includes(nombre.slice(punto + 1).toLowerCase());
}

/** Fotografía disponible tal como la proyectan las respuestas HTTP. */
export type FotografiaDto = Readonly<{
  fotografiaId: string;
  orden: number;
  portada: boolean;
  ancho: number;
  alto: number;
  bytes: number;
  miniatura: Readonly<{ ancho: number; alto: number; bytes: number }>;
  creadaEn: string;
  urls: Readonly<{ principal: string; miniatura: string }>;
}>;

/** Resultado del procesamiento: imagen principal y miniatura WebP sin metadatos. */
export type ImagenProcesada = Readonly<{
  formatoOrigen: FormatoOrigen;
  bytesOrigen: number;
  huellaOrigen: string;
  principal: Readonly<{ datos: Buffer; ancho: number; alto: number }>;
  miniatura: Readonly<{ datos: Buffer; ancho: number; alto: number }>;
}>;

export type MotivoRechazo =
  | "formato_no_admitido" | "formato_no_coincide" | "imagen_corrupta" | "imagen_animada"
  | "dimensiones_excesivas" | "dimensiones_insuficientes" | "archivo_demasiado_grande" | "archivo_vacio";

export class RechazoImagen extends Error {
  constructor(readonly motivo: MotivoRechazo) { super(`Imagen rechazada: ${motivo}`); }
}
