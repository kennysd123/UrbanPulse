// DH-UX02-03 · Consulta pública unificada de horarios y tarifas de una cancha de gras.
// Un único corte de lectura: la jornada se obtiene de M04 y cada bloque se resuelve con la misma fuente
// CF02 que usa M05 al retener (malla, composición, CF01, retenciones, Reservas, OBS01 y política efectiva).
// No escribe, no retiene y no duplica reglas: solo traduce el resultado CF02 a un estado por bloque.

import type { Corte } from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import { civilLimaAMs } from "../../establecimientos/dominio/politica-comercial-gras.js";
import { fechaValida, PATRON_ID_M04 } from "../dominio/horarios-https.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";
import { temporalmenteElegible } from "../dominio/resolver-condiciones-gras.js";
import type { Adelanto, FuenteCondicionesCF02, Modo } from "./condiciones-gras-cf02.js";

export const ESTADOS_HORARIOS_TARIFAS = ["libre", "reservado", "bloqueado", "no_disponible", "por_verificar"] as const;
export const MOTIVOS_NO_DISPONIBLE = ["en_proceso", "ocupado", "fuera_de_ventana"] as const;
export type EstadoBloqueHorario = typeof ESTADOS_HORARIOS_TARIFAS[number];
export type MotivoNoDisponible = typeof MOTIVOS_NO_DISPONIBLE[number];

type HoraCivil = Readonly<{ fecha: string; hora: string }>;
export type BloqueJornada = Readonly<{ bloqueId: string; inicio: HoraCivil; fin: HoraCivil }>;
export type Jornada =
  | Readonly<{ estadoConfiguracion: "generada" | "cerrada"; bloques: readonly BloqueJornada[] }>
  | Readonly<{ estadoConfiguracion: "indeterminada"; motivo: string; bloques: readonly [] }>;

/** Lecturas de M02/M03/M04 dentro del mismo corte (A4 las compone sobre la conexión del corte). */
export interface LecturaJornadaGras {
  recursoPublico(corte: Corte, recursoId: string): Readonly<{ establecimientoId: string }> | null;
  jornada(corte: Corte, establecimientoId: string, recursoId: string, fecha: string): Jornada;
}

export type BloqueHorarioTarifa = Readonly<{
  bloqueId: string;
  inicio: HoraCivil;
  fin: HoraCivil;
  estado: EstadoBloqueHorario;
  motivo?: MotivoNoDisponible;
  franja: "diurna" | "nocturna" | null;
  tarifaCentimos: number | null;
}>;

export type HorariosTarifasGras = Readonly<{
  establecimientoId: string;
  recursoId: string;
  fecha: string;
  referenciaTemporal: typeof REFERENCIA_FUNCIONAL;
  consultadaEn: string;
  estadoConfiguracion: "generada" | "cerrada" | "indeterminada";
  motivoConfiguracion?: string;
  moneda: "PEN";
  condicionesPago: Readonly<{ modalidadPago: Modo; adelanto: Adelanto | null }> | null;
  bloques: readonly BloqueHorarioTarifa[];
}>;

export class ErrorHorariosTarifas extends Error {
  constructor(readonly estado: 400 | 404) { super("Consulta de horarios y tarifas denegada"); }
}

function mismasCondiciones(a: { modalidadPago: Modo; adelanto: Adelanto | null }, b: { modalidadPago: Modo; adelanto: Adelanto | null }) {
  return a.modalidadPago === b.modalidadPago && JSON.stringify(a.adelanto) === JSON.stringify(b.adelanto);
}

export class ConsultarHorariosTarifasGras {
  constructor(
    private readonly ambito: Readonly<{ leer<T>(operacion: (corte: Corte) => T): T }>,
    private readonly cf02: FuenteCondicionesCF02,
    private readonly lectura: LecturaJornadaGras,
    private readonly reloj: () => number = Date.now,
  ) {}

  consultar(recursoId: string, fecha: string): HorariosTarifasGras {
    if (!PATRON_ID_M04.test(recursoId) || !fechaValida(fecha)) throw new ErrorHorariosTarifas(400);
    return this.ambito.leer(corte => {
      const recurso = this.lectura.recursoPublico(corte, recursoId);
      if (!recurso) throw new ErrorHorariosTarifas(404);
      const ahoraMs = this.reloj();
      const base = {
        establecimientoId: recurso.establecimientoId, recursoId, fecha, referenciaTemporal: REFERENCIA_FUNCIONAL,
        consultadaEn: new Date(ahoraMs).toISOString(),
      } as const;
      const jornada = this.lectura.jornada(corte, recurso.establecimientoId, recursoId, fecha);
      if (jornada.estadoConfiguracion === "indeterminada") {
        return { ...base, estadoConfiguracion: "indeterminada", motivoConfiguracion: jornada.motivo, moneda: "PEN",
          condicionesPago: null, bloques: [] };
      }
      let condicionesPago: { modalidadPago: Modo; adelanto: Adelanto | null } | null | undefined;
      const bloques = jornada.bloques.map((bloque): BloqueHorarioTarifa => {
        const sin = { franja: null, tarifaCentimos: null } as const;
        const inicioMs = civilLimaAMs(bloque.inicio.fecha, Number(bloque.inicio.hora.slice(0, 2)));
        const finMs = inicioMs === undefined ? undefined : inicioMs + 3_600_000;
        const fuera = inicioMs === undefined || finMs === undefined
          || !temporalmenteElegible([{ clave: bloque.bloqueId, inicioMs, finMs, revisionMalla: 1 }], ahoraMs);
        const r = this.cf02.consultar(corte, { recursoId, fecha, clavesDeBloque: [bloque.bloqueId] });
        if (!r.ok) {
          return r.error === "SELECCION_INCOMPATIBLE" && fuera
            ? { ...bloque, estado: "no_disponible", motivo: "fuera_de_ventana", ...sin }
            : { ...bloque, estado: "por_verificar", ...sin };
        }
        const valor = r.valor;
        if (valor.cobertura === "Libre") {
          const tarifado = valor.oferta.bloques[0];
          const propias = { modalidadPago: valor.oferta.modalidad, adelanto: valor.oferta.adelanto };
          condicionesPago = condicionesPago === undefined ? propias
            : condicionesPago !== null && mismasCondiciones(condicionesPago, propias) ? condicionesPago : null;
          return { ...bloque, estado: "libre", franja: tarifado.franja, tarifaCentimos: tarifado.tarifaCentimos };
        }
        if (valor.cobertura === "No disponible") {
          // Atribución autoritativa única: Reserva → reservado; ocupación CF01 → bloqueado; retención → en proceso.
          const impedimentos = valor.impedimentos ?? [];
          if (impedimentos.length === 1 && impedimentos[0] === "reserva") return { ...bloque, estado: "reservado", ...sin };
          if (impedimentos.length === 1 && impedimentos[0] === "ocupacion") return { ...bloque, estado: "bloqueado", ...sin };
          if (impedimentos.length === 1 && impedimentos[0] === "retencion") {
            return { ...bloque, estado: "no_disponible", motivo: "en_proceso", ...sin };
          }
          return { ...bloque, estado: "no_disponible", motivo: "ocupado", ...sin };
        }
        return { ...bloque, estado: "por_verificar", ...sin };
      });
      return { ...base, estadoConfiguracion: jornada.estadoConfiguracion, moneda: "PEN",
        condicionesPago: condicionesPago ?? null, bloques };
    });
  }
}
