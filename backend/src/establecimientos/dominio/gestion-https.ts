import type { CategoriaEstablecimiento, UbicacionPublicaDto } from "./establecimiento.js";

export const ESTADOS_PUBLICACION = ["borrador", "publicado", "retirado"] as const;
export type EstadoPublicacion = (typeof ESTADOS_PUBLICACION)[number];
export interface ContactoWhatsApp {
  numero: string;
  autorizarPublicacion: boolean;
}
export type SemanaAtencion = readonly Readonly<{
  diaSemana: number;
  intervalos: readonly Readonly<{ horaApertura: string; horaCierre: string; diaSiguiente: boolean }>[];
}>[];

export type Lugar = UbicacionPublicaDto & { ubicacionConfirmada: boolean };
export type SolicitudCorreccion = Readonly<{
  solicitudId: string;
  ubicacion: Lugar;
  motivo: string;
  estado: "pendiente" | "aprobada" | "rechazada" | "invalidada";
  motivoDecision?: string;
}>;

export type CorreccionInterna = SolicitudCorreccion & {
  solicitante: string;
  revisor: string | null;
  versionDecision: number | null;
};

export interface FichaPropia {
  /** Controles presentes en el detalle del perfil v11, no en las listas históricas. */
  versionEdicion?: number;
  ubicacionConfirmada?: boolean;
  correccionUbicacion?: SolicitudCorreccion | null;
  atencionInformativa?: SemanaAtencion | null;
  establecimientoId: string;
  nombrePublico: string;
  categoria: CategoriaEstablecimiento;
  descripcionPublica?: string;
  ubicacion: UbicacionPublicaDto;
  estadoPublicacion: EstadoPublicacion;
  contactoWhatsApp?: ContactoWhatsApp;
}
export type FichaRevision = Omit<FichaPropia, "contactoWhatsApp" | "atencionInformativa"> & { titularidadAcreditada: boolean };
export const LIMITE_CUERPO_M02 = 64 * 1024;
