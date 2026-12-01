import type { DatabaseSync } from "node:sqlite";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { esFechaCivilValida } from "../../disponibilidad/dominio/periodo-temporal.js";
import type {
  ContextoSolicitudes, SolicitudContextual, UnidadTrabajoSolicitudesContextuales,
} from "../aplicacion/solicitudes-contextuales-demo.js";
import type { ParametrosLecturaColeccion } from "../aplicacion/consultar-coleccion-solicitudes-evento.js";

export const DDL_SOLICITUDES_CONTEXTUALES_DEMO = `
CREATE UNIQUE INDEX IF NOT EXISTS idx_demo_recursos_par_establecimiento
  ON demo_recursos_establecimiento (recurso_id, establecimiento_id);
CREATE TABLE IF NOT EXISTS demo_solicitudes_evento_contextuales (
  solicitud_id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(solicitud_id)) > 0),
  establecimiento_id TEXT NOT NULL,
  unidad_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL REFERENCES demo_usuarios(usuario_id) ON DELETE RESTRICT,
  modalidad TEXT NOT NULL CHECK (modalidad IN ('salon','recreo')),
  fecha_anio INTEGER NOT NULL CHECK (fecha_anio BETWEEN 1 AND 9999),
  fecha_mes INTEGER NOT NULL CHECK (fecha_mes BETWEEN 1 AND 12),
  fecha_dia INTEGER NOT NULL CHECK (fecha_dia BETWEEN 1 AND 31),
  cantidad_personas INTEGER NOT NULL CHECK (cantidad_personas > 0),
  servicios_json TEXT NOT NULL CHECK (json_valid(servicios_json) AND json_type(servicios_json) = 'array'),
  FOREIGN KEY (unidad_id, establecimiento_id)
    REFERENCES demo_recursos_establecimiento (recurso_id, establecimiento_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) STRICT;
CREATE INDEX IF NOT EXISTS idx_demo_solicitudes_contextuales_establecimiento
  ON demo_solicitudes_evento_contextuales (establecimiento_id, solicitud_id);
`;

function proyectarFila(fila: Record<string, unknown>): SolicitudContextual {
  const { solicitud_id, establecimiento_id, unidad_id, modalidad, fecha_anio, fecha_mes, fecha_dia,
    cantidad_personas, servicios_json } = fila;
  if (typeof solicitud_id !== "string" || typeof establecimiento_id !== "string" || typeof unidad_id !== "string" ||
      (modalidad !== "salon" && modalidad !== "recreo") || typeof fecha_anio !== "number" ||
      typeof fecha_mes !== "number" || typeof fecha_dia !== "number" || typeof cantidad_personas !== "number" ||
      !Number.isSafeInteger(cantidad_personas) || cantidad_personas <= 0 || typeof servicios_json !== "string") {
    throw new Error("Dato contextual inválido");
  }
  const fechaEvento = { anio: fecha_anio, mes: fecha_mes, dia: fecha_dia };
  const servicios: unknown = JSON.parse(servicios_json);
  if (!esFechaCivilValida(fechaEvento) || !Array.isArray(servicios) ||
      !servicios.every((s: unknown) => typeof s === "string" && s.trim().length > 0)) {
    throw new Error("Datos del evento inválidos");
  }
  return {
    solicitudId: solicitud_id, establecimientoId: establecimiento_id, unidadId: unidad_id,
    modalidad, fechaEvento, cantidadPersonas: cantidad_personas, serviciosSolicitados: servicios, estado: "registrada",
  };
}

export class RepositorioSolicitudesContextualesDemoSql implements UnidadTrabajoSolicitudesContextuales {
  constructor(
    private readonly db: DatabaseSync,
    private readonly identidadParticipante: (conexion: DatabaseSync) => PuertoIdentidad,
  ) {
    this.db.exec("PRAGMA foreign_keys = ON");
    this.verificarIntegridad();
  }

  ejecutar<T>(modo: "lectura" | "escritura", operacion: (ctx: ContextoSolicitudes) => T): T {
    this.verificarIntegridad();
    this.db.exec(modo === "escritura" ? "BEGIN IMMEDIATE" : "BEGIN DEFERRED");
    try {
      const resultado = operacion({
        identidad: this.identidadParticipante(this.db),
        modalidadUnidadPublica: (establecimientoId, unidadId) => this.modalidadUnidadPublica(establecimientoId, unidadId),
        guardar: (solicitud, clienteId) => this.guardar(solicitud, clienteId),
        listar: (titularId, pagina) => this.listar(titularId, pagina),
      });
      this.db.exec("COMMIT");
      return resultado;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw error;
    }
  }

  private verificarIntegridad(): void {
    if (this.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys !== 1) {
      throw new Error("Integridad referencial de solicitudes deshabilitada");
    }
  }

  private modalidadUnidadPublica(establecimientoId: string, unidadId: string) {
    const modalidad = this.db.prepare(`
      SELECT r.modalidad
      FROM demo_recursos_establecimiento r
      JOIN demo_establecimientos e ON e.establecimiento_id = r.establecimiento_id
      WHERE r.recurso_id = ? AND e.establecimiento_id = ? AND r.activo = 1
        AND e.estado_publicacion = 'publicado' AND e.categoria = r.modalidad
        AND r.modalidad IN ('salon', 'recreo')
    `).get(unidadId, establecimientoId)?.modalidad;
    return modalidad === "salon" || modalidad === "recreo" ? modalidad : undefined;
  }

  private guardar(s: SolicitudContextual, clienteId: string) {
    const r = this.db.prepare(`
      INSERT INTO demo_solicitudes_evento_contextuales (
        solicitud_id, establecimiento_id, unidad_id, cliente_id, modalidad,
        fecha_anio, fecha_mes, fecha_dia, cantidad_personas, servicios_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(solicitud_id) DO NOTHING
    `).run(s.solicitudId, s.establecimientoId, s.unidadId, clienteId, s.modalidad,
      s.fechaEvento.anio, s.fechaEvento.mes, s.fechaEvento.dia, s.cantidadPersonas, JSON.stringify(s.serviciosSolicitados));
    return r.changes === 1;
  }

  private listar(titularId: string, { limite, desplazamiento }: ParametrosLecturaColeccion) {
    const filas = this.db.prepare(`
      SELECT s.solicitud_id, s.establecimiento_id, s.unidad_id, s.modalidad,
             s.fecha_anio, s.fecha_mes, s.fecha_dia, s.cantidad_personas, s.servicios_json
      FROM demo_solicitudes_evento_contextuales s
      JOIN demo_establecimientos_titularidad t ON t.establecimiento_id = s.establecimiento_id
      WHERE t.titular_id = ?
      ORDER BY s.solicitud_id COLLATE BINARY
      LIMIT ? OFFSET ?
    `).all(titularId, limite + 1, desplazamiento);
    return { solicitudes: filas.slice(0, limite).map(proyectarFila), hayMas: filas.length > limite };
  }
}
