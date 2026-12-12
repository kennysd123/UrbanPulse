import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import type {
  FilaFotografia, MotivoLimpieza, ObligacionLimpieza, ProveedorAlmacen, RepositorioFotografias,
} from "../aplicacion/puertos.js";

type Registro = Record<string, unknown>;

function fila(r: Registro): FilaFotografia {
  return {
    id: String(r.id), galeria: String(r.galeria), establecimientoId: String(r.establecimiento_id),
    recursoId: r.recurso_id === null ? null : String(r.recurso_id),
    estado: r.estado as FilaFotografia["estado"], proveedor: r.proveedor as ProveedorAlmacen,
    clavePrincipal: String(r.clave_principal), claveMiniatura: String(r.clave_miniatura),
    ancho: Number(r.ancho), alto: Number(r.alto), bytes: Number(r.bytes),
    anchoMiniatura: Number(r.ancho_miniatura), altoMiniatura: Number(r.alto_miniatura), bytesMiniatura: Number(r.bytes_miniatura),
    formatoOrigen: r.formato_origen as FilaFotografia["formatoOrigen"], bytesOrigen: Number(r.bytes_origen),
    huellaOrigen: String(r.huella_origen), orden: r.orden === null ? null : Number(r.orden), portada: Number(r.portada) === 1,
    reemplazaId: r.reemplaza_id === null ? null : String(r.reemplaza_id),
    claveIdempotencia: r.clave_idempotencia === null ? null : String(r.clave_idempotencia),
    creadaPor: String(r.creada_por), creadaEn: Number(r.creada_en),
  };
}

/** Espera creciente de una limpieza fallida: 1, 2, 4… minutos, hasta una hora. */
function espera(intentos: number): number {
  return Math.min(3_600_000, 60_000 * 2 ** Math.min(intentos, 6));
}

/** Persistencia SQLite (v10) de las galerías. Toda escritura ocurre dentro de `escribir` (BEGIN IMMEDIATE). */
export class RepositorioFotografiasSql implements RepositorioFotografias {
  constructor(private readonly db: DatabaseSync) {}

  leer<T>(consulta: () => T): T {
    if (this.db.isTransaction) return consulta();
    this.db.exec("BEGIN");
    try {
      const resultado = consulta();
      this.db.exec("COMMIT");
      return resultado;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw error;
    }
  }

  escribir<T>(efecto: () => T): T {
    return this.db.isTransaction ? efecto() : enEscritura(this.db, efecto);
  }

  listar(galeria: string): FilaFotografia[] {
    return this.db.prepare(`SELECT * FROM multimedia_fotografias WHERE galeria=? AND estado='disponible' ORDER BY orden`)
      .all(galeria).map(fila);
  }

  buscar(id: string): FilaFotografia | undefined {
    const r = this.db.prepare("SELECT * FROM multimedia_fotografias WHERE id=?").get(id);
    return r ? fila(r) : undefined;
  }

  ocupadas(galeria: string): number {
    return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM multimedia_fotografias WHERE galeria=?
      AND (estado='disponible' OR (estado='pendiente' AND reemplaza_id IS NULL))`).get(galeria)?.n ?? 0);
  }

  cargasEnCurso(galeria: string): number {
    return Number(this.db.prepare("SELECT COUNT(*) AS n FROM multimedia_fotografias WHERE galeria=? AND estado='pendiente'")
      .get(galeria)?.n ?? 0);
  }

  porIdempotencia(galeria: string, clave: string): FilaFotografia | undefined {
    const r = this.db.prepare(`SELECT * FROM multimedia_fotografias WHERE galeria=? AND clave_idempotencia=?
      AND estado IN ('pendiente','disponible')`).get(galeria, clave);
    return r ? fila(r) : undefined;
  }

  insertarPendiente(f: FilaFotografia): void {
    this.db.prepare(`INSERT INTO multimedia_fotografias (id, galeria, establecimiento_id, recurso_id, estado, proveedor,
      clave_principal, clave_miniatura, tipo_contenido, ancho, alto, bytes, ancho_miniatura, alto_miniatura, bytes_miniatura,
      formato_origen, bytes_origen, huella_origen, orden, portada, reemplaza_id, clave_idempotencia, creada_por, creada_en)
      VALUES (?, ?, ?, ?, 'pendiente', ?, ?, ?, 'image/webp', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?, ?)`)
      .run(f.id, f.galeria, f.establecimientoId, f.recursoId, f.proveedor, f.clavePrincipal, f.claveMiniatura,
        f.ancho, f.alto, f.bytes, f.anchoMiniatura, f.altoMiniatura, f.bytesMiniatura, f.formatoOrigen, f.bytesOrigen,
        f.huellaOrigen, f.reemplazaId, f.claveIdempotencia, f.creadaPor, f.creadaEn);
  }

  publicar(id: string, ahora: number): FilaFotografia | undefined {
    const actual = this.buscar(id);
    if (!actual || actual.estado !== "pendiente") return undefined;
    const siguiente = Number(this.db.prepare(`SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM multimedia_fotografias
      WHERE galeria=? AND estado='disponible'`).get(actual.galeria)?.n);
    const sinPortada = !this.db.prepare("SELECT 1 FROM multimedia_fotografias WHERE galeria=? AND portada=1").get(actual.galeria);
    this.db.prepare(`UPDATE multimedia_fotografias SET estado='disponible', orden=?, portada=?, disponible_en=?
      WHERE id=? AND estado='pendiente'`).run(siguiente, Number(sinPortada), ahora, id);
    return this.buscar(id);
  }

  sustituir(nuevaId: string, anteriorId: string, actor: string, ahora: number): FilaFotografia | undefined {
    const nueva = this.buscar(nuevaId);
    const anterior = this.buscar(anteriorId);
    if (!nueva || nueva.estado !== "pendiente" || !anterior || anterior.estado !== "disponible"
      || anterior.galeria !== nueva.galeria) return undefined;
    this.db.prepare(`UPDATE multimedia_fotografias SET estado='eliminada', orden=NULL, portada=0, baja_por=?, baja_en=?,
      motivo_baja='reemplazo' WHERE id=?`).run(actor, ahora, anteriorId);
    this.registrarLimpieza(anterior, "reemplazo", ahora);
    this.db.prepare(`UPDATE multimedia_fotografias SET estado='disponible', orden=?, portada=?, disponible_en=? WHERE id=?`)
      .run(anterior.orden, Number(anterior.portada), ahora, nuevaId);
    return this.buscar(nuevaId);
  }

  marcarFallida(id: string, motivo: MotivoLimpieza, ahora: number): void {
    const actual = this.buscar(id);
    if (!actual || actual.estado !== "pendiente") return;
    this.db.prepare(`UPDATE multimedia_fotografias SET estado='fallida', baja_en=?, motivo_baja=? WHERE id=? AND estado='pendiente'`)
      .run(ahora, motivo, id);
    this.registrarLimpieza(actual, motivo, ahora);
  }

  eliminar(id: string, actor: string, ahora: number): void {
    const actual = this.buscar(id);
    if (!actual || actual.estado !== "disponible") throw new Error("Fotografía no disponible");
    this.db.prepare(`UPDATE multimedia_fotografias SET estado='eliminada', orden=NULL, portada=0, baja_por=?, baja_en=?,
      motivo_baja='eliminacion' WHERE id=? AND estado='disponible'`).run(actor, ahora, id);
    this.registrarLimpieza(actual, "eliminacion", ahora);
    const restantes = this.listar(actual.galeria).map(f => f.id);
    this.renumerar(restantes);
    // Regla determinista: si se eliminó la portada, pasa a serlo la primera del orden restante.
    if (actual.portada && restantes.length) {
      this.db.prepare("UPDATE multimedia_fotografias SET portada=1 WHERE id=?").run(restantes[0]);
    }
  }

  organizar(galeria: string, orden: readonly string[] | undefined, portadaId: string | undefined, actor: string, ahora: number): void {
    if (orden) this.renumerar(orden);
    if (portadaId) {
      this.db.prepare("UPDATE multimedia_fotografias SET portada=0 WHERE galeria=? AND portada=1 AND id<>?").run(galeria, portadaId);
      this.db.prepare("UPDATE multimedia_fotografias SET portada=1 WHERE id=? AND estado='disponible'").run(portadaId);
    }
    this.db.prepare(`UPDATE multimedia_fotografias SET actualizada_por=?, actualizada_en=? WHERE galeria=? AND estado='disponible'`)
      .run(actor, ahora, galeria);
  }

  /**
   * Dos fases para respetar el índice único de orden en cada sentencia: primero valores fuera de rango (desplazados,
   * siempre positivos por la restricción CHECK) y luego los definitivos 1..n.
   */
  private renumerar(ids: readonly string[]): void {
    const actualizar = this.db.prepare("UPDATE multimedia_fotografias SET orden=? WHERE id=? AND estado='disponible'");
    const desplazamiento = 1_000_000;
    ids.forEach((id, i) => actualizar.run(desplazamiento + i + 1, id));
    ids.forEach((id, i) => actualizar.run(i + 1, id));
  }

  private registrarLimpieza(f: FilaFotografia, motivo: MotivoLimpieza, ahora: number): void {
    const insertar = this.db.prepare(`INSERT INTO multimedia_limpiezas (clave, proveedor, fotografia_id, motivo, creada_en,
      intentos, proximo_intento) VALUES (?, ?, ?, ?, ?, 0, ?) ON CONFLICT(clave) DO NOTHING`);
    insertar.run(f.clavePrincipal, f.proveedor, f.id, motivo, ahora, ahora);
    insertar.run(f.claveMiniatura, f.proveedor, f.id, motivo, ahora, ahora);
  }

  portadas(establecimientoIds: readonly string[], proveedor: ProveedorAlmacen): Map<string, FilaFotografia> {
    const resultado = new Map<string, FilaFotografia>();
    if (!establecimientoIds.length) return resultado;
    const marcas = establecimientoIds.map(() => "?").join(",");
    const filas = this.db.prepare(`SELECT * FROM multimedia_fotografias WHERE recurso_id IS NULL AND portada=1
      AND estado='disponible' AND proveedor=? AND establecimiento_id IN (${marcas})`).all(proveedor, ...establecimientoIds);
    for (const r of filas) resultado.set(String(r.establecimiento_id), fila(r));
    return resultado;
  }

  pendientesVencidas(antesDe: number): string[] {
    return this.db.prepare("SELECT id FROM multimedia_fotografias WHERE estado='pendiente' AND creada_en < ? ORDER BY creada_en LIMIT 100")
      .all(antesDe).map(r => String(r.id));
  }

  limpiezasPendientes(proveedor: ProveedorAlmacen, ahora: number, maximo: number): ObligacionLimpieza[] {
    return this.db.prepare(`SELECT clave, proveedor, fotografia_id, intentos FROM multimedia_limpiezas
      WHERE resuelta_en IS NULL AND proveedor=? AND proximo_intento <= ? ORDER BY proximo_intento, clave LIMIT ?`)
      .all(proveedor, ahora, maximo).map(r => ({ clave: String(r.clave), proveedor: r.proveedor as ProveedorAlmacen,
        fotografiaId: String(r.fotografia_id), intentos: Number(r.intentos) }));
  }

  claveEnUso(clave: string): boolean {
    return Boolean(this.db.prepare(`SELECT 1 FROM multimedia_fotografias WHERE (clave_principal=? OR clave_miniatura=?)
      AND estado IN ('pendiente','disponible')`).get(clave, clave));
  }

  resolverLimpieza(clave: string, ahora: number): void {
    this.db.prepare("UPDATE multimedia_limpiezas SET resuelta_en=? WHERE clave=? AND resuelta_en IS NULL").run(ahora, clave);
  }

  aplazarLimpieza(clave: string, ahora: number, error: string): void {
    const actual = this.db.prepare("SELECT intentos FROM multimedia_limpiezas WHERE clave=?").get(clave);
    const intentos = Number(actual?.intentos ?? 0) + 1;
    this.db.prepare(`UPDATE multimedia_limpiezas SET intentos=?, proximo_intento=?, ultimo_error=? WHERE clave=? AND resuelta_en IS NULL`)
      .run(intentos, ahora + espera(intentos), error.slice(0, 64), clave);
  }
}
