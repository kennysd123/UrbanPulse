// DTO cerrados de la operación compuesta de canchas y de las declaraciones del propietario (DH-UX02-01/02).

import { LIMITES_CONFIGURACION_CANCHAS, type EntradaConfiguracionCanchas, type EntradaDeclaracion } from "../aplicacion/configuracion-canchas.js";
import { ErrorCf01 } from "../aplicacion/gestion-ocupacion-cf01.js";
import { TIPOS_DECLARACION } from "../aplicacion/puerto-declaraciones-cf01.js";
import { instanteCivilCf01, periodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import { idCf01, objetoCf01, revisionCf01, textRef } from "../dominio/validacion-cf01.js";
import { canalesCf01 } from "./dto-cf01.js";

const LONGITUD_NOMBRE = 80;

function invalido(): never {
  throw new ErrorCf01(400);
}

function nombreCancha(valor: unknown): string {
  if (typeof valor !== "string") invalido();
  const nombre = valor.trim();
  if (!nombre || nombre.length > LONGITUD_NOMBRE || /[\u0000-\u001f\u007f]/.test(nombre)) invalido();
  return nombre;
}

function fechaHasta(valor: unknown): string | undefined {
  if (valor === undefined) return;
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || instanteCivilCf01(valor + "T00:00:00") === undefined) invalido();
  return valor;
}

function lista(valor: unknown, maximo: number): unknown[] {
  if (valor === undefined) return [];
  if (!Array.isArray(valor) || valor.length > maximo) invalido();
  return valor;
}

export function entradaConfiguracionCanchas(valor: unknown): EntradaConfiguracionCanchas {
  if (!objetoCf01(valor, ["revisionEsperada", "declaracion"], ["vigenciaDesde", "altas", "divisiones", "activar", "separaciones", "retiros"])
    || (valor.revisionEsperada !== null && !revisionCf01(valor.revisionEsperada))
    || (valor.vigenciaDesde !== undefined && instanteCivilCf01(valor.vigenciaDesde) === undefined)) invalido();
  const altas = lista(valor.altas, LIMITES_CONFIGURACION_CANCHAS.altas).map(a => {
    if (!objetoCf01(a, ["ref", "nombre"]) || !idCf01(a.ref)) invalido();
    return { ref: a.ref, nombre: nombreCancha(a.nombre) };
  });
  const divisiones = lista(valor.divisiones, LIMITES_CONFIGURACION_CANCHAS.divisiones).map(d => {
    if (!objetoCf01(d, ["principal", "partes"]) || !idCf01(d.principal) || !Array.isArray(d.partes)
      || d.partes.length !== 2 || !d.partes.every(idCf01)) invalido();
    return { principal: d.principal, partes: [d.partes[0], d.partes[1]] as [string, string] };
  });
  const activar = lista(valor.activar, LIMITES_CONFIGURACION_CANCHAS.altas * 2).map(r => idCf01(r) ? r : invalido());
  // D-08 (ADM01): separaciones y retiros.
  const separaciones = lista(valor.separaciones, LIMITES_CONFIGURACION_CANCHAS.separaciones).map(s => {
    if (!objetoCf01(s, ["principal", "conservar"]) || !idCf01(s.principal) || (s.conservar !== "completa" && s.conservar !== "partes")) invalido();
    return { principal: s.principal, conservar: s.conservar as "completa" | "partes" };
  });
  const retiros = lista(valor.retiros, LIMITES_CONFIGURACION_CANCHAS.retiros).map(r => idCf01(r) ? r : invalido());
  if (new Set(retiros).size !== retiros.length || new Set(separaciones.map(s => s.principal)).size !== separaciones.length) invalido();
  const d = valor.declaracion;
  if (!objetoCf01(d, ["tipo"], ["hasta", "compromisos"])
    || (d.tipo !== "sin_compromisos_pendientes" && d.tipo !== "compromisos_registrados")) invalido();
  const compromisos = lista(d.compromisos, LIMITES_CONFIGURACION_CANCHAS.compromisos).map(c => {
    if (!objetoCf01(c, ["cancha", "periodo", "canal"], ["motivo"]) || !idCf01(c.cancha)
      || !objetoCf01(c.periodo, ["inicio", "fin", "zona"])) invalido();
    const periodo = periodoOperativo(c.periodo.inicio, c.periodo.fin, c.periodo.zona);
    const canal = canalesCf01.find(x => x === c.canal);
    if (!periodo || !canal || (c.motivo !== undefined && !textRef(c.motivo)) || (canal === "otro" && !textRef(c.motivo))) invalido();
    return { cancha: c.cancha, periodo, canal, ...(typeof c.motivo === "string" ? { motivo: c.motivo } : {}) };
  });
  const hasta = fechaHasta(d.hasta);
  return {
    revisionEsperada: valor.revisionEsperada,
    ...(typeof valor.vigenciaDesde === "string" ? { vigenciaDesde: valor.vigenciaDesde } : {}),
    altas, divisiones, activar,
    ...(separaciones.length ? { separaciones } : {}), ...(retiros.length ? { retiros } : {}),
    declaracion: { tipo: d.tipo, ...(hasta ? { hasta } : {}), compromisos },
  };
}

export function entradaDeclaracion(valor: unknown): EntradaDeclaracion {
  if (!objetoCf01(valor, ["tipo", "revisionEspacial"], ["hasta"]) || !revisionCf01(valor.revisionEspacial)
    || !TIPOS_DECLARACION.some(t => t === valor.tipo)) invalido();
  const hasta = fechaHasta(valor.hasta);
  return { tipo: valor.tipo as EntradaDeclaracion["tipo"], revisionEspacial: valor.revisionEspacial, ...(hasta ? { hasta } : {}) };
}

export function motivoRevocacion(valor: unknown): string {
  if (!objetoCf01(valor, ["motivo"]) || !textRef(valor.motivo)) invalido();
  return valor.motivo;
}
