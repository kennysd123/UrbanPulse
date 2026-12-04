import type { PropuestaEspacialCf01 } from "../../recursos/aplicacion/configuracion-cf01.js";
import { ErrorCf01 } from "../aplicacion/gestion-ocupacion-cf01.js";
import type { ClaseOcupacion } from "../aplicacion/puerto-ocupacion-cf01.js";
import { instanteCivilCf01, periodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import { idCf01, objetoCf01, revisionCf01, textRef } from "../dominio/validacion-cf01.js";

export const categoriasCf01 = ["mantenimiento", "limpieza", "reparacion", "cierre_temporal", "otra"] as const;
export const canalesCf01 = ["presencial", "telefono", "whatsapp", "otro"] as const;
const ids = (valor: unknown): valor is string[] => Array.isArray(valor) && valor.every(idCf01);

export function propuestaCf01(valor: unknown): PropuestaEspacialCf01 {
  if (!objetoCf01(valor, ["vigenciaDesde", "revisionEsperada", "altasUnidades", "asignaciones"])
    || typeof valor.vigenciaDesde !== "string" || instanteCivilCf01(valor.vigenciaDesde) === undefined
    || (valor.revisionEsperada !== null && !revisionCf01(valor.revisionEsperada))
    || !ids(valor.altasUnidades) || !Array.isArray(valor.asignaciones)) throw new ErrorCf01(400);
  const asignaciones = valor.asignaciones.map(a => {
    if (!objetoCf01(a, ["recursoId", "unidades"]) || !idCf01(a.recursoId) || !ids(a.unidades)) throw new ErrorCf01(400);
    return { recursoId: a.recursoId, unidades: a.unidades };
  });
  return { vigenciaDesde: valor.vigenciaDesde, revisionEsperada: valor.revisionEsperada, altasUnidades: valor.altasUnidades, asignaciones };
}

function camposOcupacion(valor: unknown, clave: "tipo" | "revisionEsperada") {
  if (!objetoCf01(valor, [clave, "recursoId", "periodo", "revisionEspacialEsperada"], ["categoria", "canal", "motivo"])
    || !idCf01(valor.recursoId) || !revisionCf01(valor.revisionEspacialEsperada)
    || !objetoCf01(valor.periodo, ["inicio", "fin", "zona"])) throw new ErrorCf01(400);
  const periodo = periodoOperativo(valor.periodo.inicio, valor.periodo.fin, valor.periodo.zona);
  const categoria = categoriasCf01.find(c => c === valor.categoria);
  const canal = canalesCf01.find(c => c === valor.canal);
  if (!periodo || (!!categoria === !!canal)
    || (Object.hasOwn(valor, "categoria") && !categoria) || (Object.hasOwn(valor, "canal") && !canal)
    || (Object.hasOwn(valor, "motivo") && !textRef(valor.motivo))
    || ((categoria === "otra" || canal === "otro" || clave === "revisionEsperada") && !textRef(valor.motivo))) throw new ErrorCf01(400);
  return { selector: valor[clave], datos: { recursoId: valor.recursoId, periodo, revisionEspacialEsperada: valor.revisionEspacialEsperada,
    categoria, canal, motivo: typeof valor.motivo === "string" ? valor.motivo : undefined } };
}

export function altaCf01(valor: unknown) {
  const { selector, datos } = camposOcupacion(valor, "tipo");
  if ((selector !== "restriccion" && selector !== "compromiso_externo")
    || (selector === "restriccion" ? !datos.categoria : !datos.canal)) throw new ErrorCf01(400);
  return { tipo: selector, ...datos } as const;
}

export function revisionOcupacionCf01(valor: unknown) {
  const { selector, datos } = camposOcupacion(valor, "revisionEsperada");
  if (!revisionCf01(selector)) throw new ErrorCf01(400);
  return { revisionEsperada: selector, ...datos };
}

export function revocacionCf01(valor: unknown) {
  if (!objetoCf01(valor, ["revisionEsperada", "motivo"]) || !revisionCf01(valor.revisionEsperada) || !textRef(valor.motivo)) {
    throw new ErrorCf01(400);
  }
  return { revisionEsperada: valor.revisionEsperada, motivo: valor.motivo };
}

export function queryCf01(texto: string, permitidos: readonly string[]) {
  const params = new URLSearchParams(texto);
  const vistos = new Set<string>();
  for (const [clave] of params) {
    if (!permitidos.includes(clave) || vistos.has(clave)) throw new ErrorCf01(400);
    vistos.add(clave);
  }
  return params;
}

export function ventanaCf01(texto: string) {
  const p = queryCf01(texto, ["desde", "hasta", "zona", "recursoId", "tipo", "cursor", "limite"]);
  const periodo = periodoOperativo(p.get("desde"), p.get("hasta"), p.get("zona"));
  const recursoId = p.get("recursoId") ?? undefined;
  const tipo = p.get("tipo") ?? undefined;
  const cursor = p.get("cursor") ?? "0";
  const limite = p.get("limite") ?? "50";
  if (!periodo || (recursoId !== undefined && !idCf01(recursoId))
    || (tipo !== undefined && tipo !== "restriccion" && tipo !== "compromiso_externo")
    || !/^\d{1,9}$/.test(cursor) || !/^\d{1,3}$/.test(limite) || Number(limite) < 1 || Number(limite) > 100) throw new ErrorCf01(400);
  const clase: ClaseOcupacion | undefined = tipo;
  return { periodo, filtros: { recursoId, tipo: clase, cursor: Number(cursor), limite: Number(limite) } };
}
