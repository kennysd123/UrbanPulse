import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import { ContencionCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";
import type { ClaveCf01, FiltrosOcupacionCf01, OcupacionCf01, PuertoOcupacionCf01, ResultadoCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";

// La última revisión gobierna efectos futuros. Las anteriores siguen disponibles para auditoría.
const actual = "NOT EXISTS (SELECT 1 FROM cf01_ocupaciones n WHERE n.id=o.id AND n.revision>o.revision)";

export class RepositorioOcupacionCf01 implements PuertoOcupacionCf01 {
  constructor(private readonly db: DatabaseSync) {}

  leer<T>(efecto: () => T): T {
    this.db.exec("BEGIN");
    try {
      return efecto();
    } finally {
      this.db.exec("ROLLBACK");
    }
  }

  escribir<T>(efecto: () => T): T {
    try {
      return enEscritura(this.db, efecto);
    } catch (error) {
      const codigo = (error as { errcode?: number })?.errcode;
      if (typeof codigo === "number" && (codigo & 255) === 5) throw new ContencionCf01("Espera SQLite agotada", { cause: error });
      throw error;
    }
  }

  anterior({ actor, establecimientoId, comando, clave }: ClaveCf01) {
    const fila = this.db.prepare("SELECT peticion,respuesta FROM cf01_idempotencia WHERE actor=? AND establecimiento_id=? AND comando=? AND clave=?")
      .get(actor, establecimientoId, comando, clave);
    if (fila) return { peticion: String(fila.peticion), respuesta: JSON.parse(String(fila.respuesta)) as ResultadoCf01 };
  }

  registrarResultado({ actor, establecimientoId, comando, clave }: ClaveCf01, peticion: string, resultado: ResultadoCf01): void {
    this.db.prepare("INSERT INTO cf01_idempotencia VALUES (?,?,?,?,?,?)")
      .run(actor, establecimientoId, comando, clave, peticion, JSON.stringify(resultado));
  }

  listar(id: string, inicio: number, fin: number, filtros: FiltrosOcupacionCf01) {
    const recurso = filtros.recursoId ?? null;
    const tipo = filtros.tipo ?? null;
    return this.db.prepare(`SELECT o.datos, ${actual} AS actual FROM cf01_ocupaciones o
      WHERE establecimiento_id=? AND inicio<? AND fin>? AND (? IS NULL OR recurso_id=?)
        AND (? IS NULL OR json_extract(datos,'$.tipo')=?)
      ORDER BY o.inicio,o.id,o.revision LIMIT ? OFFSET ?`)
      .all(id, fin, inicio, recurso, recurso, tipo, tipo, filtros.limite + 1, filtros.cursor)
      .map(fila => ({ ocupacion: JSON.parse(String(fila.datos)) as OcupacionCf01, actual: fila.actual === 1 }));
  }

  actual(id: string, ocupacionId: string) {
    const fila = this.db.prepare("SELECT datos FROM cf01_ocupaciones WHERE establecimiento_id=? AND id=? ORDER BY revision DESC LIMIT 1")
      .get(id, ocupacionId);
    if (fila) return JSON.parse(String(fila.datos)) as OcupacionCf01;
  }

  interfiere(id: string, unidades: readonly string[], inicio: number, fin: number, excepto?: string): boolean {
    return this.db.prepare(`SELECT 1 FROM cf01_ocupaciones o JOIN cf01_ocupacion_unidades u
      ON u.ocupacion_id=o.id AND u.revision=o.revision
      WHERE o.establecimiento_id=? AND o.estado='vigente' AND o.inicio<? AND o.fin>?
        AND (? IS NULL OR o.id<>?) AND u.unidad_id IN (SELECT value FROM json_each(?)) AND ${actual} LIMIT 1`)
      .get(id, fin, inicio, excepto ?? null, excepto ?? null, JSON.stringify(unidades)) !== undefined;
  }

  compromete(id: string, desde: number): boolean {
    return this.db.prepare(`SELECT 1 FROM cf01_ocupaciones o WHERE o.establecimiento_id=?
      AND o.estado='vigente' AND o.fin>? AND ${actual} LIMIT 1`).get(id, desde) !== undefined;
  }

  abarcaHasta(id: string, instante: number): number | undefined {
    const fin = this.db.prepare(`SELECT MAX(o.fin) AS fin FROM cf01_ocupaciones o WHERE o.establecimiento_id=?
      AND o.estado='vigente' AND o.inicio<? AND o.fin>? AND ${actual}`).get(id, instante, instante)?.fin;
    return fin === null || fin === undefined ? undefined : Number(fin);
  }

  guardar(id: string, ocupacion: OcupacionCf01, unidades: readonly string[], actor: string): void {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    this.db.prepare("INSERT INTO cf01_ocupaciones VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(
      ocupacion.id, ocupacion.revision, id, ocupacion.revisionEspacial, ocupacion.recursoId,
      ocupacion.periodo.inicio, ocupacion.periodo.fin, ocupacion.estado, ocupacion.efectivaEn, actor, JSON.stringify(ocupacion));
    const miembro = this.db.prepare("INSERT INTO cf01_ocupacion_unidades VALUES (?,?,?,?)");
    for (const unidad of unidades) miembro.run(id, ocupacion.id, ocupacion.revision, unidad);
  }
}
