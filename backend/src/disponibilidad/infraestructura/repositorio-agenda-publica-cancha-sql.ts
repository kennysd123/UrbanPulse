import type { DatabaseSync } from "node:sqlite";
import type { PaqueteEvidencias } from "../dominio/contrato-evaluacion-cancha.js";
import type { EntradaPeriodo, FechaCivil } from "../dominio/periodo-temporal.js";
import type { LecturaPublicaCancha, PuertoLecturaPublicaCancha } from "../aplicacion/consultar-disponibilidad-publica-cancha.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "./repositorio-disponibilidad-publica-cancha-sql.js";

export const DDL_AGENDA_CANCHA_R3 = `
CREATE TABLE demo_agenda_espacial_sintetica_r3 (
  recurso_id TEXT NOT NULL,
  fecha TEXT NOT NULL,
  revision_configuracion TEXT NOT NULL,
  corte_id TEXT NOT NULL REFERENCES demo_cortes_sinteticos_cancha(corte_id),
  evidencia_json TEXT NOT NULL CHECK(json_valid(evidencia_json)),
  PRIMARY KEY (recurso_id, fecha, revision_configuracion, corte_id),
  FOREIGN KEY (recurso_id, fecha, revision_configuracion)
    REFERENCES demo_configuraciones_cancha(recurso_id, fecha_inicio, revision)
) STRICT;

CREATE TABLE demo_agenda_atribucion_sintetica_r3 (
  recurso_id TEXT NOT NULL,
  fecha TEXT NOT NULL,
  revision_configuracion TEXT NOT NULL,
  corte_id TEXT NOT NULL REFERENCES demo_cortes_sinteticos_cancha(corte_id),
  hecho_id TEXT NOT NULL REFERENCES demo_efectos_ocupacion_sinteticas_cancha(hecho_id),
  efecto_id TEXT NOT NULL,
  testigo_id TEXT NOT NULL UNIQUE CHECK(length(trim(testigo_id)) > 0),
  tipo_testigo TEXT NOT NULL CHECK(tipo_testigo IN ('reserva-confirmada-sintetica','bloqueo-operativo-sintetico')),
  inicio_fecha TEXT NOT NULL,
  inicio_minuto INTEGER NOT NULL CHECK(inicio_minuto BETWEEN 0 AND 1439),
  fin_fecha TEXT NOT NULL,
  fin_minuto INTEGER NOT NULL CHECK(fin_minuto BETWEEN 0 AND 1439),
  PRIMARY KEY (recurso_id, fecha, revision_configuracion, corte_id, hecho_id),
  FOREIGN KEY (recurso_id, fecha, revision_configuracion)
    REFERENCES demo_configuraciones_cancha(recurso_id, fecha_inicio, revision)
) STRICT;`;

type Paquete = PaqueteEvidencias<EntradaPeriodo>;
export type ComplementoEspacialAgenda = Pick<Paquete["baseSintetica"], "hechos" | "concesiones" | "universos"> &
  Pick<Paquete, "espacial" | "referencias">;

export function fechaIsoAgenda({ anio, mes, dia }: FechaCivil): string {
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export class RepositorioAgendaPublicaCanchaSql implements PuertoLecturaPublicaCancha {
  private readonly lectura: RepositorioDisponibilidadPublicaCanchaSql;

  constructor(db: DatabaseSync, alFijarInstantanea?: () => void, seleccionPiloto = false) {
    this.lectura = new RepositorioDisponibilidadPublicaCanchaSql(db, alFijarInstantanea, (recursoId, fecha) => {
      const consultadaEn = new Date().toISOString();
      const fechaIso = fechaIsoAgenda(fecha);
      const espacial = db.prepare(`
        SELECT r.revision_configuracion, r.corte_id, r.evidencia_json
        FROM demo_agenda_espacial_sintetica_r3 r
        JOIN demo_cortes_sinteticos_cancha c ON c.corte_id = r.corte_id AND c.activo = 1
        WHERE r.recurso_id = ? AND r.fecha = ?
      `).all(recursoId, fechaIso);
      const atribuciones = db.prepare(`
        SELECT a.* FROM demo_agenda_atribucion_sintetica_r3 a
        JOIN demo_cortes_sinteticos_cancha c ON c.corte_id = a.corte_id AND c.activo = 1
        WHERE a.recurso_id = ? AND a.fecha = ?
      `).all(recursoId, fechaIso);
      return lectura => {
        const revision = lectura.configuracion.tipo === "configuracion-registrada" ? lectura.configuracion.revision : undefined;
        const espacio = espacial.find(fila => fila.revision_configuracion === revision);
        const complementos = revision === undefined ? [] : atribuciones.filter(fila => fila.revision_configuracion === revision);
        // El complemento materializado se valida con el mismo contrato de evidencias
        // que el evaluador base. No se reconstruyen faltantes con valores de relleno.
        const testigos: ComplementoEspacialAgenda | undefined =
          espacio ? JSON.parse(String(espacio.evidencia_json)) : undefined;
        return {
          ...lectura,
          evidencias: { async obtener(entrada) {
            const origen = await lectura.evidencias.obtener(entrada);
            if (origen.tipo !== "obtenida" || !espacio || espacio.corte_id !== origen.paquete.baseSintetica.corte.corteId) return origen;
            if (!testigos || !Array.isArray(testigos.hechos) || !Array.isArray(testigos.concesiones) ||
                !Array.isArray(testigos.universos) || !Array.isArray(testigos.referencias)) {
              return { tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" };
            }
            const base = origen.paquete.baseSintetica;
            return { tipo: "obtenida", paquete: {
              ...origen.paquete,
              espacial: testigos.espacial,
              referencias: [...origen.paquete.referencias, ...testigos.referencias],
              baseSintetica: {
                ...base, hechos: [...base.hechos, ...testigos.hechos],
                concesiones: [...base.concesiones, ...testigos.concesiones],
                universos: [...base.universos, ...testigos.universos],
              },
            } };
          } },
          agenda: {
            consultadaEn,
            atribuir({ hechoId, efectoId, clase, periodo }) {
              const { inicio, fin } = periodo;
              const fila = complementos.find(a => a.hecho_id === hechoId && a.efecto_id === efectoId &&
                a.inicio_fecha === fechaIsoAgenda(inicio.fecha) && a.fin_fecha === fechaIsoAgenda(fin.fecha) &&
                a.inicio_minuto === inicio.hora.hora * 60 + inicio.hora.minuto &&
                a.fin_minuto === fin.hora.hora * 60 + fin.hora.minuto);
              if (clase === "compromiso-confirmado" && fila?.tipo_testigo === "reserva-confirmada-sintetica") return "reservado";
              if (clase === "restriccion-operativa" && fila?.tipo_testigo === "bloqueo-operativo-sintetico") return "bloqueado";
              return undefined;
            },
          },
        };
      };
    }, seleccionPiloto);
  }

  leer(recursoId: string, fecha: FechaCivil): Promise<LecturaPublicaCancha> {
    return this.lectura.leer(recursoId, fecha);
  }
}
