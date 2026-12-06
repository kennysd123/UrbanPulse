import type { DatabaseSync } from "node:sqlite";
import type { ControlAmbito, Corte, Escritura, VerificadorCortes } from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import { MIGRACION_POLITICA_COMERCIAL_GRAS } from "../../establecimientos/infraestructura/migracion-politica-comercial-gras.js";
import { MIGRACION_CONFIGURACION_COMERCIAL_GRAS } from "../../recursos/infraestructura/migracion-configuracion-comercial-gras.js";
import { MIGRACION_PADRES_INICIO_GRAS } from "../../reservas/infraestructura/migracion-padres-inicio-gras.js";
import { MIGRACION_RESULTADO_INICIO_GRAS } from "../../reservas/infraestructura/migracion-resultado-inicio-gras.js";
import { aplicarTramo3M08, aplicarTramo4M08 } from "../../pagos/infraestructura/migracion-obligacion-inicio.js";
import { DDL_M08_CONTINUIDAD_GRAS } from "../../pagos/infraestructura/migracion-continuidad-gras.js";
import { aplicarTramoM05B, INDICES_TRAMO_M05B, TABLAS_TRAMO_M05B } from "../../reservas/infraestructura/migracion-reservas-gras.js";
import { huellaEsquema } from "../../disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { APLICACION_HTTPS, enEscritura } from "./base-https.js";
import type { AmbitoInicioGras } from "../../reservas/aplicacion/puertos-inicio-gras.js";

/**
 * Coordinador transaccional SQLite único de A4 para Incremento A.
 * Emite capacidades auténticas (lectura/escritura) ligadas a conexión, modo y transacción activa.
 * Sustituye los coordinadores provisionales de carriles y no altera PRAGMA user_version.
 */
export class CoordinadorInicioGrasSql implements ControlAmbito, VerificadorCortes, AmbitoInicioGras {
  private readonly lecturas = new WeakSet<object>();
  private readonly escrituras = new WeakSet<object>();
  private readonly instantes = new WeakMap<object, number>();

  constructor(
    private readonly db: DatabaseSync,
    private readonly reloj: () => number = Date.now,
  ) {}

  leer<T>(operacion: (corte: Corte) => T): T {
    return this.ejecutar("BEGIN DEFERRED", false, (scope) => operacion(scope));
  }

  escribir<T>(operacion: (scope: Escritura) => T): T {
    return this.ejecutar("BEGIN IMMEDIATE", true, (scope) => operacion(scope));
  }

  enLectura<T>(operacion: (corte: never, ahoraMs: number) => T): T {
    return this.ejecutar("BEGIN DEFERRED", false, (scope, ahoraMs) => operacion(scope as never, ahoraMs));
  }

  enEscritura<T>(operacion: (scope: never, ahoraMs: number) => T): T {
    return this.ejecutar("BEGIN IMMEDIATE", true, (scope, ahoraMs) => operacion(scope as never, ahoraMs));
  }

  exigirCorte(corte: Corte): void {
    this.resolverDb(corte, false);
  }

  exigirEscritura(scope: Escritura): void {
    this.resolverDb(scope, true);
  }

  ahoraEn(scope: object): number {
    this.resolverDb(scope, false);
    const ahora = this.instantes.get(scope);
    if (ahora === undefined) {
      throw new Error("Instante lógico SQLite no disponible");
    }
    return ahora;
  }

  resolverDb(scope: object, requiereEscritura: boolean): DatabaseSync {
    if (!scope || typeof scope !== "object" || !this.db.isOpen || !this.db.isTransaction) {
      throw new Error("Ámbito SQLite inválido o sin transacción activa");
    }
    if (requiereEscritura) {
      if (!this.escrituras.has(scope)) {
        throw new Error("Capacidad de escritura inválida o revocada");
      }
    } else if (!this.lecturas.has(scope)) {
      throw new Error("Capacidad de lectura inválida o revocada");
    }
    return this.db;
  }

  private ejecutar<T>(
    inicio: "BEGIN DEFERRED" | "BEGIN IMMEDIATE",
    escritura: boolean,
    operacion: (scope: Escritura, ahoraMs: number) => T,
  ): T {
    if (!this.db.isOpen || this.db.isTransaction) {
      throw new Error("Frontera SQLite anidada o base cerrada no permitida");
    }
    const ahoraMs = this.reloj();
    if (!Number.isSafeInteger(ahoraMs) || ahoraMs < 0) {
      throw new Error("Reloj backend inválido");
    }
    this.db.exec(inicio);
    const capacidad = Object.freeze(Object.create(null)) as Escritura;
    this.lecturas.add(capacidad);
    this.instantes.set(capacidad, ahoraMs);
    if (escritura) this.escrituras.add(capacidad);
    try {
      const resultado = operacion(capacidad, ahoraMs);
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
      this.instantes.delete(capacidad);
    }
  }
}

export const TABLAS_INCREMENTO_A_ESPERADAS = [
  "m02_a_politicas_gras",
  "m03_a_configuraciones_gras",
  "m05_a_inicios_gras",
  "m05_a_retenciones_gras",
  "m05_a_retencion_unidades",
  "m05_a_instantaneas_gras",
  "m08_a_receptores",
  "m08_a_obligaciones",
  "m08_a_operaciones",
  "m08_a_idempotencia_inicio",
  "m08_a_historial_inicio",
  "m05_a_resultados_inicio",
  "m05_a_idempotencia_inicio",
] as const;

export const INDICES_INCREMENTO_A_ESPERADOS = [
  "m05_a_retencion_por_unidad",
  "m08_a_obligacion_por_actor",
] as const;

export const TABLAS_INCREMENTO_B_ESPERADAS = [
  "m08_c_intentos",
  "m08_c_referencias",
  "m08_c_evidencias",
  "m08_c_aplicaciones",
  "m08_c_comandos",
  "m08_c_historial",
  ...TABLAS_TRAMO_M05B,
] as const;

export const INDICES_INCREMENTO_B_ESPERADOS = [
  "m08_c_un_intento_con_efecto",
  "m08_c_evidencias_evento",
  "m08_c_historial_intento",
  ...INDICES_TRAMO_M05B,
] as const;

/**
 * Aplica los tramos DDL de Incremento B (M08 continuidad -> M05-B) sobre una base v6 aislada.
 * No altera PRAGMA user_version.
 */
export function aplicarMigracionIncrementoBAislada(db: DatabaseSync): string {
  const appId = db.prepare("PRAGMA application_id").get()?.application_id;
  const userVer = db.prepare("PRAGMA user_version").get()?.user_version;
  if (appId !== APLICACION_HTTPS || userVer !== 6) {
    throw new Error(`Base incompatible para Incremento B (app=${String(appId)}, v=${String(userVer)})`);
  }
  const fkPre = db.prepare("PRAGMA foreign_key_check").all();
  if (fkPre.length > 0) {
    throw new Error("Integridad referencial previa inválida");
  }
  const identidad = db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica = 1").get();
  if (!identidad || identidad.huella_esquema !== huellaEsquema(db)) {
    throw new Error("Huella de esquema v6 no acreditada");
  }

  return enEscritura(db, () => {
    // Tramo 1: M08 continuidad
    db.exec(DDL_M08_CONTINUIDAD_GRAS);
    // Tramo 2: M05-B reservas y evaluaciones
    aplicarTramoM05B(db);

    const fkPost = db.prepare("PRAGMA foreign_key_check").all();
    if (fkPost.length > 0) {
      throw new Error("Integridad referencial posterior inválida");
    }
    return huellaEsquema(db);
  });
}

/**
 * Aplica los tramos DDL 1–4 del Incremento A en orden ratificado sobre una base v5 aislada.
 * No altera PRAGMA user_version (permanece en 5 hasta coordinación global explícita).
 */
export function aplicarMigracionIncrementoAAislada(db: DatabaseSync): string {
  const appId = db.prepare("PRAGMA application_id").get()?.application_id;
  const userVer = db.prepare("PRAGMA user_version").get()?.user_version;
  if (appId !== APLICACION_HTTPS || userVer !== 5) {
    throw new Error(`Base incompatible para Incremento A (app=${String(appId)}, v=${String(userVer)})`);
  }
  const fkPre = db.prepare("PRAGMA foreign_key_check").all();
  if (fkPre.length > 0) {
    throw new Error("Integridad referencial previa inválida");
  }
  const identidad = db.prepare("SELECT huella_esquema FROM disponibilidad_instancia WHERE unica = 1").get();
  if (!identidad || identidad.huella_esquema !== huellaEsquema(db)) {
    throw new Error("Huella de esquema v5 no acreditada");
  }

  return enEscritura(db, () => {
    // Tramo 1 (A1): M02/M03
    db.exec(MIGRACION_POLITICA_COMERCIAL_GRAS);
    db.exec(MIGRACION_CONFIGURACION_COMERCIAL_GRAS);
    // Tramo 2 (A2): padres e instantánea M05
    db.exec(MIGRACION_PADRES_INICIO_GRAS);
    // Tramo 3 (A3): M08 receptores, obligaciones y operaciones
    aplicarTramo3M08(db);
    // Tramo 4 (A3 + A2): M08 idempotencia/historial + M05 resultado/idempotencia
    aplicarTramo4M08(db);
    db.exec(MIGRACION_RESULTADO_INICIO_GRAS);

    const fkPost = db.prepare("PRAGMA foreign_key_check").all();
    if (fkPost.length > 0) {
      throw new Error("Integridad referencial posterior inválida");
    }
    return huellaEsquema(db);
  });
}
