import type { DatabaseSync } from "node:sqlite";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { CATEGORIAS_VALIDAS } from "../../establecimientos/dominio/establecimiento.js";
import { parsearHorariosAtencion } from "../../establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import {
  RepositorioBloquesConfiguradosCanchaSql,
} from "../../disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import type { ContextoRecursosPropios, UnidadTrabajoRecursosPropios } from "../aplicacion/gestionar-recursos-propios-demo.js";
import { leerTarifaReferencial, type RecursoPrivadoDemo } from "../dominio/recurso-privado-demo.js";

const CAMPOS = `recurso_id, establecimiento_id, nombre_recurso, modalidad, activo,
  capacidad_referencial, tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto`;

function proyectar(fila: Record<string, unknown>): RecursoPrivadoDemo {
  const { recurso_id, establecimiento_id, nombre_recurso, modalidad, activo, capacidad_referencial,
    tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto } = fila;
  if (typeof recurso_id !== "string" || typeof establecimiento_id !== "string" ||
      typeof nombre_recurso !== "string" || typeof modalidad !== "string" ||
      (activo !== 0 && activo !== 1) ||
      (capacidad_referencial !== null && (typeof capacidad_referencial !== "number" ||
        !Number.isSafeInteger(capacidad_referencial) || capacidad_referencial <= 0))) {
    throw new Error("Recurso persistido inválido");
  }
  const tieneTarifa = [tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto].some(v => v !== null);
  const tarifa = tieneTarifa ? leerTarifaReferencial({
    montoCentimos: tarifa_monto_centimos, moneda: tarifa_moneda, criterio: tarifa_criterio, concepto: tarifa_concepto,
  }) : undefined;
  if (tieneTarifa && !tarifa) throw new Error("Tarifa persistida inválida");
  return {
    recursoId: recurso_id, establecimientoId: establecimiento_id, nombre: nombre_recurso,
    modalidad, activo: activo === 1,
    ...(capacidad_referencial === null ? {} : { capacidadReferencial: capacidad_referencial }),
    ...(tarifa && typeof tarifa_concepto === "string"
      ? { tarifaReferencial: { ...tarifa, concepto: tarifa_concepto } } : {}),
  };
}

function datosSql(recurso: RecursoPrivadoDemo) {
  const tarifa = recurso.tarifaReferencial;
  return [recurso.nombre, recurso.capacidadReferencial ?? null, tarifa?.montoCentimos ?? null,
    tarifa?.moneda ?? null, tarifa?.criterio ?? null, tarifa?.concepto ?? null] as const;
}

export class RepositorioRecursosPropiosDemoSql implements UnidadTrabajoRecursosPropios {
  private readonly bloques: RepositorioBloquesConfiguradosCanchaSql;

  constructor(
    private readonly db: DatabaseSync,
    private readonly identidadParticipante: (conexion: DatabaseSync) => PuertoIdentidad,
    seleccionPiloto = false,
  ) {
    this.bloques = new RepositorioBloquesConfiguradosCanchaSql(db, seleccionPiloto);
    this.db.exec("PRAGMA foreign_keys = ON");
    this.comprobarIntegridad();
  }

  private comprobarIntegridad(): void {
    if (this.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys !== 1) throw new Error("FK deshabilitadas");
  }

  ejecutar<T>(escritura: boolean, operacion: (ctx: ContextoRecursosPropios) => T): T {
    this.comprobarIntegridad();
    this.db.exec(escritura ? "BEGIN IMMEDIATE" : "BEGIN DEFERRED");
    try {
      const resultado = operacion({
        identidad: this.identidadParticipante(this.db),
        buscarEstablecimientoPropio: (id, titular) => {
          const fila = this.db.prepare(`
            SELECT e.categoria, e.estado_publicacion AS estado
            FROM demo_establecimientos e
            JOIN demo_establecimientos_titularidad t ON t.establecimiento_id = e.establecimiento_id
            WHERE e.establecimiento_id = ? AND t.titular_id = ?
          `).get(id, titular);
          if (!fila) return undefined;
          const categoria = CATEGORIAS_VALIDAS.find(item => item === fila.categoria);
          const { estado } = fila;
          if (!categoria || (estado !== "borrador" && estado !== "publicado" && estado !== "retirado")) {
            throw new Error("Establecimiento persistido inválido");
          }
          return { categoria, estado };
        },
        listar: (id, { limite, desplazamiento }) => {
          const filas = this.db.prepare(`
            SELECT ${CAMPOS} FROM demo_recursos_establecimiento WHERE establecimiento_id = ?
            ORDER BY recurso_id COLLATE BINARY LIMIT ? OFFSET ?
          `).all(id, limite + 1, desplazamiento);
          return { recursos: filas.slice(0, limite).map(proyectar), hayMas: filas.length > limite };
        },
        buscar: (id, recurso) => {
          const fila = this.db.prepare(`
            SELECT ${CAMPOS} FROM demo_recursos_establecimiento WHERE establecimiento_id = ? AND recurso_id = ?
          `).get(id, recurso);
          return fila && proyectar(fila);
        },
        insertar: recurso => {
          this.db.prepare(`
            INSERT INTO demo_recursos_establecimiento
              (recurso_id, establecimiento_id, modalidad, activo, nombre_recurso, capacidad_referencial,
               tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto)
            VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
          `).run(recurso.recursoId, recurso.establecimientoId, recurso.modalidad, ...datosSql(recurso));
        },
        editar: recurso => {
          const cambio = this.db.prepare(`
            UPDATE demo_recursos_establecimiento SET
              nombre_recurso = ?, capacidad_referencial = ?, tarifa_monto_centimos = ?,
              tarifa_moneda = ?, tarifa_criterio = ?, tarifa_concepto = ?
            WHERE establecimiento_id = ? AND recurso_id = ?
          `).run(...datosSql(recurso), recurso.establecimientoId, recurso.recursoId);
          if (cambio.changes !== 1) throw new Error("No se pudo guardar el recurso");
        },
        activar: (id, recurso) => {
          const cambio = this.db.prepare(`
            UPDATE demo_recursos_establecimiento SET activo = 1
            WHERE establecimiento_id = ? AND recurso_id = ? AND activo = 0
          `).run(id, recurso);
          if (cambio.changes !== 1) throw new Error("No se pudo activar el recurso");
          const fila = this.db.prepare(`
            SELECT ${CAMPOS} FROM demo_recursos_establecimiento WHERE establecimiento_id = ? AND recurso_id = ?
          `).get(id, recurso);
          if (fila?.activo !== 1) throw new Error("No se pudo acreditar la activación del recurso");
          return proyectar(fila);
        },
        leerHorariosAtencion: id => {
          const fila = this.db.prepare(
            "SELECT horarios_json FROM demo_establecimientos WHERE establecimiento_id = ?",
          ).get(id);
          if (typeof fila?.horarios_json !== "string") throw new Error("Horario persistido inválido");
          return parsearHorariosAtencion(fila.horarios_json);
        },
        buscarModalidad: (id, recurso) => {
          const fila = this.db.prepare(`
            SELECT modalidad FROM demo_recursos_establecimiento WHERE establecimiento_id = ? AND recurso_id = ?
          `).get(id, recurso);
          if (!fila) return undefined;
          if (typeof fila.modalidad !== "string" || !fila.modalidad.trim()) throw new Error("Modalidad persistida inválida");
          return fila.modalidad;
        },
        leerBloquesCancha: entrada => this.bloques.leerSincrono(entrada),
      });
      this.db.exec("COMMIT");
      return resultado;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw error;
    }
  }
}
