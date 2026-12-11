import type { DatabaseSync } from "node:sqlite";
import type {
  AmbitoInicioGras,
  Corte,
  Escritura,
  Id,
  Instantanea,
  InstantaneaSellada,
  MsUtc,
  RegistroIdempotenciaM05,
  RegistroOperacionPersistidaM05,
  RepositorioInicioGras,
  RetencionActivaM05,
  Sha256,
} from "../aplicacion/puertos-inicio-gras.js";

type EstadoScope = {
  readonly db: DatabaseSync;
  readonly escritura: boolean;
  activo: boolean;
};

const scopesActivos = new WeakMap<object, EstadoScope>();

export function crearAmbitoSqliteInicioGras(
  db: DatabaseSync,
  reloj: () => MsUtc = () => Date.now(),
): AmbitoInicioGras {
  return {
    enLectura<T>(fn: (corte: Corte, ahoraMs: MsUtc) => T): T {
      const token = Object.freeze({}) as Corte;
      const estado: EstadoScope = { db, escritura: false, activo: true };
      scopesActivos.set(token, estado);
      try {
        return fn(token, reloj());
      } finally {
        estado.activo = false;
        scopesActivos.delete(token);
      }
    },

    enEscritura<T>(fn: (scope: Escritura, ahoraMs: MsUtc) => T): T {
      db.exec("BEGIN IMMEDIATE");
      const token = Object.freeze({}) as Escritura;
      const estado: EstadoScope = { db, escritura: true, activo: true };
      scopesActivos.set(token, estado);
      try {
        const resultado = fn(token, reloj());
        db.exec("COMMIT");
        return resultado;
      } catch (error) {
        try {
          if (db.isTransaction) db.exec("ROLLBACK");
        } catch {
          // Si rollback falla por cierre previo, el error original prevalece.
        }
        throw error;
      } finally {
        estado.activo = false;
        scopesActivos.delete(token);
      }
    },
  };
}

export function resolverDbDesdeScope(scope: Corte, requiereEscritura: boolean): DatabaseSync {
  const estado = scopesActivos.get(scope as object);
  if (!estado || !estado.activo || !estado.db.isOpen) {
    throw new Error("Ámbito de base de datos inválido o revocado");
  }
  if (requiereEscritura && (!estado.escritura || !estado.db.isTransaction)) {
    throw new Error("Se requiere un ámbito de escritura transaccional activo");
  }
  return estado.db;
}

export function crearRepositorioInicioGrasSql(
  resolverDb: (scope: Corte, requiereEscritura: boolean) => DatabaseSync = resolverDbDesdeScope,
): RepositorioInicioGras {
  return {
    buscarIdempotencia(
      corte: Corte,
      actorId: Id,
      claveHttp: string,
    ): RegistroIdempotenciaM05 | null {
      const db = resolverDb(corte, false);
      const fila = db
        .prepare(
          `SELECT huella, canon_json, proceso_id
           FROM m05_a_idempotencia_inicio
           WHERE perfil = 'https' AND actor_id = ? AND rol = 'cliente'
             AND comando = 'iniciar_gras' AND clave = ?`,
        )
        .get(actorId, claveHttp) as
        | { huella: string; canon_json: string; proceso_id: string }
        | undefined;
      if (!fila) return null;
      return {
        huella: fila.huella,
        canonJson: fila.canon_json,
        procesoId: fila.proceso_id,
      };
    },

    procesosConRetencionActivaCliente(corte: Corte, clienteId: Id, ahoraMs: MsUtc): readonly Id[] {
      const db = resolverDb(corte, false);
      const filas = db
        .prepare(
          `SELECT i.proceso_id
           FROM m05_a_inicios_gras i
           JOIN m05_a_retenciones_gras r ON r.proceso_id = i.proceso_id
           WHERE i.cliente_id = ? AND r.vence_en_ms > ?
           ORDER BY r.adquirida_en_ms ASC, i.proceso_id ASC`,
        )
        .all(clienteId, ahoraMs) as Array<{ proceso_id: string }>;
      return filas.map((f) => f.proceso_id);
    },

    adquisicionesRecientesCliente(
      corte: Corte,
      clienteId: Id,
      desdeExclusivoMs: MsUtc,
    ): readonly MsUtc[] {
      const db = resolverDb(corte, false);
      const filas = db
        .prepare(
          `SELECT r.adquirida_en_ms
           FROM m05_a_inicios_gras i
           JOIN m05_a_retenciones_gras r ON r.proceso_id = i.proceso_id
           JOIN m05_a_resultados_inicio res ON res.proceso_id = i.proceso_id
           WHERE i.cliente_id = ? AND r.adquirida_en_ms > ?
           ORDER BY r.adquirida_en_ms ASC`,
        )
        .all(clienteId, desdeExclusivoMs) as Array<{ adquirida_en_ms: number }>;
      return filas.map((f) => f.adquirida_en_ms);
    },

    retencionesActivasPorUnidades(
      corte: Corte,
      establecimientoId: Id,
      unidades: readonly Id[],
      inicioMs: MsUtc,
      finMs: MsUtc,
      ahoraMs: MsUtc,
    ): readonly RetencionActivaM05[] {
      if (unidades.length === 0) return [];
      const db = resolverDb(corte, false);
      const placeholders = unidades.map(() => "?").join(", ");
      const filas = db
        .prepare(
          `SELECT r.retencion_id, ru.unidad_id, r.inicio_uso_ms, r.fin_uso_ms, r.vence_en_ms
           FROM m05_a_retencion_unidades ru
           JOIN m05_a_retenciones_gras r
             ON r.proceso_id = ru.proceso_id AND r.retencion_id = ru.retencion_id
           WHERE ru.establecimiento_id = ?
             AND ru.unidad_id IN (${placeholders})
             AND r.vence_en_ms > ?
             AND r.inicio_uso_ms < ?
             AND r.fin_uso_ms > ?
           ORDER BY r.retencion_id ASC, ru.unidad_id ASC`,
        )
        .all(establecimientoId, ...unidades, ahoraMs, finMs, inicioMs) as Array<{
        retencion_id: string;
        unidad_id: string;
        inicio_uso_ms: number;
        fin_uso_ms: number;
        vence_en_ms: number;
      }>;

      const agrupadas = new Map<
        string,
        {
          retencionId: string;
          unidades: string[];
          inicioMs: number;
          finMs: number;
          venceMs: number;
        }
      >();
      for (const f of filas) {
        let actual = agrupadas.get(f.retencion_id);
        if (!actual) {
          actual = {
            retencionId: f.retencion_id,
            unidades: [],
            inicioMs: f.inicio_uso_ms,
            finMs: f.fin_uso_ms,
            venceMs: f.vence_en_ms,
          };
          agrupadas.set(f.retencion_id, actual);
        }
        actual.unidades.push(f.unidad_id);
      }
      return [...agrupadas.values()];
    },

    guardarPadresEInstantanea(scope: Escritura, instantanea: InstantaneaSellada): void {
      const db = resolverDb(scope, true);
      db.prepare(
        `INSERT INTO m05_a_inicios_gras (proceso_id, cliente_id, establecimiento_id, recurso_id)
         VALUES (?, ?, ?, ?)`,
      ).run(
        instantanea.procesoId,
        instantanea.clienteId,
        instantanea.establecimientoId,
        instantanea.recursoId,
      );

      db.prepare(
        `INSERT INTO m05_a_retenciones_gras
           (retencion_id, proceso_id, adquirida_en_ms, vence_en_ms, inicio_uso_ms, fin_uso_ms)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        instantanea.retencionId,
        instantanea.procesoId,
        instantanea.adquiridaEnMs,
        instantanea.venceEnMs,
        instantanea.inicioUsoMs,
        instantanea.finUsoMs,
      );

      const stmtUnidad = db.prepare(
        `INSERT INTO m05_a_retencion_unidades
           (proceso_id, retencion_id, establecimiento_id, unidad_id)
         VALUES (?, ?, ?, ?)`,
      );
      for (const unidadId of instantanea.unidades) {
        stmtUnidad.run(
          instantanea.procesoId,
          instantanea.retencionId,
          instantanea.establecimientoId,
          unidadId,
        );
      }

      const { huella, ...soloInstantanea } = instantanea;
      const instantaneaJson = JSON.stringify(soloInstantanea as Instantanea);

      db.prepare(
        `INSERT INTO m05_a_instantaneas_gras
           (proceso_id, retencion_id, condiciones_version, huella, instantanea_json)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(
        instantanea.procesoId,
        instantanea.retencionId,
        instantanea.condicionesVersion,
        huella,
        instantaneaJson,
      );
    },

    guardarResultadoEIdempotencia(
      scope: Escritura,
      entrada: Readonly<{
        actorId: Id;
        claveHttp: string;
        canonJson: string;
        huellaHttp: Sha256;
        procesoId: Id;
        retencionId: Id;
        operacionId: Id;
        obligacionId: Id;
      }>,
    ): void {
      const db = resolverDb(scope, true);
      db.prepare(
        `INSERT INTO m05_a_resultados_inicio
           (proceso_id, retencion_id, operacion_id, obligacion_id)
         VALUES (?, ?, ?, ?)`,
      ).run(
        entrada.procesoId,
        entrada.retencionId,
        entrada.operacionId,
        entrada.obligacionId,
      );

      db.prepare(
        `INSERT INTO m05_a_idempotencia_inicio
           (perfil, actor_id, rol, comando, clave, version_canon, canon_json, huella, proceso_id)
         VALUES ('https', ?, 'cliente', 'iniciar_gras', ?, 2, ?, ?, ?)`,
      ).run(
        entrada.actorId,
        entrada.claveHttp,
        entrada.canonJson,
        entrada.huellaHttp,
        entrada.procesoId,
      );
    },

    leerInstantaneaPorProceso(scope: Corte, procesoId: Id): InstantaneaSellada | null {
      const db = resolverDb(scope, false);
      const fila = db
        .prepare(
          `SELECT huella, instantanea_json
           FROM m05_a_instantaneas_gras
           WHERE proceso_id = ?`,
        )
        .get(procesoId) as { huella: string; instantanea_json: string } | undefined;
      if (!fila) return null;
      const instantanea = JSON.parse(fila.instantanea_json) as Instantanea;
      return { ...instantanea, huella: fila.huella };
    },

    leerOperacionPorProceso(
      corte: Corte,
      procesoId: Id,
    ): RegistroOperacionPersistidaM05 | null {
      const db = resolverDb(corte, false);
      const fila = db
        .prepare(
          `SELECT ins.huella, ins.instantanea_json, res.obligacion_id, res.operacion_id
           FROM m05_a_resultados_inicio res
           JOIN m05_a_instantaneas_gras ins
             ON ins.proceso_id = res.proceso_id AND ins.retencion_id = res.retencion_id
           WHERE res.proceso_id = ?`,
        )
        .get(procesoId) as
        | {
            huella: string;
            instantanea_json: string;
            obligacion_id: string;
            operacion_id: string;
          }
        | undefined;
      if (!fila) return null;
      const instantanea = JSON.parse(fila.instantanea_json) as Instantanea;
      return {
        instantanea: { ...instantanea, huella: fila.huella },
        obligacionId: fila.obligacion_id,
        operacionId: fila.operacion_id,
      };
    },
  };
}
