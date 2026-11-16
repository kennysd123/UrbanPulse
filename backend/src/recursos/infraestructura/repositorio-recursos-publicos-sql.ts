import type { DatabaseSync } from "node:sqlite";
import type { PuertoLecturaRecursosPublicos } from "../../establecimientos/aplicacion/puerto-lectura-recursos-publicos.js";
import type {
  CriterioTarifa,
  RecursoInformativoDto,
  TarifaReferencialDto,
} from "../../establecimientos/dominio/establecimiento.js";

type FilaRecursoSqlite = {
  recurso_id: string;
  establecimiento_id: string;
  nombre_recurso: string;
  modalidad: string;
  capacidad_referencial: number | null;
  tarifa_monto_centimos: number | null;
  tarifa_moneda: string | null;
  tarifa_criterio: string | null;
  tarifa_concepto: string | null;
};

export class RepositorioRecursosPublicosSql implements PuertoLecturaRecursosPublicos {
  constructor(private readonly db: DatabaseSync) {}

  async obtenerRecursosPublicosPorEstablecimiento(
    establecimientoId: string,
  ): Promise<readonly RecursoInformativoDto[]> {
    const filas = this.db
      .prepare(
        `SELECT recurso_id, establecimiento_id, nombre_recurso, modalidad,
                capacidad_referencial, tarifa_monto_centimos, tarifa_moneda,
                tarifa_criterio, tarifa_concepto
         FROM demo_recursos_establecimiento
         WHERE establecimiento_id = ? AND activo = 1
         ORDER BY recurso_id COLLATE BINARY ASC`,
      )
      .all(establecimientoId) as FilaRecursoSqlite[];

    return filas.map((f) => this.mapearRecurso(f));
  }

  async obtenerRecursosPublicosPorEstablecimientos(
    establecimientoIds: readonly string[],
  ): Promise<ReadonlyMap<string, readonly RecursoInformativoDto[]>> {
    const mapa = new Map<string, RecursoInformativoDto[]>();
    for (const id of establecimientoIds) {
      mapa.set(id, []);
    }

    if (establecimientoIds.length === 0) {
      return mapa;
    }

    const marcadores = establecimientoIds.map(() => "?").join(", ");
    const filas = this.db
      .prepare(
        `SELECT recurso_id, establecimiento_id, nombre_recurso, modalidad,
                capacidad_referencial, tarifa_monto_centimos, tarifa_moneda,
                tarifa_criterio, tarifa_concepto
         FROM demo_recursos_establecimiento
         WHERE establecimiento_id IN (${marcadores}) AND activo = 1
         ORDER BY establecimiento_id COLLATE BINARY ASC, recurso_id COLLATE BINARY ASC`,
      )
      .all(...establecimientoIds) as FilaRecursoSqlite[];

    for (const fila of filas) {
      const lista = mapa.get(fila.establecimiento_id);
      if (lista) {
        lista.push(this.mapearRecurso(fila));
      }
    }

    return mapa;
  }

  private mapearRecurso(fila: FilaRecursoSqlite): RecursoInformativoDto {
    let tarifaReferencial: TarifaReferencialDto | undefined;

    if (
      fila.tarifa_monto_centimos !== null &&
      fila.tarifa_moneda !== null &&
      fila.tarifa_criterio !== null &&
      fila.tarifa_concepto !== null
    ) {
      tarifaReferencial = {
        concepto: fila.tarifa_concepto,
        montoCentimos: fila.tarifa_monto_centimos,
        moneda: "PEN",
        criterio: fila.tarifa_criterio as CriterioTarifa,
      };
    }

    return {
      recursoId: fila.recurso_id,
      nombre: fila.nombre_recurso,
      modalidad: fila.modalidad,
      ...(fila.capacidad_referencial !== null ? { capacidadReferencial: fila.capacidad_referencial } : {}),
      ...(tarifaReferencial ? { tarifaReferencial } : {}),
    };
  }
}
