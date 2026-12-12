import { createIdempotencyKey } from "../../../shared/api/idempotency";
import {
  classifyMultimediaError,
  getOwnerGalleryHttps,
  organizeOwnerGalleryHttps,
  uploadOwnerPhotoHttps,
  type UploadPhotoOptions,
} from "../api/multimedia.https.api";
import type {
  DraftPhotoItem,
  M02Galeria,
  M02LimitesGaleria,
  M02OrganizarGaleriaInput,
  M02ReferenciaGaleria,
  M02ResultadoCargaFotografia,
} from "../types/multimedia.https";

let nextLocalPhotoSeq = 1;

const EXTRA_ACCEPTED_MIME = new Set(["image/jpg", "image/pjpeg"]);
const EXTRA_ACCEPTED_EXT = new Set(["jfif"]);

function defaultCreateObjectUrl(blob: Blob): string {
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    return URL.createObjectURL(blob);
  }
  return `blob:memoria-${nextLocalPhotoSeq}`;
}

function defaultRevokeObjectUrl(url: string): void {
  if (url.startsWith("blob:") && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // noop
    }
  }
}

export function formatBytesNatural(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Validación previa en cliente (tipo, extensión y tamaño) usando `limites` de la galería.
 * Sirve como ayuda inmediata; el backend mantiene la autoridad final.
 */
export function validarArchivoFotografiaCliente(
  file: Pick<File, "name" | "size" | "type">,
  limites: Pick<M02LimitesGaleria, "bytesMaximos" | "tiposAdmitidos" | "extensionesAdmitidas">,
): string | undefined {
  if (file.size <= 0) {
    return "El archivo seleccionado está vacío.";
  }
  if (file.size > limites.bytesMaximos) {
    const mbMax = Math.round((limites.bytesMaximos / (1024 * 1024)) * 10) / 10;
    return `La fotografía supera el tamaño máximo permitido de ${mbMax} MB.`;
  }

  const allowedExt = new Set([
    ...limites.extensionesAdmitidas.map((e) => e.toLowerCase()),
    ...EXTRA_ACCEPTED_EXT,
  ]);
  const dotIdx = file.name.lastIndexOf(".");
  if (dotIdx >= 0) {
    const ext = file.name.slice(dotIdx + 1).trim().toLowerCase();
    if (ext && !allowedExt.has(ext)) {
      return `Formato no admitido (.${ext}). Usa imágenes JPG, PNG o WebP.`;
    }
  }

  const cleanMime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (cleanMime && cleanMime !== "application/octet-stream") {
    const allowedMime = new Set([
      ...limites.tiposAdmitidos.map((m) => m.toLowerCase()),
      ...EXTRA_ACCEPTED_MIME,
    ]);
    if (!allowedMime.has(cleanMime)) {
      return "Solo se admiten fotografías en formato JPG, PNG o WebP.";
    }
  }

  return undefined;
}

function asegurarPortadaBorrador(items: DraftPhotoItem[]): DraftPhotoItem[] {
  const validItems = items.filter((item) => !item.clientError);
  if (validItems.length === 0) {
    return items.map((item) => (item.portada ? { ...item, portada: false } : item));
  }
  const currentCover = validItems.find((item) => item.portada);
  const targetId = currentCover ? currentCover.localId : validItems[0].localId;
  return items.map((item) => ({
    ...item,
    portada: !item.clientError && item.localId === targetId,
  }));
}

export function prepararArchivosBorrador(params: {
  existentes: DraftPhotoItem[];
  nuevos: File[];
  limites: M02LimitesGaleria;
  createObjectUrl?: (file: Blob) => string;
}): {
  items: DraftPhotoItem[];
  descartadosPorCupo: number;
} {
  const makeUrl = params.createObjectUrl ?? defaultCreateObjectUrl;
  const resultado = [...params.existentes];
  let validosActuales = resultado.filter((i) => !i.clientError).length;
  let descartadosPorCupo = 0;

  for (const file of params.nuevos) {
    const clientError = validarArchivoFotografiaCliente(file, params.limites);
    if (!clientError && validosActuales >= params.limites.maximoFotografias) {
      descartadosPorCupo += 1;
      continue;
    }
    if (!clientError) {
      validosActuales += 1;
    }
    const localId = `draft_foto_${nextLocalPhotoSeq++}`;
    resultado.push({
      localId,
      file,
      previewUrl: clientError ? "" : makeUrl(file),
      portada: false,
      idempotencyKey: createIdempotencyKey(),
      status: clientError ? "error" : "lista",
      progress: 0,
      ...(clientError ? { clientError, retryable: false } : {}),
    });
  }

  return {
    items: asegurarPortadaBorrador(resultado),
    descartadosPorCupo,
  };
}

export function eliminarArchivoBorrador(
  items: DraftPhotoItem[],
  localId: string,
  revokeObjectUrl: (url: string) => void = defaultRevokeObjectUrl,
): DraftPhotoItem[] {
  const target = items.find((i) => i.localId === localId);
  if (target?.previewUrl) {
    revokeObjectUrl(target.previewUrl);
  }
  return asegurarPortadaBorrador(items.filter((i) => i.localId !== localId));
}

export function revocarUrlsBorrador(
  items: readonly DraftPhotoItem[],
  revokeObjectUrl: (url: string) => void = defaultRevokeObjectUrl,
): void {
  for (const item of items) {
    if (item.previewUrl) {
      revokeObjectUrl(item.previewUrl);
    }
  }
}

export function marcarPortadaBorrador(items: DraftPhotoItem[], localId: string): DraftPhotoItem[] {
  const candidate = items.find((i) => i.localId === localId && !i.clientError);
  if (!candidate) return items;
  return items.map((item) => ({
    ...item,
    portada: item.localId === localId,
  }));
}

export function reordenarArchivosBorrador(
  items: DraftPhotoItem[],
  fromIndex: number,
  toIndex: number,
): DraftPhotoItem[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export interface MultimediaQueuePorts {
  uploadPhoto?: (
    ref: M02ReferenciaGaleria,
    file: File,
    options: UploadPhotoOptions,
  ) => Promise<M02ResultadoCargaFotografia>;
  getGallery?: (ref: M02ReferenciaGaleria, signal?: AbortSignal) => Promise<M02Galeria>;
  organizeGallery?: (
    ref: M02ReferenciaGaleria,
    input: M02OrganizarGaleriaInput,
    signal?: AbortSignal,
  ) => Promise<M02Galeria>;
}

export interface BatchDraftUploadResult {
  items: DraftPhotoItem[];
  cargadas: number;
  totalValidas: number;
  pendientesORechazadas: number;
  avisoGeneral?: string;
  galeriaFinal?: M02Galeria;
}

/**
 * Ejecuta la cola secuencial de fotografías seleccionadas para una entidad recién creada
 * (o reintenta fallidas individuales sobre la misma entidad ya existente), conservando
 * la misma `Idempotency-Key` en memoria y sin recrear nunca la entidad padre.
 */
export async function ejecutarColaFotografiasBorrador(params: {
  ref: M02ReferenciaGaleria;
  items: DraftPhotoItem[];
  targetLocalId?: string;
  onUpdateItems?: (next: DraftPhotoItem[]) => void;
  signal?: AbortSignal;
  ports?: MultimediaQueuePorts;
}): Promise<BatchDraftUploadResult> {
  const uploadFn = params.ports?.uploadPhoto ?? uploadOwnerPhotoHttps;
  const getGalleryFn = params.ports?.getGallery ?? getOwnerGalleryHttps;
  const organizeFn = params.ports?.organizeGallery ?? organizeOwnerGalleryHttps;

  let current = [...params.items];
  const emit = (next: DraftPhotoItem[]) => {
    current = next;
    params.onUpdateItems?.(next);
  };

  let avisoGeneral: string | undefined;
  let galeriaObservada: M02Galeria | undefined;

  // Conjunto de fotografías ya conocidas antes de iniciar esta pasada
  const knownPhotoIds = new Set<string>(
    current.map((i) => i.fotografia?.fotografiaId).filter((id): id is string => Boolean(id)),
  );

  for (let idx = 0; idx < current.length; idx++) {
    const item = current[idx];
    if (item.clientError || item.status === "cargada") continue;
    if (params.targetLocalId && item.localId !== params.targetLocalId) continue;
    if (!params.targetLocalId && item.status !== "lista" && !item.retryable) continue;

    emit(
      current.map((it, i) =>
        i === idx ? { ...it, status: "cargando", progress: 0, serverError: undefined } : it,
      ),
    );

    try {
      const res = await uploadFn(params.ref, item.file, {
        idempotencyKey: item.idempotencyKey,
        signal: params.signal,
        onProgress: (pct) => {
          emit(current.map((it, i) => (i === idx ? { ...it, progress: pct } : it)));
        },
      });
      knownPhotoIds.add(res.fotografia.fotografiaId);
      emit(
        current.map((it, i) =>
          i === idx
            ? {
                ...it,
                status: "cargada",
                progress: 100,
                fotografia: res.fotografia,
                serverError: undefined,
                retryable: false,
              }
            : it,
        ),
      );
    } catch (err) {
      const info = classifyMultimediaError(err);

      if (info.confirmViaReload) {
        // Regla obligatoria 503 `carga_no_confirmada`: NO reenviar a ciegas; recargar la galería primero.
        try {
          const galeria = await getGalleryFn(params.ref, params.signal);
          galeriaObservada = galeria;
          const nuevaConfirmada = galeria.fotografias.find((f) => !knownPhotoIds.has(f.fotografiaId));
          if (nuevaConfirmada) {
            knownPhotoIds.add(nuevaConfirmada.fotografiaId);
            emit(
              current.map((it, i) =>
                i === idx
                  ? {
                      ...it,
                      status: "cargada",
                      progress: 100,
                      fotografia: nuevaConfirmada,
                      serverError: undefined,
                      retryable: false,
                    }
                  : it,
              ),
            );
            continue;
          }
        } catch {
          // Si la recarga también falla, se conserva como incierta con opción de reintento manual con la misma clave.
        }

        emit(
          current.map((it, i) =>
            i === idx
              ? {
                  ...it,
                  status: "incierta",
                  progress: 0,
                  serverError: info.message,
                  retryable: true,
                }
              : it,
          ),
        );
        continue;
      }

      emit(
        current.map((it, i) =>
          i === idx
            ? {
                ...it,
                status: "error",
                progress: 0,
                serverError: info.message,
                retryable: info.retryable,
              }
            : it,
        ),
      );

      if (info.stopQueue) {
        avisoGeneral = info.message;
        // Detener el resto de la cola pendiente sin borrar su selección
        emit(
          current.map((it, i) =>
            i > idx && it.status === "lista"
              ? {
                  ...it,
                  status: "error",
                  serverError: info.message,
                  retryable: false,
                }
              : it,
          ),
        );
        break;
      }
    }
  }

  // Alinear orden y portada elegidos si hay fotografías cargadas
  const cargadasEnOrden = current.filter((i) => i.status === "cargada" && i.fotografia);
  if (cargadasEnOrden.length > 0) {
    try {
      const galeriaActual = galeriaObservada ?? (await getGalleryFn(params.ref, params.signal));
      galeriaObservada = galeriaActual;
      const actualesIds = galeriaActual.fotografias.map((f) => f.fotografiaId);
      const deseadosIds = cargadasEnOrden
        .map((i) => i.fotografia!.fotografiaId)
        .filter((id) => actualesIds.includes(id));
      const restantesServidor = actualesIds.filter((id) => !deseadosIds.includes(id));
      const ordenCompleto = [...deseadosIds, ...restantesServidor];

      const portadaElegida = cargadasEnOrden.find((i) => i.portada)?.fotografia?.fotografiaId;
      const portadaServidor = galeriaActual.fotografias.find((f) => f.portada)?.fotografiaId;

      const cambiaOrden =
        ordenCompleto.length === actualesIds.length &&
        ordenCompleto.some((id, idx) => id !== actualesIds[idx]);
      const cambiaPortada = Boolean(portadaElegida && portadaElegida !== portadaServidor);

      if (cambiaOrden || cambiaPortada) {
        galeriaObservada = await organizeFn(
          params.ref,
          {
            ...(cambiaOrden ? { orden: ordenCompleto } : {}),
            ...(cambiaPortada && portadaElegida ? { portadaId: portadaElegida } : {}),
          },
          params.signal,
        );
      }
    } catch {
      // La organización posterior es de mejor esfuerzo; las fotografías ya están guardadas en la galería.
    }
  }

  const validItems = current.filter((i) => !i.clientError);
  const cargadas = validItems.filter((i) => i.status === "cargada").length;
  return {
    items: current,
    cargadas,
    totalValidas: validItems.length,
    pendientesORechazadas: validItems.length - cargadas,
    avisoGeneral,
    galeriaFinal: galeriaObservada,
  };
}

/**
 * Mapea los grupos de fotografías seleccionados por referencia planificada (`ref`)
 * hacia los `recursoId` efectivamente creados por la operación compuesta de canchas.
 */
export function mapearFotosPorRecursosCreados(
  recursosCreados: ReadonlyArray<{ ref: string; recursoId: string; nombre: string }>,
  fotosPorRef: Readonly<Record<string, DraftPhotoItem[]>>,
): Array<{ ref: string; recursoId: string; nombre: string; items: DraftPhotoItem[] }> {
  const grupos: Array<{ ref: string; recursoId: string; nombre: string; items: DraftPhotoItem[] }> = [];
  for (const creado of recursosCreados) {
    const seleccionadas = (fotosPorRef[creado.ref] ?? []).filter((item) => !item.clientError);
    if (seleccionadas.length > 0) {
      grupos.push({
        ref: creado.ref,
        recursoId: creado.recursoId,
        nombre: creado.nombre,
        items: seleccionadas,
      });
    }
  }
  return grupos;
}
