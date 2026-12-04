import type { PoliticaPago } from "../dominio/dinero.js";
import type {
  Aplicacion, EstadoIntento, Evidencia, Intento, Modalidad, Obligacion, Operacion, Sujeto,
} from "../dominio/pago.js";

export type Principal = { id: string; rol: "cliente" | "propietario" | "administrador" | "servicio" };
export type Permiso = "fijar" | "intentar" | "consultar" | "acreditar" | "aplicar";

export type ContextoEconomico = {
  modalidad: Modalidad;
  clienteId: string;
  propietarioId: string;
  receptorId: string;
  recursoId: string;
  version: string;
  moneda: string;
  totalCentimos: number;
  politica: PoliticaPago | null;
  aceptacionInterna: boolean;
};

// Los puertos de autoridad se resuelven localmente dentro de la unidad de trabajo.
export interface AutoridadesPagos<Credencial> {
  identificar(credencial: Credencial): Principal | null;
  permite(principal: Principal, accion: Permiso, sujeto: Sujeto, obligacion?: Obligacion): boolean;
  condiciones(sujeto: Sujeto): ContextoEconomico | null;
  acreditaDestino(sujeto: Sujeto, destinoId: string): boolean;
}

export type ReferenciaProveedor = {
  intentoId: string;
  operacionId: string;
  correlacion: string;
  receptorId: string;
  importeCentimos: number;
  moneda: "PEN";
};

export type ConsultaProveedor =
  | { tipo: "acreditado"; evidencia: Evidencia }
  | { tipo: "incierto" | "indisponible" };

// El adaptador valida autenticidad y normaliza la evidencia antes de cruzar este puerto.
export interface ProveedorPagos {
  iniciar(referencia: ReferenciaProveedor, claveRemota: string): Promise<ConsultaProveedor>;
  consultar(referencia: ReferenciaProveedor): Promise<ConsultaProveedor>;
  verificarNotificacion(notificacion: unknown): Promise<ConsultaProveedor>;
}

export type ResultadoFijacion = { operacion: Operacion; obligacion: Obligacion };
export type ResultadoEvidencia = { estado: EstadoIntento; incidencia: boolean };
export type ResultadoComando = ResultadoFijacion | Intento | Aplicacion | ResultadoEvidencia;
export type ClaveComando = { principal: Principal; comando: string; clave: string };
export type RegistroIdempotente = { huella: string; resultado: ResultadoComando };
export type Historial = {
  operacionId: string;
  intentoId: string | null;
  actor: Principal;
  momento: number;
  causa: string;
  anterior: EstadoIntento | null;
  siguiente: EstadoIntento | null;
};

export interface RepositorioPagos {
  escritura<T>(efecto: () => T): T;
  lectura<T>(consulta: () => T): T;
  porSujeto(sujeto: Sujeto): ResultadoFijacion | null;
  porOperacion(id: string): ResultadoFijacion | null;
  fijar(datos: ResultadoFijacion): void;
  intento(id: string): Intento | null;
  ultimoIntento(operacionId: string): Intento | null;
  crearIntento(intento: Intento): void;
  cambiarIntento(id: string, estado: EstadoIntento): void;
  evidenciaDeEvento(evidencia: Evidencia): { huella: string; resultado: ResultadoEvidencia } | null;
  vincularPago(intento: Intento, evidencia: Evidencia): boolean;
  registrarEvidencia(intento: Intento, evidencia: Evidencia, huella: string, resultado: ResultadoEvidencia): void;
  tieneIncidencia(operacionId: string): boolean;
  aplicacion(operacionId: string): Aplicacion | null;
  aplicar(aplicacion: Aplicacion): void;
  repeticion(clave: ClaveComando): RegistroIdempotente | null;
  registrarComando(clave: ClaveComando, registro: RegistroIdempotente): void;
  registrarHistorial(evento: Historial): void;
}
