import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { ErrorAlmacen, type AlmacenObjetos } from "../aplicacion/puertos.js";

export type CredencialesR2 = Readonly<{
  cuenta: string;
  endpoint: string;
  bucket: string;
  region: "auto";
  claveAcceso: string;
  secreto: string;
}>;

/**
 * Adaptador Cloudflare R2 mediante su API compatible con S3 (ADM01-E).
 *
 * El bucket permanece privado: UrbanPulse no emite URL públicas ni firmadas; el backend lee y entrega cada objeto tras
 * autorizar la petición. Las sumas de verificación opcionales del SDK se limitan a las obligatorias (compatibilidad
 * R2). Un `PUT` repetido sobre la misma clave no duplica objetos; un tiempo agotado se informa como `incierto`.
 * Las credenciales nunca se incluyen en mensajes de error.
 */
export class AlmacenObjetosR2 implements AlmacenObjetos {
  readonly proveedor = "r2" as const;
  private readonly cliente: S3Client;
  private readonly bucket: string;

  constructor(credenciales: CredencialesR2, opciones: { tiempoMaximoMs?: number; intentos?: number } = {}) {
    this.bucket = credenciales.bucket;
    this.cliente = new S3Client({
      region: credenciales.region,
      endpoint: credenciales.endpoint,
      credentials: { accessKeyId: credenciales.claveAcceso, secretAccessKey: credenciales.secreto },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      maxAttempts: opciones.intentos ?? 3,
      requestHandler: { requestTimeout: opciones.tiempoMaximoMs ?? 20_000, connectionTimeout: 5_000 },
    });
  }

  async guardar(clave: string, datos: Buffer, tipoContenido: string): Promise<void> {
    try {
      await this.cliente.send(new PutObjectCommand({
        Bucket: this.bucket, Key: clave, Body: datos, ContentType: tipoContenido, ContentLength: datos.length,
        CacheControl: "private, no-store",
      }));
    } catch (error) {
      throw traducir(error, true);
    }
  }

  async leer(clave: string): Promise<Buffer | undefined> {
    try {
      const respuesta = await this.cliente.send(new GetObjectCommand({ Bucket: this.bucket, Key: clave }));
      if (!respuesta.Body) return undefined;
      return Buffer.from(await respuesta.Body.transformToByteArray());
    } catch (error) {
      if (noEncontrado(error)) return undefined;
      throw traducir(error, false);
    }
  }

  async eliminar(clave: string): Promise<void> {
    try {
      await this.cliente.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: clave }));
    } catch (error) {
      if (noEncontrado(error)) return;
      throw traducir(error, false);
    }
  }

  cerrar(): void {
    this.cliente.destroy();
  }
}

function noEncontrado(error: unknown): boolean {
  return error instanceof S3ServiceException && (error.name === "NoSuchKey" || error.name === "NotFound"
    || error.$metadata?.httpStatusCode === 404);
}

/** Clasificación sin detalles sensibles: configuración/autorización, servicio no disponible o resultado incierto. */
export function traducir(error: unknown, mutacion: boolean): ErrorAlmacen {
  if (error instanceof S3ServiceException) {
    const estado = error.$metadata?.httpStatusCode ?? 0;
    if (estado === 401 || estado === 403 || /AccessDenied|InvalidAccessKeyId|SignatureDoesNotMatch|NoSuchBucket/.test(error.name)) {
      return new ErrorAlmacen("configuracion", `${error.name} (${estado})`);
    }
    return new ErrorAlmacen("no-disponible", `${error.name} (${estado})`);
  }
  const nombre = error instanceof Error ? error.name : "desconocido";
  const codigo = (error as { code?: unknown })?.code;
  // Tiempo agotado o conexión cortada tras enviar: la mutación pudo aplicarse.
  const incierto = /Timeout|Abort/i.test(nombre) || codigo === "ECONNRESET" || codigo === "EPIPE" || codigo === "ETIMEDOUT";
  if (incierto && mutacion) return new ErrorAlmacen("incierto", typeof codigo === "string" ? codigo : nombre);
  return new ErrorAlmacen("no-disponible", typeof codigo === "string" ? codigo : nombre);
}
