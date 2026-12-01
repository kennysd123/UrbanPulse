import type { DatabaseSync } from "node:sqlite";
import type {
  LecturaPublicaCancha, PuertoLecturaPublicaCancha,
} from "../aplicacion/consultar-disponibilidad-publica-cancha.js";
import type { FechaCivil } from "../dominio/periodo-temporal.js";
import { RepositorioOcupacionesSinteticasCanchaSql } from "./repositorio-ocupaciones-sinteticas-cancha-sql.js";

type LecturaAcreditable = Extract<LecturaPublicaCancha, { tipo: "cancha-publicada" }>;
type CapturarComplemento = (recursoId: string, fecha: FechaCivil) => (lectura: LecturaAcreditable) => LecturaAcreditable;

export class RepositorioDisponibilidadPublicaCanchaSql implements PuertoLecturaPublicaCancha {
  private readonly ocupaciones: RepositorioOcupacionesSinteticasCanchaSql;

  constructor(
    private readonly db: DatabaseSync,
    alFijarInstantanea?: () => void,
    private readonly capturarComplemento?: CapturarComplemento,
    seleccionPiloto = false,
  ) {
    this.ocupaciones = new RepositorioOcupacionesSinteticasCanchaSql(db, { alFijarInstantanea, seleccionPiloto });
  }

  async leer(recursoId: string, fecha: FechaCivil): Promise<LecturaPublicaCancha> {
    try {
      const lectura = this.capturar(recursoId, fecha);
      if (lectura.tipo !== "cancha-publicada") return lectura;
      const dia = await lectura.preparar();
      const completa = { tipo: lectura.tipo, establecimientoId: lectura.establecimientoId, ...dia };
      return lectura.complementar?.(completa) ?? completa;
    } catch {
      return { tipo: "fallo-tecnico" };
    }
  }

  private capturar(recursoId: string, fecha: FechaCivil) {
    this.db.exec("BEGIN DEFERRED");
    try {
      const fila = this.db.prepare(`
        SELECT e.establecimiento_id AS establecimientoId, r.modalidad
        FROM demo_recursos_establecimiento r
        JOIN demo_establecimientos e ON e.establecimiento_id = r.establecimiento_id
        WHERE r.recurso_id = ? AND r.activo = 1 AND e.estado_publicacion = 'publicado'
      `).get(recursoId);
      if (!fila) return { tipo: "cancha-no-publicada" } as const;
      if (fila.modalidad !== "gras_sintetico") return { tipo: "modalidad-fuera-de-alcance" } as const;
      if (typeof fila.establecimientoId !== "string") return { tipo: "fallo-tecnico" } as const;

      return {
        tipo: "cancha-publicada", establecimientoId: fila.establecimientoId,
        preparar: this.ocupaciones.capturarDiaEnTransaccion({ recursoId, fecha }),
        complementar: this.capturarComplemento?.(recursoId, fecha),
      } as const;
    } finally {
      this.db.exec("ROLLBACK");
    }
  }
}
