import { fechaValida, generarBloques, PATRON_ID_M04 } from "../dominio/horarios-https.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";
import type { AlmacenHorariosM04 } from "./gestion-horario-m04.js";

export const ESTADOS_DISPONIBILIDAD_GRAS = ["libre", "reservado", "bloqueado", "impedido", "indeterminado"] as const;
export const MOTIVOS_CONFIGURACION_GRAS = ["horario_ausente", "sin_revision_aplicable", "procedencia_no_acreditada"] as const;
export const MAX_BLOQUES_GRAS_DIA = 24;

export class ErrorAgendaGras extends Error {
  constructor(readonly estado: 400 | 404) { super("Consulta de agenda denegada"); }
}

export interface RecursoActivoGras {
  establecimientoId: string;
  recursoId: string;
}

export class ConsultarAgendaGrasHttps {
  constructor(
    private readonly publicado: (id: string) => { categoria: string } | undefined,
    private readonly grasActivo: (id: string) => RecursoActivoGras | undefined,
    private readonly horarios: Pick<AlmacenHorariosM04, "leer" | "historia" | "limites" | "procedenciaRecurso">,
    private readonly ahora: () => number = Date.now,
  ) {}

  consultar(recursoId: string, fecha: string) {
    if (!PATRON_ID_M04.test(recursoId) || !fechaValida(fecha)) throw new ErrorAgendaGras(400);
    return this.horarios.leer(() => {
      const recurso = this.grasActivo(recursoId);
      if (!recurso || recurso.recursoId !== recursoId || this.publicado(recurso.establecimientoId)?.categoria !== "cancha") {
        throw new ErrorAgendaGras(404);
      }
      const { establecimientoId } = recurso;
      const base = { establecimientoId, recursoId, fecha, referenciaTemporal: REFERENCIA_FUNCIONAL,
        consultadaEn: new Date(this.ahora()).toISOString() };
      if (!this.horarios.procedenciaRecurso(establecimientoId, recursoId)) {
        return { ...base, estadoConfiguracion: "indeterminada", motivoConfiguracion: "procedencia_no_acreditada", bloques: [] };
      }

      const jornada = generarBloques(this.horarios.historia(establecimientoId), fecha, recursoId, this.horarios.limites(establecimientoId, recursoId));
      if (jornada.bloques.length > MAX_BLOQUES_GRAS_DIA) throw new Error("Jornada fuera del contrato");
      if (jornada.estadoConfiguracion === "indeterminada") {
        return { ...base, estadoConfiguracion: jornada.estadoConfiguracion, motivoConfiguracion: jornada.motivo, bloques: [] };
      }
      return { ...base, estadoConfiguracion: jornada.estadoConfiguracion,
        bloques: jornada.bloques.map(bloque => ({ ...bloque, estadoDisponibilidad: "indeterminado" as const })) };
    });
  }
}
