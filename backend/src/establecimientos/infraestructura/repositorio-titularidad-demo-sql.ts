import type { DatabaseSync } from "node:sqlite";
import type { PuertoLecturaBorradoresPropios } from "../aplicacion/consultar-borradores-propietario-demo.js";
import type { CambiosBorrador, PuertoEscrituraEdicionBorrador } from "../aplicacion/editar-borrador-propietario-demo.js";
import type { PuertoElegibilidadPropietario } from "../../usuarios/aplicacion/puerto-identidad.js";
import type {
  BorradorRegistrado,
  PuertoEscrituraRegistroEstablecimiento,
} from "../aplicacion/registrar-establecimiento-demo.js";
import type {
  ContextoTitularidad,
  ProyeccionAutorizada,
  RepositorioTitularidad,
  UnidadTrabajoTitularidad,
  VinculoTitularidad,
} from "../aplicacion/autorizacion-propietario.js";

const SELECCION_BORRADORES_PROPIOS = `
  SELECT e.establecimiento_id, e.nombre_publico, e.categoria, e.descripcion_publica,
         e.distrito, e.direccion_civil, e.referencia_ubicacion, e.latitud, e.longitud
  FROM demo_establecimientos_titularidad t
  JOIN demo_establecimientos e ON e.establecimiento_id = t.establecimiento_id
  WHERE t.titular_id = ? AND e.estado_publicacion = 'borrador'
`;

type FilaBorrador = {
  establecimiento_id: string;
  nombre_publico: string;
  categoria: BorradorRegistrado["categoria"];
  descripcion_publica: string | null;
  distrito: BorradorRegistrado["ubicacion"]["distrito"];
  direccion_civil: string;
  referencia_ubicacion: string | null;
  latitud: number | null;
  longitud: number | null;
};

export const DDL_TITULARIDAD_DEMO = `
CREATE TABLE IF NOT EXISTS demo_establecimientos_titularidad (
  establecimiento_id TEXT PRIMARY KEY NOT NULL
    REFERENCES demo_establecimientos(establecimiento_id) ON DELETE RESTRICT,
  titular_id TEXT NOT NULL CHECK (length(trim(titular_id)) > 0),
  referencia TEXT NOT NULL CHECK (length(trim(referencia)) > 0),
  origen TEXT NOT NULL CHECK (length(trim(origen)) > 0),
  autor TEXT NOT NULL CHECK (length(trim(autor)) > 0),
  fecha INTEGER NOT NULL CHECK (fecha >= 0)
) STRICT;
`;

export class RepositorioTitularidadDemoSql implements
  RepositorioTitularidad, UnidadTrabajoTitularidad, PuertoEscrituraRegistroEstablecimiento,
  PuertoLecturaBorradoresPropios, PuertoEscrituraEdicionBorrador {
  constructor(
    private readonly db: DatabaseSync,
    private readonly vincularElegibilidad: (conexion: DatabaseSync) => PuertoElegibilidadPropietario,
  ) {
    this.db.exec("PRAGMA foreign_keys = ON");
    this.comprobarClavesForaneas();
  }

  buscarPropio(establecimientoId: string, titularId: string): ProyeccionAutorizada | undefined {
    const fila = this.db.prepare(`
      SELECT e.establecimiento_id, e.nombre_publico
      FROM demo_establecimientos_titularidad t
      JOIN demo_establecimientos e ON e.establecimiento_id = t.establecimiento_id
      WHERE t.establecimiento_id = ? AND t.titular_id = ?
    `).get(establecimientoId, titularId);
    if (!fila) return undefined;
    if (typeof fila.establecimiento_id !== "string" || typeof fila.nombre_publico !== "string") {
      throw new Error("Proyección de establecimiento inválida");
    }
    return { establecimientoId: fila.establecimiento_id, nombrePublico: fila.nombre_publico };
  }

  leerBorradoresPropios(titularId: string, cantidad: number, desplazamiento: number): BorradorRegistrado[] {
    const filas = this.db.prepare(`
      ${SELECCION_BORRADORES_PROPIOS}
      ORDER BY e.establecimiento_id COLLATE BINARY ASC
      LIMIT ? OFFSET ?
    `).all(titularId, cantidad, desplazamiento) as FilaBorrador[];
    return filas.map((fila) => this.proyectarBorrador(fila));
  }

  leerBorradorPropio(establecimientoId: string, titularId: string): BorradorRegistrado | undefined {
    const fila = this.db.prepare(`
      ${SELECCION_BORRADORES_PROPIOS}
      AND e.establecimiento_id = ?
    `).get(titularId, establecimientoId) as FilaBorrador | undefined;
    return fila && this.proyectarBorrador(fila);
  }

  private proyectarBorrador(fila: FilaBorrador): BorradorRegistrado {
    return {
      establecimientoId: fila.establecimiento_id,
      nombrePublico: fila.nombre_publico,
      categoria: fila.categoria,
      estadoPublicacion: "borrador",
      ...(fila.descripcion_publica !== null ? { descripcionPublica: fila.descripcion_publica } : {}),
      ubicacion: {
        distrito: fila.distrito,
        direccionCivil: fila.direccion_civil,
        ...(fila.referencia_ubicacion !== null ? { referencia: fila.referencia_ubicacion } : {}),
        ...(fila.latitud !== null && fila.longitud !== null
          ? { coordenadas: { latitud: fila.latitud, longitud: fila.longitud } }
          : {}),
      },
    };
  }

  existeEstablecimiento(establecimientoId: string): boolean {
    return this.db.prepare(`
      SELECT 1 FROM demo_establecimientos WHERE establecimiento_id = ?
    `).get(establecimientoId) !== undefined;
  }

  insertarVinculoInicial(vinculo: VinculoTitularidad): boolean {
    if (!this.db.isTransaction) throw new Error("Asignación fuera de la unidad de trabajo");
    const resultado = this.db.prepare(`
      INSERT INTO demo_establecimientos_titularidad
        (establecimiento_id, titular_id, referencia, origen, autor, fecha)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(establecimiento_id) DO NOTHING
    `).run(
      vinculo.establecimientoId, vinculo.titularId, vinculo.referencia,
      vinculo.origen, vinculo.autor, vinculo.fecha,
    );
    return resultado.changes === 1;
  }

  registrarBorrador(
    borrador: BorradorRegistrado,
    usuarioId: string,
    fecha: number,
  ): "registrado" | "id-duplicado" | "prohibida" {
    return this.ejecutar(({ obtenerElegibilidad }) => {
      if (!obtenerElegibilidad().esPropietarioElegible(usuarioId)) return "prohibida";
      const { establecimientoId, ubicacion } = borrador;
      const insercion = this.db.prepare(`
        INSERT INTO demo_establecimientos (
          establecimiento_id, nombre_publico, categoria, descripcion_publica, distrito,
          direccion_civil, referencia_ubicacion, latitud, longitud, estado_publicacion
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador')
        ON CONFLICT(establecimiento_id) DO NOTHING
      `).run(
        establecimientoId, borrador.nombrePublico, borrador.categoria,
        borrador.descripcionPublica ?? null, ubicacion.distrito, ubicacion.direccionCivil,
        ubicacion.referencia ?? null, ubicacion.coordenadas?.latitud ?? null,
        ubicacion.coordenadas?.longitud ?? null,
      );
      if (insercion.changes !== 1) return "id-duplicado";

      if (!this.insertarVinculoInicial({
        establecimientoId,
        titularId: usuarioId,
        referencia: `registro:${establecimientoId}`,
        origen: "registro-propietario-demo",
        autor: usuarioId,
        fecha,
      })) {
        throw new Error("Vínculo inicial no acreditado");
      }
      return "registrado";
    });
  }

  editarBorrador(establecimientoId: string, titularId: string, cambios: CambiosBorrador):
    ReturnType<PuertoEscrituraEdicionBorrador["editarBorrador"]> {
    return this.enTransaccion(() => {
      if (!this.vincularElegibilidad(this.db).esPropietarioElegible(titularId)) {
        return { estado: "prohibida" };
      }

      const { nombrePublico, descripcionPublica, ubicacion } = cambios;
      const { distrito, direccionCivil, referencia, coordenadas } = ubicacion ?? {};
      const actualizacion = this.db.prepare(`
        UPDATE demo_establecimientos
        SET nombre_publico = COALESCE(?, nombre_publico),
            descripcion_publica = CASE WHEN ? THEN ? ELSE descripcion_publica END,
            distrito = COALESCE(?, distrito),
            direccion_civil = COALESCE(?, direccion_civil),
            referencia_ubicacion = CASE WHEN ? THEN ? ELSE referencia_ubicacion END,
            latitud = CASE WHEN ? THEN ? ELSE latitud END,
            longitud = CASE WHEN ? THEN ? ELSE longitud END
        WHERE establecimiento_id = ? AND estado_publicacion = 'borrador'
          AND EXISTS (
            SELECT 1 FROM demo_establecimientos_titularidad
            WHERE establecimiento_id = demo_establecimientos.establecimiento_id AND titular_id = ?
          )
      `).run(
        nombrePublico ?? null,
        Number(descripcionPublica !== undefined), descripcionPublica ?? null,
        distrito ?? null, direccionCivil ?? null,
        Number(referencia !== undefined), referencia ?? null,
        Number(coordenadas !== undefined), coordenadas?.latitud ?? null,
        Number(coordenadas !== undefined), coordenadas?.longitud ?? null,
        establecimientoId, titularId,
      );
      if (actualizacion.changes === 0) return { estado: "no-encontrada" };

      const borrador = this.leerBorradorPropio(establecimientoId, titularId);
      if (!borrador) throw new Error("Borrador editado no acreditado");
      return { estado: "editado", borrador };
    });
  }

  ejecutar<T extends string>(operacion: (contexto: ContextoTitularidad) => T): T {
    return this.enTransaccion(() => {
      const resultado = operacion({
        repositorio: this,
        obtenerElegibilidad: () => this.vincularElegibilidad(this.db),
      });
      if (typeof resultado !== "string") {
        throw new Error("Resultado no síncrono de la unidad de trabajo");
      }
      return resultado;
    });
  }

  private enTransaccion<T>(operacion: () => T): T {
    this.comprobarClavesForaneas();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const resultado = operacion();
      this.db.exec("COMMIT");
      return resultado;
    } catch {
      try {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
      } catch {
        // El cierre invalida la misma conexión compartida por ambos módulos.
        this.db.close();
      } finally {
        throw new Error("Unidad de trabajo de titularidad no disponible");
      }
    }
  }

  private comprobarClavesForaneas(): void {
    if (this.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys !== 1) {
      throw new Error("Integridad referencial de Establecimientos no disponible");
    }
  }
}
