import {
  esFechaCivilValida,
  evaluarPeriodo,
  type ExtremoCompleto,
  type FechaCivil,
} from "../dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";

export type EntradaConsultaBloquesCancha = Readonly<{
  recursoId: string;
  fecha: FechaCivil;
}>;

type FalloTecnico = Readonly<{
  tipo: "fallo-tecnico";
  causa: "lectura-fallida" | "datos-invalidos";
}>;

type RevisionLeida = Readonly<{
  revision: string;
  fecha: FechaCivil;
  bloques: unknown;
}>;

export type LecturaBloquesCancha =
  | Readonly<{ tipo: "recurso-inexistente" }>
  | Readonly<{
      tipo: "recurso-leido";
      recursoId: string;
      modalidad: "cancha" | "otra";
      revisiones: readonly RevisionLeida[];
    }>
  | FalloTecnico;

export interface PuertoLecturaBloquesCancha {
  // La revisión única debe entregar los bloques en orden de inicio y de ID binario.
  leer(entrada: EntradaConsultaBloquesCancha): Promise<LecturaBloquesCancha>;
}

type BloqueConfigurado = Readonly<{
  bloqueId: string;
  inicio: ExtremoCompleto;
  fin: ExtremoCompleto;
  referencia: typeof REFERENCIA_FUNCIONAL;
}>;

export type ResultadoConsultaBloquesCancha =
  | Readonly<{ tipo: "entrada-invalida" }>
  | Readonly<{ tipo: "recurso-inexistente" }>
  | Readonly<{ tipo: "modalidad-fuera-de-alcance" }>
  | Readonly<{ tipo: "configuracion-ausente" }>
  | Readonly<{ tipo: "multiples-revisiones" }>
  | Readonly<{
      tipo: "configuracion-registrada";
      revision: string;
      bloques: readonly BloqueConfigurado[];
    }>
  | FalloTecnico;

const DATOS_INVALIDOS = { tipo: "fallo-tecnico", causa: "datos-invalidos" } as const;

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esIdentificador(valor: unknown): valor is string {
  return typeof valor === "string" && valor.trim().length > 0;
}

function esFechaCivil(valor: unknown): valor is FechaCivil {
  if (!esRegistro(valor)) {
    return false;
  }

  const { anio, mes, dia } = valor;
  return (
    typeof anio === "number" &&
    typeof mes === "number" &&
    typeof dia === "number" &&
    esFechaCivilValida({ anio, mes, dia })
  );
}

function mismaFecha(a: FechaCivil, b: FechaCivil): boolean {
  return a.anio === b.anio && a.mes === b.mes && a.dia === b.dia;
}

function esExtremoCompleto(valor: unknown): valor is ExtremoCompleto {
  return (
    esRegistro(valor) &&
    esFechaCivil(valor.fecha) &&
    esRegistro(valor.hora) &&
    typeof valor.hora.hora === "number" &&
    typeof valor.hora.minuto === "number"
  );
}

function validarBloque(
  bloque: unknown,
  fecha: FechaCivil,
): BloqueConfigurado | undefined {
  if (
    !esRegistro(bloque) ||
    !esIdentificador(bloque.bloqueId) ||
    !esExtremoCompleto(bloque.inicio) ||
    !esExtremoCompleto(bloque.fin) ||
    !mismaFecha(bloque.inicio.fecha, fecha)
  ) {
    return undefined;
  }

  const evaluacion = evaluarPeriodo({
    inicio: bloque.inicio,
    fin: bloque.fin,
    referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL },
  });
  if (evaluacion.estado !== "valido") {
    return undefined;
  }

  const { inicio, fin, referencia } = evaluacion.periodo;
  return { bloqueId: bloque.bloqueId, inicio, fin, referencia };
}

export async function consultarBloquesConfiguradosCancha(
  entrada: EntradaConsultaBloquesCancha,
  puerto: PuertoLecturaBloquesCancha,
): Promise<ResultadoConsultaBloquesCancha> {
  if (!esRegistro(entrada) || !esIdentificador(entrada.recursoId) || !esFechaCivil(entrada.fecha)) {
    return { tipo: "entrada-invalida" };
  }

  let lectura: LecturaBloquesCancha;
  try {
    lectura = await puerto.leer(entrada);
  } catch {
    return { tipo: "fallo-tecnico", causa: "lectura-fallida" };
  }
  return validarLecturaBloquesCancha(entrada, lectura);
}

export function validarLecturaBloquesCancha(
  entrada: EntradaConsultaBloquesCancha,
  lectura: LecturaBloquesCancha,
): ResultadoConsultaBloquesCancha {
  if (!esRegistro(lectura)) {
    return DATOS_INVALIDOS;
  }
  if (lectura.tipo === "fallo-tecnico" || lectura.tipo === "recurso-inexistente") {
    return lectura;
  }
  if (lectura.tipo !== "recurso-leido" || lectura.recursoId !== entrada.recursoId) {
    return DATOS_INVALIDOS;
  }
  if (lectura.modalidad === "otra") {
    return { tipo: "modalidad-fuera-de-alcance" };
  }
  if (lectura.modalidad !== "cancha" || !Array.isArray(lectura.revisiones)) {
    return DATOS_INVALIDOS;
  }

  const identificadores = new Set<string>();
  for (const cabecera of lectura.revisiones) {
    if (
      !esRegistro(cabecera) ||
      !esIdentificador(cabecera.revision) ||
      !esFechaCivil(cabecera.fecha) ||
      !mismaFecha(cabecera.fecha, entrada.fecha) ||
      identificadores.has(cabecera.revision)
    ) {
      return DATOS_INVALIDOS;
    }
    identificadores.add(cabecera.revision);
  }
  if (identificadores.size === 0) {
    return { tipo: "configuracion-ausente" };
  }
  if (identificadores.size > 1) {
    return { tipo: "multiples-revisiones" };
  }

  const [unica] = lectura.revisiones;
  if (!Array.isArray(unica.bloques)) {
    return DATOS_INVALIDOS;
  }
  const bloques: BloqueConfigurado[] = [];
  const idsDeBloque = new Set<string>();
  for (const bloqueLeido of unica.bloques) {
    const bloque = validarBloque(bloqueLeido, entrada.fecha);
    if (bloque === undefined || idsDeBloque.has(bloque.bloqueId)) {
      return DATOS_INVALIDOS;
    }
    bloques.push(bloque);
    idsDeBloque.add(bloque.bloqueId);
  }

  return { tipo: "configuracion-registrada", revision: unica.revision, bloques };
}
