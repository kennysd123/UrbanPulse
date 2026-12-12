import { ApiError } from "../../../shared/api/httpClient";

export type M02EntidadGaleria = "establecimiento" | "recurso";

export type M02ReferenciaGaleria =
  | { entidad: "establecimiento"; establecimientoId: string }
  | { entidad: "recurso"; establecimientoId: string; recursoId: string };

export interface M02Fotografia {
  fotografiaId: string;
  orden: number;
  portada: boolean;
  ancho: number;
  alto: number;
  bytes: number;
  miniatura: {
    ancho: number;
    alto: number;
    bytes: number;
  };
  creadaEn: string;
  urls: {
    principal: string;
    miniatura: string;
  };
}

export interface M02FotografiaGaleria extends M02Fotografia {
  contenidoDisponible: boolean;
}

export interface M02LimitesGaleria {
  maximoFotografias: number;
  bytesMaximos: number;
  tiposAdmitidos: string[];
  extensionesAdmitidas: string[];
  pixelesMaximos: number;
  ladoMaximo: number;
  ladoMinimo: number;
}

export interface M02Galeria {
  entidad: M02EntidadGaleria;
  establecimientoId: string;
  recursoId?: string;
  habilitada: boolean;
  limites: M02LimitesGaleria;
  cargasEnCurso: number;
  fotografias: M02FotografiaGaleria[];
}

export interface M02OrganizarGaleriaInput {
  orden?: string[];
  portadaId?: string;
}

export interface M02ResultadoCargaFotografia {
  status: 200 | 201;
  idempotentReplay: boolean;
  fotografia: M02Fotografia;
}

export type DraftPhotoStatus = "lista" | "cargando" | "cargada" | "error" | "incierta";

export interface DraftPhotoItem {
  localId: string;
  file: File;
  previewUrl: string;
  portada: boolean;
  idempotencyKey: string;
  status: DraftPhotoStatus;
  progress: number;
  clientError?: string;
  serverError?: string;
  retryable?: boolean;
  fotografia?: M02Fotografia;
}

export class MultimediaHttpError extends ApiError {
  readonly mensaje?: string;
  readonly maximo?: number;

  constructor(
    status: number,
    code?: string,
    mensaje?: string,
    retryAfterSeconds?: number,
    maximo?: number,
  ) {
    super(status, [], code, retryAfterSeconds);
    this.name = "MultimediaHttpError";
    this.mensaje = mensaje;
    this.maximo = maximo;
  }
}

export function limitesGaleriaPorDefecto(entidad: M02EntidadGaleria): M02LimitesGaleria {
  return {
    maximoFotografias: entidad === "establecimiento" ? 10 : 5,
    bytesMaximos: 5 * 1024 * 1024,
    tiposAdmitidos: ["image/jpeg", "image/png", "image/webp"],
    extensionesAdmitidas: ["jpg", "jpeg", "png", "webp"],
    pixelesMaximos: 40_000_000,
    ladoMaximo: 10_000,
    ladoMinimo: 32,
  };
}
