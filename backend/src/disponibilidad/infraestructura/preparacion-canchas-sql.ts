// DH-UX02-02 · Adaptador SQLite de las canchas (M03) y de los requisitos de publicación (M02/M03/M04/OBS01)
// para la operación compuesta. Se ejecuta dentro de la transacción del repositorio CF01: no abre transacciones.

import type { DatabaseSync } from "node:sqlite";
import type { CanchaEstablecimiento, PuertoCanchasEstablecimiento, PuertoPreparacionCanchas } from "../aplicacion/configuracion-canchas.js";
import type { RepositorioRecursosHttps } from "../../recursos/infraestructura/repositorio-recursos-https.js";

export class PreparacionCanchasSql implements PuertoCanchasEstablecimiento, PuertoPreparacionCanchas {
  constructor(
    private readonly db: DatabaseSync,
    private readonly recursos: RepositorioRecursosHttps,
    private readonly validacion: (establecimientoId: string, ahora: number) => boolean,
  ) {}

  canchas(establecimientoId: string): readonly CanchaEstablecimiento[] {
    return this.db.prepare(`SELECT id, nombre, activo FROM recursos
      WHERE establecimiento_id = ? AND modalidad = 'gras_sintetico' ORDER BY id COLLATE BINARY`).all(establecimientoId)
      .map(f => ({ recursoId: String(f.id), nombre: String(f.nombre), activo: f.activo === 1 }));
  }

  crear(establecimientoId: string, recursoId: string, nombre: string): void {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    this.recursos.insertar({ recursoId, establecimientoId, nombre, modalidad: "gras_sintetico", activo: false });
  }

  activar(establecimientoId: string, recursoId: string): void {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    this.recursos.activar(establecimientoId, recursoId);
  }

  horarioRegistrado(establecimientoId: string): boolean {
    return this.db.prepare("SELECT 1 FROM disponibilidad_selector WHERE establecimiento_id = ?").get(establecimientoId) !== undefined;
  }

  politicaRegistrada(establecimientoId: string): boolean {
    return this.tabla("m02_a_politicas_gras")
      && this.db.prepare("SELECT 1 FROM m02_a_politicas_gras WHERE establecimiento_id = ? LIMIT 1").get(establecimientoId) !== undefined;
  }

  configuracionComercial(recursoId: string): "heredada" | "propia" {
    return this.tabla("m03_a_configuraciones_gras")
      && this.db.prepare("SELECT 1 FROM m03_a_configuraciones_gras WHERE recurso_id = ? LIMIT 1").get(recursoId) !== undefined
      ? "propia" : "heredada";
  }

  validacionTecnica(establecimientoId: string, ahora: number): boolean {
    try {
      return this.validacion(establecimientoId, ahora);
    } catch {
      return false;
    }
  }

  private tabla(nombre: string): boolean {
    return this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(nombre) !== undefined;
  }
}
