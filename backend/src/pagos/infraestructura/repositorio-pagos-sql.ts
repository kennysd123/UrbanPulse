import type { DatabaseSync } from "node:sqlite";
import type { ClaveComando, DespachoExperimental, Historial, RegistroDespachosExperimentales,
  RegistroIdempotente, RepositorioPagos,
  ResultadoEvidencia, ResultadoFijacion } from "../aplicacion/puertos.js";
import { ErrorFinanciero } from "../dominio/dinero.js";
import type { Aplicacion, EstadoIntento, Evidencia, Intento, Obligacion, Sujeto } from "../dominio/pago.js";

type FilaObligacion = Omit<Obligacion, "sujeto"> & Sujeto & { operacionId: string };
const OBLIGACION = `SELECT f.id, f.autoridad, f.proceso_id AS procesoId, f.modalidad,
  f.cliente_id AS clienteId, f.propietario_id AS propietarioId, f.receptor_id AS receptorId,
  f.recurso_id AS recursoId, f.version_condiciones AS version, f.moneda, f.total_centimos AS totalCentimos,
  f.adelanto_centimos AS adelantoCentimos, f.opcion, f.requerido_centimos AS requeridoCentimos,
  o.id AS operacionId FROM m08_operaciones o JOIN m08_obligaciones f ON f.id = o.obligacion_id`;
const INTENTO = "SELECT id, operacion_id AS operacionId, correlacion, estado FROM m08_intentos";

function fijacion(fila: FilaObligacion | undefined): ResultadoFijacion | null {
  if (!fila) return null;
  const { autoridad, procesoId, operacionId, ...obligacion } = fila;
  return { operacion: { id: operacionId, obligacionId: obligacion.id },
    obligacion: { ...obligacion, sujeto: { autoridad, procesoId } } };
}

function ocupada(error: unknown): boolean {
  return error instanceof Error && "errcode" in error &&
    typeof error.errcode === "number" && (error.errcode & 0xff) === 5;
}

export class RepositorioPagosSql implements RepositorioPagos {
  readonly despachosExperimentales?: RegistroDespachosExperimentales;

  constructor(private readonly db: DatabaseSync, private readonly ahora: () => number,
    modo?: "arnes-r2a") {
    if (db.prepare("PRAGMA foreign_keys").get()?.foreign_keys !== 1) {
      throw new ErrorFinanciero("invalido");
    }
    if (modo === "arnes-r2a") {
      if (!db.prepare("SELECT 1 FROM temp.m08_r2a_arnes").get()) {
        throw new ErrorFinanciero("invalido");
      }
      this.despachosExperimentales = new DespachosExperimentalesSql(db);
    }
  }

  escritura<T>(efecto: () => T): T {
    return this.transaccion("BEGIN IMMEDIATE", efecto);
  }

  lectura<T>(consulta: () => T): T {
    return this.transaccion("BEGIN", consulta);
  }

  private transaccion<T>(inicio: string, operacion: () => T): T {
    try {
      this.db.exec(inicio);
    } catch (error) {
      if (ocupada(error)) throw new ErrorFinanciero("indisponible");
      throw error;
    }
    try {
      const resultado = operacion();
      this.db.exec("COMMIT");
      return resultado;
    } catch (error) {
      try {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
      } catch (falloRollback) {
        this.db.close();
        throw new AggregateError([error, falloRollback], "No se pudo revertir la operación financiera");
      }
      if (ocupada(error)) throw new ErrorFinanciero("indisponible");
      throw error;
    }
  }

  porSujeto(sujeto: Sujeto): ResultadoFijacion | null {
    return fijacion(this.db.prepare(`${OBLIGACION} WHERE f.autoridad = ? AND f.proceso_id = ?`)
      .get(sujeto.autoridad, sujeto.procesoId) as FilaObligacion | undefined);
  }

  porOperacion(id: string): ResultadoFijacion | null {
    return fijacion(this.db.prepare(`${OBLIGACION} WHERE o.id = ?`).get(id) as FilaObligacion | undefined);
  }

  fijar({ obligacion: f, operacion: o }: ResultadoFijacion): void {
    this.db.prepare(`INSERT INTO m08_obligaciones (id, autoridad, proceso_id, modalidad, cliente_id,
      propietario_id, receptor_id, recurso_id, version_condiciones, moneda, total_centimos,
      adelanto_centimos, opcion, requerido_centimos) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(f.id, f.sujeto.autoridad, f.sujeto.procesoId, f.modalidad, f.clienteId, f.propietarioId,
        f.receptorId, f.recursoId, f.version, f.moneda, f.totalCentimos, f.adelantoCentimos,
        f.opcion, f.requeridoCentimos);
    this.db.prepare("INSERT INTO m08_operaciones (id, obligacion_id, momento) VALUES (?,?,?)")
      .run(o.id, f.id, this.ahora());
  }

  intento(id: string): Intento | null {
    const fila = this.db.prepare(`${INTENTO} WHERE id = ?`).get(id) as Intento | undefined;
    return fila ? { ...fila } : null;
  }

  ultimoIntento(operacionId: string): Intento | null {
    const fila = this.db.prepare(`${INTENTO} WHERE operacion_id = ? ORDER BY secuencia DESC LIMIT 1`)
      .get(operacionId) as Intento | undefined;
    return fila ? { ...fila } : null;
  }

  crearIntento(i: Intento): void {
    this.db.prepare(`INSERT INTO m08_intentos (id, operacion_id, correlacion, estado) VALUES (?,?,?,?)`)
      .run(i.id, i.operacionId, i.correlacion, i.estado);
  }

  cambiarIntento(id: string, estado: EstadoIntento): void {
    this.db.prepare("UPDATE m08_intentos SET estado = ? WHERE id = ?").run(estado, id);
  }

  evidenciaDeEvento(e: Evidencia): { huella: string; resultado: ResultadoEvidencia } | null {
    if (e.eventoId === null) return null;
    const fila = this.db.prepare(`SELECT huella, estado_resultante, incidencia FROM m08_evidencias
      WHERE proveedor = ? AND entorno = ? AND receptor_id = ? AND evento_id = ?`)
      .get(e.proveedor, e.entorno, e.receptorId, e.eventoId) as {
        huella: string; estado_resultante: EstadoIntento; incidencia: number;
      } | undefined;
    if (!fila) return null;
    return { huella: fila.huella, resultado: { estado: fila.estado_resultante, incidencia: fila.incidencia === 1 } };
  }

  vincularPago(intento: Intento, e: Evidencia): boolean {
    this.db.prepare(`INSERT INTO m08_pagos_externos (intento_id, proveedor, entorno, receptor_id, pago_id)
      VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING`)
      .run(intento.id, e.proveedor, e.entorno, e.receptorId, e.pagoId);
    return !!this.db.prepare(`SELECT 1 FROM m08_pagos_externos WHERE intento_id = ?
      AND proveedor = ? AND entorno = ? AND receptor_id = ? AND pago_id = ?`)
      .get(intento.id, e.proveedor, e.entorno, e.receptorId, e.pagoId);
  }

  registrarEvidencia(i: Intento, e: Evidencia, huella: string, r: ResultadoEvidencia): void {
    this.db.prepare(`INSERT INTO m08_evidencias (intento_id, proveedor, entorno, receptor_id,
      evento_id, pago_id, importe_centimos, moneda, estado_observado, huella, estado_resultante, incidencia)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(i.id, e.proveedor, e.entorno, e.receptorId, e.eventoId, e.pagoId,
        e.importeCentimos, e.moneda, e.estado, huella, r.estado, Number(r.incidencia));
  }

  tieneIncidencia(operacionId: string): boolean {
    return !!this.db.prepare(`SELECT 1 FROM m08_intentos i JOIN m08_evidencias e ON e.intento_id = i.id
      WHERE i.operacion_id = ? AND e.incidencia = 1 LIMIT 1`).get(operacionId);
  }

  aplicacion(operacionId: string): Aplicacion | null {
    const fila = this.db.prepare(`SELECT id, obligacion_id AS obligacionId, operacion_id AS operacionId,
      intento_id AS intentoId, destino_id AS destinoId, importe_centimos AS importeCentimos
      FROM m08_aplicaciones WHERE operacion_id = ?`).get(operacionId) as Aplicacion | undefined;
    return fila ? { ...fila } : null;
  }

  aplicar(a: Aplicacion): void {
    this.db.prepare(`INSERT INTO m08_aplicaciones
      (id, obligacion_id, operacion_id, intento_id, destino_id, importe_centimos) VALUES (?,?,?,?,?,?)`)
      .run(a.id, a.obligacionId, a.operacionId, a.intentoId, a.destinoId, a.importeCentimos);
  }

  repeticion({ principal, comando, clave }: ClaveComando): RegistroIdempotente | null {
    const fila = this.db.prepare(`SELECT huella, resultado FROM m08_idempotencia
      WHERE actor_id = ? AND rol = ? AND comando = ? AND clave = ?`)
      .get(principal.id, principal.rol, comando, clave) as { huella: string; resultado: string } | undefined;
    if (!fila) return null;
    return { huella: fila.huella, resultado: JSON.parse(fila.resultado) as RegistroIdempotente["resultado"] };
  }

  registrarComando({ principal, comando, clave }: ClaveComando, registro: RegistroIdempotente): void {
    this.db.prepare(`INSERT INTO m08_idempotencia (actor_id, rol, comando, clave, huella, resultado)
      VALUES (?,?,?,?,?,?)`).run(principal.id, principal.rol, comando, clave, registro.huella,
      JSON.stringify(registro.resultado));
  }

  registrarHistorial(h: Historial): void {
    this.db.prepare(`INSERT INTO m08_historial (operacion_id, intento_id, actor_id, rol,
      momento, causa, anterior, siguiente) VALUES (?,?,?,?,?,?,?,?)`)
      .run(h.operacionId, h.intentoId, h.actor.id, h.actor.rol, h.momento, h.causa, h.anterior, h.siguiente);
  }
}

class DespachosExperimentalesSql implements RegistroDespachosExperimentales {
  constructor(private readonly db: DatabaseSync) {}

  buscar(intentoId: string) {
    const fila = this.db.prepare(`SELECT despacho, comprometido FROM m08_r2a_despachos WHERE intento_id = ?`)
      .get(intentoId) as { despacho: string; comprometido: number } | undefined;
    return fila ? {
      despacho: JSON.parse(fila.despacho) as DespachoExperimental,
      emisionComprometida: fila.comprometido === 1,
    } : null;
  }

  preparar(despacho: DespachoExperimental): void {
    this.db.prepare("INSERT INTO m08_r2a_despachos (intento_id, despacho) VALUES (?,?)")
      .run(despacho.intentoId, JSON.stringify(despacho));
  }

  comprometer(intentoId: string): void {
    const cambios = this.db.prepare(`UPDATE m08_r2a_despachos SET comprometido = 1
      WHERE intento_id = ? AND comprometido = 0`).run(intentoId).changes;
    if (Number(cambios) !== 1) throw new ErrorFinanciero("conflicto");
  }
}
