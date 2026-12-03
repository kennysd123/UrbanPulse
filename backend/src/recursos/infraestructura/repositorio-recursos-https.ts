import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import type { AlmacenRecursosHttps } from "../aplicacion/gestion-https.js";
import { leerTarifaReferencial, type RecursoPrivadoDemo } from "../dominio/recurso-privado-demo.js";

const CAMPOS = `id, establecimiento_id, nombre, modalidad, activo,
  capacidad_referencial, tarifa_concepto, tarifa_monto_centimos, tarifa_moneda, tarifa_criterio`;

function proyectar(fila: Record<string, unknown>): RecursoPrivadoDemo {
  const {
    id, establecimiento_id, nombre, modalidad, activo, capacidad_referencial,
    tarifa_concepto, tarifa_monto_centimos, tarifa_moneda, tarifa_criterio,
  } = fila;
  if (
    typeof id !== "string" || typeof establecimiento_id !== "string" ||
    typeof nombre !== "string" || typeof modalidad !== "string" ||
    (activo !== 0 && activo !== 1) ||
    (capacidad_referencial !== null && (typeof capacidad_referencial !== "number" ||
      !Number.isSafeInteger(capacidad_referencial) || capacidad_referencial <= 0))
  ) {
    throw new Error("Recurso persistido inválido");
  }
  const tieneTarifa = [tarifa_concepto, tarifa_monto_centimos, tarifa_moneda, tarifa_criterio].some(v => v !== null);
  const tarifa = tieneTarifa ? leerTarifaReferencial({
    concepto: tarifa_concepto, montoCentimos: tarifa_monto_centimos, moneda: tarifa_moneda, criterio: tarifa_criterio,
  }) : undefined;
  if (tieneTarifa && !tarifa) throw new Error("Tarifa persistida inválida");
  return {
    recursoId: id,
    establecimientoId: establecimiento_id,
    nombre,
    modalidad,
    activo: activo === 1,
    ...(capacidad_referencial === null ? {} : { capacidadReferencial: capacidad_referencial }),
    ...(tarifa ? { tarifaReferencial: tarifa } : {}),
  };
}

function datosSql(recurso: RecursoPrivadoDemo) {
  const tarifa = recurso.tarifaReferencial;
  return [
    recurso.nombre,
    recurso.capacidadReferencial ?? null,
    tarifa?.concepto ?? null,
    tarifa?.montoCentimos ?? null,
    tarifa?.moneda ?? null,
    tarifa?.criterio ?? null,
  ] as const;
}

const FILTRO_GRAS_ACTIVO = "modalidad = 'gras_sintetico' AND activo = 1";

function proyectarGrasPublico(fila: Record<string, unknown>) {
  const { id, establecimiento_id, nombre } = fila;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)
    || typeof establecimiento_id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(establecimiento_id)
    || typeof nombre !== "string" || !nombre.trim()) throw new Error("Recurso público inválido");
  return { establecimientoId: establecimiento_id, recursoId: id, nombre, modalidad: "gras_sintetico" as const };
}

/** Adaptador SQLite para el inventario de recursos en el piloto HTTPS. */
export class RepositorioRecursosHttps implements AlmacenRecursosHttps {
  constructor(private readonly db: DatabaseSync) {}

  leer<T>(operacion: () => T): T {
    this.db.exec("BEGIN DEFERRED");
    try {
      const resultado = operacion();
      this.db.exec("COMMIT");
      return resultado;
    } catch (error) {
      try {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
      } catch {
        this.db.close();
      }
      throw error;
    }
  }

  escribir<T>(operacion: () => T): T {
    return enEscritura(this.db, operacion);
  }

  listar(establecimientoId: string, limite: number, desplazamiento: number): RecursoPrivadoDemo[] {
    const filas = this.db.prepare(`
      SELECT ${CAMPOS} FROM recursos WHERE establecimiento_id = ?
      ORDER BY id COLLATE BINARY LIMIT ? OFFSET ?
    `).all(establecimientoId, limite, desplazamiento);
    return filas.map(proyectar);
  }

  buscar(establecimientoId: string, recursoId: string): RecursoPrivadoDemo | undefined {
    const fila = this.db.prepare(`
      SELECT ${CAMPOS} FROM recursos WHERE establecimiento_id = ? AND id = ?
    `).get(establecimientoId, recursoId);
    return fila && proyectar(fila);
  }

  listarGrasActivos(establecimientoId: string) {
    return this.db.prepare(`
      SELECT id, establecimiento_id, nombre FROM recursos
      WHERE establecimiento_id = ? AND ${FILTRO_GRAS_ACTIVO} ORDER BY id COLLATE BINARY
    `).all(establecimientoId).map(fila => {
      const { recursoId, nombre, modalidad } = proyectarGrasPublico(fila);
      return { recursoId, nombre, modalidad };
    });
  }

  grasActivoPorId(recursoId: string) {
    const fila = this.db.prepare(`
      SELECT id, establecimiento_id, nombre FROM recursos WHERE id = ? AND ${FILTRO_GRAS_ACTIVO}
    `).get(recursoId);
    return fila && proyectarGrasPublico(fila);
  }

  insertar(recurso: RecursoPrivadoDemo): void {
    this.db.prepare(`
      INSERT INTO recursos (
        id, establecimiento_id, nombre, modalidad, activo,
        capacidad_referencial, tarifa_concepto, tarifa_monto_centimos, tarifa_moneda, tarifa_criterio
      ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `).run(recurso.recursoId, recurso.establecimientoId, recurso.nombre, recurso.modalidad, ...datosSql(recurso).slice(1));
  }

  editar(recurso: RecursoPrivadoDemo): void {
    const cambio = this.db.prepare(`
      UPDATE recursos SET
        nombre = ?, capacidad_referencial = ?, tarifa_concepto = ?,
        tarifa_monto_centimos = ?, tarifa_moneda = ?, tarifa_criterio = ?
      WHERE establecimiento_id = ? AND id = ?
    `).run(...datosSql(recurso), recurso.establecimientoId, recurso.recursoId);
    if (cambio.changes !== 1) throw new Error("No se pudo guardar el recurso");
  }

  activar(establecimientoId: string, recursoId: string): RecursoPrivadoDemo {
    const cambio = this.db.prepare(`
      UPDATE recursos SET activo = 1
      WHERE establecimiento_id = ? AND id = ? AND activo = 0
    `).run(establecimientoId, recursoId);
    if (cambio.changes !== 1) throw new Error("No se pudo activar el recurso");
    const fila = this.db.prepare(`
      SELECT ${CAMPOS} FROM recursos WHERE establecimiento_id = ? AND id = ?
    `).get(establecimientoId, recursoId);
    if (fila?.activo !== 1) throw new Error("No se pudo acreditar la activación del recurso");
    return proyectar(fila);
  }
}
