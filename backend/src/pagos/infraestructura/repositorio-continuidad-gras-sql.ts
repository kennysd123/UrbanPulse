import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { EscrituraContinuidad, LecturaContinuidad, RepositorioContinuidad } from "../aplicacion/continuidad-gras.js";
import type { Corte, Escritura } from "../aplicacion/obligacion-inicio-gras.js";
import { decidirTransicion } from "../dominio/pago.js";

const COLUMNAS_INTENTO = `intento_id AS intentoId, correlacion, estado, secuencia, proveedor, entorno`;

export class RepositorioContinuidadGrasSql implements RepositorioContinuidad {
  constructor(private readonly db: DatabaseSync,
    private readonly resolverDb: (scope: object, escritura: boolean) => DatabaseSync) {}

  leer(corte: Corte): LecturaContinuidad {
    return this.operaciones(corte, false);
  }

  escribir(scope: Escritura): EscrituraContinuidad {
    return this.operaciones(scope, true);
  }

  private comprobar(scope: object, escritura: boolean): void {
    if (this.resolverDb(scope, escritura) !== this.db || !this.db.isTransaction) {
      throw new Error("Scope M08 fuera de la transacción SQLite autorizada");
    }
  }

  private operaciones(scope: Corte, escritura: boolean): EscrituraContinuidad {
    this.comprobar(scope, escritura);
    const leer = <T>(sql: string, ...params: SQLInputValue[]): T | null => {
      this.comprobar(scope, escritura);
      return (this.db.prepare(sql).get(...params) as T | undefined) ?? null;
    };
    const ejecutar = (sql: string, ...params: SQLInputValue[]): void => {
      if (!escritura) throw new Error("Repositorio de continuidad abierto solo para lectura");
      this.comprobar(scope, true);
      this.db.prepare(sql).run(...params);
    };
    const historial = (intento: string, momento: number, causa: string, principal: string) =>
      ejecutar(`INSERT INTO m08_c_historial (intento_id, registrada_en_ms, causa, principal) VALUES (?,?,?,?)`,
        intento, momento, causa, principal);

    return {
      contexto: sujeto => sujeto.autoridad === "M05" ? leer(`
        SELECT a.proceso_id AS procesoId, a.retencion_id AS retencionId, a.obligacion_id AS obligacionId,
          o.operacion_id AS operacionId, a.cliente_id AS clienteId, a.receptor_id AS receptorId,
          a.propietario_id AS propietarioId, a.moneda, a.total_centimos AS totalCentimos,
          a.requerido_centimos AS requeridoCentimos, a.opcion, a.condiciones_version AS condicionesVersion,
          a.huella_instantanea AS huellaInstantanea
        FROM m08_a_obligaciones a JOIN m08_a_operaciones o USING (obligacion_id, proceso_id)
        WHERE a.proceso_id = ? AND a.autoridad = 'M05' AND a.categoria = 'gras'`, sujeto.procesoId) : null,
      ultimo: operacion => leer(`SELECT ${COLUMNAS_INTENTO} FROM m08_c_intentos
        WHERE operacion_id = ? ORDER BY secuencia DESC LIMIT 1`, operacion),
      intento: (operacion, id) => leer(`SELECT ${COLUMNAS_INTENTO} FROM m08_c_intentos
        WHERE operacion_id = ? AND intento_id = ?`, operacion, id),
      repeticion: (operacion, principal, clave) => leer<{ intentoId: string }>(`
        SELECT intento_id AS intentoId FROM m08_c_comandos
        WHERE operacion_id = ? AND principal = ? AND clave = ?`, operacion, principal, clave)?.intentoId ?? null,
      incidencia: operacion => Boolean(leer(`SELECT 1 FROM m08_c_intentos i
        JOIN m08_c_evidencias e USING (intento_id) WHERE i.operacion_id = ? AND e.incidencia = 1 LIMIT 1`, operacion)),
      aprobado: id => leer(`SELECT e.evidencia_id AS evidenciaId, r.pago_id AS pagoId,
          e.registrada_en_ms AS verificadaEnMs
        FROM m08_c_evidencias e JOIN m08_c_referencias r USING (intento_id)
        WHERE e.intento_id = ? AND e.incidencia = 0 AND json_extract(e.contenido, '$.estado') = 'aprobado_verificado'
        ORDER BY e.evidencia_id LIMIT 1`, id),
      aplicado: operacion => leer(`SELECT aplicacion_id AS aplicacionId, intento_id AS intentoId,
        aplicada_en_ms AS aplicadaEnMs FROM m08_c_aplicaciones WHERE operacion_id = ?`, operacion),
      preparar: (c, i, principal, clave, ahora) => {
        ejecutar(`INSERT INTO m08_c_intentos
          (intento_id, operacion_id, obligacion_id, proceso_id, secuencia, correlacion, proveedor, entorno, estado)
          VALUES (?,?,?,?,?,?,?,?,?)`, i.intentoId, c.operacionId, c.obligacionId, c.procesoId, i.secuencia,
          i.correlacion, i.proveedor, i.entorno, i.estado);
        ejecutar(`INSERT INTO m08_c_comandos (operacion_id, principal, clave, intento_id) VALUES (?,?,?,?)`,
          c.operacionId, principal, clave, i.intentoId);
        historial(i.intentoId, ahora, "guarda_despacho", principal);
      },
      observar: (i, e, concordante, ahora, principal) => {
        const contenido = JSON.stringify({ proveedor: e.proveedor, entorno: e.entorno, eventoId: e.eventoId,
          pagoId: e.pagoId, correlacion: e.correlacion, estado: e.estado, operacionId: e.operacionId,
          receptorId: e.receptorId, importeCentimos: e.importeCentimos, moneda: e.moneda });
        if (leer(`SELECT 1 FROM m08_c_evidencias WHERE intento_id = ? AND contenido = ?`, i.intentoId, contenido)) {
          return;
        }
        const repetido = e.eventoId !== null && leer(`SELECT 1 FROM m08_c_evidencias
          WHERE intento_id = ? AND evento_id = ? AND incidencia = 0`, i.intentoId, e.eventoId);
        const referencia = leer<{ intento: string; pago: string }>(`
          SELECT intento_id AS intento, pago_id AS pago FROM m08_c_referencias WHERE intento_id = ?
          OR (proveedor = ? AND entorno = ? AND pago_id = ? AND intento_id <> ?) LIMIT 1`,
        i.intentoId, e.proveedor, e.entorno, e.pagoId, i.intentoId);
        const decision = decidirTransicion(i.estado, e.estado);
        const incidencia = !concordante || Boolean(repetido) || decision === "incidencia" ||
          (referencia !== null && (referencia.intento !== i.intentoId || referencia.pago !== e.pagoId));

        if (!incidencia && !referencia) {
          ejecutar(`INSERT INTO m08_c_referencias (intento_id, proveedor, entorno, pago_id) VALUES (?,?,?,?)`,
            i.intentoId, e.proveedor, e.entorno, e.pagoId);
        }
        ejecutar(`INSERT INTO m08_c_evidencias (intento_id, evento_id, contenido, registrada_en_ms, incidencia)
          VALUES (?,?,?,?,?)`, i.intentoId, e.eventoId, contenido, ahora, Number(incidencia));
        if (!incidencia && decision === "actualizar") {
          ejecutar(`UPDATE m08_c_intentos SET estado = ? WHERE intento_id = ?`, e.estado, i.intentoId);
        }
        historial(i.intentoId, ahora, incidencia ? "incidencia" : e.estado, principal);
      },
      incierto: (i, ahora, principal) => {
        if (decidirTransicion(i.estado, "incierto") !== "actualizar") return;
        ejecutar(`UPDATE m08_c_intentos SET estado = 'incierto' WHERE intento_id = ?`, i.intentoId);
        historial(i.intentoId, ahora, "incierto", principal);
      },
      cerrarSinEfecto: (i, motivo, ahora, principal) => {
        if (decidirTransicion(i.estado, "rechazado_verificado") !== "actualizar") return;
        ejecutar(`INSERT INTO m08_c_evidencias (intento_id, evento_id, contenido, registrada_en_ms, incidencia)
          VALUES (?,NULL,?,?,0)`, i.intentoId, JSON.stringify({ proveedor: i.proveedor, entorno: i.entorno,
          estado: "rechazado_verificado", sinEfecto: motivo }), ahora);
        ejecutar(`UPDATE m08_c_intentos SET estado = 'rechazado_verificado' WHERE intento_id = ?`, i.intentoId);
        historial(i.intentoId, ahora, "rechazado_verificado", principal);
      },
      aplicar: (c, a, aprobado) => {
        ejecutar(`INSERT INTO m08_c_aplicaciones
          (aplicacion_id, operacion_id, obligacion_id, proceso_id, intento_id, evidencia_id, pago_id, aplicada_en_ms)
          VALUES (?,?,?,?,?,?,?,?)`, a.aplicacionId, c.operacionId, c.obligacionId, c.procesoId, a.intentoId,
        aprobado.evidenciaId, aprobado.pagoId, a.aplicadaEnMs);
      },
    };
  }
}
