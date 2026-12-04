import { createHash, randomUUID } from "node:crypto";
import { closeSync, lstatSync, mkdtempSync, openSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as esperar } from "node:timers/promises";
import type { AdquisicionEnsayo, ResultadoEnsayo, TransaccionEnsayo, UnidadDeTrabajoEnsayo } from "../../../src/reservas/aplicacion/adquirir-conjunto-ensayo.js";
import type { AutoridadesEnsayo } from "../../../src/reservas/dominio/seleccion-gras-ensayo.js";

const prefijo = "urbanpulse-m05-ensayo-";
const familia = 0x4d303552;
const esquema = `
  PRAGMA application_id = ${familia};
  PRAGMA user_version = 1;
  CREATE TABLE identidad (id INTEGER PRIMARY KEY CHECK(id=1), ensayo TEXT NOT NULL) STRICT;
  CREATE TABLE autoridad (ambito TEXT NOT NULL, recurso TEXT NOT NULL, datos TEXT NOT NULL CHECK(json_valid(datos)),
    PRIMARY KEY(ambito,recurso)) STRICT;
  CREATE TABLE adquisicion (
    id INTEGER PRIMARY KEY, ambito TEXT NOT NULL, actor TEXT NOT NULL, clave TEXT NOT NULL,
    canonica TEXT NOT NULL, huella TEXT NOT NULL CHECK(length(huella)=64),
    inicio INTEGER NOT NULL, fin INTEGER NOT NULL CHECK(fin>inicio), espacio TEXT NOT NULL CHECK(json_valid(espacio)),
    UNIQUE(ambito,actor,clave), UNIQUE(id,ambito,inicio,fin)
  ) STRICT;
  CREATE TABLE ocupacion (
    adquisicion INTEGER NOT NULL, ambito TEXT NOT NULL, unidad TEXT NOT NULL, inicio INTEGER NOT NULL, fin INTEGER NOT NULL CHECK(fin>inicio),
    PRIMARY KEY(adquisicion,unidad),
    FOREIGN KEY(adquisicion,ambito,inicio,fin) REFERENCES adquisicion(id,ambito,inicio,fin)
  ) STRICT;
  CREATE INDEX ocupacion_interseccion ON ocupacion(ambito,unidad,inicio,fin);
`;
export type ArchivoEnsayo = Readonly<{ directorio: string; ruta: string; id: string }>;
const huella = (texto: string) => createHash("sha256").update(texto).digest("hex");

function esquemaActual(db: DatabaseSync): string {
  return JSON.stringify(db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").all());
}

const esquemaEsperado = (() => {
  const db = new DatabaseSync(":memory:");
  try { db.exec(esquema); return esquemaActual(db); }
  finally { db.close(); }
})();

export function crearArchivoEnsayo(): ArchivoEnsayo {
  const directorio = mkdtempSync(join(realpathSync(tmpdir()), prefijo));
  const ruta = join(directorio, "ensayo.sqlite");
  const id = randomUUID();
  closeSync(openSync(ruta, "wx", 0o600));
  const db = new DatabaseSync(ruta);
  try {
    db.exec("BEGIN IMMEDIATE");
    db.exec(esquema);
    db.prepare("INSERT INTO identidad VALUES (1,?)").run(id);
    db.exec("COMMIT");
  } finally { db.close(); }
  return { directorio, ruta, id };
}

export function abrirArchivoEnsayo(archivo: ArchivoEnsayo, soloLectura = false): DatabaseSync {
  const directorio = realpathSync(archivo.directorio);
  const ruta = realpathSync(archivo.ruta);
  const estado = lstatSync(archivo.ruta);
  if (directorio !== archivo.directorio || ruta !== archivo.ruta || ruta !== join(directorio, "ensayo.sqlite")
    || dirname(directorio) !== realpathSync(tmpdir()) || !basename(directorio).startsWith(prefijo)
    || !estado.isFile() || estado.nlink !== 1) throw Error("Archivo ajeno al ensayo");

  function comprobar(db: DatabaseSync) {
    if (db.prepare("PRAGMA application_id").get()?.application_id !== familia
      || db.prepare("PRAGMA user_version").get()?.user_version !== 1 || esquemaActual(db) !== esquemaEsperado
      || db.prepare("SELECT ensayo FROM identidad WHERE id=1").get()?.ensayo !== archivo.id
      || db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok"
      || db.prepare("PRAGMA foreign_key_check").get() !== undefined) throw Error("Familia, identidad o integridad del ensayo no acreditada");
  }
  const verificacion = new DatabaseSync(ruta, { readOnly: true, timeout: 1000 });
  try {
    comprobar(verificacion);
    if (soloLectura) return verificacion;
  } catch (error) {
    verificacion.close();
    throw error;
  }
  verificacion.close();
  const db = new DatabaseSync(ruta, { timeout: 0 });
  try { comprobar(db); return db; }
  catch (error) { db.close(); throw error; }
}

export function publicarFixture(db: DatabaseSync, datos: AutoridadesEnsayo): void {
  db.prepare("INSERT INTO autoridad VALUES (?,?,?) ON CONFLICT(ambito,recurso) DO UPDATE SET datos=excluded.datos")
    .run(datos.ambito, datos.recurso, JSON.stringify(datos));
}

export type ControlesEnsayo = {
  presupuestoMs?: number;
  antesDeAdquirir?: () => void;
  conEscritura?: () => Promise<void>;
  alInsertarUnidad?: (cantidad: number) => void;
  alIntentar?: () => void;
  alOcuparse?: () => void;
  alFallar?: (error: unknown) => void;
};

function ocupada(error: unknown): boolean {
  return error instanceof Error && "errcode" in error && typeof error.errcode === "number" && (error.errcode & 255) === 5;
}

export function unidadSQLiteEnsayo(db: DatabaseSync, control: ControlesEnsayo = {}): UnidadDeTrabajoEnsayo {
  const tx: TransaccionEnsayo = {
    anterior({ actor, ambito, clave }) {
      const fila = db.prepare("SELECT id,canonica,huella,inicio,fin,espacio FROM adquisicion WHERE ambito=? AND actor=? AND clave=?")
        .get(ambito, actor, clave);
      if (!fila) return;
      const canonica = String(fila.canonica);
      if (huella(canonica) !== fila.huella) throw Error("Huella persistida inconsistente");
      const espacio: AdquisicionEnsayo["espacio"] = JSON.parse(String(fila.espacio));
      const unidades = db.prepare("SELECT unidad FROM ocupacion WHERE adquisicion=? ORDER BY unidad").all(Number(fila.id));
      if (espacio.unidades.length === 0 || JSON.stringify(unidades.map(f => f.unidad)) !== JSON.stringify(espacio.unidades)) {
        throw Error("Conjunto persistido inconsistente");
      }
      return { canonica, adquisicion: { id: Number(fila.id), periodo: { inicio: Number(fila.inicio), fin: Number(fila.fin) }, espacio } };
    },
    autoridad(ambito, recurso) {
      const fila = db.prepare("SELECT datos FROM autoridad WHERE ambito=? AND recurso=?").get(ambito, recurso);
      return fila ? JSON.parse(String(fila.datos)) as AutoridadesEnsayo : undefined;
    },
    interfiere(ambito, unidades, { inicio, fin }) {
      const lectura = db.prepare("SELECT 1 FROM ocupacion WHERE ambito=? AND unidad=? AND inicio<? AND fin>? LIMIT 1");
      return unidades.some(unidad => lectura.get(ambito, unidad, fin, inicio) !== undefined);
    },
    persistir({ ambito, actor, clave }, canonica, periodo, espacio) {
      const { inicio, fin } = periodo;
      const { lastInsertRowid } = db.prepare("INSERT INTO adquisicion(ambito,actor,clave,canonica,huella,inicio,fin,espacio) VALUES (?,?,?,?,?,?,?,?)")
        .run(ambito, actor, clave, canonica, huella(canonica), inicio, fin, JSON.stringify(espacio));
      const ocupar = db.prepare("INSERT INTO ocupacion VALUES (?,?,?,?,?)");
      for (const [indice, unidad] of espacio.unidades.entries()) {
        ocupar.run(lastInsertRowid, ambito, unidad, inicio, fin);
        control.alInsertarUnidad?.(indice + 1);
      }
      return { id: Number(lastInsertRowid), periodo, espacio };
    },
  };

  return {
    async escribir(operacion): Promise<ResultadoEnsayo> {
      const limite = performance.now() + (control.presupuestoMs ?? 2000);
      for (;;) {
        control.alIntentar?.();
        try {
          control.antesDeAdquirir?.();
          db.exec("BEGIN IMMEDIATE");
          if (control.conEscritura) await control.conEscritura();
          const inconsistente = db.prepare(`
            SELECT 1 FROM adquisicion a
            WHERE coalesce(json_array_length(a.espacio,'$.unidades'),0)=0
              OR json_array_length(a.espacio,'$.unidades') <>
                 (SELECT count(*) FROM ocupacion o WHERE o.adquisicion=a.id)
              OR EXISTS (
                SELECT 1 FROM ocupacion o WHERE o.adquisicion=a.id AND NOT EXISTS (
                  SELECT 1 FROM json_each(a.espacio,'$.unidades') u WHERE u.value=o.unidad
                )
              )
            LIMIT 1
          `).get();
          if (inconsistente) throw Error("Ocupación persistida inconsistente");
          const resultado = operacion(tx);
          db.exec("COMMIT");
          return resultado;
        } catch (error) {
          if (db.isTransaction) db.exec("ROLLBACK");
          if (ocupada(error)) {
            control.alOcuparse?.();
            const restante = limite - performance.now();
            if (restante > 0) {
              await esperar(Math.min(20, restante));
              if (performance.now() < limite) continue;
            }
          }
          control.alFallar?.(error);
          return { estado: "indisponible" };
        }
      }
    },
  };
}
