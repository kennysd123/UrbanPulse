import { ApiError } from "../../../shared/api/httpClient";
import type { PaginationMeta } from "../../../shared/types/common";
import type { UserRole } from "./session";

export type Adm01Distrito =
  | "ayacucho"
  | "san_juan_bautista"
  | "carmen_alto"
  | "jesus_nazareno"
  | "quinua"
  | "andres_avelino_caceres";

export const ADM01_DISTRITOS: ReadonlyArray<{ value: Adm01Distrito; label: string }> = [
  { value: "ayacucho", label: "Ayacucho" },
  { value: "san_juan_bautista", label: "San Juan Bautista" },
  { value: "carmen_alto", label: "Carmen Alto" },
  { value: "jesus_nazareno", label: "Jesús Nazareno" },
  { value: "quinua", label: "Quinua" },
  { value: "andres_avelino_caceres", label: "Andrés Avelino Cáceres" },
];

export function formatAdm01Distrito(distrito: string): string {
  return ADM01_DISTRITOS.find((d) => d.value === distrito)?.label ?? distrito;
}

export type EstadoSolicitudPropietario = "pendiente" | "aprobada" | "rechazada";
export type EstadoCuentaAdmin = "habilitada" | "suspendida";
export type EstadoAcreditacionTecnica = "vigente" | "ausente" | "vencida" | "invalidada";

export interface SolicitudPropietarioEntrada {
  nombreComercial: string;
  distrito: Adm01Distrito;
  telefono: string;
  mensaje?: string;
}

export interface SolicitudPropietario {
  solicitudId: string;
  estado: EstadoSolicitudPropietario;
  nombreComercial: string;
  distrito: Adm01Distrito;
  telefono: string;
  mensaje?: string;
  creadaEn: string;
  decididaEn?: string;
  motivo?: string;
}

export interface SolicitudesPropiasLista {
  solicitudes: SolicitudPropietario[];
}

export interface SolicitanteResumenAdmin {
  usuarioId: string;
  correo: string;
  estado: EstadoCuentaAdmin;
}

export interface SolicitudAdmin extends SolicitudPropietario {
  solicitante: SolicitanteResumenAdmin;
  decididaPor?: {
    correo: string;
  };
}

export interface SolicitudesAdminLista {
  solicitudes: SolicitudAdmin[];
  navegacion: PaginationMeta;
}

export interface SolicitudesAdminQuery {
  estado?: EstadoSolicitudPropietario;
  q?: string;
  limite?: number;
  desplazamiento?: number;
}

export type DecisionSolicitudEntrada =
  | { estadoEsperado: "pendiente"; estado: "aprobada" }
  | { estadoEsperado: "pendiente"; estado: "rechazada"; motivo: string };

export interface UsuarioAdmin {
  usuarioId: string;
  correo: string;
  roles: UserRole[];
  estado: EstadoCuentaAdmin;
  creadaEn: string;
  establecimientosTitular: number;
  solicitudPendiente: boolean;
}

export interface UsuariosAdminLista {
  usuarios: UsuarioAdmin[];
  navegacion: PaginationMeta;
}

export interface UsuariosAdminQuery {
  q?: string;
  rol?: UserRole;
  estado?: EstadoCuentaAdmin;
  limite?: number;
  desplazamiento?: number;
}

export interface UsuarioEventoAdmin {
  tipo: "suspension" | "reactivacion" | "rol_otorgado";
  fecha: string;
  actor: {
    correo: string;
  };
  motivo?: string;
}

export interface UsuarioEstablecimientoTitular {
  establecimientoId: string;
  nombrePublico: string;
  estadoPublicacion: "borrador" | "publicado" | "retirado";
  estadoAdministrativo: "activo" | "suspendido";
}

export interface UsuarioAdminDetalle extends UsuarioAdmin {
  solicitudes: SolicitudPropietario[];
  eventos: UsuarioEventoAdmin[];
  establecimientos: UsuarioEstablecimientoTitular[];
}

export interface CambioEstadoUsuarioEntrada {
  estadoEsperado: EstadoCuentaAdmin;
  estado: EstadoCuentaAdmin;
  motivo: string;
}

export interface ResumenAdmin {
  consultadoEn: string;
  usuarios: {
    total: number;
    habilitados: number;
    suspendidos: number;
    propietarios: number;
    administradores: number;
  };
  solicitudesPropietario: {
    pendientes: number;
  };
  establecimientos: {
    borrador: number;
    publicado: number;
    retirado: number;
    suspendidos: number;
    conObservacionAbierta: number;
  };
  acreditacionTecnica: {
    estado: EstadoAcreditacionTecnica;
    venceEn?: string;
  };
}

/**
 * Error HTTP ADM01 que conserva el cuerpo devuelto por el servidor.
 * Los conflictos 409 se interpretan exclusivamente por el campo `error` (nunca `codigo`).
 */
export class Adm01HttpError extends ApiError {
  readonly mensaje?: string;
  readonly detalle: Readonly<Record<string, unknown>>;

  constructor(
    status: number,
    errorCode?: string,
    mensaje?: string,
    detalle: Record<string, unknown> = {},
    retryAfterSeconds?: number,
  ) {
    super(status, [], errorCode, retryAfterSeconds);
    this.name = "Adm01HttpError";
    this.mensaje = mensaje;
    this.detalle = detalle;
  }
}
