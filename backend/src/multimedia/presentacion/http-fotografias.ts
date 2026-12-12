import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, ERRORES_USUARIOS, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { cabecerasIdentidad } from "../../establecimientos/presentacion/controlador-registro-establecimiento-demo.js";
import { LIMITES_MULTIMEDIA, type ReferenciaGaleria, type VarianteFotografia } from "../dominio/fotografias.js";
import { ErrorMultimedia, type GestionFotografias } from "../aplicacion/gestion-fotografias.js";

const ID = "([A-Za-z0-9_-]{1,64})";
const GALERIA_PROPIETARIO = new RegExp(`^/api/v1/propietario/establecimientos/${ID}(?:/recursos/${ID})?/fotografias(?:/${ID}(/reemplazo)?)?$`);
const CONTENIDO = new RegExp(`^/api/v1/establecimientos/${ID}(?:/recursos/${ID})?/fotografias/${ID}/([A-Za-z0-9_-]{1,64})$`);
const LIMITE_JSON = 8 * 1024;
const LIMITE_MULTIPART = LIMITES_MULTIMEDIA.bytesMaximos + LIMITES_MULTIMEDIA.holguraMultipart;

export const RUTAS_MULTIMEDIA = {
  galeriaEstablecimiento: "/api/v1/propietario/establecimientos/{establecimientoId}/fotografias",
  fotografiaEstablecimiento: "/api/v1/propietario/establecimientos/{establecimientoId}/fotografias/{fotografiaId}",
  reemplazoEstablecimiento: "/api/v1/propietario/establecimientos/{establecimientoId}/fotografias/{fotografiaId}/reemplazo",
  galeriaRecurso: "/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias",
  fotografiaRecurso: "/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}",
  reemplazoRecurso: "/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}/reemplazo",
  contenidoEstablecimiento: "/api/v1/establecimientos/{establecimientoId}/fotografias/{fotografiaId}/{variante}",
  contenidoRecurso: "/api/v1/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}/{variante}",
} as const;

/** Mensajes para el usuario: sin términos de implementación (bucket, claves, proveedor, SDK). */
export const ERRORES_MULTIMEDIA: Readonly<Record<string, { error: string; mensaje: string }>> = {
  400: ERRORES_USUARIOS[400], 401: ERRORES_USUARIOS[401], 403: ERRORES_USUARIOS[403],
  404: ERRORES_USUARIOS[404], 405: ERRORES_USUARIOS[405], 503: ERRORES_USUARIOS[503],
  413: { error: "archivo_demasiado_grande", mensaje: "La fotografía supera el tamaño máximo de 5 MB." },
  415: { error: "formato_no_admitido", mensaje: "Solo se admiten fotografías JPG, PNG o WebP." },
  formato_no_admitido: { error: "formato_no_admitido", mensaje: "Solo se admiten fotografías JPG, PNG o WebP." },
  formato_no_coincide: { error: "formato_no_coincide", mensaje: "El contenido del archivo no corresponde a su tipo o extensión." },
  archivo_demasiado_grande: { error: "archivo_demasiado_grande", mensaje: "La fotografía supera el tamaño máximo de 5 MB." },
  imagen_corrupta: { error: "imagen_corrupta", mensaje: "No se pudo leer la fotografía: el archivo está dañado o incompleto." },
  imagen_animada: { error: "imagen_animada", mensaje: "No se admiten imágenes animadas." },
  dimensiones_excesivas: { error: "dimensiones_excesivas", mensaje: "La fotografía supera las dimensiones máximas admitidas." },
  dimensiones_insuficientes: { error: "dimensiones_insuficientes", mensaje: "La fotografía es demasiado pequeña." },
  archivo_vacio: { error: "archivo_vacio", mensaje: "El archivo está vacío." },
  establecimiento_retirado: { error: "establecimiento_retirado", mensaje: "El establecimiento retirado solo admite consulta." },
  cupo_fotografias_agotado: { error: "cupo_fotografias_agotado", mensaje: "Se alcanzó el número máximo de fotografías." },
  fotografia_no_disponible: { error: "fotografia_no_disponible", mensaje: "La fotografía ya no está disponible. Actualice la galería." },
  galeria_cambiada: { error: "galeria_cambiada", mensaje: "La galería cambió mientras la organizaba. Actualícela e inténtelo de nuevo." },
  carga_en_proceso: { error: "carga_en_proceso", mensaje: "Esta fotografía todavía se está cargando." },
  clave_idempotencia_reutilizada: { error: "clave_idempotencia_reutilizada", mensaje: "La clave de la carga ya se usó con otro archivo." },
  multimedia_no_disponible: { error: "multimedia_no_disponible", mensaje: "Las fotografías no están disponibles en este momento. Inténtelo más tarde." },
  carga_no_confirmada: { error: "carga_no_confirmada", mensaje: "No se pudo confirmar la carga. Actualice la galería antes de reintentar." },
  procesamiento_saturado: { error: "procesamiento_saturado", mensaje: "Hay muchas fotografías en proceso. Inténtelo en unos segundos." },
  contenido_no_disponible: { error: "contenido_no_disponible", mensaje: "La fotografía no está disponible." },
};

function responder(res: ServerResponse, estado: number, datos: unknown): void {
  res.statusCode = estado;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

/** Lee el cuerpo completo con límite; nunca acumula más de `limite` bytes. */
function leerCuerpo(req: IncomingMessage, limite: number): Promise<Buffer> {
  const declarado = Number(req.headers["content-length"]);
  if (Number.isFinite(declarado) && declarado > limite) return Promise.reject(new ErrorMultimedia(413));
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    let terminado = false;
    const finalizar = (error?: ErrorMultimedia) => {
      if (terminado) return;
      terminado = true;
      req.off("data", recibir);
      if (error) { partes.length = 0; reject(error); } else resolve(Buffer.concat(partes, total));
    };
    const recibir = (parte: Buffer) => {
      total += parte.length;
      if (total > limite) finalizar(new ErrorMultimedia(413)); else partes.push(parte);
    };
    req.on("data", recibir);
    req.once("error", () => finalizar(new ErrorMultimedia(400)));
    req.once("close", () => finalizar(new ErrorMultimedia(400)));
    req.once("end", () => finalizar());
  });
}

/** Multipart con una sola parte `archivo` (sin otros campos). El análisis usa el `FormData` nativo de Node. */
async function leerArchivo(req: IncomingMessage) {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^multipart\/form-data;\s*boundary=("?)[A-Za-z0-9'()+_,./:=? -]{1,70}\1\s*$/i.test(tipo[0])) {
    throw new ErrorMultimedia(415, "formato_no_admitido");
  }
  const cuerpo = await leerCuerpo(req, LIMITE_MULTIPART);
  let formulario: FormData;
  try {
    formulario = await new Response(new Uint8Array(cuerpo), { headers: { "content-type": tipo[0] } }).formData();
  } catch {
    throw new ErrorMultimedia(400);
  }
  const entradas = [...formulario.entries()];
  const archivo = formulario.get("archivo");
  if (entradas.length !== 1 || !(archivo instanceof File)) throw new ErrorMultimedia(400);
  if (archivo.size > LIMITES_MULTIMEDIA.bytesMaximos) throw new ErrorMultimedia(413, "archivo_demasiado_grande");
  return { datos: Buffer.from(await archivo.arrayBuffer()), mime: archivo.type ?? "", nombre: archivo.name ?? "" };
}

async function leerJson(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])) {
    throw new ErrorMultimedia(415);
  }
  const cuerpo = await leerCuerpo(req, LIMITE_JSON);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(cuerpo));
  } catch {
    throw new ErrorMultimedia(400);
  }
}

function idempotencia(req: IncomingMessage): string | undefined {
  const valores = req.headersDistinct["idempotency-key"];
  if (valores === undefined) return undefined;
  if (valores.length !== 1) throw new ErrorMultimedia(400);
  return valores[0];
}

/**
 * HTTP de las galerías (ADM01-E): gestión del propietario bajo M02/M03 y entrega de contenido autorizada por el
 * backend (pública si la entidad es pública; si no, solo titular o administrador). Mismas guardas que M02/M03:
 * sesión por cookie, origen exacto en escrituras, sin identidades por cabecera ni parámetros de consulta.
 */
export function crearHttpFotografias(gestion: GestionFotografias, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, ...consulta] = (req.url ?? "").split("?");
    const propietario = GALERIA_PROPIETARIO.exec(ruta);
    const contenido = propietario ? null : CONTENIDO.exec(ruta);
    if (!propietario && !contenido) return false;
    const metodo = req.method ?? "";
    const token = leerToken(req);
    try {
      if (contenido) {
        if (metodo !== "GET") return metodoNoPermitido(res, ["GET"]);
        if (consulta.length) throw new ErrorMultimedia(400);
        const [, establecimientoId, recursoId, fotografiaId, variante] = contenido;
        // La ruta pertenece a este módulo con cualquier variante; solo existen principal y miniatura.
        if (variante !== "principal" && variante !== "miniatura") throw new ErrorMultimedia(404);
        const ref = referencia(establecimientoId, recursoId);
        const etiqueta = req.headers["if-none-match"];
        const r = await gestion.contenido(token, ref, fotografiaId, variante as VarianteFotografia, etiqueta);
        res.setHeader("ETag", r.etiqueta);
        res.setHeader("Cache-Control", "private, no-cache");
        res.setHeader("Vary", "Cookie");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        if (r.noModificado) {
          res.statusCode = 304;
          res.end();
          return true;
        }
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/webp");
        res.setHeader("Content-Length", String(r.datos!.length));
        res.setHeader("Content-Disposition", "inline");
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        res.end(r.datos);
        return true;
      }

      const [, establecimientoId, recursoId, fotografiaId, reemplazo] = propietario!;
      const ref = referencia(establecimientoId, recursoId);
      const permitidos = fotografiaId === undefined ? ["GET", "POST", "PATCH"] : reemplazo ? ["POST"] : ["DELETE"];
      if (!permitidos.includes(metodo)) return metodoNoPermitido(res, permitidos);
      if (consulta.length) throw new ErrorMultimedia(400);
      if ([...cabecerasIdentidad, "x-cliente-id", "x-permisos"].some(h => h in req.headersDistinct)) throw new ErrorMultimedia(400);
      if (metodo !== "GET" && req.headers.origin !== origen) throw new ErrorMultimedia(403);

      if (metodo === "GET") {
        if (req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0) {
          throw new ErrorMultimedia(400);
        }
        responder(res, 200, gestion.galeria(token, ref));
      } else if (metodo === "PATCH") {
        responder(res, 200, gestion.organizar(token, ref, await leerJson(req)));
      } else if (metodo === "DELETE") {
        if (req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0) {
          throw new ErrorMultimedia(400);
        }
        responder(res, 200, gestion.eliminar(token, ref, fotografiaId!));
      } else {
        const clave = idempotencia(req);
        gestion.prevalidarCarga(token, ref);
        const archivo = await leerArchivo(req);
        const r = reemplazo
          ? await gestion.reemplazar(token, ref, fotografiaId!, archivo, clave)
          : await gestion.cargar(token, ref, archivo, clave);
        if (r.estado === 201) {
          res.setHeader("Location", r.fotografia.urls.principal);
        } else {
          res.setHeader("Idempotent-Replay", "true");
        }
        responder(res, r.estado, { fotografia: r.fotografia });
      }
    } catch (error) {
      const e = error instanceof ErrorMultimedia ? error : new ErrorMultimedia(503);
      if (e.estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
      if (e.codigo === "procesamiento_saturado") res.setHeader("Retry-After", "5");
      const cuerpo = (e.codigo && ERRORES_MULTIMEDIA[e.codigo]) || ERRORES_MULTIMEDIA[e.estado] || ERRORES_MULTIMEDIA[503];
      if (!res.headersSent) responder(res, e.estado, { ...cuerpo, ...e.extra });
    } finally {
      req.resume();
    }
    return true;
  };
}

function referencia(establecimientoId: string, recursoId: string | undefined): ReferenciaGaleria {
  return recursoId === undefined
    ? { entidad: "establecimiento", establecimientoId }
    : { entidad: "recurso", establecimientoId, recursoId };
}

function metodoNoPermitido(res: ServerResponse, permitidos: readonly string[]): true {
  res.setHeader("Allow", permitidos.join(", "));
  responder(res, 405, ERRORES_MULTIMEDIA[405]);
  return true;
}
