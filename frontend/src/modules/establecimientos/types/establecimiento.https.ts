import type { Control, Lugar, M02Distrito, M04Dia } from "../../../shared/ux03";
import type { M02Fotografia } from "./multimedia.https";

export type M02Categoria = "cancha" | "karaoke" | "salon" | "recreo";

export type { M02Distrito } from "../../../shared/ux03";

export type M02EstadoPublicacion = "borrador" | "publicado" | "retirado";

export type M02EstadoAdministrativo = "activo" | "suspendido";

export interface M02TitularResumen {
  usuarioId?: string;
  correo: string;
  estado?: "habilitada" | "suspendida";
}

export interface M02AdministracionDetalle {
  estado: M02EstadoAdministrativo;
  motivo?: string;
  desde?: string;
}

export interface M02Observacion {
  observacionId: string;
  texto: string;
  creadaEn: string;
  autor: {
    correo: string;
  };
  estado: "abierta" | "atendida";
}

export interface M02Coordenadas {
  latitud: number;
  longitud: number;
}

export interface M02Ubicacion {
  distrito: M02Distrito;
  direccionCivil: string;
  referencia?: string;
  coordenadas?: M02Coordenadas;
}

export interface M02Contacto {
  numero: string;
  autorizarPublicacion: boolean;
}

export interface M02Tarifa {
  concepto: string;
  montoCentimos: number;
  moneda: "PEN";
  criterio: "por_hora" | "por_evento" | "por_persona";
}

export interface M02HorarioAtencion {
  dias: string;
  horaApertura: string;
  horaCierre: string;
  diaSiguiente?: boolean;
}

export interface M02RecursoPublico {
  recursoId: string;
  nombre: string;
  modalidad: string;
  capacidadReferencial?: number;
  tarifaReferencial?: M02Tarifa;
  fotografias?: M02Fotografia[];
}

export interface M02Navegacion {
  limite: number;
  desplazamiento: number;
  hayMas: boolean;
  siguienteDesplazamiento: number | null;
  limiteNavegacionAlcanzado: boolean;
}

export interface M02Resumen {
  establecimientoId: string;
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica?: string;
  ubicacion: M02Ubicacion;
  servicios: string[];
  tarifaDesde?: M02Tarifa;
  portada?: M02Fotografia;
}

export interface M02Catalogo {
  estado: "consultada";
  establecimientos: M02Resumen[];
  navegacion: M02Navegacion;
}

export interface M02Ficha {
  atencionActual: { evaluadaEn: string; dias: M04Dia[] | null };
  establecimientoId: string;
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica?: string;
  ubicacion: M02Ubicacion;
  servicios: string[];
  horariosAtencion: M02HorarioAtencion[];
  tarifasReferenciales: M02Tarifa[];
  condicionesPublicas: string[];
  recursos: M02RecursoPublico[];
  enlaceWhatsApp?: string;
  fotografias?: M02Fotografia[];
}

export interface M02RespuestaFicha {
  estado: "encontrada";
  establecimiento: M02Ficha;
}

export interface M02Propia extends Partial<Control> {
  atencionInformativa?: M04Dia[] | null;
  establecimientoId: string;
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica?: string;
  ubicacion: M02Ubicacion;
  estadoPublicacion: M02EstadoPublicacion;
  contactoWhatsApp?: M02Contacto;
  estadoAdministrativo?: M02EstadoAdministrativo;
  motivoSuspension?: string;
  observaciones?: M02Observacion[];
}

export interface M02ColeccionPropia {
  establecimientos: M02Propia[];
  navegacion: M02Navegacion;
}

export interface M02Revision extends Partial<Control> {
  establecimientoId: string;
  nombrePublico: string;
  categoria: M02Categoria;
  descripcionPublica?: string;
  ubicacion: M02Ubicacion;
  estadoPublicacion: M02EstadoPublicacion;
  titularidadAcreditada: boolean;
  titular?: M02TitularResumen;
  estadoAdministrativo?: M02EstadoAdministrativo;
  administracion?: M02AdministracionDetalle;
  observacionAbierta?: boolean;
  observaciones?: M02Observacion[];
  fotografias?: M02Fotografia[];
}

export interface M02ColeccionRevision {
  establecimientos: M02Revision[];
  navegacion: M02Navegacion;
}

export interface M02Alta {
  ubicacionConfirmada?: boolean;
  nombrePublico: string;
  categoria: M02Categoria;
  ubicacion: M02Ubicacion;
  descripcionPublica?: string;
  contactoWhatsApp?: M02Contacto;
}

export interface M02Edicion {
  versionEsperada?: number;
  ubicacionConfirmada?: boolean;
  solicitarCorreccion?: { ubicacion: Lugar; motivo: string };
  atencionInformativa?: M04Dia[] | null;
  nombrePublico?: string;
  descripcionPublica?: string | null;
  ubicacion?: {
    distrito?: M02Distrito;
    direccionCivil?: string;
    referencia?: string | null;
    coordenadas?: M02Coordenadas | null;
  };
  contactoWhatsApp?: M02Contacto | null;
}

export interface M02Transicion {
  estadoEsperado: M02EstadoPublicacion;
  estadoPublicacion: M02EstadoPublicacion;
  motivo?: string;
}

export interface M02ResultadoEstado {
  establecimientoId: string;
  estadoPublicacion: M02EstadoPublicacion;
}

export interface M02CatalogoQuery {
  q?: string;
  categoria?: M02Categoria;
  distrito?: M02Distrito;
  ubicacion?: string;
  limite?: number;
  desplazamiento?: number;
}

export interface M02PageQuery {
  limite?: number;
  desplazamiento?: number;
}

export interface M02AdminRevisionQuery extends M02PageQuery {
  q?: string;
  ubicacion?: string;
  distrito?: M02Distrito;
  estado?: M02EstadoPublicacion;
  estadoAdministrativo?: M02EstadoAdministrativo;
  observacion?: "abierta";
}

export interface M02CambioEstadoAdministrativo {
  estadoEsperado: M02EstadoAdministrativo;
  estado: M02EstadoAdministrativo;
  motivo: string;
}

export interface M02ResultadoEstadoAdministrativo {
  establecimientoId: string;
  estadoAdministrativo: M02EstadoAdministrativo;
  reservasConfirmadasFuturas: number;
}

export const M02_CATEGORIAS: { value: M02Categoria; label: string; plural: string }[] = [
  { value: "cancha", label: "Cancha", plural: "Canchas" },
  { value: "karaoke", label: "Karaoke", plural: "Karaokes" },
  { value: "salon", label: "Salón", plural: "Salones" },
  { value: "recreo", label: "Recreo", plural: "Recreos" },
];

export const M02_DISTRITOS: { value: M02Distrito; label: string }[] = [
  { value: "ayacucho", label: "Ayacucho" },
  { value: "san_juan_bautista", label: "San Juan Bautista" },
  { value: "carmen_alto", label: "Carmen Alto" },
  { value: "jesus_nazareno", label: "Jesús Nazareno" },
  { value: "quinua", label: "Quinua" },
  { value: "andres_avelino_caceres", label: "Andrés Avelino Cáceres" },
];

export const M02_ESTADOS: { value: M02EstadoPublicacion; label: string }[] = [
  { value: "borrador", label: "Borrador" },
  { value: "publicado", label: "Publicado" },
  { value: "retirado", label: "Retirado" },
];

export function formatM02Categoria(categoria: M02Categoria): string {
  return M02_CATEGORIAS.find((c) => c.value === categoria)?.label ?? categoria;
}

export function formatM02Distrito(distrito: M02Distrito): string {
  return M02_DISTRITOS.find((d) => d.value === distrito)?.label ?? distrito;
}

export function isValidWhatsAppLink(url?: string): url is string {
  return typeof url === "string" && /^https:\/\/wa\.me\/[1-9][0-9]{7,14}$/.test(url);
}

export function isValidEstablishmentId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}
