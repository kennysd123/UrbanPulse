/**
 * ─────────────────────────────────────────────────────────────────────────────────────────────
 * FIXTURE EXCLUSIVO DE PRUEBAS M05-B — NO ES EL TRAMO M08 REAL NI CÓDIGO OPERATIVO.
 * Usa el tramo DDL M08 contractual recibido como fixture físico y dobles de comportamiento de los
 * puertos M08 para verificar la frontera M05. No acredita integración real M05/M08,
 * no se registra en migraciones globales y no debe importarse desde `src/`.
 * ─────────────────────────────────────────────────────────────────────────────────────────────
 */
import type { DatabaseSync } from "node:sqlite";
import { resolverDbDesdeScope } from "../src/reservas/infraestructura/repositorio-inicio-gras-sql.js";
import type { Corte, Escritura } from "../src/reservas/aplicacion/puertos-inicio-gras.js";
import type {
  AplicacionConfirmacionPuertoM08,
  AutoridadDestinoM05,
  ResultadoAplicacionM08,
  ResumenFinancieroM08,
  ResumenFinancieroPuertoM08,
  SituacionFinancieraM08,
  SituacionFinancieraPuertoM08,
  SolicitudAplicacionConfirmacion,
  SujetoM05,
} from "../src/reservas/aplicacion/puertos-confirmacion-gras.js";

/**
 * Tramo M08 contractual entregado por Codex (copia byte a byte, SHA-256 1158316a…49fdf5) usado
 * EXCLUSIVAMENTE como fixture de compatibilidad DDL en base aislada v6. No se importa desde `src/`.
 */
export { DDL_M08_CONTINUIDAD_GRAS } from "./contractual-m08/migracion-continuidad-gras.js";

/** Semilla de prueba: intento aprobado + referencia + evidencia M08 (hechos sintéticos, sin PSP). */
export function sembrarAprobacionM08(
  db: DatabaseSync,
  identidad: Readonly<{ procesoId: string; obligacionId: string; operacionId: string }>,
  intentoId: string,
  registradaEnMs: number,
): void {
  db.prepare(
    `INSERT INTO m08_c_intentos (intento_id, operacion_id, obligacion_id, proceso_id, secuencia, correlacion, proveedor, entorno, estado)
     VALUES (?, ?, ?, ?, 1, ?, 'doble-pruebas', 'pruebas', 'aprobado_verificado')`,
  ).run(intentoId, identidad.operacionId, identidad.obligacionId, identidad.procesoId, `cor-${intentoId}`);
  db.prepare("INSERT INTO m08_c_referencias (intento_id, proveedor, entorno, pago_id) VALUES (?, 'doble-pruebas', 'pruebas', ?)").run(
    intentoId,
    `pago-${intentoId}`,
  );
  db.prepare(
    "INSERT INTO m08_c_evidencias (intento_id, evento_id, contenido, registrada_en_ms, incidencia) VALUES (?, NULL, ?, ?, 0)",
  ).run(intentoId, JSON.stringify({ fixture: true, intentoId }), registradaEnMs);
}

/** Doble de prueba de `SituacionFinancieraPuertoM08` (exige corte auténtico). */
export class SituacionM08Doble implements SituacionFinancieraPuertoM08 {
  readonly mapa = new Map<string, SituacionFinancieraM08>();
  llamadas = 0;
  situacion(corte: Corte, sujeto: SujetoM05): SituacionFinancieraM08 | null {
    resolverDbDesdeScope(corte, false);
    this.llamadas++;
    return this.mapa.get(sujeto.procesoId) ?? null;
  }
}

/** Doble de prueba de `ResumenFinancieroPuertoM08`. */
export class ResumenM08Doble implements ResumenFinancieroPuertoM08 {
  readonly mapa = new Map<string, ResumenFinancieroM08 | "lanzar">();
  resumen(corte: Corte, sujeto: SujetoM05): ResumenFinancieroM08 | null {
    resolverDbDesdeScope(corte, false);
    const r = this.mapa.get(sujeto.procesoId);
    if (r === "lanzar") throw new Error("fallo M08 simulado");
    return r ?? null;
  }
}

/**
 * Fixture de prueba de la aplicación participante: escribe en `m08_c_aplicaciones` dentro del scope
 * de Tx-C recibido (sin abrir transacciones) tras exigir la autoridad de destino M05.
 */
export class AplicacionM08Fixture implements AplicacionConfirmacionPuertoM08 {
  llamadas = 0;
  forzado: ResultadoAplicacionM08 | null = null;
  antesDeAplicar: ((scope: Escritura) => void) | null = null;
  autoridad: AutoridadDestinoM05 | null = null;
  private secuencia = 0;

  constructor(private readonly situacion: SituacionM08Doble, private readonly reloj: () => number) {}

  aplicarParaConfirmar(scope: Escritura, sol: SolicitudAplicacionConfirmacion): ResultadoAplicacionM08 {
    const db = resolverDbDesdeScope(scope, true);
    this.llamadas++;
    this.antesDeAplicar?.(scope);
    if (this.forzado) return this.forzado;
    const s = this.situacion.mapa.get(sol.destino.procesoId);
    if (!s || (s.tipo !== "aprobado_verificado" && s.tipo !== "aplicado")) return { ok: false, motivo: "no_verificado" };
    if (s.intentoId !== sol.intentoId || s.identidad.operacionId !== sol.identidad.operacionId || s.receptorId !== sol.receptorId) {
      return { ok: false, motivo: "discordante" };
    }
    const previa = db
      .prepare("SELECT aplicacion_id, proceso_id, aplicada_en_ms FROM m08_c_aplicaciones WHERE operacion_id = ?")
      .get(sol.identidad.operacionId) as { aplicacion_id: string; proceso_id: string; aplicada_en_ms: number } | undefined;
    if (previa && previa.proceso_id !== sol.destino.procesoId) return { ok: false, motivo: "aplicado_a_otro_destino" };
    if (!this.autoridad?.acreditaDestino(scope, sol.identidad, sol.destino)) return { ok: false, motivo: "destino_no_acreditado" };
    const constancia = (aplicacionId: string, aplicadaEnMs: number) => ({
      aplicacionId,
      operacionId: sol.identidad.operacionId,
      intentoId: sol.intentoId,
      destino: sol.destino,
      importeCentimos: sol.requeridoCentimos,
      moneda: "PEN" as const,
      aplicadaEnMs,
    });
    if (previa) return { ok: true, replay: true, constancia: constancia(previa.aplicacion_id, previa.aplicada_en_ms) };
    const aplicacionId = `apl-fx-${++this.secuencia}-${sol.identidad.operacionId}`.slice(0, 64);
    const ahora = this.reloj();
    const ev = db
      .prepare(
        `SELECT e.evidencia_id, r.pago_id FROM m08_c_evidencias e JOIN m08_c_referencias r ON r.intento_id = e.intento_id
         WHERE e.intento_id = ? ORDER BY e.evidencia_id LIMIT 1`,
      )
      .get(sol.intentoId) as { evidencia_id: number; pago_id: string } | undefined;
    if (!ev) return { ok: false, motivo: "no_verificado" };
    db.prepare(
      `INSERT INTO m08_c_aplicaciones (aplicacion_id, operacion_id, obligacion_id, proceso_id, intento_id, evidencia_id, pago_id, aplicada_en_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(aplicacionId, sol.identidad.operacionId, sol.identidad.obligacionId, sol.identidad.procesoId, sol.intentoId, ev.evidencia_id, ev.pago_id, ahora);
    return { ok: true, replay: false, constancia: constancia(aplicacionId, ahora) };
  }
}
