// M03 · Específicos comerciales por recurso de gras y unidades físicas acreditadas (DF-A05).
// null en un campo significa heredar de M02; un valor explícito sobrescribe el campo o conjunto completo.
// Las restricciones obligatorias de M02 prevalecen y un override inválido se rechaza, nunca se sustituye.

import {
  enteroEnRango, esModo, formaCerrada, interpretarAdelanto, interpretarFranjas, interpretarVigencia,
  MAX_CENTIMOS, modoAcotado, PATRON_ID_COMERCIAL,
  type Adelanto, type Franja, type Modo, type PoliticaGras, type VigenciaCivil,
} from "../../establecimientos/dominio/politica-comercial-gras.js";

export type EspecificosGras = Readonly<{
  modalidadPago: Modo | null; adelanto: Adelanto | null; franjas: readonly Franja[] | null;
}>;
export type ConfiguracionPut = Readonly<{
  revisionEsperada: number | null; vigenteDesde: VigenciaCivil; especificos: EspecificosGras;
}>;
export type RevisionConfiguracion = Readonly<{
  revision: number; desdeMs: number; especificos: EspecificosGras; actorId: string; registradaEnMs: number;
}>;

export type MotivoPoliticaNoUtilizable = "restriccion_comercial" | "adelanto_ausente";
export type PoliticaEfectiva =
  | Readonly<{ ok: true; politica: PoliticaGras }>
  | Readonly<{ ok: false; motivo: MotivoPoliticaNoUtilizable }>;

function interpretarEspecificos(valor: Record<string, unknown>): EspecificosGras | undefined {
  const { modalidadPago } = valor;
  if (modalidadPago !== null && !esModo(modalidadPago)) return;
  const adelanto = valor.adelanto === null ? null : interpretarAdelanto(valor.adelanto);
  const franjas = valor.franjas === null ? null : interpretarFranjas(valor.franjas);
  if (adelanto === undefined || franjas === undefined) return;
  // Un par de adelanto con modalidad total explícita es contradictorio dentro del propio DTO.
  if (modalidadPago === "total" && adelanto !== null) return;
  return { modalidadPago, adelanto, franjas };
}

export function interpretarConfiguracionPut(valor: unknown): ConfiguracionPut | undefined {
  if (!formaCerrada(valor, ["revisionEsperada", "vigenteDesde", "modalidadPago", "adelanto", "franjas"])) return;
  const { revisionEsperada } = valor;
  if (revisionEsperada !== null && !enteroEnRango(revisionEsperada, 1, MAX_CENTIMOS)) return;
  const vigenteDesde = interpretarVigencia(valor.vigenteDesde);
  const especificos = interpretarEspecificos(valor);
  if (!vigenteDesde || !especificos) return;
  return { revisionEsperada, vigenteDesde, especificos };
}

export function interpretarEspecificosPersistidos(valor: unknown): EspecificosGras | undefined {
  if (!formaCerrada(valor, ["modalidadPago", "adelanto", "franjas"])) return;
  return interpretarEspecificos(valor);
}

/**
 * Precedencia por campo (matriz de autoridades): modalidad y franjas M03 ?? M02; adelanto M03 ?? M02
 * solo si encaja con la modalidad final. Las opciones de la modalidad M02 acotan la específica.
 */
export function politicaEfectiva(general: PoliticaGras, especificos: EspecificosGras | null): PoliticaEfectiva {
  const modalidadPago = especificos?.modalidadPago ?? general.modalidadPago;
  if (!modoAcotado(modalidadPago, general.modalidadPago)) return { ok: false, motivo: "restriccion_comercial" };
  if (modalidadPago === "total" && especificos?.adelanto) return { ok: false, motivo: "restriccion_comercial" };
  const adelanto = modalidadPago === "total" ? null : especificos?.adelanto ?? general.adelanto;
  if (modalidadPago !== "total" && adelanto === null) return { ok: false, motivo: "adelanto_ausente" };
  return { ok: true, politica: { modalidadPago, adelanto, franjas: especificos?.franjas ?? general.franjas } };
}

// ---------------------------------------------------------------------------------------------
// Unidades físicas del recurso según la configuración espacial versionada de M03/CF01.

export type RevisionEspacial = Readonly<{
  revision: number; desde: number; asignaciones: readonly Readonly<{ recursoId: string; unidades: readonly string[] }>[];
}>;
export type ResolucionUnidades =
  | Readonly<{ estado: "resuelta"; revision: number; unidades: readonly string[] }>
  | Readonly<{ estado: "ausente" | "ambigua" | "cambio" | "fuera" }>;

/**
 * Una sola revisión espacial debe cubrir todo [inicio, fin). Un cambio de revisión a mitad de la
 * selección, unidades vacías, repetidas o con identificador inválido impiden resolver.
 */
export function resolverUnidades(revisiones: readonly RevisionEspacial[], recursoId: string,
  inicioMs: number, finMs: number): ResolucionUnidades {
  if (!(inicioMs < finMs)) return { estado: "ambigua" };
  const anteriores = revisiones.filter(r => r.desde <= inicioMs).sort((a, b) => b.desde - a.desde);
  const aplicable = anteriores[0];
  if (!aplicable) return { estado: "ausente" };
  if (anteriores[1]?.desde === aplicable.desde) return { estado: "ambigua" };
  if (revisiones.some(r => r.desde > inicioMs && r.desde < finMs)) return { estado: "cambio" };
  const asignaciones = aplicable.asignaciones.filter(a => a.recursoId === recursoId);
  // D-08 (ADM01): un recurso que figuró en una revisión anterior y no figura en la aplicable al periodo de uso
  // salió de la distribución (retiro o separación programados): no está disponible en ese periodo.
  if (asignaciones.length === 0) {
    return anteriores.slice(1).some(r => r.asignaciones.some(a => a.recursoId === recursoId)) ? { estado: "fuera" } : { estado: "ausente" };
  }
  const unidades = asignaciones.length === 1 ? asignaciones[0].unidades : [];
  if (unidades.length === 0 || new Set(unidades).size !== unidades.length
    || unidades.some(u => typeof u !== "string" || !PATRON_ID_COMERCIAL.test(u))) return { estado: "ambigua" };
  return { estado: "resuelta", revision: aplicable.revision, unidades: [...unidades].sort() };
}
