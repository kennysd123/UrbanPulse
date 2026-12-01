import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { interpretarFechaPublica } from "../../disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.js";
import {
  compararPuntos, cruzan, type IntervaloBloque, type PuntoCivil, type PuertoRevisionBloquesPiloto,
} from "../aplicacion/revisar-bloques-cancha-demo.js";

export const CLASES_PILOTO = ["compromiso-confirmado", "compromiso-externo", "restriccion-operativa",
  "efecto-de-recurso-relacionado", "tiempo-operativo"] as const;
export type EfectoPiloto = { id: string; recursoId: string; clase: typeof CLASES_PILOTO[number]; periodo: IntervaloBloque };
export type ReferenciaPiloto = { id: string; recursoId: string; fecha: string; revision: string; bloqueId: string | null };

export type ManifiestoPiloto = {
  ventana: IntervaloBloque;
  espacios: { recursoId: string; relacion: "propio" | "independiente" | "compartido" | "indeterminado" }[];
  inventarios: Partial<Record<typeof CLASES_PILOTO[number], EfectoPiloto[]>>;
  referencias?: ReferenciaPiloto[];
};

export const DDL_REVISION_BLOQUES_PILOTO = `
CREATE TABLE demo_rf09d_revision_vigente (
  recurso_id TEXT NOT NULL, fecha TEXT NOT NULL, revision TEXT NOT NULL,
  PRIMARY KEY (recurso_id, fecha),
  FOREIGN KEY (recurso_id, fecha, revision)
    REFERENCES demo_configuraciones_cancha(recurso_id, fecha_inicio, revision) ON DELETE RESTRICT
) STRICT;
CREATE TABLE demo_rf09d_manifiesto (
  recurso_id TEXT NOT NULL REFERENCES demo_recursos_establecimiento(recurso_id),
  fecha TEXT NOT NULL, corte_id TEXT NOT NULL REFERENCES demo_cortes_sinteticos_cancha(corte_id),
  fuente_configuracion TEXT NOT NULL, concesion_base TEXT NOT NULL REFERENCES demo_concesiones_sinteticas_cancha(concesion_id),
  vigente_desde INTEGER NOT NULL, vigente_hasta INTEGER NOT NULL CHECK(vigente_hasta > vigente_desde),
  declaracion TEXT NOT NULL CHECK(json_valid(declaracion)),
  PRIMARY KEY(recurso_id, fecha)
) STRICT;
CREATE TABLE demo_rf09d_efecto (
  id TEXT PRIMARY KEY, recurso_id TEXT NOT NULL REFERENCES demo_recursos_establecimiento(recurso_id),
  datos TEXT NOT NULL CHECK(json_valid(datos))
) STRICT;
CREATE TABLE demo_rf09d_espacio (
  recurso_id TEXT PRIMARY KEY REFERENCES demo_recursos_establecimiento(recurso_id),
  relacion TEXT NOT NULL CHECK(relacion IN ('propio','independiente','compartido','indeterminado'))
) STRICT;
CREATE TABLE demo_rf09d_referencia (
  id TEXT PRIMARY KEY, recurso_id TEXT NOT NULL, fecha TEXT NOT NULL, revision TEXT NOT NULL, bloque_id TEXT,
  FOREIGN KEY (recurso_id, fecha, revision)
    REFERENCES demo_configuraciones_cancha(recurso_id, fecha_inicio, revision) ON DELETE RESTRICT,
  FOREIGN KEY (recurso_id, fecha, revision, bloque_id)
    REFERENCES demo_bloques_configurados_cancha(recurso_id, fecha_inicio, revision, bloque_id) ON DELETE RESTRICT
) STRICT;`;

export function esBaseRevisionBloquesPiloto(db: DatabaseSync): boolean {
  return db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'demo_rf09d_manifiesto'").get() !== undefined;
}

function punto(fecha: unknown, minuto: unknown): PuntoCivil {
  if (typeof fecha !== "string" || !interpretarFechaPublica(fecha) || typeof minuto !== "number" ||
      !Number.isInteger(minuto) || minuto < 0 || minuto > 1439) throw new Error("Extremo civil inválido");
  return { fecha, minuto };
}

function intervalo({ inicio, fin }: IntervaloBloque): IntervaloBloque {
  const resultado = { inicio: punto(inicio.fecha, inicio.minuto), fin: punto(fin.fecha, fin.minuto) };
  if (compararPuntos(resultado.inicio, resultado.fin) >= 0) throw new Error("Intervalo inválido");
  return resultado;
}

export class RepositorioRevisionBloquesPilotoSql implements PuertoRevisionBloquesPiloto {
  constructor(private readonly db: DatabaseSync, private readonly ahora: () => number = Date.now) {}

  evaluar(recurso: string, fecha: string, revision: string, anteriores: readonly IntervaloBloque[],
    propuestos: readonly IntervaloBloque[]) {
    const otros = this.db.prepare(`
      SELECT b.fecha_inicio, b.inicio_minuto, b.fecha_fin, b.fin_minuto
      FROM demo_rf09d_revision_vigente v
      JOIN demo_bloques_configurados_cancha b ON
        (b.recurso_id, b.fecha_inicio, b.revision) = (v.recurso_id, v.fecha, v.revision)
      WHERE v.recurso_id = ? AND v.fecha <> ?
    `).all(recurso, fecha);
    for (const b of otros) {
      const otro = intervalo({ inicio: punto(b.fecha_inicio, b.inicio_minuto), fin: punto(b.fecha_fin, b.fin_minuto) });
      if (propuestos.some(p => cruzan(p, otro))) return "solapamiento_configuracion";
    }

    const fuente = this.db.prepare(`
      SELECT * FROM demo_rf09d_manifiesto WHERE recurso_id = ? AND fecha = ?
    `).get(recurso, fecha);
    if (!fuente) return "cobertura_insuficiente";
    if (typeof fuente.vigente_desde !== "number" || typeof fuente.vigente_hasta !== "number" ||
        typeof fuente.declaracion !== "string") throw new Error("Manifiesto inválido");
    const ahora = this.ahora();
    if (ahora < fuente.vigente_desde || ahora >= fuente.vigente_hasta) return "cobertura_insuficiente";
    const autoridad = this.autoridad(recurso, fecha, revision);
    if (!autoridad) return "fuente_incoherente";

    const manifiesto = JSON.parse(fuente.declaracion) as ManifiestoPiloto;
    const ventana = intervalo(manifiesto.ventana);
    const afectados = [...anteriores, ...propuestos];
    if (afectados.some(p => compararPuntos(p.inicio, ventana.inicio) < 0 || compararPuntos(p.fin, ventana.fin) > 0)) {
      return "cobertura_insuficiente";
    }
    if (!Array.isArray(manifiesto.espacios) || !manifiesto.inventarios) throw new Error("Universo inválido");
    const espaciosPersistidos = this.db.prepare("SELECT recurso_id, relacion FROM demo_rf09d_espacio").all();
    const espacios = new Map(manifiesto.espacios.map(e => [e.recursoId, e.relacion]));
    if (espacios.size !== manifiesto.espacios.length || espacios.size !== espaciosPersistidos.length ||
        espacios.get(recurso) !== "propio" ||
        [...espacios].some(([id, relacion]) =>
          !["propio", "independiente", "compartido", "indeterminado"].includes(relacion) ||
          (id !== recurso && relacion === "propio") ||
          !espaciosPersistidos.some(f => f.recurso_id === id && f.relacion === relacion))) {
      return "fuente_incoherente";
    }
    if ([...espacios.values()].includes("indeterminado")) return "cobertura_insuficiente";
    if (!Array.isArray(manifiesto.referencias) || CLASES_PILOTO.some(c => !Array.isArray(manifiesto.inventarios[c]))) {
      return "cobertura_insuficiente";
    }
    if (Object.keys(manifiesto.inventarios).length !== CLASES_PILOTO.length) return "fuente_incoherente";

    const efectos = this.db.prepare("SELECT id, recurso_id, datos FROM demo_rf09d_efecto").all();
    const esperados = CLASES_PILOTO.flatMap(c => manifiesto.inventarios[c]!.map(e => ({ clase: c, efecto: e })));
    const ids = new Set(esperados.map(({ efecto }) => efecto.id));
    if (ids.size !== esperados.length || efectos.length !== ids.size) return "fuente_incoherente";
    const porId = new Map(efectos.map(e => [e.id, e]));
    for (const { clase, efecto } of esperados) {
      const fila = porId.get(efecto.id);
      if (efecto.clase !== clase || !espacios.has(efecto.recursoId) ||
          !cruzan(intervalo(efecto.periodo), ventana) || fila?.recurso_id !== efecto.recursoId ||
          typeof fila.datos !== "string" || JSON.stringify(JSON.parse(fila.datos)) !== JSON.stringify(efecto)) {
        return "fuente_incoherente";
      }
    }

    const referencias = this.db.prepare(`
      SELECT id, recurso_id AS recursoId, fecha, revision, bloque_id AS bloqueId FROM demo_rf09d_referencia
    `).all();
    if (this.db.prepare("PRAGMA foreign_key_check(demo_rf09d_referencia)").get() ||
        this.db.prepare("PRAGMA foreign_key_check(demo_rf09d_espacio)").get()) {
      throw new Error("Referencias del piloto inválidas");
    }
    const porReferencia = new Map(referencias.map(f => [f.id, f]));
    if (porReferencia.size !== manifiesto.referencias.length ||
        new Set(manifiesto.referencias.map(f => f.id)).size !== manifiesto.referencias.length ||
        manifiesto.referencias.some(f => !espacios.has(f.recursoId) ||
          JSON.stringify(porReferencia.get(f.id)) !== JSON.stringify(f))) return "fuente_incoherente";

    if (manifiesto.referencias.some(f => f.recursoId === recurso && f.fecha === fecha && f.revision === revision) ||
        esperados.some(({ efecto }) => espacios.get(efecto.recursoId) !== "independiente" &&
          afectados.some(p => cruzan(p, efecto.periodo)))) return "compromiso_pertinente";
    if (afectados.some(p => compararPuntos(p.inicio, autoridad.desde) < 0 ||
        compararPuntos(p.fin, autoridad.hasta) > 0)) return "cobertura_insuficiente";
    return undefined;
  }

  private autoridad(recurso: string, fecha: string, revision: string) {
    const fila = this.db.prepare(`
      SELECT c.corte_id AS corte, g.emisor_id AS emisor, g.fuente_id AS fuente,
             g.ambito_fecha_inicio AS desde_fecha, g.ambito_inicio_minuto AS desde_minuto,
             g.ambito_fecha_fin AS hasta_fecha, g.ambito_fin_minuto AS hasta_minuto
      FROM demo_rf09d_manifiesto m
      JOIN demo_cortes_sinteticos_cancha c ON c.corte_id = m.corte_id AND c.activo = 1
      JOIN demo_versiones_corte_sintetico_cancha control ON
        (control.corte_id, control.fuente_id, control.revision) = (c.corte_id, c.fuente_control_id, c.revision_control)
      JOIN demo_versiones_corte_sintetico_cancha v ON v.corte_id = c.corte_id AND v.fuente_id = m.fuente_configuracion
      JOIN demo_concesiones_sinteticas_cancha g ON g.concesion_id = m.concesion_base
      WHERE m.recurso_id = ? AND m.fecha = ? AND v.revision = ? AND g.recurso_id = m.recurso_id
        AND g.fuente_id = v.fuente_id AND g.estado = 'habilitada' AND g.habilita_configuracion = 1
        AND g.habilita_inventario_bloques = 1 AND g.habilita_identidad = 0
    `).get(recurso, fecha, revision);
    if (!fila) return;
    const { corte, emisor, fuente } = fila;
    if (typeof corte !== "string" || typeof emisor !== "string" || typeof fuente !== "string") throw new Error("Autoridad inválida");
    return { corte, emisor, fuente, desde: punto(fila.desde_fecha, fila.desde_minuto), hasta: punto(fila.hasta_fecha, fila.hasta_minuto) };
  }

  guardar(recurso: string, fecha: string, anterior: string, bloques: readonly IntervaloBloque[]): string {
    if (!this.db.isTransaction) throw new Error("Falta la transacción de escritura");
    const autoridad = this.autoridad(recurso, fecha, anterior);
    if (!autoridad) throw new Error("Falta autoridad de configuración");
    const { corte, emisor, fuente, desde, hasta } = autoridad;
    const revision = `rf09d-${randomUUID()}`;
    const concesion = `concesion-${revision}`;
    this.db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(recurso, fecha, revision);
    const inserta = this.db.prepare("INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const b of bloques) inserta.run(recurso, fecha, revision, randomUUID(), b.inicio.minuto, b.fin.fecha, b.fin.minuto);
    const seleccion = this.db.prepare(`
      UPDATE demo_rf09d_revision_vigente SET revision = ? WHERE recurso_id = ? AND fecha = ? AND revision = ?
    `).run(revision, recurso, fecha, anterior);
    const version = this.db.prepare(`
      UPDATE demo_versiones_corte_sintetico_cancha SET revision = ? WHERE corte_id = ? AND fuente_id = ? AND revision = ?
    `).run(revision, corte, fuente, anterior);
    if (seleccion.changes !== 1 || version.changes !== 1) throw new Error("Revisión concurrente");
    this.db.prepare(`
      INSERT INTO demo_concesiones_sinteticas_cancha VALUES (?, ?, ?, ?, ?, 0, 1, 1, ?, ?, ?, ?, 'habilitada')
    `).run(concesion, emisor, fuente, revision, recurso, desde.fecha, desde.minuto, hasta.fecha, hasta.minuto);
    const fin = bloques.map(b => b.fin).reduce((a, b) => compararPuntos(a, b) >= 0 ? a : b);
    this.db.prepare(`
      INSERT INTO demo_testigos_configuracion_sinteticos
      VALUES (?, ?, ?, ?, ?, ?, ?, 'completa', ?, ?, ?, ?, 'vigente', ?, ?, ?, ?)
    `).run(recurso, fecha, revision, `hecho-${revision}`, fuente, emisor, concesion,
      `inventario-${revision}`, `universo-${revision}`, fin.fecha, fin.minuto,
      desde.fecha, desde.minuto, hasta.fecha, hasta.minuto);
    return revision;
  }
}
