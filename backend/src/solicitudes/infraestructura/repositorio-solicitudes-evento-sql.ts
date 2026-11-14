import { DatabaseSync } from "node:sqlite";
import type {
  PuertoRegistroSolicitudEvento,
  SolicitudInicialEvento,
  ModalidadEvento,
} from "../aplicacion/registrar-solicitud-evento.js";

export const DDL_SOLICITUDES_EVENTO = `
CREATE TABLE IF NOT EXISTS solicitudes_evento (
  solicitud_id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL,
  unidad_id TEXT NOT NULL,
  modalidad TEXT NOT NULL CHECK(modalidad IN ('salon', 'recreo')),
  fecha_evento_anio INTEGER NOT NULL,
  fecha_evento_mes INTEGER NOT NULL,
  fecha_evento_dia INTEGER NOT NULL,
  cantidad_personas INTEGER NOT NULL CHECK(cantidad_personas > 0),
  servicios_solicitados TEXT NOT NULL,
  hora_inicio_hora INTEGER NULL,
  hora_inicio_minuto INTEGER NULL,
  hora_fin_hora INTEGER NULL,
  hora_fin_minuto INTEGER NULL,
  fecha_fin_anio INTEGER NULL,
  fecha_fin_mes INTEGER NULL,
  fecha_fin_dia INTEGER NULL,
  creado_en TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
`;

type FilaSolicitudSqlite = {
  solicitud_id: string;
  cliente_id: string;
  unidad_id: string;
  modalidad: string;
  fecha_evento_anio: number;
  fecha_evento_mes: number;
  fecha_evento_dia: number;
  cantidad_personas: number;
  servicios_solicitados: string;
  hora_inicio_hora: number | null;
  hora_inicio_minuto: number | null;
  hora_fin_hora: number | null;
  hora_fin_minuto: number | null;
  fecha_fin_anio: number | null;
  fecha_fin_mes: number | null;
  fecha_fin_dia: number | null;
  creado_en: string;
};

export class RepositorioSolicitudesEventoSql implements PuertoRegistroSolicitudEvento {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.db.exec(DDL_SOLICITUDES_EVENTO);
  }

  async guardarNueva(
    solicitud: SolicitudInicialEvento,
  ): Promise<"guardada" | "id-duplicado"> {
    const sql = `
      INSERT INTO solicitudes_evento (
        solicitud_id,
        cliente_id,
        unidad_id,
        modalidad,
        fecha_evento_anio,
        fecha_evento_mes,
        fecha_evento_dia,
        cantidad_personas,
        servicios_solicitados,
        hora_inicio_hora,
        hora_inicio_minuto,
        hora_fin_hora,
        hora_fin_minuto,
        fecha_fin_anio,
        fecha_fin_mes,
        fecha_fin_dia
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    try {
      const stmt = this.db.prepare(sql);
      stmt.run(
        solicitud.solicitudId,
        solicitud.clienteId,
        solicitud.unidadId,
        solicitud.modalidad,
        solicitud.fechaEvento.anio,
        solicitud.fechaEvento.mes,
        solicitud.fechaEvento.dia,
        solicitud.cantidadPersonas,
        JSON.stringify(solicitud.serviciosSolicitados),
        solicitud.horaInicio !== undefined ? solicitud.horaInicio.hora : null,
        solicitud.horaInicio !== undefined ? solicitud.horaInicio.minuto : null,
        solicitud.horaFin !== undefined ? solicitud.horaFin.hora : null,
        solicitud.horaFin !== undefined ? solicitud.horaFin.minuto : null,
        solicitud.fechaFin !== undefined ? solicitud.fechaFin.anio : null,
        solicitud.fechaFin !== undefined ? solicitud.fechaFin.mes : null,
        solicitud.fechaFin !== undefined ? solicitud.fechaFin.dia : null,
      );
      return "guardada";
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.message.includes("UNIQUE constraint failed") ||
          error.message.includes("PRIMARY KEY"))
      ) {
        return "id-duplicado";
      }
      throw error;
    }
  }

  buscarPorId(solicitudId: string): SolicitudInicialEvento | null {
    const sql = `
      SELECT
        solicitud_id,
        cliente_id,
        unidad_id,
        modalidad,
        fecha_evento_anio,
        fecha_evento_mes,
        fecha_evento_dia,
        cantidad_personas,
        servicios_solicitados,
        hora_inicio_hora,
        hora_inicio_minuto,
        hora_fin_hora,
        hora_fin_minuto,
        fecha_fin_anio,
        fecha_fin_mes,
        fecha_fin_dia,
        creado_en
      FROM solicitudes_evento
      WHERE solicitud_id = ?
    `;

    const stmt = this.db.prepare(sql);
    const fila = stmt.get(solicitudId) as FilaSolicitudSqlite | undefined;
    if (!fila) {
      return null;
    }

    const servicios: readonly string[] = JSON.parse(fila.servicios_solicitados);

    const solicitud: SolicitudInicialEvento = {
      solicitudId: fila.solicitud_id,
      clienteId: fila.cliente_id,
      unidadId: fila.unidad_id,
      modalidad: fila.modalidad as ModalidadEvento,
      fechaEvento: {
        anio: fila.fecha_evento_anio,
        mes: fila.fecha_evento_mes,
        dia: fila.fecha_evento_dia,
      },
      cantidadPersonas: fila.cantidad_personas,
      serviciosSolicitados: servicios,
      ...(fila.hora_inicio_hora !== null && fila.hora_inicio_minuto !== null
        ? {
            horaInicio: {
              hora: fila.hora_inicio_hora,
              minuto: fila.hora_inicio_minuto,
            },
          }
        : {}),
      ...(fila.hora_fin_hora !== null && fila.hora_fin_minuto !== null
        ? {
            horaFin: {
              hora: fila.hora_fin_hora,
              minuto: fila.hora_fin_minuto,
            },
          }
        : {}),
      ...(fila.fecha_fin_anio !== null &&
      fila.fecha_fin_mes !== null &&
      fila.fecha_fin_dia !== null
        ? {
            fechaFin: {
              anio: fila.fecha_fin_anio,
              mes: fila.fecha_fin_mes,
              dia: fila.fecha_fin_dia,
            },
          }
        : {}),
    };

    return Object.freeze(solicitud);
  }

  cerrar(): void {
    this.db.close();
  }
}
