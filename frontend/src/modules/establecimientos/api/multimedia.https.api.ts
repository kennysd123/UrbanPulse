import { ApiError, callRaw } from "../../../shared/api/httpClient";
import {
  MultimediaHttpError,
  type M02Fotografia,
  type M02Galeria,
  type M02OrganizarGaleriaInput,
  type M02ReferenciaGaleria,
  type M02ResultadoCargaFotografia,
} from "../types/multimedia.https";

declare const __URBANPULSE_PUBLIC_BUILD__: boolean | undefined;

const TIMEOUT_JSON_MS = 15_000;
const TIMEOUT_UPLOAD_MS = 45_000;

function resolveApiBase(): string {
  if (typeof __URBANPULSE_PUBLIC_BUILD__ !== "undefined" && __URBANPULSE_PUBLIC_BUILD__) {
    return "/api";
  }
  const envBase = import.meta.env.VITE_API_BASE_URL;
  return (envBase || "/api").replace(/\/+$/, "");
}

function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const parsed = Number.parseInt(header.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseErrorPayload(rawText: string): { code?: string; mensaje?: string; maximo?: number } {
  if (!rawText) return {};
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const obj = parsed as Record<string, unknown>;
    return {
      code: typeof obj.error === "string" ? obj.error : undefined,
      mensaje: typeof obj.mensaje === "string" ? obj.mensaje : undefined,
      maximo: typeof obj.maximo === "number" && Number.isFinite(obj.maximo) ? obj.maximo : undefined,
    };
  } catch {
    return {};
  }
}

export function buildOwnerGalleryPath(ref: M02ReferenciaGaleria): string {
  const est = encodeURIComponent(ref.establecimientoId);
  if (ref.entidad === "recurso") {
    return `/v1/propietario/establecimientos/${est}/recursos/${encodeURIComponent(ref.recursoId)}/fotografias`;
  }
  return `/v1/propietario/establecimientos/${est}/fotografias`;
}

async function callMultimediaJson<T>(
  path: string,
  expectedStatus: number | number[],
  init: RequestInit,
): Promise<T> {
  const response = await callRaw(path, {
    ...init,
    credentials: "include",
    redirect: "error",
  });
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  const text = await response.text();
  if (!allowed.includes(response.status)) {
    const { code, mensaje, maximo } = parseErrorPayload(text);
    throw new MultimediaHttpError(
      response.status,
      code,
      mensaje,
      parseRetryAfter(response.headers.get("retry-after")),
      maximo,
    );
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/** GET G/fotografias (sin cuerpo ni query string) */
export function getOwnerGalleryHttps(
  ref: M02ReferenciaGaleria,
  signal?: AbortSignal,
): Promise<M02Galeria> {
  return callMultimediaJson<M02Galeria>(buildOwnerGalleryPath(ref), 200, {
    method: "GET",
    signal: withTimeout(signal, TIMEOUT_JSON_MS),
  });
}

/** PATCH G/fotografias JSON `{ orden?, portadaId? }` */
export function organizeOwnerGalleryHttps(
  ref: M02ReferenciaGaleria,
  input: M02OrganizarGaleriaInput,
  signal?: AbortSignal,
): Promise<M02Galeria> {
  const body: M02OrganizarGaleriaInput = {};
  if (input.orden !== undefined) body.orden = input.orden;
  if (input.portadaId !== undefined) body.portadaId = input.portadaId;
  return callMultimediaJson<M02Galeria>(buildOwnerGalleryPath(ref), 200, {
    method: "PATCH",
    signal: withTimeout(signal, TIMEOUT_JSON_MS),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
}

/** DELETE G/fotografias/{fotografiaId} (sin cuerpo) */
export function deleteOwnerPhotoHttps(
  ref: M02ReferenciaGaleria,
  fotografiaId: string,
  signal?: AbortSignal,
): Promise<M02Galeria> {
  const path = `${buildOwnerGalleryPath(ref)}/${encodeURIComponent(fotografiaId)}`;
  return callMultimediaJson<M02Galeria>(path, 200, {
    method: "DELETE",
    signal: withTimeout(signal, TIMEOUT_JSON_MS),
  });
}

export interface UploadPhotoOptions {
  idempotencyKey: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

async function sendMultipartWithProgress(
  path: string,
  file: File,
  options: UploadPhotoOptions,
): Promise<M02ResultadoCargaFotografia> {
  const formData = new FormData();
  // Contrato estricto del backend: multipart/form-data con una única parte llamada `archivo`.
  formData.append("archivo", file, file.name);

  if (typeof XMLHttpRequest !== "undefined") {
    return new Promise<M02ResultadoCargaFotografia>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${resolveApiBase()}${path}`, true);
      xhr.withCredentials = true;
      xhr.timeout = TIMEOUT_UPLOAD_MS;
      xhr.setRequestHeader("Idempotency-Key", options.idempotencyKey);

      const onAbort = () => {
        xhr.abort();
      };
      if (options.signal) {
        if (options.signal.aborted) {
          reject(new DOMException("Carga cancelada.", "AbortError"));
          return;
        }
        options.signal.addEventListener("abort", onAbort, { once: true });
      }

      const cleanup = () => {
        if (options.signal) {
          options.signal.removeEventListener("abort", onAbort);
        }
      };

      xhr.upload.onprogress = (event) => {
        if (!options.onProgress || !event.lengthComputable || event.total <= 0) return;
        const pct = Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100)));
        options.onProgress(pct);
      };

      xhr.onload = () => {
        cleanup();
        const status = xhr.status;
        const text = xhr.responseText ?? "";
        if (status === 200 || status === 201) {
          try {
            const parsed = JSON.parse(text) as { fotografia: M02Fotografia };
            options.onProgress?.(100);
            resolve({
              status,
              idempotentReplay: xhr.getResponseHeader("Idempotent-Replay") === "true" || status === 200,
              fotografia: parsed.fotografia,
            });
          } catch {
            reject(new MultimediaHttpError(503, "carga_no_confirmada"));
          }
          return;
        }
        const { code, mensaje, maximo } = parseErrorPayload(text);
        reject(
          new MultimediaHttpError(
            status || 503,
            code,
            mensaje,
            parseRetryAfter(xhr.getResponseHeader("Retry-After")),
            maximo,
          ),
        );
      };

      xhr.onerror = () => {
        cleanup();
        reject(new TypeError("Fallo de red durante la transferencia de la fotografía."));
      };

      xhr.ontimeout = () => {
        cleanup();
        reject(new DOMException("La carga tardó demasiado tiempo.", "TimeoutError"));
      };

      xhr.onabort = () => {
        cleanup();
        reject(new DOMException("Carga cancelada.", "AbortError"));
      };

      xhr.send(formData);
    });
  }

  // Entorno Node (pruebas SSR y dobles fetch)
  options.onProgress?.(0);
  const response = await callRaw(path, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(options.signal, TIMEOUT_UPLOAD_MS),
    headers: {
      "Idempotency-Key": options.idempotencyKey,
    },
    body: formData,
  });
  const text = await response.text();
  if (response.status !== 200 && response.status !== 201) {
    const { code, mensaje, maximo } = parseErrorPayload(text);
    throw new MultimediaHttpError(
      response.status,
      code,
      mensaje,
      parseRetryAfter(response.headers.get("retry-after")),
      maximo,
    );
  }
  const parsed = JSON.parse(text) as { fotografia: M02Fotografia };
  options.onProgress?.(100);
  return {
    status: response.status as 200 | 201,
    idempotentReplay: response.headers.get("idempotent-replay") === "true" || response.status === 200,
    fotografia: parsed.fotografia,
  };
}

/** POST G/fotografias (multipart `archivo` + `Idempotency-Key`) */
export function uploadOwnerPhotoHttps(
  ref: M02ReferenciaGaleria,
  file: File,
  options: UploadPhotoOptions,
): Promise<M02ResultadoCargaFotografia> {
  return sendMultipartWithProgress(buildOwnerGalleryPath(ref), file, options);
}

/** POST G/fotografias/{fotografiaId}/reemplazo (multipart `archivo` + `Idempotency-Key`) */
export function replaceOwnerPhotoHttps(
  ref: M02ReferenciaGaleria,
  fotografiaId: string,
  file: File,
  options: UploadPhotoOptions,
): Promise<M02ResultadoCargaFotografia> {
  const path = `${buildOwnerGalleryPath(ref)}/${encodeURIComponent(fotografiaId)}/reemplazo`;
  return sendMultipartWithProgress(path, file, options);
}

export interface MultimediaErrorClassification {
  message: string;
  retryable: boolean;
  stopQueue: boolean;
  reloadGallery: boolean;
  confirmViaReload: boolean;
  readOnlyRetired: boolean;
  requiresRelogin: boolean;
  maximo?: number;
  retryAfterSeconds?: number;
}

/**
 * Clasifica errores HTTP y de red de galerías en mensajes naturales en español,
 * sin exponer nombres de proveedor, buckets, claves, hashes ni códigos internos.
 */
export function classifyMultimediaError(err: unknown): MultimediaErrorClassification {
  if (err instanceof ApiError) {
    const code = err.code;
    const maximo = err instanceof MultimediaHttpError ? err.maximo : undefined;

    if (err.status === 401) {
      return {
        message: "Tu sesión expiró. Inicia sesión nuevamente para continuar.",
        retryable: false,
        stopQueue: true,
        reloadGallery: false,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: true,
      };
    }

    if (err.status === 403) {
      return {
        message: "No cuentas con autorización para modificar las fotografías de este registro.",
        retryable: false,
        stopQueue: true,
        reloadGallery: false,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
      };
    }

    if (err.status === 404) {
      return {
        message: "El registro o la fotografía solicitada ya no está disponible.",
        retryable: false,
        stopQueue: false,
        reloadGallery: true,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
      };
    }

    if (err.status === 413 || code === "archivo_demasiado_grande") {
      return {
        message: "La fotografía supera el tamaño máximo permitido de 5 MB.",
        retryable: false,
        stopQueue: false,
        reloadGallery: false,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
      };
    }

    if (err.status === 415 || code === "formato_no_admitido" || code === "formato_no_coincide") {
      return {
        message:
          code === "formato_no_coincide"
            ? "El contenido de la imagen no coincide con su extensión. Usa una foto JPG, PNG o WebP válida."
            : "Solo se admiten fotografías en formato JPG, PNG o WebP.",
        retryable: false,
        stopQueue: false,
        reloadGallery: false,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
      };
    }

    if (err.status === 422) {
      const msg422: Record<string, string> = {
        imagen_corrupta: "No se pudo leer la fotografía: el archivo parece estar dañado o incompleto.",
        imagen_animada: "No se admiten imágenes animadas; selecciona una fotografía fija.",
        dimensiones_excesivas: "La fotografía supera las dimensiones máximas admitidas.",
        dimensiones_insuficientes: "La fotografía es demasiado pequeña (mínimo 32 píxeles por lado).",
        archivo_vacio: "El archivo seleccionado está vacío.",
      };
      return {
        message: (code && msg422[code]) ?? "La fotografía no cumple las dimensiones o características requeridas.",
        retryable: false,
        stopQueue: false,
        reloadGallery: false,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
      };
    }

    if (err.status === 409) {
      if (code === "cupo_fotografias_agotado") {
        const cupoTxt = maximo ? ` el máximo de ${maximo} fotografías` : " el número máximo de fotografías";
        return {
          message: `Se alcanzó${cupoTxt} en esta galería. Se detuvieron las cargas restantes.`,
          retryable: false,
          stopQueue: true,
          reloadGallery: true,
          confirmViaReload: false,
          readOnlyRetired: false,
          requiresRelogin: false,
          maximo,
        };
      }
      if (code === "establecimiento_retirado") {
        return {
          message: "El establecimiento está retirado y su galería solo admite consulta.",
          retryable: false,
          stopQueue: true,
          reloadGallery: true,
          confirmViaReload: false,
          readOnlyRetired: true,
          requiresRelogin: false,
        };
      }
      if (code === "galeria_cambiada" || code === "fotografia_no_disponible") {
        return {
          message:
            code === "galeria_cambiada"
              ? "La galería cambió mientras la organizabas. Actualizamos las fotografías para que intentes nuevamente."
              : "La fotografía ya no está disponible. Actualizamos la galería.",
          retryable: false,
          stopQueue: false,
          reloadGallery: true,
          confirmViaReload: false,
          readOnlyRetired: false,
          requiresRelogin: false,
        };
      }
      if (code === "carga_en_proceso" || code === "clave_idempotencia_reutilizada") {
        return {
          message:
            code === "carga_en_proceso"
              ? "Esta fotografía todavía se está procesando. Actualizamos la galería."
              : "Esta carga ya fue registrada previamente. Actualizamos la galería para evitar duplicados.",
          retryable: false,
          stopQueue: false,
          reloadGallery: true,
          confirmViaReload: false,
          readOnlyRetired: false,
          requiresRelogin: false,
        };
      }
      return {
        message: "La galería cambió recientemente. Actualizamos su estado.",
        retryable: false,
        stopQueue: false,
        reloadGallery: true,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
      };
    }

    if (err.status === 503 || err.status === 502 || err.status === 504) {
      if (code === "carga_no_confirmada") {
        return {
          message:
            "No pudimos confirmar si la fotografía terminó de guardarse. Revisamos la galería; si no aparece, puedes reintentar de forma segura.",
          retryable: true,
          stopQueue: false,
          reloadGallery: true,
          confirmViaReload: true,
          readOnlyRetired: false,
          requiresRelogin: false,
          retryAfterSeconds: err.retryAfterSeconds,
        };
      }
      if (code === "procesamiento_saturado") {
        const espera = err.retryAfterSeconds ? ` Espera unos ${err.retryAfterSeconds} segundos y pulsa «Reintentar».` : " Pulsa «Reintentar» en unos segundos.";
        return {
          message: `Hay varias fotografías procesándose en este momento.${espera}`,
          retryable: true,
          stopQueue: false,
          reloadGallery: false,
          confirmViaReload: false,
          readOnlyRetired: false,
          requiresRelogin: false,
          retryAfterSeconds: err.retryAfterSeconds,
        };
      }
      return {
        message: "El servicio de fotografías no está disponible temporalmente. Puedes pulsar «Reintentar».",
        retryable: true,
        stopQueue: false,
        reloadGallery: false,
        confirmViaReload: false,
        readOnlyRetired: false,
        requiresRelogin: false,
        retryAfterSeconds: err.retryAfterSeconds,
      };
    }

    return {
      message: "No se pudo completar la operación con la fotografía.",
      retryable: false,
      stopQueue: false,
      reloadGallery: false,
      confirmViaReload: false,
      readOnlyRetired: false,
      requiresRelogin: false,
    };
  }

  if (err instanceof DOMException && err.name === "AbortError") {
    return {
      message: "La carga fue cancelada.",
      retryable: true,
      stopQueue: false,
      reloadGallery: false,
      confirmViaReload: false,
      readOnlyRetired: false,
      requiresRelogin: false,
    };
  }

  // Timeout o error de red: tratar igual que resultado no confirmado (recargar galería antes de ofrecer reintento)
  return {
    message:
      "Se interrumpió la conexión al subir la fotografía. Revisamos la galería; si aún no aparece, puedes reintentar sin duplicarla.",
    retryable: true,
    stopQueue: false,
    reloadGallery: true,
    confirmViaReload: true,
    readOnlyRetired: false,
    requiresRelogin: false,
  };
}
