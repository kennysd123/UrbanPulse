import { consultarDisponibilidadCancha } from "./consultar-disponibilidad-cancha.js";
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
    }>;

export interface PuertoLecturaPublicaCancha {
  leer(recursoId: string, fecha: FechaCivil): Promise<LecturaPublicaCancha>;
}

type BloquePublico = Readonly<{ inicio: ExtremoCompleto; fin: ExtremoCompleto }> & (
  | { resultado: "compatible-segun-evidencia" }
  | { resultado: "impedido"; motivo: "uso-incompatible" }
  | { resultado: "no-determinable"; motivos: readonly MotivoPublico[] }
);

export function interpretarFechaPublica(texto: string): FechaCivil | undefined {
  if (texto.length !== 10 || !new RegExp(PATRON_FECHA_PUBLICA).test(texto)) return undefined;
  const [anio, mes, dia] = texto.split("-").map(Number);
  const fecha = { anio, mes, dia };
  return esFechaCivilValida(fecha) ? fecha : undefined;
}

function proyectarMotivos(motivos: readonly MotivoIndeterminado[]): MotivoPublico[] {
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

export async function consultarDisponibilidadPublicaCancha(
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
  const { configuracion, establecimientoId, evidencias } = lectura;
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
    dato: { ...base, estadoConfiguracion: "no-determinable", motivosNoDeterminable: motivos, resumen: resumir([]), bloques: [] },
  } as const);

  const bloques = configuracion.tipo === "configuracion-registrada" ? configuracion.bloques : [];
  const revision = configuracion.tipo === "configuracion-registrada" ? configuracion.revision : undefined;
  const proyecciones: BloquePublico[] = [];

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
    const sonda = await consultarDisponibilidadCancha({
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

    const resultado = await consultarDisponibilidadCancha(entrada, { async obtener() { return evidencia; } });
    const extremos = { inicio: extremoPublico(bloque.inicio), fin: extremoPublico(bloque.fin) };
    if (resultado.tipo === "compatible-segun-evidencia") {
      proyecciones.push({ ...extremos, resultado: resultado.tipo });
    } else if (resultado.tipo === "impedido" && resultado.motivo === "uso-incompatible") {
      proyecciones.push({ ...extremos, resultado: resultado.tipo, motivo: resultado.motivo });
    } else if (resultado.tipo === "no-determinable") {
      proyecciones.push({ ...extremos, resultado: resultado.tipo, motivos: proyectarMotivos(resultado.motivos) });
    } else {
      return { tipo: "fallo-tecnico" } as const;
    }
  }
  if (!revision) return sinConfiguracion(["configuracion-desconocida"]);
  return { tipo: "consultada", dato: {
    ...base, estadoConfiguracion: "acreditada", revisionConfiguracion: revision,
    resumen: resumir(proyecciones), bloques: proyecciones,
  } } as const;
}
