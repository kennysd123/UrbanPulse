import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import type { CategoriaEstablecimiento, HorarioAtencionDto } from "../../establecimientos/dominio/establecimiento.js";
import type {
  EntradaConsultaBloquesCancha, LecturaBloquesCancha,
} from "../../disponibilidad/aplicacion/consultar-bloques-configurados-cancha.js";
import {
  crearNavegacionColeccion, validarPaginacionColeccion,
  type EntradaConsultaColeccionSolicitudesEvento, type ParametrosLecturaColeccion,
} from "../../solicitudes/aplicacion/consultar-coleccion-solicitudes-evento.js";
import {
  aplicarCambiosRecurso, leerCambiosRecurso, MODALIDAD_POR_CATEGORIA, type RecursoPrivadoDemo,
} from "../dominio/recurso-privado-demo.js";

export interface ContextoRecursosPropios {
  identidad: PuertoIdentidad;
  buscarEstablecimientoPropio(establecimientoId: string, titularId: string): {
    categoria: CategoriaEstablecimiento;
    estado: "borrador" | "publicado" | "retirado";
  } | undefined;
  listar(establecimientoId: string, pagina: ParametrosLecturaColeccion): { recursos: RecursoPrivadoDemo[]; hayMas: boolean };
  buscar(establecimientoId: string, recursoId: string): RecursoPrivadoDemo | undefined;
  insertar(recurso: RecursoPrivadoDemo): void;
  editar(recurso: RecursoPrivadoDemo): void;
  activar(establecimientoId: string, recursoId: string): RecursoPrivadoDemo;
  leerHorariosAtencion(establecimientoId: string): readonly HorarioAtencionDto[];
  buscarModalidad(establecimientoId: string, recursoId: string): string | undefined;
  leerBloquesCancha(entrada: EntradaConsultaBloquesCancha): LecturaBloquesCancha;
}

export interface UnidadTrabajoRecursosPropios {
  ejecutar<T>(escritura: boolean, operacion: (ctx: ContextoRecursosPropios) => T): T;
}

type Operacion = { tipo: "listar"; pagina?: EntradaConsultaColeccionSolicitudesEvento }
  | { tipo: "registrar"; cuerpo: unknown }
  | { tipo: "consultar"; recursoId: string }
  | { tipo: "editar"; recursoId: string; cuerpo: unknown }
  | { tipo: "activar" | "desactivar"; recursoId: string };

export function identificadorValido(valor: string): boolean {
  return valor !== "" && valor === valor.trim() && valor !== "." && valor !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(valor);
}

export class GestionarRecursosPropiosDemo {
  constructor(private readonly trabajo: UnidadTrabajoRecursosPropios, private readonly generarId: () => string) {}

  ejecutar(credencial: string | undefined, establecimientoId: string, operacion: Operacion) {
    const escritura = operacion.tipo !== "listar" && operacion.tipo !== "consultar";
    try {
      return this.trabajo.ejecutar(escritura, ctx => {
        const acceso = ctx.identidad.resolverPrincipal(credencial);
        if (acceso.estado === "credencial-invalida") return { estado: "sin-credencial" } as const;
        if (acceso.estado === "fallo-tecnico") return { estado: "fallo-tecnico" } as const;
        if (!acceso.principal.roles.includes("propietario")) return { estado: "prohibida" } as const;
        if (!identificadorValido(establecimientoId) ||
            ("recursoId" in operacion && !identificadorValido(operacion.recursoId))) {
          return { estado: "entrada-invalida" } as const;
        }
        const establecimiento = ctx.buscarEstablecimientoPropio(establecimientoId, acceso.principal.usuarioId);
        if (!establecimiento) return { estado: "no-encontrado" } as const;

        if (operacion.tipo === "listar") {
          const pagina = operacion.pagina && validarPaginacionColeccion(operacion.pagina);
          if (!pagina || "campos" in pagina) return { estado: "entrada-invalida" } as const;
          const { recursos, hayMas } = ctx.listar(establecimientoId, pagina);
          return { estado: "listada", recursos, navegacion: crearNavegacionColeccion(pagina, hayMas) } as const;
        }

        const actual = "recursoId" in operacion ? ctx.buscar(establecimientoId, operacion.recursoId) : undefined;
        if ("recursoId" in operacion && !actual) return { estado: "no-encontrado" } as const;
        if (operacion.tipo === "consultar" && actual) return { estado: "consultado", recurso: actual } as const;
        if (establecimiento.estado === "retirado") return { estado: "establecimiento-retirado" } as const;

        const modalidad = MODALIDAD_POR_CATEGORIA[establecimiento.categoria];
        if (actual && actual.modalidad !== modalidad) return { estado: "modalidad-incompatible" } as const;
        if (actual && operacion.tipo === "activar") {
          if (actual.activo) return { estado: "actividad", recurso: actual, cambioAplicado: false } as const;
          const recurso = ctx.activar(establecimientoId, actual.recursoId);
          return { estado: "actividad", recurso, cambioAplicado: true } as const;
        }
        if (actual && operacion.tipo === "desactivar") {
          if (actual.activo) return { estado: "compromisos-no-acreditados" } as const;
          return { estado: "actividad", recurso: actual, cambioAplicado: false } as const;
        }
        if (!("cuerpo" in operacion)) return { estado: "entrada-invalida" } as const;
        const cambios = leerCambiosRecurso(operacion.cuerpo, operacion.tipo === "registrar");
        if (!cambios) return { estado: "entrada-invalida" } as const;
        if (actual) {
          const recurso: RecursoPrivadoDemo = {
            recursoId: actual.recursoId, establecimientoId, modalidad: actual.modalidad, activo: actual.activo,
            ...aplicarCambiosRecurso(actual, cambios),
          };
          ctx.editar(recurso);
          return { estado: "editado", recurso } as const;
        }
        if (cambios.nombre === undefined) return { estado: "entrada-invalida" } as const;
        const recurso: RecursoPrivadoDemo = {
          recursoId: this.generarId(), establecimientoId, modalidad, activo: false,
          ...aplicarCambiosRecurso({ nombre: cambios.nombre }, cambios),
        };
        ctx.insertar(recurso);
        return { estado: "registrado", recurso } as const;
      });
    } catch {
      return { estado: "fallo-tecnico" } as const;
    }
  }
}
