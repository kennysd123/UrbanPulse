// UX02 R3 (OBS-VP-10/11): agenda operativa centralizada del propietario.
// Lectura compuesta en un único corte CF01: ocupaciones CF01 vigentes, Reservas confirmadas M05 y retenciones
// vigentes sin Reserva, por cancha, con las relaciones espaciales de la revisión aplicable. No crea otra autoridad:
// solo proyecta lo que CF01 y M05 ya registran; las decisiones siguen en sus escrituras.

import type { PuertoEspacioCf01 } from "../../recursos/aplicacion/puerto-espacio-cf01.js";
import type { AsignacionFisica, RevisionFisica } from "../../recursos/dominio/configuracion-espacial.js";
import { civilCf01, type PeriodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import { ErrorCf01, type GestionOcupacionCf01 } from "./gestion-ocupacion-cf01.js";
import type { PuertoOcupacionCf01 } from "./puerto-ocupacion-cf01.js";

/** Periodo máximo de una consulta (7 días) y número máximo de entradas que se devuelven completas. */
export const LIMITES_AGENDA_OPERATIVA = Object.freeze({ periodoMaximoMs: 7 * 24 * 3600_000, entradasMaximas: 1000 });

export const ORIGENES_AGENDA = ["reserva_urbanpulse", "retencion_temporal", "restriccion", "compromiso_externo"] as const;
export const TIPOS_CANCHA_AGENDA = ["independiente", "completa", "division", "sin_espacio"] as const;

/** Compromiso comercial M05 leído dentro del corte abierto (sin datos del cliente). */
export type CompromisoComercialAgenda = Readonly<{
  origen: "reserva" | "retencion";
  recursoId: string;
  inicioMs: number;
  finMs: number;
  reservaId?: string;
  venceEnMs?: number;
}>;

export interface LecturaComercialAgenda {
  /** Reservas confirmadas y retenciones vigentes sin Reserva que intersectan [inicio, fin). */
  compromisos(establecimientoId: string, inicioMs: number, finMs: number, ahoraMs: number): CompromisoComercialAgenda[];
}

export type RecursoNombrado = Readonly<{ recursoId: string; nombre: string; activo: boolean }>;

type TipoCancha = typeof TIPOS_CANCHA_AGENDA[number];
type Origen = typeof ORIGENES_AGENDA[number];

const subconjunto = (a: readonly string[], b: readonly string[]) => a.length < b.length && a.every(u => b.includes(u));
const comparten = (a: readonly string[], b: readonly string[]) => a.some(u => b.includes(u));

/** Papel de cada cancha según una revisión espacial: independiente, completa (divisible), división o sin espacio. */
export function clasificarCanchasAgenda(recursos: readonly string[], asignaciones: readonly AsignacionFisica[]) {
  const unidades = new Map(asignaciones.map(a => [a.recursoId, a.unidades] as const));
  return recursos.map((recursoId) => {
    const propias = unidades.get(recursoId);
    if (!propias || propias.length === 0) return { recursoId, tipo: "sin_espacio" as TipoCancha };
    const completa = asignaciones.find(a => a.recursoId !== recursoId && subconjunto(propias, a.unidades));
    if (completa) return { recursoId, tipo: "division" as TipoCancha, completaId: completa.recursoId };
    const divisiones = asignaciones.filter(a => a.recursoId !== recursoId && subconjunto(a.unidades, propias))
      .map(a => a.recursoId).sort();
    if (divisiones.length) return { recursoId, tipo: "completa" as TipoCancha, divisiones };
    return { recursoId, tipo: "independiente" as TipoCancha };
  });
}

/** Otras canchas que comparten espacio con `recursoId` en la revisión vigente al instante dado. */
export function canchasRelacionadas(historia: readonly RevisionFisica[], recursoId: string, instante: number): string[] {
  const revision = historia.findLast(r => r.desde <= instante);
  const propias = revision?.asignaciones.find(a => a.recursoId === recursoId)?.unidades;
  if (!revision || !propias) return [];
  return revision.asignaciones.filter(a => a.recursoId !== recursoId && comparten(a.unidades, propias))
    .map(a => a.recursoId).sort();
}

const SIN_FIN = Number.MAX_SAFE_INTEGER;
const PROXIMOS_FUTUROS = 5;

type Compromiso = Readonly<{
  origen: Origen; recursoId: string; inicioMs: number; finMs: number; reservaId?: string; venceEn?: string;
  ocupacionId?: string; revision?: number; revisionEspacial?: number; categoria?: string; canal?: string; motivo?: string;
}>;

export class ConsultarAgendaOperativa {
  constructor(private readonly gestion: GestionOcupacionCf01, private readonly espacio: PuertoEspacioCf01,
    private readonly ocupaciones: PuertoOcupacionCf01, private readonly recursos: (id: string) => RecursoNombrado[],
    private readonly comerciales: LecturaComercialAgenda) {}

  consultar(token: string | undefined, id: string, periodo: PeriodoOperativo) {
    if (periodo.fin - periodo.inicio > LIMITES_AGENDA_OPERATIVA.periodoMaximoMs) throw new ErrorCf01(400);
    return this.gestion.leerPropietario(token, id, "ocupacion:leer", (_actor, ahora) => {
      const historia = this.espacio.revisiones(id);
      const gras = new Map(this.espacio.recursos(id).map(r => [r.id, r.activo] as const));
      const canchas = this.recursos(id).filter(r => gras.has(r.recursoId))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.recursoId.localeCompare(b.recursoId));
      const aplicable = historia.findLast(r => r.desde <= periodo.inicio) ?? historia.find(r => r.desde < periodo.fin);
      const papeles = new Map(clasificarCanchasAgenda(canchas.map(c => c.recursoId), aplicable?.asignaciones ?? [])
        .map(p => [p.recursoId, p] as const));

      const tope = LIMITES_AGENDA_OPERATIVA.entradasMaximas;
      const { lista: todas, desbordada } = this.compromisos(id, periodo.inicio, periodo.fin, ahora, tope);
      // Completitud: la agenda se devuelve entera o no se devuelve; un volumen mayor exige un periodo menor.
      if (desbordada) throw new ErrorCf01(400);
      const proyectar = (desde: number) => ({ inicioMs, finMs, ...e }: Compromiso) => ({
        ...e,
        periodo: { inicio: civilCf01(inicioMs), fin: civilCf01(finMs), zona: "America/Lima" as const },
        canchasRelacionadas: canchasRelacionadas(historia, e.recursoId, Math.max(inicioMs, desde)),
      });
      // Compromisos desde ahora (sin límite final): son los que impiden cambiar el horario de atención (M04).
      const futuros = this.compromisos(id, ahora, SIN_FIN, ahora, tope);
      return {
        establecimientoId: id,
        periodo: periodo.civil,
        consultadaEn: new Date(ahora).toISOString(),
        canchas: canchas.map(c => ({ ...c, ...papeles.get(c.recursoId)!, recursoId: c.recursoId })),
        entradas: todas.map(proyectar(periodo.inicio)),
        compromisosFuturos: {
          total: futuros.lista.length,
          completo: !futuros.desbordada,
          proximos: futuros.lista.slice(0, PROXIMOS_FUTUROS).map(proyectar(ahora)),
        },
      };
    });
  }

  /** CF01 vigentes (revisión actual) y compromisos comerciales M05 que intersectan [inicio, fin), ordenados. */
  private compromisos(id: string, inicio: number, fin: number, ahora: number, tope: number) {
    // `listar` incluye revisiones anteriores; se pide una fila más del tope para detectar el desborde antes de filtrar.
    const filas = this.ocupaciones.listar(id, inicio, fin, { cursor: 0, limite: tope });
    const cf01 = filas
      .filter(({ ocupacion, actual }) => actual && ocupacion.estado === "vigente")
      .map(({ ocupacion: o }): Compromiso => ({
        origen: o.tipo, recursoId: o.recursoId, inicioMs: o.periodo.inicio, finMs: o.periodo.fin,
        ocupacionId: o.id, revision: o.revision, revisionEspacial: o.revisionEspacial,
        ...(o.categoria ? { categoria: o.categoria } : {}), ...(o.canal ? { canal: o.canal } : {}),
        ...(o.motivo ? { motivo: o.motivo } : {}),
      }));
    const comerciales = this.comerciales.compromisos(id, inicio, fin, ahora).map((c): Compromiso => ({
      origen: c.origen === "reserva" ? "reserva_urbanpulse" : "retencion_temporal",
      recursoId: c.recursoId, inicioMs: c.inicioMs, finMs: c.finMs,
      ...(c.reservaId ? { reservaId: c.reservaId } : {}),
      ...(c.venceEnMs !== undefined ? { venceEn: new Date(c.venceEnMs).toISOString() } : {}),
    }));
    const lista = [...comerciales, ...cf01]
      .sort((a, b) => a.inicioMs - b.inicioMs || a.recursoId.localeCompare(b.recursoId) || a.origen.localeCompare(b.origen));
    return { lista: lista.slice(0, tope), desbordada: filas.length > tope || lista.length > tope };
  }
}
