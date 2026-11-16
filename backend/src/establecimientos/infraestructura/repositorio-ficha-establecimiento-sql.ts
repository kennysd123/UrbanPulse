import { AsyncLocalStorage } from "node:async_hooks";
import type { DatabaseSync } from "node:sqlite";
import type {
  DatosBaseEstablecimientoPublico,
  PuertoCoordinacionLectura,
  PuertoLecturaFichaEstablecimiento,
} from "../aplicacion/consultar-ficha-establecimiento.js";
import type {
  CategoriaEstablecimiento,
  DistritoDemoHuamanga,
  HorarioAtencionDto,
  TarifaReferencialDto,
} from "../dominio/establecimiento.js";

type FilaEstablecimientoSqlite = {
  establecimiento_id: string;
  nombre_publico: string;
  categoria: string;
  descripcion_publica: string | null;
  distrito: string;
  direccion_civil: string;
  referencia_ubicacion: string | null;
  latitud: number | null;
  longitud: number | null;
  condiciones_json: string;
  servicios_json: string;
  horarios_json: string;
  tarifas_json: string;
};

export class RepositorioFichaEstablecimientoSql
  implements PuertoLecturaFichaEstablecimiento, PuertoCoordinacionLectura
{
  private colaTransacciones: Promise<void> = Promise.resolve();
  private readonly contextoTransaccion = new AsyncLocalStorage<symbol>();
  private readonly tokenInstancia = Symbol("transaccion-activa");

  constructor(private readonly db: DatabaseSync) {}

  async ejecutarEnTransaccionLectura<T>(operacion: () => Promise<T>): Promise<T> {
    // Detección estricta de reentrancia mediante contexto asíncrono nativo:
    // Si la llamada ocurre dentro del contexto de una transacción activa en esta misma instancia,
    // se rechaza de inmediato sin encolarse detrás de sí misma (evitando deadlock).
    if (this.contextoTransaccion.getStore() === this.tokenInstancia) {
      throw new Error("No se admiten transacciones anidadas o reentrantes sobre la misma conexión.");
    }

    const ejecutar = async (): Promise<T> => {
      if (this.contextoTransaccion.getStore() === this.tokenInstancia) {
        throw new Error("No se admiten transacciones anidadas o reentrantes sobre la misma conexión.");
      }

      let transaccionIniciada = false;
      try {
        this.db.exec("BEGIN DEFERRED TRANSACTION;");
        transaccionIniciada = true;
      } catch (error) {
        throw error;
      }

      try {
        const resultado = await this.contextoTransaccion.run(this.tokenInstancia, async () => {
          return await operacion();
        });
        this.db.exec("COMMIT;");
        return resultado;
      } catch (error) {
        if (transaccionIniciada) {
          try {
            this.db.exec("ROLLBACK;");
          } catch {
            // Silenciar error secundario si la transacción ya no está activa
          }
        }
        throw error;
      }
    };

    const siguientePromesa = this.colaTransacciones.then(
      () => ejecutar(),
      () => ejecutar(),
    );

    this.colaTransacciones = siguientePromesa.then(
      () => {},
      () => {},
    );

    return siguientePromesa;
  }

  async leerFichaPublica(
    establecimientoId: string,
  ): Promise<DatosBaseEstablecimientoPublico | null> {
    const fila = this.db
      .prepare(
        `SELECT establecimiento_id, nombre_publico, categoria, descripcion_publica,
                distrito, direccion_civil, referencia_ubicacion, latitud, longitud,
                condiciones_json, servicios_json, horarios_json, tarifas_json
         FROM demo_establecimientos
         WHERE establecimiento_id = ? AND estado_publicacion = 'publicado'`,
      )
      .get(establecimientoId) as FilaEstablecimientoSqlite | undefined;

    if (!fila) {
      return null;
    }

    return this.mapearEstablecimiento(fila);
  }

  private mapearEstablecimiento(fila: FilaEstablecimientoSqlite): DatosBaseEstablecimientoPublico {
    const servicios = this.parsearArrayStrings(fila.servicios_json, "servicios_json");
    const condiciones = this.parsearArrayStrings(fila.condiciones_json, "condiciones_json");
    const horarios = this.parsearHorarios(fila.horarios_json);
    const tarifas = this.parsearTarifas(fila.tarifas_json);

    return {
      establecimientoId: fila.establecimiento_id,
      nombrePublico: fila.nombre_publico,
      categoria: fila.categoria as CategoriaEstablecimiento,
      ...(fila.descripcion_publica ? { descripcionPublica: fila.descripcion_publica } : {}),
      ubicacion: {
        distrito: fila.distrito as DistritoDemoHuamanga,
        direccionCivil: fila.direccion_civil,
        ...(fila.referencia_ubicacion ? { referencia: fila.referencia_ubicacion } : {}),
        ...(fila.latitud !== null && fila.longitud !== null
          ? { coordenadas: { latitud: fila.latitud, longitud: fila.longitud } }
          : {}),
      },
      servicios,
      horariosAtencion: horarios,
      tarifasReferenciales: tarifas,
      condicionesPublicas: condiciones,
    };
  }

  private parsearArrayStrings(jsonStr: string, nombreCampo: string): readonly string[] {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
      throw new Error(`Estructura JSON inválida en ${nombreCampo}`);
    }
    return parsed;
  }

  private parsearHorarios(jsonStr: string): readonly HorarioAtencionDto[] {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) {
      throw new Error("Estructura JSON inválida en horarios_json");
    }
    for (const h of parsed) {
      if (
        typeof h !== "object" ||
        h === null ||
        typeof h.dias !== "string" ||
        typeof h.horaApertura !== "string" ||
        typeof h.horaCierre !== "string"
      ) {
        throw new Error("Elemento de horario inválido en horarios_json");
      }
    }
    return parsed as readonly HorarioAtencionDto[];
  }

  private parsearTarifas(jsonStr: string): readonly TarifaReferencialDto[] {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) {
      throw new Error("Estructura JSON inválida en tarifas_json");
    }
    for (const t of parsed) {
      if (
        typeof t !== "object" ||
        t === null ||
        typeof t.concepto !== "string" ||
        typeof t.montoCentimos !== "number" ||
        !Number.isInteger(t.montoCentimos) ||
        t.montoCentimos < 0 ||
        t.moneda !== "PEN" ||
        !["por_hora", "por_evento", "por_persona"].includes(t.criterio)
      ) {
        throw new Error("Elemento de tarifa inválido en tarifas_json");
      }
    }
    return parsed as readonly TarifaReferencialDto[];
  }
}
