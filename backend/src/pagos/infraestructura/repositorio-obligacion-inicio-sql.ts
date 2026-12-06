import type { DatabaseSync } from "node:sqlite";
import { ErrorFinanciero } from "../dominio/dinero.js";
import type {
  Corte,
  Escritura,
  Id,
  NuevaObligacionInicioM08,
  ObligacionPorSujetoM08,
  ReceptorPersistido,
  Referencia,
  RegistroIdempotenciaM08,
  RepositorioObligacionInicioGras,
  Sha256,
  Sujeto,
} from "../aplicacion/obligacion-inicio-gras.js";

export type ResolvedorAmbitoSql<TCorte = Corte> = (
  scope: TCorte,
  requiereEscritura: boolean,
) => DatabaseSync;

/**
 * Repositorio SQLite participante de M08 para el Inicio Comercial Gras.
 * Opera exclusivamente sobre la conexión y transacción verificadas del ámbito recibido.
 */
export class RepositorioObligacionInicioSql<
  TCorte = Corte,
  TEscritura extends TCorte = TCorte & Escritura,
> implements RepositorioObligacionInicioGras<TCorte, TEscritura> {
  constructor(private readonly resolverDb: ResolvedorAmbitoSql<TCorte>) {}

  verificarCorte(corte: TCorte): void {
    this.dbLectura(corte);
  }

  verificarEscritura(scope: TEscritura): void {
    this.dbEscritura(scope);
  }

  buscarReceptorPorPropietario(corte: TCorte, propietarioId: Id): ReceptorPersistido | null {
    const db = this.dbLectura(corte);
    const fila = db
      .prepare(
        `SELECT receptor_id, propietario_id, emitido_en_ms
         FROM m08_a_receptores
         WHERE propietario_id = ?`,
      )
      .get(propietarioId) as
      | { receptor_id: string; propietario_id: string; emitido_en_ms: number }
      | undefined;
    if (!fila) return null;
    return {
      receptorId: fila.receptor_id,
      propietarioId: fila.propietario_id,
      emitidoEnMs: fila.emitido_en_ms,
    };
  }

  crearReceptor(scope: TEscritura, receptor: ReceptorPersistido): void {
    const db = this.dbEscritura(scope);
    db.prepare(
      `INSERT INTO m08_a_receptores (receptor_id, propietario_id, emitido_en_ms)
       VALUES (?, ?, ?)`,
    ).run(receptor.receptorId, receptor.propietarioId, receptor.emitidoEnMs);
  }

  buscarIdempotencia(
    corte: TCorte,
    clave: Readonly<{ actorId: Id; claveInterna: Sha256 }>,
  ): RegistroIdempotenciaM08 | null {
    const db = this.dbLectura(corte);
    const fila = db
      .prepare(
        `SELECT idem.huella, idem.operacion_id, idem.obligacion_id, idem.proceso_id,
                ob.receptor_id, ob.propietario_id
         FROM m08_a_idempotencia_inicio idem
         JOIN m08_a_obligaciones ob ON ob.obligacion_id = idem.obligacion_id
         WHERE idem.perfil = 'https'
           AND idem.actor_id = ?
           AND idem.rol = 'cliente'
           AND idem.comando = 'fijar_obligacion_inicio'
           AND idem.clave_interna = ?`,
      )
      .get(clave.actorId, clave.claveInterna) as
      | {
          huella: string;
          operacion_id: string;
          obligacion_id: string;
          proceso_id: string;
          receptor_id: string;
          propietario_id: string;
        }
      | undefined;
    if (!fila) return null;
    return {
      huella: fila.huella,
      operacionId: fila.operacion_id,
      obligacionId: fila.obligacion_id,
      procesoId: fila.proceso_id,
      receptorId: fila.receptor_id,
      propietarioId: fila.propietario_id,
    };
  }

  porSujeto(corte: TCorte, sujeto: Sujeto): ObligacionPorSujetoM08 | null {
    const db = this.dbLectura(corte);
    const fila = db
      .prepare(
        `SELECT ob.obligacion_id, op.operacion_id, ob.proceso_id, ob.cliente_id,
                ob.huella_instantanea, ob.receptor_id, ob.propietario_id
         FROM m08_a_obligaciones ob
         JOIN m08_a_operaciones op ON op.obligacion_id = ob.obligacion_id
         WHERE ob.autoridad = ? AND ob.proceso_id = ?`,
      )
      .get(sujeto.autoridad, sujeto.procesoId) as
      | {
          obligacion_id: string;
          operacion_id: string;
          proceso_id: string;
          cliente_id: string;
          huella_instantanea: string;
          receptor_id: string;
          propietario_id: string;
        }
      | undefined;
    if (!fila) return null;
    return {
      obligacionId: fila.obligacion_id,
      operacionId: fila.operacion_id,
      procesoId: fila.proceso_id,
      clienteId: fila.cliente_id,
      huellaInstantanea: fila.huella_instantanea,
      receptor: {
        receptorId: fila.receptor_id,
        propietarioId: fila.propietario_id,
      },
    };
  }

  recuperarPorSujeto(corte: TCorte, sujeto: Sujeto): Referencia | null {
    const existente = this.porSujeto(corte, sujeto);
    if (!existente) return null;
    return {
      obligacionId: existente.obligacionId,
      operacionId: existente.operacionId,
      receptor: existente.receptor,
      estado: "pendiente_de_aplicacion",
    };
  }

  guardarObligacionFijada(scope: TEscritura, entrada: NuevaObligacionInicioM08): void {
    const db = this.dbEscritura(scope);
    db.prepare(
      `INSERT INTO m08_a_obligaciones (
        obligacion_id, autoridad, proceso_id, retencion_id, condiciones_version,
        huella_instantanea, cliente_id, propietario_id, receptor_id, categoria,
        moneda, modo_pago, opcion, total_centimos, adelanto_centimos, requerido_centimos
      ) VALUES (?, 'M05', ?, ?, ?, ?, ?, ?, ?, 'gras', 'PEN', ?, ?, ?, ?, ?)`,
    ).run(
      entrada.obligacionId,
      entrada.procesoId,
      entrada.retencionId,
      entrada.condicionesVersion,
      entrada.huellaInstantanea,
      entrada.clienteId,
      entrada.propietarioId,
      entrada.receptorId,
      entrada.modoPago,
      entrada.opcion,
      entrada.totalCentimos,
      entrada.adelantoCentimos,
      entrada.requeridoCentimos,
    );

    db.prepare(
      `INSERT INTO m08_a_operaciones (operacion_id, obligacion_id, proceso_id, fijada_en_ms)
       VALUES (?, ?, ?, ?)`,
    ).run(entrada.operacionId, entrada.obligacionId, entrada.procesoId, entrada.fijadaEnMs);

    db.prepare(
      `INSERT INTO m08_a_idempotencia_inicio (
        perfil, actor_id, rol, comando, clave_interna, version_canon,
        huella, operacion_id, obligacion_id, proceso_id
      ) VALUES ('https', ?, 'cliente', 'fijar_obligacion_inicio', ?, 2, ?, ?, ?, ?)`,
    ).run(
      entrada.clienteId,
      entrada.claveInterna,
      entrada.huellaFijacion,
      entrada.operacionId,
      entrada.obligacionId,
      entrada.procesoId,
    );

    db.prepare(
      `INSERT INTO m08_a_historial_inicio (operacion_id, actor_id, registrada_en_ms, causa)
       VALUES (?, ?, ?, 'obligacion_fijada')`,
    ).run(entrada.operacionId, entrada.clienteId, entrada.fijadaEnMs);
  }

  private dbLectura(corte: TCorte): DatabaseSync {
    if (!corte || typeof corte !== "object") {
      throw new ErrorFinanciero("invalido");
    }
    return this.resolverDb(corte, false);
  }

  private dbEscritura(scope: TEscritura): DatabaseSync {
    if (!scope || typeof scope !== "object") {
      throw new ErrorFinanciero("invalido");
    }
    const db = this.resolverDb(scope, true);
    if (!db.isTransaction) {
      throw new ErrorFinanciero("invalido");
    }
    return db;
  }
}
