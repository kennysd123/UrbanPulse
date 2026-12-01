import { consultarDisponibilidadCanchaConFundamentos } from "./consultar-disponibilidad-cancha.js";
import type { ResultadoCanchaConFundamentos, FundamentoImpedimentoCancha } from "../dominio/evaluar-disponibilidad-cancha.js";
import type { ResultadoConsultaBloquesCancha } from "./consultar-bloques-configurados-cancha.js";
import type { PuertoEvidenciasDisponibilidadCancha } from "./puerto-evidencias-disponibilidad-cancha.js";
import type { MotivoIndeterminado } from "../dominio/contrato-evaluacion-cancha.js";
import { esFechaCivilValida, type ExtremoCompleto, type FechaCivil } from "../dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";

export const PATRON_RECURSO_PUBLICO = "^[a-zA-Z0-9_-]{1,64}$";
export const PATRON_FECHA_PUBLICA = "^[0-9]{4}-[0-9]{2}-[0-9]{2}$";
export const MOTIVOS_PUBLICOS = [
  "recurso-no-acreditado", "configuracion-desconocida", "seleccion-desactualizada",
  "evidencia-espacial-insuficiente", "dependencia-fuera-del-alcance",
  "cobertura-de-ocupaciones-insuficiente", "evidencia-contradictoria", "vision-no-coherente",
] as const;
type MotivoPublico = typeof MOTIVOS_PUBLICOS[number];

type Rechazo = Readonly<{
  tipo: "cancha-no-publicada" | "modalidad-fuera-de-alcance" | "fallo-tecnico";
}>;
export type LecturaPublicaCancha =
  | Rechazo
  | Readonly<{
      tipo: "cancha-publicada";
      establecimientoId: string;
      configuracion: ResultadoConsultaBloquesCancha;
      evidencias: PuertoEvidenciasDisponibilidadCancha;
      agenda?: Readonly<{
        consultadaEn: string;
        atribuir(fundamento: FundamentoImpedimentoCancha): "reservado" | "bloqueado" | undefined;
      }>;
    }>;

export interface PuertoLecturaPublicaCancha {
  leer(recursoId: string, fecha: FechaCivil): Promise<LecturaPublicaCancha>;
}

type ExtremosBloque = Readonly<{ inicio: ExtremoCompleto; fin: ExtremoCompleto }>;
type BloquePublico = ExtremosBloque & (
  | { resultado: "compatible-segun-evidencia" }
  | { resultado: "impedido"; motivo: "uso-incompatible" }
  | { resultado: "no-determinable"; motivos: readonly MotivoPublico[] }
);

type DictamenBloque = Extract<ResultadoCanchaConFundamentos, {
  tipo: "compatible-segun-evidencia" | "impedido" | "no-determinable";
}>;
type BloqueEvaluado = Readonly<{ extremos: ExtremosBloque; resultado: DictamenBloque }>;

export function interpretarFechaPublica(texto: string): FechaCivil | undefined {
  if (texto.length !== 10 || !new RegExp(PATRON_FECHA_PUBLICA).test(texto)) return undefined;
  const [anio, mes, dia] = texto.split("-").map(Number);
  const fecha = { anio, mes, dia };
  return esFechaCivilValida(fecha) ? fecha : undefined;
}

export function proyectarMotivos(motivos: readonly MotivoIndeterminado[]): MotivoPublico[] {
  return motivos.map(motivo => motivo === "recurso-sin-acreditar" ? "recurso-no-acreditado" : motivo);
}

function extremoPublico({ fecha, hora }: ExtremoCompleto): ExtremoCompleto {
  return {
    fecha: { anio: fecha.anio, mes: fecha.mes, dia: fecha.dia },
    hora: { hora: hora.hora, minuto: hora.minuto },
  };
}

function resumir(bloques: readonly BloquePublico[]) {
  return {
    totalBloquesConfigurados: bloques.length,
    compatiblesSegunEvidencia: bloques.filter(b => b.resultado === "compatible-segun-evidencia").length,
    impedidos: bloques.filter(b => b.resultado === "impedido").length,
    noDeterminables: bloques.filter(b => b.resultado === "no-determinable").length,
  };
}

export async function evaluarDiaPublicoCancha(
  recursoId: string,
  fechaIso: string,
  puerto: PuertoLecturaPublicaCancha,
) {
  if (!new RegExp(PATRON_RECURSO_PUBLICO).test(recursoId) || /\s/.test(recursoId)) {
    return { tipo: "identificador-invalido" } as const;
  }
  const fecha = interpretarFechaPublica(fechaIso);
  if (!fecha) return { tipo: "parametros-invalidos" } as const;

  const lectura = await puerto.leer(recursoId, fecha);
  if (lectura.tipo !== "cancha-publicada") return lectura;
  const { configuracion, establecimientoId, evidencias, agenda } = lectura;
  if (configuracion.tipo !== "configuracion-registrada" &&
      configuracion.tipo !== "configuracion-ausente" &&
      configuracion.tipo !== "multiples-revisiones") return { tipo: "fallo-tecnico" } as const;

  const base = {
    estado: "consultada", naturalezaEvidencia: "sintetica", recursoId, establecimientoId,
    fecha: fechaIso, referenciaTemporal: REFERENCIA_FUNCIONAL,
    garantiaReserva: false, retencionCreada: false,
  } as const;
  const sinConfiguracion = (motivos: readonly MotivoPublico[]) => ({
    tipo: "consultada",
    agenda,
    dato: { ...base, estadoConfiguracion: "no-determinable", motivosNoDeterminable: motivos, bloques: [] },
  } as const);

  const bloques = configuracion.tipo === "configuracion-registrada" ? configuracion.bloques : [];
  const revision = configuracion.tipo === "configuracion-registrada" ? configuracion.revision : undefined;
  const proyecciones: BloqueEvaluado[] = [];

  for (const bloque of bloques.length > 0 ? bloques : [undefined]) {
    const periodoSeleccionado = {
      inicio: bloque?.inicio ?? { fecha, hora: { hora: 0, minuto: 0 } },
      fin: bloque?.fin ?? { fecha, hora: { hora: 0, minuto: 1 } },
      referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL },
    } as const;
    const entrada = {
      recursoId, fecha, periodoSeleccionado,
      bloque: { bloqueId: bloque?.bloqueId ?? "sonda-configuracion", revisionSeleccionada: revision ?? "sonda-configuracion" },
    };
    const evidencia = await evidencias.obtener(entrada);
    if (evidencia.tipo === "fallo-tecnico") return { tipo: "fallo-tecnico" } as const;
    const paquete = evidencia.paquete;
    if (paquete.naturaleza !== "sintetica") return { tipo: "fallo-tecnico" } as const;

    // La prueba de configuración reutiliza las guardas de identidad y configuración
    // del evaluador sin atribuir a las ocupaciones la acreditación de los bloques.
    const revisionSonda = bloque ? entrada.bloque.revisionSeleccionada : `${revision ?? ""}#sonda`;
    const sonda = await consultarDisponibilidadCanchaConFundamentos({
      ...entrada, bloque: { ...entrada.bloque, revisionSeleccionada: revisionSonda },
    }, {
      async obtener() {
        return { tipo: "obtenida", paquete: {
          ...paquete,
          espacial: { estado: "desconocida", causa: "no-inicializada" },
          ocupaciones: { estado: "desconocida", causa: "no-inicializada" },
        } };
      },
    });
    if (sonda.tipo === "fuera-de-alcance") return sinConfiguracion(["evidencia-contradictoria"]);
    if (sonda.tipo !== "no-determinable") return { tipo: "fallo-tecnico" } as const;
    const acreditada = bloque
      ? sonda.motivos[0] === "cobertura-de-ocupaciones-insuficiente"
      : sonda.motivos[0] === "seleccion-desactualizada";
    if (!acreditada) return sinConfiguracion(proyectarMotivos(sonda.motivos));
    if (paquete.configuracion.estado !== "conocida" || paquete.configuracion.contenido.cobertura.estado !== "completa") {
      return sinConfiguracion(["configuracion-desconocida"]);
    }
    if (!bloque) break;

    const resultado = await consultarDisponibilidadCanchaConFundamentos(entrada, { async obtener() { return evidencia; } });
    const extremos = { inicio: extremoPublico(bloque.inicio), fin: extremoPublico(bloque.fin) };
    if (resultado.tipo === "compatible-segun-evidencia" ||
        (resultado.tipo === "impedido" && resultado.motivo === "uso-incompatible") ||
        resultado.tipo === "no-determinable") {
      proyecciones.push({ extremos, resultado });
    } else {
      return { tipo: "fallo-tecnico" } as const;
    }
  }
  if (!revision) return sinConfiguracion(["configuracion-desconocida"]);
  return { tipo: "consultada", agenda, dato: {
    ...base, estadoConfiguracion: "acreditada", revisionConfiguracion: revision,
    bloques: proyecciones,
  } } as const;
}

export async function consultarDisponibilidadPublicaCancha(
  recursoId: string,
  fechaIso: string,
  puerto: PuertoLecturaPublicaCancha,
) {
  const dia = await evaluarDiaPublicoCancha(recursoId, fechaIso, puerto);
  if (dia.tipo !== "consultada") return dia;
  const { bloques: evaluados, ...datosR2 } = dia.dato;
  const bloques = evaluados.map(({ extremos, resultado }): BloquePublico => {
    if (resultado.tipo === "no-determinable") {
      return { ...extremos, resultado: resultado.tipo, motivos: proyectarMotivos(resultado.motivos) };
    }
    if (resultado.tipo === "impedido") return { ...extremos, resultado: resultado.tipo, motivo: "uso-incompatible" };
    return { ...extremos, resultado: resultado.tipo };
  });
  return { tipo: "consultada", dato: { ...datosR2, resumen: resumir(bloques), bloques } } as const;
}
