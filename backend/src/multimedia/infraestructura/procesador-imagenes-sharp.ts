import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  declaracionCoherente, esAnimadaPorEstructura, formatoPorFirma, LIMITES_MULTIMEDIA, RechazoImagen, type ImagenProcesada,
} from "../dominio/fotografias.js";
import type { ArchivoRecibido, ProcesadorImagenes } from "../aplicacion/puertos.js";

type Imagen = ReturnType<typeof sharp>;
type Metadatos = Awaited<ReturnType<Imagen["metadata"]>>;

// Sin caché de operaciones de libvips: reduce la memoria retenida entre cargas.
sharp.cache(false);

/**
 * Procesamiento con sharp/libvips (ADM01-E).
 *
 * Valida el contenido real (firma binaria y decodificación completa), no la extensión ni el MIME declarados; rechaza
 * formatos distintos de JPEG, PNG y WebP (incluido SVG), imágenes animadas, corruptas o truncadas y dimensiones fuera
 * de límites (píxeles y lado). Corrige la orientación EXIF y genera dos variantes WebP sin metadatos (EXIF, GPS, XMP e
 * ICC se descartan): principal de hasta 1920 px y miniatura de hasta 480 px de lado mayor, sin ampliar. El original no
 * se conserva.
 */
export class ProcesadorImagenesSharp implements ProcesadorImagenes {
  async procesar(archivo: ArchivoRecibido): Promise<ImagenProcesada> {
    const { datos } = archivo;
    if (datos.length === 0) throw new RechazoImagen("archivo_vacio");
    if (datos.length > LIMITES_MULTIMEDIA.bytesMaximos) throw new RechazoImagen("archivo_demasiado_grande");
    const formato = formatoPorFirma(datos);
    if (!formato) throw new RechazoImagen("formato_no_admitido");
    if (!declaracionCoherente(formato, archivo.mime, archivo.nombre)) throw new RechazoImagen("formato_no_coincide");
    if (esAnimadaPorEstructura(datos, formato)) throw new RechazoImagen("imagen_animada");

    const opciones = { failOn: "error", limitInputPixels: LIMITES_MULTIMEDIA.pixelesMaximos, sequentialRead: true } as const;
    let metadatos: Metadatos;
    try {
      metadatos = await sharp(datos, { ...opciones, animated: true }).metadata();
    } catch (error) {
      throw pixeles(error) ? new RechazoImagen("dimensiones_excesivas") : new RechazoImagen("imagen_corrupta");
    }
    if (metadatos.format !== formato) throw new RechazoImagen("formato_no_coincide");
    if ((metadatos.pages ?? 1) > 1) throw new RechazoImagen("imagen_animada");
    const { width: ancho, height: alto } = metadatos;
    if (!ancho || !alto) throw new RechazoImagen("imagen_corrupta");
    const alturaReal = metadatos.pageHeight ?? alto;
    if (ancho > LIMITES_MULTIMEDIA.ladoMaximo || alturaReal > LIMITES_MULTIMEDIA.ladoMaximo
      || ancho * alturaReal > LIMITES_MULTIMEDIA.pixelesMaximos) throw new RechazoImagen("dimensiones_excesivas");
    if (ancho < LIMITES_MULTIMEDIA.ladoMinimo || alturaReal < LIMITES_MULTIMEDIA.ladoMinimo) {
      throw new RechazoImagen("dimensiones_insuficientes");
    }

    try {
      // Cada variante decodifica el original completo (failOn detecta truncamientos) con la orientación EXIF aplicada;
      // la reducción al decodificar (shrink-on-load) acota la memoria sin un intermedio sin comprimir.
      const [principal, miniatura] = await Promise.all([
        variante(sharp(datos, opciones), LIMITES_MULTIMEDIA.ladoPrincipal, LIMITES_MULTIMEDIA.calidadPrincipal),
        variante(sharp(datos, opciones), LIMITES_MULTIMEDIA.ladoMiniatura, LIMITES_MULTIMEDIA.calidadMiniatura),
      ]);
      return {
        formatoOrigen: formato, bytesOrigen: datos.length,
        huellaOrigen: createHash("sha256").update(datos).digest("hex"),
        principal, miniatura,
      };
    } catch (error) {
      if (error instanceof RechazoImagen) throw error;
      throw pixeles(error) ? new RechazoImagen("dimensiones_excesivas") : new RechazoImagen("imagen_corrupta");
    }
  }
}

async function variante(imagen: Imagen, lado: number, calidad: number) {
  const { data, info } = await imagen
    .rotate()
    .resize({ width: lado, height: lado, fit: "inside", withoutEnlargement: true })
    .webp({ quality: calidad, effort: 4, smartSubsample: true })
    .timeout({ seconds: LIMITES_MULTIMEDIA.segundosProcesamiento })
    .toBuffer({ resolveWithObject: true });
  return { datos: data, ancho: info.width, alto: info.height };
}

function pixeles(error: unknown): boolean {
  return error instanceof Error && /pixel limit/i.test(error.message);
}
