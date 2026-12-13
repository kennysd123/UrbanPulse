import { ApiError, callRaw } from "./api/httpClient";

export type M02Distrito =
  | "ayacucho"
  | "san_juan_bautista"
  | "carmen_alto"
  | "jesus_nazareno"
  | "quinua"
  | "andres_avelino_caceres";

export type M04DiaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface M04Intervalo {
  horaApertura: string;
  horaCierre: string;
  diaSiguiente: boolean;
}

export interface M04Dia {
  diaSemana: M04DiaSemana;
  intervalos: M04Intervalo[];
}

export type Par = { latitud: number; longitud: number };
export type Lugar = { distrito: M02Distrito; direccionCivil: string;
  referencia?: string; coordenadas?: Par; ubicacionConfirmada: boolean };
export type Solicitud = { solicitudId: string; ubicacion: Lugar; motivo: string;
  estado: "pendiente" | "aprobada" | "rechazada" | "invalidada"; motivoDecision?: string };
export type Control = { versionEdicion: number; ubicacionConfirmada: boolean;
  correccionUbicacion: Solicitud | null };
export type Decision = { versionEsperada: number; estadoEsperado: "pendiente";
  decision: "aprobada" | "rechazada"; motivo: string };
export type EdicionLimite = { recursoId: string; revisionEsperada: string | null;
  revisionGeneralEsperada: string; vigenteDesde: string; dias: M04Dia[] | null };
export type Limite = { establecimientoId: string; recursoId: string; revisionGeneral: string;
  revisionHorario: string | null; vigenteDesde: string | null; dias: M04Dia[] | null;
  revisionVigente: string | null; diasVigentes: M04Dia[] | null;
  estadoVigenciaUltima: "sin_programacion" | "pendiente" | "vigente" };

export class ErrorGestionPropietario extends ApiError {
  constructor(status: number, readonly detalle: Record<string, unknown>) {
    super(status, [], typeof detalle.error === "string" ? detalle.error : undefined);
  }
}

async function respuestaJson<T>(ruta: string, metodo: "GET" | "PUT" | "PATCH", entrada?: object, signal?: AbortSignal): Promise<{status: number; data: T}> {
  const timeout = AbortSignal.timeout(12000);
  const respuesta = await callRaw(ruta, {
    method: metodo, credentials: "include", redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(entrada && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(entrada) }),
  });
  if (respuesta.status !== 200 && !(metodo === "PUT" && respuesta.status === 201)) {
    const error = await respuesta.json().catch(() => null);
    throw new ErrorGestionPropietario(respuesta.status, error && typeof error === "object" ? error : {});
  }
  return { status: respuesta.status, data: await respuesta.json() };
}

async function consultar<T>(...args: Parameters<typeof respuestaJson<T>>) {
  return (await respuestaJson<T>(...args)).data;
}

function segmento(valor: string) {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(valor)) throw new ApiError(400);
  return valor;
}

function rutaLimite(id: string, recursoId: string) {
  return `/v1/propietario/establecimientos/${segmento(id)}/horarios-atencion?recursoId=${segmento(recursoId)}`;
}

export function leerLimite(id: string, recursoId: string, signal?: AbortSignal) {
  return consultar<Limite>(rutaLimite(id, recursoId), "GET", undefined, signal);
}

export function guardarLimiteConEstado(id: string, entrada: EdicionLimite, signal?: AbortSignal) {
  return respuestaJson<Limite & { cambioAplicado: boolean }>(rutaLimite(id, entrada.recursoId), "PUT", entrada, signal);
}

export async function guardarLimite(...args: Parameters<typeof guardarLimiteConEstado>) {
  return (await guardarLimiteConEstado(...args)).data;
}

export function resolverCorreccion<T extends Control = Control>(id: string, solicitudId: string, decision: Decision, signal?: AbortSignal) {
  const ruta = `/v1/admin/establecimientos/${segmento(id)}/correcciones-ubicacion/${segmento(solicitudId)}`;
  return consultar<T>(ruta, "PATCH", decision, signal);
}
