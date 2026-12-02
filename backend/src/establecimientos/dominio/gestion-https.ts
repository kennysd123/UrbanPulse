import type { CategoriaEstablecimiento, UbicacionPublicaDto } from "./establecimiento.js";

export const ESTADOS_PUBLICACION = ["borrador", "publicado", "retirado"] as const;
export type EstadoPublicacion = (typeof ESTADOS_PUBLICACION)[number];
export interface ContactoWhatsApp {
  numero: string;
  autorizarPublicacion: boolean;
}
export interface FichaPropia {
  establecimientoId: string;
  nombrePublico: string;
  categoria: CategoriaEstablecimiento;
  descripcionPublica?: string;
  ubicacion: UbicacionPublicaDto;
  estadoPublicacion: EstadoPublicacion;
  contactoWhatsApp?: ContactoWhatsApp;
}
export type FichaRevision = Omit<FichaPropia, "contactoWhatsApp"> & { titularidadAcreditada: boolean };
export const LIMITE_CUERPO_M02 = 64 * 1024;
