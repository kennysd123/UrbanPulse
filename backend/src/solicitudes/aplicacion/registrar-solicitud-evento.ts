import type {
  FechaCivil,
  HoraCivil,
} from "../../disponibilidad/dominio/periodo-temporal.js";

export type ModalidadEvento = "salon" | "recreo";

export type IdentidadSolicitudEvento = Readonly<{
  solicitudId: string;
  clienteId: string;
  unidadId: string;
  modalidad: ModalidadEvento;
}>;

export type SolicitudInicialEvento = IdentidadSolicitudEvento & Readonly<{
  fechaEvento: FechaCivil;
  cantidadPersonas: number;
  serviciosSolicitados: readonly string[];
  horaInicio?: HoraCivil;
  horaFin?: HoraCivil;
  fechaFin?: FechaCivil;
}>;

export type CampoSolicitudEvento = keyof SolicitudInicialEvento;

export type MotivoSolicitudInvalida =
  | Readonly<{ tipo: "dato-ausente" | "dato-invalido"; campo: CampoSolicitudEvento }>
  | Readonly<{ tipo: "modalidad-no-admitida"; campo: "modalidad" }>;

export interface PuertoRegistroSolicitudEvento {
  /** Inserta una solicitud nueva; nunca reemplaza una existente con el mismo ID. */
  guardarNueva(
    solicitud: SolicitudInicialEvento,
  ): Promise<"guardada" | "id-duplicado">;
}

export type ResultadoRegistroSolicitudEvento =
  | Readonly<{ estado: "registrada"; solicitud: SolicitudInicialEvento }>
  | Readonly<{
      estado: "rechazada";
      motivos: readonly MotivoSolicitudInvalida[];
    }>
  | Readonly<{ estado: "id-duplicado" }>
  | Readonly<{ estado: "persistencia-no-acreditada" }>;

function identificador(valor: unknown): valor is string {
  return typeof valor === "string" && valor.trim().length > 0;
}

function enteroEntre(valor: unknown, minimo: number, maximo: number): boolean {
  return typeof valor === "number" && Number.isInteger(valor) &&
    valor >= minimo && valor <= maximo;
}

// Misma validez civil que el núcleo temporal, sin exigir extremos completos.
function fechaValida(fecha: FechaCivil | undefined): boolean {
  if (!fecha || !enteroEntre(fecha.anio, 1, 9999) ||
      !enteroEntre(fecha.mes, 1, 12)) return false;
  const bisiesto = fecha.anio % 4 === 0 &&
    (fecha.anio % 100 !== 0 || fecha.anio % 400 === 0);
  const dias = fecha.mes === 2 ? (bisiesto ? 29 : 28) :
    ([4, 6, 9, 11].includes(fecha.mes) ? 30 : 31);
  return enteroEntre(fecha.dia, 1, dias);
}

function horaValida(hora: HoraCivil | undefined): boolean {
  return !!hora && enteroEntre(hora.hora, 0, 23) &&
    enteroEntre(hora.minuto, 0, 59);
}

export function validarSolicitudInicialEvento(entrada: SolicitudInicialEvento): readonly MotivoSolicitudInvalida[] {
  const motivos: MotivoSolicitudInvalida[] = [];
  function exigir(campo: CampoSolicitudEvento, valido: boolean): void {
    if (!valido) motivos.push({
      tipo: entrada[campo] === undefined ? "dato-ausente" : "dato-invalido",
      campo,
    });
  }
  for (const campo of ["solicitudId", "clienteId", "unidadId"] as const) {
    exigir(campo, identificador(entrada[campo]));
  }
  if (entrada.modalidad !== "salon" && entrada.modalidad !== "recreo") {
    motivos.push({ tipo: "modalidad-no-admitida", campo: "modalidad" });
  }
  exigir("fechaEvento", fechaValida(entrada.fechaEvento));
  exigir("cantidadPersonas", Number.isSafeInteger(entrada.cantidadPersonas) &&
    entrada.cantidadPersonas > 0);
  exigir("serviciosSolicitados", Array.isArray(entrada.serviciosSolicitados) &&
    Array.from(entrada.serviciosSolicitados).every(identificador));
  for (const campo of ["horaInicio", "horaFin"] as const) {
    if (campo in entrada) exigir(campo, horaValida(entrada[campo]));
  }
  if ("fechaFin" in entrada) exigir("fechaFin", fechaValida(entrada.fechaFin));
  return motivos;
}

export async function registrarSolicitudEvento(
  entrada: SolicitudInicialEvento,
  registro: PuertoRegistroSolicitudEvento,
): Promise<ResultadoRegistroSolicitudEvento> {
  const motivos = validarSolicitudInicialEvento(entrada);
  if (motivos.length > 0) return { estado: "rechazada", motivos };

  const solicitud: SolicitudInicialEvento = Object.freeze({
    solicitudId: entrada.solicitudId,
    clienteId: entrada.clienteId,
    unidadId: entrada.unidadId,
    modalidad: entrada.modalidad,
    fechaEvento: Object.freeze({ ...entrada.fechaEvento }),
    cantidadPersonas: entrada.cantidadPersonas,
    serviciosSolicitados: Object.freeze([...entrada.serviciosSolicitados]),
    ...("horaInicio" in entrada ? { horaInicio: Object.freeze({ ...entrada.horaInicio! }) } : {}),
    ...("horaFin" in entrada ? { horaFin: Object.freeze({ ...entrada.horaFin! }) } : {}),
    ...("fechaFin" in entrada ? { fechaFin: Object.freeze({ ...entrada.fechaFin! }) } : {}),
  });
  try {
    const resultado = await registro.guardarNueva(solicitud);
    if (resultado === "guardada") return { estado: "registrada", solicitud };
    if (resultado === "id-duplicado") return { estado: "id-duplicado" };
    return { estado: "persistencia-no-acreditada" };
  } catch {
    return { estado: "persistencia-no-acreditada" };
  }
}
