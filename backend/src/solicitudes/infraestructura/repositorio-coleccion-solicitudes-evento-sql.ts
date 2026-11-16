import type { DatabaseSync } from "node:sqlite";
import type { SolicitudInicialEvento, ModalidadEvento } from "../aplicacion/registrar-solicitud-evento.js";
import type { PuertoLecturaColeccionSolicitudesEvento, ParametrosLecturaColeccion, PaginaLeidaSolicitudesEvento } from "../aplicacion/consultar-coleccion-solicitudes-evento.js";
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

// Adaptador complementario: no crea esquema ni administra la conexión recibida.
export class RepositorioColeccionSolicitudesEventoSql implements PuertoLecturaColeccionSolicitudesEvento {
  constructor(private readonly db: DatabaseSync) {}
  async leerPagina({ limite, desplazamiento }: ParametrosLecturaColeccion): Promise<PaginaLeidaSolicitudesEvento> {
    const filas = this.db.prepare(`SELECT solicitud_id, cliente_id, unidad_id, modalidad,
      fecha_evento_anio, fecha_evento_mes, fecha_evento_dia, cantidad_personas, servicios_solicitados,
      hora_inicio_hora, hora_inicio_minuto, hora_fin_hora, hora_fin_minuto,
      fecha_fin_anio, fecha_fin_mes, fecha_fin_dia
      FROM solicitudes_evento ORDER BY solicitud_id COLLATE BINARY ASC LIMIT ? OFFSET ?`
    ).all(limite + 1, desplazamiento) as FilaSolicitudSqlite[];
    return { solicitudes: filas.slice(0, limite).map(reconstruir), hayMas: filas.length > limite };
  }
}
// Mantiene el mapeo de F4 sin modificar su implementación histórica.
function reconstruir(fila: FilaSolicitudSqlite): SolicitudInicialEvento {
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
