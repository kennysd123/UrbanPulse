import { closeSync, openSync, unlinkSync } from "node:fs";
import { isAbsolute } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MIGRACION_USUARIOS } from "../../usuarios/infraestructura/migracion-usuarios.js";
import { MIGRACION_ESTABLECIMIENTOS } from "../../establecimientos/infraestructura/migracion-establecimientos.js";
import { MIGRACION_RECURSOS } from "../../recursos/infraestructura/migracion-recursos.js";
import { MIGRACION_DISPONIBILIDAD } from "../../disponibilidad/infraestructura/migracion-disponibilidad.js";
import { huellaEsquema, identificarMigracionDisponibilidad } from "../../disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { MIGRACION_ESPACIO_CF01 } from "../../recursos/infraestructura/migracion-espacio-cf01.js";
import { MIGRACION_OCUPACION_CF01 } from "../../disponibilidad/infraestructura/migracion-ocupacion-cf01.js";
import { MIGRACION_POLITICA_COMERCIAL_GRAS } from "../../establecimientos/infraestructura/migracion-politica-comercial-gras.js";
import { MIGRACION_CONFIGURACION_COMERCIAL_GRAS } from "../../recursos/infraestructura/migracion-configuracion-comercial-gras.js";
import { MIGRACION_PADRES_INICIO_GRAS } from "../../reservas/infraestructura/migracion-padres-inicio-gras.js";
import { DDL_M08_INICIO_GRAS } from "../../pagos/infraestructura/migracion-obligacion-inicio.js";
import { MIGRACION_RESULTADO_INICIO_GRAS } from "../../reservas/infraestructura/migracion-resultado-inicio-gras.js";
import { DDL_M08_CONTINUIDAD_GRAS } from "../../pagos/infraestructura/migracion-continuidad-gras.js";
import { MIGRACION_RESERVAS_GRAS } from "../../reservas/infraestructura/migracion-reservas-gras.js";

import { DDL_PREFERENCIAS_MP } from "../../pagos/infraestructura/migracion-preferencias.js";

export const APLICACION_HTTPS = 0x55504d31;
export const MIGRACIONES_HTTPS_V4 = [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS,
  MIGRACION_RECURSOS, MIGRACION_DISPONIBILIDAD] as const;
export const MIGRACION_CF01 = MIGRACION_ESPACIO_CF01 + MIGRACION_OCUPACION_CF01;
export const MIGRACION_INCREMENTO_A = [
  MIGRACION_POLITICA_COMERCIAL_GRAS,
  MIGRACION_CONFIGURACION_COMERCIAL_GRAS,
  MIGRACION_PADRES_INICIO_GRAS,
  DDL_M08_INICIO_GRAS,
  MIGRACION_RESULTADO_INICIO_GRAS,
].join("\n");

export const MIGRACIONES_HTTPS_V6 = [
  ...MIGRACIONES_HTTPS_V4,
  MIGRACION_CF01,
  MIGRACION_INCREMENTO_A,
] as const;

export const MIGRACION_INCREMENTO_B = [
  DDL_M08_CONTINUIDAD_GRAS,
  MIGRACION_RESERVAS_GRAS,
].join("\n");

export const MIGRACIONES_HTTPS_V7 = [
  ...MIGRACIONES_HTTPS_V6,
  MIGRACION_INCREMENTO_B,
] as const;

export const MIGRACIONES_HTTPS_V8 = [
  ...MIGRACIONES_HTTPS_V7,
  DDL_PREFERENCIAS_MP,
] as const;

export function enEscritura<T>(db: DatabaseSync, operacion: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const resultado = operacion();
    db.exec("COMMIT");
    return resultado;
  } catch (error) {
    try {
      if (db.isTransaction) db.exec("ROLLBACK");
    } catch {
      db.close();
    }
    throw error;
  }
}

// El parámetro permite reproducir la v1/v2 y probar fallos de migración con el mismo coordinador.
export function abrirBaseHttps(ruta: string,
  migraciones: readonly string[] = [...MIGRACIONES_HTTPS_V4, MIGRACION_CF01]): DatabaseSync {
  if (!isAbsolute(ruta)) throw new Error("El piloto requiere una ruta absoluta");
  let nueva = false;
  try {
    closeSync(openSync(ruta, "wx", 0o600));
    nueva = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }

  const db = new DatabaseSync(ruta, { timeout: 1000, enableForeignKeyConstraints: true });
  try {
    if (!nueva && db.prepare("PRAGMA application_id").get()?.application_id !== APLICACION_HTTPS) {
      throw new Error("Base ajena al piloto");
    }
    enEscritura(db, () => {
      const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
      if (!Number.isInteger(version) || version < 0 || version > migraciones.length) {
        throw new Error("Versión de base incompatible");
      }
      if (nueva) db.exec(`PRAGMA application_id = ${APLICACION_HTTPS}`);
      for (let i = version; i < migraciones.length; i++) {
        if (migraciones[i] === MIGRACION_CF01) {
          const identidad = db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get();
          if (i !== 4 || identidad?.huella_esquema !== huellaEsquema(db)) throw new Error("Esquema v4 no acreditado");
        }
        if (migraciones[i] === MIGRACION_INCREMENTO_A) {
          const identidad = db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get();
          if (i !== 5 || identidad?.huella_esquema !== huellaEsquema(db)) throw new Error("Esquema v5 no acreditado");
        }
        if (migraciones[i] === MIGRACION_INCREMENTO_B) {
          const identidad = db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get();
          if (i !== 6 || identidad?.huella_esquema !== huellaEsquema(db)) throw new Error("Esquema v6 no acreditado");
          if (db.prepare("PRAGMA foreign_key_check").all().length > 0) {
            throw new Error("Integridad referencial previa inválida");
          }
        }
        const deltaPagos = migraciones[i] === DDL_PREFERENCIAS_MP;
        if (deltaPagos) {
          const identidad = db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica=1").get();
          if (i !== 7 || identidad?.huella_esquema !== huellaEsquema(db)) throw new Error("Esquema v7 no acreditado");
          if (db.prepare("PRAGMA foreign_key_check").all().length > 0) {
            throw new Error("Integridad referencial previa inválida");
          }
        }
        db.exec(migraciones[i]);
        if (migraciones[i] === MIGRACION_DISPONIBILIDAD) identificarMigracionDisponibilidad(db);
        if ((migraciones[i] === MIGRACION_INCREMENTO_B || deltaPagos) && db.prepare("PRAGMA foreign_key_check").all().length > 0) {
          throw new Error("Integridad referencial posterior inválida");
        }
        if (migraciones[i] === MIGRACION_CF01 || migraciones[i] === MIGRACION_INCREMENTO_A || migraciones[i] === MIGRACION_INCREMENTO_B || deltaPagos) {
          db.prepare("UPDATE disponibilidad_instancia SET huella_esquema=? WHERE unica=1").run(huellaEsquema(db));
        }
        db.exec(`PRAGMA user_version = ${i + 1}`);
      }
    });
    return db;
  } catch (error) {
    if (db.isOpen) db.close();
    if (nueva) unlinkSync(ruta);
    throw error;
  }
}
