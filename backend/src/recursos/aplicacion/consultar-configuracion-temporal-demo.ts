import {
  validarLecturaBloquesCancha,
} from "../../disponibilidad/aplicacion/consultar-bloques-configurados-cancha.js";
import type { FechaCivil } from "../../disponibilidad/dominio/periodo-temporal.js";
import { identificadorValido, type UnidadTrabajoRecursosPropios } from "./gestionar-recursos-propios-demo.js";
import { MODALIDAD_POR_CATEGORIA } from "../dominio/recurso-privado-demo.js";

type Consulta = { tipo: "horarios" } | { tipo: "bloques"; recursoId: string; fecha: FechaCivil };

export class ConsultarConfiguracionTemporalDemo {
  constructor(private readonly trabajo: UnidadTrabajoRecursosPropios) {}

  ejecutar(credencial: string | undefined, establecimientoId: string, consulta: Consulta) {
    if (!identificadorValido(establecimientoId) ||
        (consulta.tipo === "bloques" && !identificadorValido(consulta.recursoId))) {
      return { estado: "entrada-invalida" } as const;
    }
    try {
      return this.trabajo.ejecutar(false, ctx => {
        const acceso = ctx.identidad.resolverPrincipal(credencial);
        if (acceso.estado === "credencial-invalida") return { estado: "sin-credencial" } as const;
        if (acceso.estado === "fallo-tecnico") return { estado: "fallo-tecnico" } as const;
        if (!acceso.principal.roles.includes("propietario")) return { estado: "prohibida" } as const;
        const establecimiento = ctx.buscarEstablecimientoPropio(establecimientoId, acceso.principal.usuarioId);
        if (!establecimiento) return { estado: "no-encontrado" } as const;

        if (consulta.tipo === "horarios") {
          const horarios = ctx.leerHorariosAtencion(establecimientoId);
          return { estado: "horarios", horarios } as const;
        }

        const { recursoId, fecha } = consulta;
        const modalidad = ctx.buscarModalidad(establecimientoId, recursoId);
        if (modalidad === undefined) return { estado: "no-encontrado" } as const;
        if (establecimiento.categoria !== "cancha" || modalidad !== MODALIDAD_POR_CATEGORIA.cancha) {
          return { estado: "modalidad-incompatible" } as const;
        }
        const entrada = { recursoId, fecha };
        const resultado = validarLecturaBloquesCancha(entrada, ctx.leerBloquesCancha(entrada));
        switch (resultado.tipo) {
          case "configuracion-registrada":
          case "configuracion-ausente":
          case "multiples-revisiones":
            return { estado: "bloques", resultado } as const;
          default:
            return { estado: "fallo-tecnico" } as const;
        }
      });
    } catch {
      return { estado: "fallo-tecnico" } as const;
    }
  }
}
