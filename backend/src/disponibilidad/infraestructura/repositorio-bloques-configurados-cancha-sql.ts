import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type {
  EntradaConsultaBloquesCancha,
  LecturaBloquesCancha,
  PuertoLecturaBloquesCancha,
} from "../aplicacion/consultar-bloques-configurados-cancha.js";
import type { FechaCivil, HoraCivil } from "../dominio/periodo-temporal.js";

export const DDL_BLOQUES_CONFIGURADOS_CANCHA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS demo_configuraciones_cancha (
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_inicio TEXT NOT NULL CHECK (fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  PRIMARY KEY (recurso_id, fecha_inicio, revision),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_bloques_configurados_cancha (
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_inicio TEXT NOT NULL CHECK (fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  bloque_id TEXT NOT NULL CHECK (typeof(bloque_id) = 'text' AND length(trim(bloque_id)) > 0),
  inicio_minuto INTEGER NOT NULL CHECK (typeof(inicio_minuto) = 'integer' AND inicio_minuto BETWEEN 0 AND 1439),
  fecha_fin TEXT NOT NULL CHECK (fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  fin_minuto INTEGER NOT NULL CHECK (typeof(fin_minuto) = 'integer' AND fin_minuto BETWEEN 0 AND 1439),
  CHECK (fecha_fin > fecha_inicio OR (fecha_fin = fecha_inicio AND fin_minuto > inicio_minuto)),
  PRIMARY KEY (recurso_id, fecha_inicio, revision, bloque_id),
  FOREIGN KEY (recurso_id, fecha_inicio, revision)
    REFERENCES demo_configuraciones_cancha(recurso_id, fecha_inicio, revision) ON DELETE RESTRICT
);
`;

export const FILTRO_REVISION_VIGENTE_PILOTO = `
  AND c.revision = (SELECT v.revision FROM demo_rf09d_revision_vigente v
    WHERE v.recurso_id = c.recurso_id AND v.fecha = c.fecha_inicio)`;

const selectConfiguracion = (piloto: boolean) => `
SELECT r.recurso_id, r.modalidad, c.fecha_inicio, c.revision,
       b.rowid IS NOT NULL AS tiene_detalle, b.bloque_id, b.inicio_minuto, b.fecha_fin, b.fin_minuto
FROM demo_recursos_establecimiento AS r
LEFT JOIN demo_configuraciones_cancha AS c
  ON c.recurso_id = r.recurso_id AND c.fecha_inicio = ? ${piloto ? FILTRO_REVISION_VIGENTE_PILOTO : ""}
LEFT JOIN demo_bloques_configurados_cancha AS b
  ON b.recurso_id = c.recurso_id AND b.fecha_inicio = c.fecha_inicio AND b.revision = c.revision
WHERE r.recurso_id = ?
ORDER BY c.revision COLLATE BINARY, b.inicio_minuto, b.bloque_id COLLATE BINARY
`;

const DATOS_INVALIDOS = { tipo: "fallo-tecnico", causa: "datos-invalidos" } as const;

function codificarFecha({ anio, mes, dia }: FechaCivil): string {
  return [String(anio).padStart(4, "0"), String(mes).padStart(2, "0"), String(dia).padStart(2, "0")].join("-");
}

function leerFecha(valor: SQLOutputValue): FechaCivil | undefined {
  if (typeof valor !== "string" || valor.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return undefined;
  }

  const [anio, mes, dia] = valor.split("-").map(Number);
  return { anio, mes, dia };
}

function leerHora(valor: SQLOutputValue): HoraCivil | undefined {
  if (typeof valor !== "bigint" || valor < 0n || valor > 1439n) {
    return undefined;
  }

  const minutos = Number(valor);
  return { hora: Math.floor(minutos / 60), minuto: minutos % 60 };
}

export class RepositorioBloquesConfiguradosCanchaSql implements PuertoLecturaBloquesCancha {
  constructor(private readonly db: DatabaseSync, private readonly piloto = false) {}

  async leer(entrada: EntradaConsultaBloquesCancha): Promise<LecturaBloquesCancha> {
    return this.leerSincrono(entrada);
  }

  leerSincrono(entrada: EntradaConsultaBloquesCancha): LecturaBloquesCancha {
    let filas: Record<string, SQLOutputValue>[];
    try {
      const sentencia = this.db.prepare(selectConfiguracion(this.piloto));
      sentencia.setReadBigInts(true);
      filas = sentencia.all(codificarFecha(entrada.fecha), entrada.recursoId);
    } catch {
      return { tipo: "fallo-tecnico", causa: "lectura-fallida" };
    }

    if (filas.length === 0) {
      return { tipo: "recurso-inexistente" };
    }

    const { recurso_id: recursoId, modalidad } = filas[0];
    if (typeof recursoId !== "string" || typeof modalidad !== "string" || !modalidad.trim()) {
      return DATOS_INVALIDOS;
    }
    if (modalidad !== "gras_sintetico") {
      return { tipo: "recurso-leido", recursoId, modalidad: "otra", revisiones: [] };
    }

    const cabeceras = new Map<string, FechaCivil>();
    for (const fila of filas) {
      if (fila.revision === null && fila.fecha_inicio === null) {
        continue;
      }

      const fecha = leerFecha(fila.fecha_inicio);
      if (typeof fila.revision !== "string" || !fila.revision.trim() || fecha === undefined) {
        return DATOS_INVALIDOS;
      }
      cabeceras.set(fila.revision, fecha);
    }

    // Solo una revisión permite decodificar el detalle.
    const revisiones = Array.from(cabeceras, ([revision, fecha]) => ({
      revision,
      fecha,
      bloques: cabeceras.size === 1
        ? filas.filter((fila) => fila.tiene_detalle === 1n).map((fila) => ({
            bloqueId: fila.bloque_id,
            inicio: { fecha, hora: leerHora(fila.inicio_minuto) },
            fin: { fecha: leerFecha(fila.fecha_fin), hora: leerHora(fila.fin_minuto) },
          }))
        : undefined,
    }));
    return { tipo: "recurso-leido", recursoId, modalidad: "cancha", revisiones };
  }
}
