import { LIMITES_MULTIMEDIA } from "../dominio/fotografias.js";
import type { AlmacenObjetos, RepositorioFotografias } from "./puertos.js";

export type ResultadoConciliacion = Readonly<{ vencidas: number; limpiadas: number; aplazadas: number }>;

/**
 * Conciliación persistente entre SQLite y el almacenamiento de objetos (ADM01-E).
 *
 * - Vence las cargas `pendiente` abandonadas (proceso interrumpido) y registra la limpieza de sus objetos.
 * - Ejecuta las obligaciones de limpieza registradas: solo borra claves concretas que UrbanPulse generó y anotó,
 *   nunca por prefijo ni por listado del bucket, y nunca una clave aún referenciada por una fotografía vigente.
 * - Un fallo aplaza la obligación con espera creciente; las obligaciones sobreviven al reinicio porque viven en SQLite.
 *
 * Se ejecuta al arrancar, cada minuto y tras eliminar, reemplazar o fallar una carga, sin solaparse consigo misma.
 */
export class ConciliacionMultimedia {
  private enCurso: Promise<ResultadoConciliacion> | undefined;
  private repetir = false;

  constructor(private readonly repo: RepositorioFotografias, private readonly almacen: AlmacenObjetos | undefined,
    private readonly ahora: () => number = Date.now, private readonly lote = 25) {}

  /** Agenda una pasada; si ya hay una en curso, se repite al terminar. Nunca rechaza. */
  agendar(): void {
    if (this.enCurso) { this.repetir = true; return; }
    void this.ejecutar();
  }

  async ejecutar(): Promise<ResultadoConciliacion> {
    if (this.enCurso) return this.enCurso;
    this.enCurso = this.pasada().finally(() => {
      this.enCurso = undefined;
      if (this.repetir) { this.repetir = false; this.agendar(); }
    });
    return this.enCurso;
  }

  private async pasada(): Promise<ResultadoConciliacion> {
    let vencidas = 0;
    let limpiadas = 0;
    let aplazadas = 0;
    try {
      vencidas = this.repo.escribir(() => {
        const ids = this.repo.pendientesVencidas(this.ahora() - LIMITES_MULTIMEDIA.vencimientoPendienteMs);
        for (const id of ids) this.repo.marcarFallida(id, "carga_vencida", this.ahora());
        return ids.length;
      });
      if (!this.almacen) return { vencidas, limpiadas, aplazadas };
      const obligaciones = this.repo.leer(() => this.repo.limpiezasPendientes(this.almacen!.proveedor, this.ahora(), this.lote));
      for (const obligacion of obligaciones) {
        const enUso = this.repo.leer(() => this.repo.claveEnUso(obligacion.clave));
        if (enUso) {
          // Salvaguarda: una clave vigente no se borra; la obligación se cierra sin tocar el objeto.
          this.repo.escribir(() => this.repo.resolverLimpieza(obligacion.clave, this.ahora()));
          continue;
        }
        try {
          await this.almacen.eliminar(obligacion.clave);
          this.repo.escribir(() => this.repo.resolverLimpieza(obligacion.clave, this.ahora()));
          limpiadas++;
        } catch (error) {
          const tipo = error instanceof Error && "tipo" in error ? String((error as { tipo: unknown }).tipo) : "desconocido";
          this.repo.escribir(() => this.repo.aplazarLimpieza(obligacion.clave, this.ahora(), tipo));
          aplazadas++;
        }
      }
    } catch {
      // Contención: la base o el almacenamiento no respondieron; la siguiente pasada reintenta.
    }
    return { vencidas, limpiadas, aplazadas };
  }
}
