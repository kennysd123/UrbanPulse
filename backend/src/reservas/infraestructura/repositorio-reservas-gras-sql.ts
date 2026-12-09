import type { DatabaseSync } from "node:sqlite";
import type { Corte, Escritura, Id, Instantanea, InstantaneaSellada, MsUtc } from "../aplicacion/puertos-inicio-gras.js";
import type { OrigenConfirmacion } from "../aplicacion/puertos-confirmacion-gras.js";
import type {
  FiltroPaginaReservas,
  OcupacionReservaM05,
  RepositorioReservasGras,
  ReservaPersistida,
} from "../aplicacion/repositorio-reservas-gras.js";
import type { ResultadoEvaluacion } from "../dominio/confirmacion-gras.js";

type ResolverDb = (scope: Corte, requiereEscritura: boolean) => DatabaseSync;

type FilaReserva = {
  reserva_id: string;
  proceso_id: string;
  retencion_id: string;
  cliente_id: string;
  establecimiento_id: string;
  operacion_id: string;
  obligacion_id: string;
  aplicacion_id: string;
  origen: OrigenConfirmacion;
  confirmada_en_ms: number;
  huella: string;
  instantanea_json: string;
};

const SELECT_RESERVA = `
  SELECT rv.reserva_id, rv.proceso_id, rv.retencion_id, rv.cliente_id, rv.establecimiento_id,
         rv.operacion_id, rv.obligacion_id, rv.aplicacion_id, rv.origen, rv.confirmada_en_ms,
         ins.huella, ins.instantanea_json
  FROM m05_b_reservas_gras rv
  JOIN m05_a_instantaneas_gras ins
    ON ins.proceso_id = rv.proceso_id AND ins.retencion_id = rv.retencion_id
   AND ins.huella = rv.huella_instantanea AND ins.condiciones_version = rv.condiciones_version
  JOIN m05_a_retenciones_gras ret
    ON ret.proceso_id = rv.proceso_id AND ret.retencion_id = rv.retencion_id`;

function proyectar(fila: FilaReserva): ReservaPersistida {
  const instantanea = JSON.parse(fila.instantanea_json) as Instantanea;
  const sellada: InstantaneaSellada = { ...instantanea, huella: fila.huella };
  return {
    reservaId: fila.reserva_id,
    identidad: {
      procesoId: fila.proceso_id,
      retencionId: fila.retencion_id,
      obligacionId: fila.obligacion_id,
      operacionId: fila.operacion_id,
    },
    clienteId: fila.cliente_id,
    establecimientoId: fila.establecimiento_id,
    aplicacionId: fila.aplicacion_id,
    origen: fila.origen,
    confirmadaEnMs: fila.confirmada_en_ms,
    instantanea: sellada,
  };
}

function pagina(
  db: DatabaseSync,
  campo: "rv.cliente_id" | "rv.establecimiento_id",
  valor: Id,
  filtro: FiltroPaginaReservas,
): readonly ReservaPersistida[] {
  const params: Array<string | number> = [valor];
  let condicion = `${campo} = ?`;
  if (filtro.uso) {
    condicion += " AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?";
    params.push(filtro.uso.finMs, filtro.uso.inicioMs);
  }
  if (filtro.recursoId !== undefined) {
    condicion += " AND EXISTS (SELECT 1 FROM m05_a_inicios_gras ini WHERE ini.proceso_id = rv.proceso_id AND ini.recurso_id = ?)";
    params.push(filtro.recursoId);
  }
  if (filtro.despuesDe) {
    condicion += " AND (ret.inicio_uso_ms > ? OR (ret.inicio_uso_ms = ? AND rv.reserva_id > ?))";
    params.push(filtro.despuesDe.inicioMs, filtro.despuesDe.inicioMs, filtro.despuesDe.reservaId);
  }
  params.push(filtro.limite);
  const filas = db
    .prepare(`${SELECT_RESERVA} WHERE ${condicion} ORDER BY ret.inicio_uso_ms ASC, rv.reserva_id ASC LIMIT ?`)
    .all(...params) as FilaReserva[];
  return filas.map(proyectar);
}

export function crearRepositorioReservasGrasSql(resolverDb: ResolverDb): RepositorioReservasGras {
  return {
    reservaPorProceso(corte: Corte, procesoId: Id): ReservaPersistida | null {
      const db = resolverDb(corte, false);
      const fila = db.prepare(`${SELECT_RESERVA} WHERE rv.proceso_id = ?`).get(procesoId) as FilaReserva | undefined;
      return fila ? proyectar(fila) : null;
    },

    reservaPorId(corte: Corte, reservaId: Id): ReservaPersistida | null {
      const db = resolverDb(corte, false);
      const fila = db.prepare(`${SELECT_RESERVA} WHERE rv.reserva_id = ?`).get(reservaId) as FilaReserva | undefined;
      return fila ? proyectar(fila) : null;
    },

    reservasConfirmadasPorUnidades(
      corte: Corte,
      establecimientoId: Id,
      unidades: readonly Id[],
      inicioMs: MsUtc,
      finMs: MsUtc,
    ): readonly OcupacionReservaM05[] {
      if (unidades.length === 0) return [];
      const db = resolverDb(corte, false);
      const filas = db
        .prepare(
          `SELECT rv.reserva_id, rv.proceso_id, ru.unidad_id, ret.inicio_uso_ms, ret.fin_uso_ms
           FROM m05_a_retencion_unidades ru
           JOIN m05_a_retenciones_gras ret
             ON ret.proceso_id = ru.proceso_id AND ret.retencion_id = ru.retencion_id
           JOIN m05_b_reservas_gras rv
             ON rv.proceso_id = ru.proceso_id AND rv.retencion_id = ru.retencion_id
           WHERE ru.establecimiento_id = ?
             AND ru.unidad_id IN (SELECT value FROM json_each(?))
             AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?
           ORDER BY rv.reserva_id ASC, ru.unidad_id ASC`,
        )
        .all(establecimientoId, JSON.stringify(unidades), finMs, inicioMs) as Array<{
        reserva_id: string;
        proceso_id: string;
        unidad_id: string;
        inicio_uso_ms: number;
        fin_uso_ms: number;
      }>;
      const agrupadas = new Map<string, { reservaId: string; procesoId: string; unidades: string[]; inicioMs: number; finMs: number }>();
      for (const f of filas) {
        let actual = agrupadas.get(f.reserva_id);
        if (!actual) {
          actual = { reservaId: f.reserva_id, procesoId: f.proceso_id, unidades: [], inicioMs: f.inicio_uso_ms, finMs: f.fin_uso_ms };
          agrupadas.set(f.reserva_id, actual);
        }
        actual.unidades.push(f.unidad_id);
      }
      return [...agrupadas.values()];
    },

    insertarReserva(scope: Escritura, reserva: ReservaPersistida): void {
      const db = resolverDb(scope, true);
      db.prepare(
        `INSERT INTO m05_b_reservas_gras
           (reserva_id, proceso_id, retencion_id, cliente_id, establecimiento_id, condiciones_version,
            huella_instantanea, operacion_id, obligacion_id, aplicacion_id, estado, origen, confirmada_en_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmada', ?, ?)`,
      ).run(
        reserva.reservaId,
        reserva.identidad.procesoId,
        reserva.identidad.retencionId,
        reserva.clienteId,
        reserva.establecimientoId,
        reserva.instantanea.condicionesVersion,
        reserva.instantanea.huella,
        reserva.identidad.operacionId,
        reserva.identidad.obligacionId,
        reserva.aplicacionId,
        reserva.origen,
        reserva.confirmadaEnMs,
      );
    },

    registrarEvaluacion(
      scope: Escritura,
      evaluacion: Readonly<{
        procesoId: Id;
        resultado: ResultadoEvaluacion;
        origen: OrigenConfirmacion;
        intentoId: Id;
        evaluadaEnMs: MsUtc;
      }>,
    ): boolean {
      const db = resolverDb(scope, true);
      const res = db
        .prepare(
          `INSERT INTO m05_b_evaluaciones_confirmacion (proceso_id, resultado, origen, intento_id, evaluada_en_ms)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (proceso_id, resultado) DO NOTHING`,
        )
        .run(evaluacion.procesoId, evaluacion.resultado, evaluacion.origen, evaluacion.intentoId, evaluacion.evaluadaEnMs);
      return Number(res.changes) === 1;
    },

    evaluaciones(corte: Corte, procesoId: Id) {
      const db = resolverDb(corte, false);
      const filas = db
        .prepare(
          `SELECT resultado, origen, evaluada_en_ms FROM m05_b_evaluaciones_confirmacion
           WHERE proceso_id = ? ORDER BY evaluada_en_ms ASC, resultado ASC`,
        )
        .all(procesoId) as Array<{ resultado: string; origen: OrigenConfirmacion; evaluada_en_ms: number }>;
      return filas.map((f) => ({ motivo: f.resultado, origen: f.origen, evaluadaEnMs: f.evaluada_en_ms }));
    },

    paginaPorCliente(corte: Corte, clienteId: Id, filtro: FiltroPaginaReservas) {
      return pagina(resolverDb(corte, false), "rv.cliente_id", clienteId, filtro);
    },

    paginaPorEstablecimiento(corte: Corte, establecimientoId: Id, filtro: FiltroPaginaReservas) {
      return pagina(resolverDb(corte, false), "rv.establecimiento_id", establecimientoId, filtro);
    },
  };
}
