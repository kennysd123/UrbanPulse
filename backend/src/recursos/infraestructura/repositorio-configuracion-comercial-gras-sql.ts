// Adaptador SQLite de M03 para específicos comerciales de gras, relación recurso/establecimiento y
// configuración espacial versionada (cf01_espacio). Solo alta: las revisiones anteriores se preservan.

import type { DatabaseSync } from "node:sqlite";
import type { Corte, Escritura, VerificadorCortes } from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import { enteroEnRango } from "../../establecimientos/dominio/politica-comercial-gras.js";
import type { AlmacenConfiguracionM03, RecursoComercial } from "../aplicacion/configuracion-comercial-gras.js";
import {
  interpretarEspecificosPersistidos, type RevisionConfiguracion, type RevisionEspacial,
} from "../dominio/configuracion-comercial-gras.js";

const VERSION_DOCUMENTO = 1;

function proyectarRevision(fila: Record<string, unknown>): RevisionConfiguracion {
  const { revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms } = fila;
  if (!enteroEnRango(revision, 1, Number.MAX_SAFE_INTEGER) || !enteroEnRango(desde_ms, 0, Number.MAX_SAFE_INTEGER)
    || hasta_ms !== null || typeof actor_id !== "string" || !enteroEnRango(registrada_en_ms, 0, Number.MAX_SAFE_INTEGER)
    || typeof especificos_json !== "string") throw new Error("Configuración persistida inválida");
  const documento = JSON.parse(especificos_json) as Record<string, unknown>;
  const especificos = documento?.v === VERSION_DOCUMENTO && Object.keys(documento).length === 4
    ? interpretarEspecificosPersistidos({ modalidadPago: documento.modalidadPago, adelanto: documento.adelanto,
      franjas: documento.franjas }) : undefined;
  if (!especificos) throw new Error("Configuración persistida inválida");
  return { revision, desdeMs: desde_ms, especificos, actorId: actor_id, registradaEnMs: registrada_en_ms };
}

function proyectarEspacio(fila: Record<string, unknown>): RevisionEspacial {
  const { revision, desde, asignaciones } = fila;
  if (!enteroEnRango(revision, 1, Number.MAX_SAFE_INTEGER) || !enteroEnRango(desde, 0, Number.MAX_SAFE_INTEGER)
    || typeof asignaciones !== "string") throw new Error("Espacio persistido inválido");
  const lista = JSON.parse(asignaciones) as unknown;
  if (!Array.isArray(lista) || lista.some(a => !a || typeof a.recursoId !== "string" || !Array.isArray(a.unidades)
    || a.unidades.some((u: unknown) => typeof u !== "string"))) throw new Error("Espacio persistido inválido");
  return { revision, desde, asignaciones: lista.map(a => ({ recursoId: a.recursoId as string, unidades: [...a.unidades as string[]] })) };
}

export class RepositorioConfiguracionComercialGrasSql implements AlmacenConfiguracionM03 {
  constructor(private readonly db: DatabaseSync, private readonly verificador: VerificadorCortes) {}

  recurso(corte: Corte, recursoId: string): RecursoComercial | null {
    this.verificador.exigirCorte(corte);
    const fila = this.db.prepare("SELECT id, establecimiento_id, modalidad, activo FROM recursos WHERE id = ?").get(recursoId);
    if (!fila || typeof fila.id !== "string" || typeof fila.establecimiento_id !== "string"
      || typeof fila.modalidad !== "string" || (fila.activo !== 0 && fila.activo !== 1)) return null;
    return { recursoId: fila.id, establecimientoId: fila.establecimiento_id, modalidad: fila.modalidad, activo: fila.activo === 1 };
  }

  configuraciones(corte: Corte, recursoId: string): readonly RevisionConfiguracion[] {
    this.verificador.exigirCorte(corte);
    const revisiones = this.db.prepare(`SELECT revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms
      FROM m03_a_configuraciones_gras WHERE recurso_id = ? ORDER BY revision`).all(recursoId).map(proyectarRevision);
    revisiones.forEach((r, i) => {
      if (r.revision !== i + 1 || (i > 0 && r.desdeMs <= revisiones[i - 1].desdeMs)) throw new Error("Historial M03 incoherente");
    });
    return revisiones;
  }

  espacio(corte: Corte, establecimientoId: string): readonly RevisionEspacial[] {
    this.verificador.exigirCorte(corte);
    return this.db.prepare("SELECT revision, desde, asignaciones FROM cf01_espacio WHERE establecimiento_id = ? ORDER BY revision")
      .all(establecimientoId).map(proyectarEspacio);
  }

  registrarConfiguracion(scope: Escritura, recursoId: string, revision: RevisionConfiguracion): void {
    this.verificador.exigirEscritura(scope);
    const e = revision.especificos;
    const documento = { v: VERSION_DOCUMENTO, modalidadPago: e.modalidadPago, adelanto: e.adelanto, franjas: e.franjas };
    this.db.prepare(`INSERT INTO m03_a_configuraciones_gras
      (recurso_id, revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms)
      VALUES (?, ?, ?, NULL, ?, ?, ?)`).run(recursoId, revision.revision, revision.desdeMs,
      JSON.stringify(documento), revision.actorId, revision.registradaEnMs);
  }
}
