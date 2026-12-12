// Fragmento OpenAPI ADM01-E (HU17/RF23): galerías de fotografías de establecimientos (M02) y recursos (M03) y entrega
// autorizada de su contenido. Componentes con prefijo `ADM01E`. Las operaciones existentes que ADM01-E amplía
// (catálogo, ficha pública y detalle administrativo) conservan su forma histórica y llevan la extensión
// `x-urbanpulse-adm01-e` con el cambio aprobado.

import { LIMITES_MULTIMEDIA } from "../dominio/fotografias.js";
import type { ExtensionOpenApiPiloto } from "../../usuarios/presentacion/swagger-usuarios.js";

/** Rutas nuevas de ADM01-E (prefijo `/api/v1` incluido). */
export const RUTAS_OPENAPI_ADM01_E = Object.freeze([
  "/api/v1/propietario/establecimientos/{establecimientoId}/fotografias",
  "/api/v1/propietario/establecimientos/{establecimientoId}/fotografias/{fotografiaId}",
  "/api/v1/propietario/establecimientos/{establecimientoId}/fotografias/{fotografiaId}/reemplazo",
  "/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias",
  "/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}",
  "/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}/reemplazo",
  "/api/v1/establecimientos/{establecimientoId}/fotografias/{fotografiaId}/{variante}",
  "/api/v1/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}/{variante}",
]);
/** M1..M12: doce operaciones nuevas. */
export const OPERACIONES_OPENAPI_ADM01_E = 12;
export const EXTENSION_ADM01_E = "x-urbanpulse-adm01-e";
/** Operaciones existentes ampliadas por ADM01-E (y la corrección de horarios de la ficha pública). */
export const OPERACIONES_AMPLIADAS_ADM01_E = Object.freeze([
  ["get", "/api/v1/establecimientos"],
  ["get", "/api/v1/establecimientos/{establecimientoId}"],
  ["get", "/api/v1/admin/establecimientos/{establecimientoId}"],
] as const);

const id = { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" };
const ref = (nombre: string) => ({ $ref: "#/components/schemas/ADM01E" + nombre });
const objeto = (properties: Record<string, unknown>, requeridos = Object.keys(properties), cerrado = true) => ({
  type: "object", properties, required: requeridos, ...(cerrado ? { additionalProperties: false } : {}),
});
const parametro = (name: string, ubicacion: string, schema: object, required = false, description?: string) =>
  ({ name, in: ubicacion, required, schema, ...(description ? { description } : {}) });
const ruta = (nombre: string) => parametro(nombre, "path", id, true);
const origen = parametro("Origin", "header", { type: "string", format: "uri" }, true, "Origen HTTPS exacto de la aplicación web.");
const idempotencia = parametro("Idempotency-Key", "header", { type: "string", pattern: "^[A-Za-z0-9_-]{16,64}$" }, false,
  "Clave opcional por archivo seleccionado. Repetir la carga con la misma clave y el mismo archivo devuelve la fotografía ya "
  + "registrada (200, `Idempotent-Replay: true`) sin otra carga; con otro archivo responde 409.");
const json = (description: string, schema: object) => ({
  description, headers: { "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } },
  content: { "application/json": { schema } },
});
const error = (description: string) => json(description, ref("Error"));
const comunes = {
  400: error("Identificador, consulta, cuerpo o encabezado inválido."),
  401: error("Sesión ausente, vencida o revocada."),
  403: error("Rol no autorizado u origen distinto."),
  404: error("Entidad inexistente o ajena (no se revela su existencia)."),
  405: error("Método no admitido."),
  503: error("`multimedia_no_disponible` (almacenamiento sin configurar o sin respuesta) o fallo técnico."),
};
const carga = {
  409: error("`establecimiento_retirado`, `cupo_fotografias_agotado` (con `maximo`), `fotografia_no_disponible`, "
    + "`carga_en_proceso` o `clave_idempotencia_reutilizada`."),
  413: error("`archivo_demasiado_grande`: el archivo supera 5 MB."),
  415: error("`formato_no_admitido` (no es JPG, PNG ni WebP, p. ej. SVG o documentos) o `formato_no_coincide` "
    + "(el contenido no corresponde al MIME o la extensión declarados)."),
  422: error("`imagen_corrupta`, `imagen_animada`, `dimensiones_excesivas` o `dimensiones_insuficientes`."),
  503: error("`multimedia_no_disponible`, `procesamiento_saturado` (con `Retry-After`) o `carga_no_confirmada`: la carga "
    + "no quedó registrada; consultar la galería antes de reintentar. Ninguna fotografía queda visible a medias."),
};
const cuerpoMultipart = {
  required: true,
  description: "Un único campo `archivo` (JPG, JPEG, PNG o WebP, hasta 5 MB). El servidor valida el contenido real, corrige la "
    + "orientación, elimina metadatos (EXIF, GPS) y guarda una imagen principal y una miniatura WebP.",
  content: { "multipart/form-data": {
    schema: objeto({ archivo: { type: "string", format: "binary", contentMediaType: "image/jpeg" } }),
    encoding: { archivo: { contentType: "image/jpeg, image/png, image/webp" } },
    example: { archivo: "(binario de la fotografía, p. ej. cancha-principal.jpg)" },
  } },
};
const propietario = (tag: string) => ({ tags: [tag], security: [{ sesion: [] }], "x-urbanpulse-actor": "propietario titular" });

function operacionesGaleria(entidad: "establecimiento" | "recurso") {
  const tag = entidad === "establecimiento" ? "Fotografías del establecimiento" : "Fotografías del recurso";
  const sufijo = entidad === "establecimiento" ? "Establecimiento" : "Recurso";
  const base = entidad === "establecimiento" ? [ruta("establecimientoId")] : [ruta("establecimientoId"), ruta("recursoId")];
  const conFoto = [...base, ruta("fotografiaId")];
  const maximo = entidad === "establecimiento" ? LIMITES_MULTIMEDIA.maximoEstablecimiento : LIMITES_MULTIMEDIA.maximoRecurso;
  const galeria = {
    get: { ...propietario(tag), operationId: `adm01eGaleria${sufijo}`, summary: `Consultar la galería del ${entidad}`,
      description: `Fotografías disponibles en orden, portada, límites (máximo ${maximo}) y cargas en curso. Admite `
        + "establecimientos retirados (solo consulta).",
      parameters: base, responses: { 200: json("Galería", ref("Galeria")), ...comunes } },
    post: { ...propietario(tag), operationId: `adm01eCargarFotografia${sufijo}`, summary: `Cargar una fotografía del ${entidad}`,
      description: "Una fotografía por petición. Queda disponible solo cuando la imagen principal y la miniatura se guardaron; "
        + "la primera de la galería es la portada. No cambia el estado, la activación ni otros datos del "
        + `${entidad}. Establecimientos en borrador, publicados o suspendidos (sin restaurar su visibilidad).`,
      parameters: [...base, origen, idempotencia], requestBody: cuerpoMultipart,
      responses: {
        201: { ...json("Fotografía registrada", objeto({ fotografia: ref("Fotografia") })),
          headers: { Location: { schema: { type: "string" } }, "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } } },
        200: json("Repetición idempotente: fotografía ya registrada con esa clave", objeto({ fotografia: ref("Fotografia") })),
        ...comunes, ...carga } },
    patch: { ...propietario(tag), operationId: `adm01eOrganizarGaleria${sufijo}`, summary: "Cambiar orden y/o portada",
      description: "`orden` debe listar exactamente las fotografías disponibles; si la galería cambió responde 409 `galeria_cambiada`.",
      parameters: [...base, origen], requestBody: { required: true, content: { "application/json": { schema: ref("Organizacion") } } },
      responses: { 200: json("Galería organizada", ref("Galeria")),
        409: error("`establecimiento_retirado` o `galeria_cambiada`."), 413: error("JSON mayor que 8 KiB."),
        415: error("Se requiere JSON UTF-8."), ...comunes } },
  };
  const fotografia = {
    delete: { ...propietario(tag), operationId: `adm01eEliminarFotografia${sufijo}`, summary: "Eliminar una fotografía",
      description: "Deja de entregarse de inmediato. Si era la portada, pasa a serlo la primera del orden restante. Los archivos "
        + "se eliminan después mediante una obligación de limpieza persistente.",
      parameters: [...conFoto, origen], responses: { 200: json("Galería actualizada", ref("Galeria")),
        409: error("`establecimiento_retirado` o `fotografia_no_disponible`."), ...comunes } },
  };
  const reemplazo = {
    post: { ...propietario(tag), operationId: `adm01eReemplazarFotografia${sufijo}`, summary: "Reemplazar una fotografía",
      description: "La nueva conserva el orden y la portada de la anterior. La anterior solo se retira cuando la nueva está "
        + "guardada y asociada; si la carga falla, la anterior sigue vigente.",
      parameters: [...conFoto, origen, idempotencia], requestBody: cuerpoMultipart,
      responses: { 201: json("Fotografía sustituta", objeto({ fotografia: ref("Fotografia") })),
        200: json("Repetición idempotente", objeto({ fotografia: ref("Fotografia") })), ...comunes, ...carga } },
  };
  return { galeria, fotografia, reemplazo };
}

function contenido(entidad: "establecimiento" | "recurso") {
  const parametros = entidad === "establecimiento"
    ? [ruta("establecimientoId"), ruta("fotografiaId")]
    : [ruta("establecimientoId"), ruta("recursoId"), ruta("fotografiaId")];
  return {
    get: { tags: ["Fotografías: contenido"], operationId: entidad === "establecimiento" ? "adm01eContenidoFotografiaEstablecimiento"
      : "adm01eContenidoFotografiaRecurso", summary: `Obtener una fotografía del ${entidad} (principal o miniatura)`,
      description: "Entrega controlada por el backend; el almacenamiento es privado y no se emiten URL públicas ni firmadas. "
        + "Pública si el establecimiento está publicado y no suspendido"
        + (entidad === "recurso" ? " y el recurso está activo" : "")
        + "; en otro caso solo el titular o un administrador (404 para los demás). `Cache-Control: private, no-cache` con "
        + "`ETag` estable: cada uso revalida la autorización (304 sin volver a transferir).",
      parameters: [...parametros, parametro("variante", "path", { type: "string", enum: ["principal", "miniatura"] }, true),
        parametro("If-None-Match", "header", { type: "string" })],
      responses: {
        200: { description: "Imagen WebP", headers: { ETag: { schema: { type: "string" } },
          "Cache-Control": { schema: { type: "string", enum: ["private, no-cache"] } } },
        content: { "image/webp": { schema: { type: "string", format: "binary" } } } },
        304: { description: "Sin cambios (autorización revalidada)." },
        400: error("Identificador inválido."), 404: error("Inexistente, no disponible o no visible para el solicitante."),
        405: error("Método no admitido."), 503: error("`multimedia_no_disponible`."),
      } },
  };
}

export function openapiMultimedia(): ExtensionOpenApiPiloto {
  const e = operacionesGaleria("establecimiento");
  const r = operacionesGaleria("recurso");
  const paths = {
    "/propietario/establecimientos/{establecimientoId}/fotografias": e.galeria,
    "/propietario/establecimientos/{establecimientoId}/fotografias/{fotografiaId}": e.fotografia,
    "/propietario/establecimientos/{establecimientoId}/fotografias/{fotografiaId}/reemplazo": e.reemplazo,
    "/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias": r.galeria,
    "/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}": r.fotografia,
    "/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}/reemplazo": r.reemplazo,
    "/establecimientos/{establecimientoId}/fotografias/{fotografiaId}/{variante}": contenido("establecimiento"),
    "/establecimientos/{establecimientoId}/recursos/{recursoId}/fotografias/{fotografiaId}/{variante}": contenido("recurso"),
  };
  const dimension = { type: "integer", minimum: 1 };
  const schemas = {
    ADM01EError: objeto({ error: { type: "string" }, mensaje: { type: "string" }, maximo: { type: "integer" } }, ["error"], false),
    ADM01EFotografia: objeto({
      fotografiaId: id, orden: { type: "integer", minimum: 1 }, portada: { type: "boolean" }, ancho: dimension, alto: dimension,
      bytes: dimension, miniatura: objeto({ ancho: dimension, alto: dimension, bytes: dimension }),
      creadaEn: { type: "string", format: "date-time" },
      urls: objeto({ principal: { type: "string", description: "Ruta relativa servida por el backend." }, miniatura: { type: "string" } }),
      contenidoDisponible: { type: "boolean", description: "Solo en la galería del propietario." },
    }, ["fotografiaId", "orden", "portada", "ancho", "alto", "bytes", "miniatura", "creadaEn", "urls"]),
    ADM01ELimites: objeto({ maximoFotografias: { type: "integer" }, bytesMaximos: { type: "integer", example: LIMITES_MULTIMEDIA.bytesMaximos },
      tiposAdmitidos: { type: "array", items: { type: "string" } }, extensionesAdmitidas: { type: "array", items: { type: "string" } },
      pixelesMaximos: { type: "integer" }, ladoMaximo: { type: "integer" }, ladoMinimo: { type: "integer" } }),
    ADM01EGaleria: objeto({ entidad: { type: "string", enum: ["establecimiento", "recurso"] }, establecimientoId: id, recursoId: id,
      habilitada: { type: "boolean", description: "Falso si el almacenamiento de fotografías no está configurado." },
      limites: ref("Limites"), cargasEnCurso: { type: "integer", minimum: 0 },
      fotografias: { type: "array", items: ref("Fotografia") } },
    ["entidad", "establecimientoId", "habilitada", "limites", "cargasEnCurso", "fotografias"]),
    ADM01EOrganizacion: { ...objeto({ orden: { type: "array", maxItems: LIMITES_MULTIMEDIA.maximoEstablecimiento, uniqueItems: true, items: id },
      portadaId: id }, []), minProperties: 1 },
  };
  return { basePath: "/api/v1", paths, schemas };
}

/** Descripción de las ampliaciones sobre operaciones existentes, sin alterar su forma histórica. */
export const AMPLIACIONES_ADM01_E: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, unknown>>>>>> = {
  "/api/v1/establecimientos": { get: {
    cambio: "Cada establecimiento puede incluir `portada` (ADM01EFotografia) con su miniatura; si no tiene fotografías se omite y "
      + "la aplicación muestra una ilustración de su categoría.",
    esquemas: ["#/components/schemas/ADM01EFotografia"] } },
  "/api/v1/establecimientos/{establecimientoId}": { get: {
    cambio: "`establecimiento.fotografias` (orden y portada) y `fotografias` en cada recurso público. `horariosAtencion` proyecta el "
      + "horario semanal vigente (M04) con un elemento por día e intervalo (`dias`, `horaApertura`, `horaCierre` en HH:MM de "
      + "America/Lima; `diaSiguiente` si cierra al día siguiente); vacío si no hay horario vigente.",
    esquemas: ["#/components/schemas/ADM01EFotografia"] } },
  "/api/v1/admin/establecimientos/{establecimientoId}": { get: {
    cambio: "`fotografias` del establecimiento para la revisión administrativa (consulta; el administrador no las modifica).",
    esquemas: ["#/components/schemas/ADM01EFotografia"] } },
};
