// Adaptador SQLite de M02 para titularidad y política comercial de gras.
// Escritura de solo alta: cada revisión conserva su fila; la vigencia [desde, siguiente) se deriva
// en lectura, por lo que hasta_ms permanece NULL y ninguna edición reescribe historia.

import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type {
  AlmacenPoliticaM02, ControlAmbito, Corte, Escritura, FichaComercial, Titularidad, VerificadorCortes,
} from "../aplicacion/politica-comercial-gras.js";
import {
  enteroEnRango, interpretarPoliticaPersistida, type RevisionPolitica,
} from "../dominio/politica-comercial-gras.js";
import { tieneEstadoAdministrativo } from "./estado-administrativo-sql.js";

const VERSION_DOCUMENTO = 1;

/**
 * Frontera local del carril para casos de uso autónomos de M02/M03. Emite capacidades opacas por
 * transacción y las revoca al terminar; la marca de tipo no basta para operar.
 * A4 puede sustituirla por la frontera común al componer el inicio integrado.
 */
export class AmbitoComercialSqlite implements ControlAmbito, VerificadorCortes {
  private readonly lecturas = new WeakSet<object>();
  private readonly escrituras = new WeakSet<object>();

  constructor(private readonly db: DatabaseSync) {}

  leer<T>(operacion: (corte: Corte) => T): T {
    return this.ejecutar("BEGIN DEFERRED", false, operacion as (corte: Escritura) => T);
  }

  escribir<T>(operacion: (scope: Escritura) => T): T {
    return this.ejecutar("BEGIN IMMEDIATE", true, operacion);
  }

  exigirCorte(corte: Corte): void {
    if (!this.lecturas.has(corte) || !this.db.isOpen || !this.db.isTransaction) throw new Error("Corte no vigente");
  }

  exigirEscritura(scope: Escritura): void {
    if (!this.escrituras.has(scope) || !this.db.isOpen || !this.db.isTransaction) throw new Error("Escritura no vigente");
  }

  private ejecutar<T>(inicio: string, escritura: boolean, operacion: (scope: Escritura) => T): T {
    if (this.db.isTransaction) throw new Error("Frontera anidada no permitida");
    this.db.exec(inicio);
    const capacidad = Object.freeze(Object.create(null)) as Escritura;
    this.lecturas.add(capacidad);
    if (escritura) this.escrituras.add(capacidad);
    try {
      const resultado = operacion(capacidad);
      this.db.exec("COMMIT");
      return resultado;
    } catch (error) {
      try {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
      } catch {
        this.db.close();
      }
      throw error;
    } finally {
      this.lecturas.delete(capacidad);
      this.escrituras.delete(capacidad);
    }
  }
}

/** Huella opaca de la fila de titularidad: cambia con titular, referencia, origen, actor o fecha. */
export function revisionTitularDe(fila: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(["urbanpulse.gras.m02.titular", 1,
    fila.establecimiento_id, fila.titular_id, fila.referencia, fila.origen, fila.actor, fila.fecha]), "utf8").digest("hex");
}

function proyectarRevision(fila: Record<string, unknown>): RevisionPolitica {
  const { revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms } = fila;
  if (!enteroEnRango(revision, 1, Number.MAX_SAFE_INTEGER) || !enteroEnRango(desde_ms, 0, Number.MAX_SAFE_INTEGER)
    || hasta_ms !== null || typeof actor_id !== "string" || !enteroEnRango(registrada_en_ms, 0, Number.MAX_SAFE_INTEGER)
    || typeof politica_json !== "string") throw new Error("Política persistida inválida");
  const documento = JSON.parse(politica_json) as Record<string, unknown>;
  const politica = documento?.v === VERSION_DOCUMENTO
    ? interpretarPoliticaPersistida({ modalidadPago: documento.modalidadPago, adelanto: documento.adelanto,
      franjas: documento.franjas }) : undefined;
  if (!politica || typeof documento.revisionTitular !== "string" || !/^[a-f0-9]{64}$/.test(documento.revisionTitular)
    || Object.keys(documento).length !== 5) throw new Error("Política persistida inválida");
  return { revision, desdeMs: desde_ms, politica, actorId: actor_id, registradaEnMs: registrada_en_ms,
    revisionTitular: documento.revisionTitular };
}

export class RepositorioPoliticaComercialGrasSql implements AlmacenPoliticaM02 {
  constructor(private readonly db: DatabaseSync, private readonly verificador: VerificadorCortes) {}

  titular(corte: Corte, establecimientoId: string): Titularidad | null {
    this.verificador.exigirCorte(corte);
    const fila = this.db.prepare(`SELECT establecimiento_id, titular_id, referencia, origen, actor, fecha
      FROM establecimientos_titularidad WHERE establecimiento_id = ?`).get(establecimientoId);
    if (!fila || typeof fila.titular_id !== "string") return null;
    return { propietarioId: fila.titular_id, revisionTitular: revisionTitularDe(fila) };
  }

  establecimiento(corte: Corte, establecimientoId: string): FichaComercial | null {
    this.verificador.exigirCorte(corte);
    // D-04 (ADM01): una ficha suspendida se proyecta como no publicada; CF02 y M05 rechazan selecciones nuevas en
    // el mismo corte transaccional, mientras el titular conserva su gestión, historial y agenda.
    const fila = tieneEstadoAdministrativo(this.db)
      ? this.db.prepare(`SELECT e.categoria, CASE WHEN a.estado = 'suspendido' THEN 'suspendido' ELSE e.estado END AS estado
        FROM establecimientos e LEFT JOIN establecimientos_estado_administrativo a ON a.establecimiento_id = e.id
        WHERE e.id = ?`).get(establecimientoId)
      : this.db.prepare("SELECT categoria, estado FROM establecimientos WHERE id = ?").get(establecimientoId);
    if (!fila || typeof fila.categoria !== "string" || typeof fila.estado !== "string") return null;
    return { categoria: fila.categoria, estadoPublicacion: fila.estado };
  }

  politicas(corte: Corte, establecimientoId: string): readonly RevisionPolitica[] {
    this.verificador.exigirCorte(corte);
    const revisiones = this.db.prepare(`SELECT revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms
      FROM m02_a_politicas_gras WHERE establecimiento_id = ? ORDER BY revision`).all(establecimientoId).map(proyectarRevision);
    revisiones.forEach((r, i) => {
      if (r.revision !== i + 1 || (i > 0 && r.desdeMs <= revisiones[i - 1].desdeMs)) throw new Error("Historial M02 incoherente");
    });
    return revisiones;
  }

  registrarPolitica(scope: Escritura, establecimientoId: string, revision: RevisionPolitica): void {
    this.verificador.exigirEscritura(scope);
    const documento = { v: VERSION_DOCUMENTO, modalidadPago: revision.politica.modalidadPago,
      adelanto: revision.politica.adelanto, franjas: revision.politica.franjas, revisionTitular: revision.revisionTitular };
    this.db.prepare(`INSERT INTO m02_a_politicas_gras
      (establecimiento_id, revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms)
      VALUES (?, ?, ?, NULL, ?, ?, ?)`).run(establecimientoId, revision.revision, revision.desdeMs,
      JSON.stringify(documento), revision.actorId, revision.registradaEnMs);
  }
}
