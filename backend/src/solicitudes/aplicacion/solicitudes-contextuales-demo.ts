import type { PuertoIdentidad, RolUsuario } from "../../usuarios/aplicacion/puerto-identidad.js";
import { validarSolicitudInicialEvento, type ModalidadEvento, type SolicitudInicialEvento } from "./registrar-solicitud-evento.js";
import {
  validarPaginacionColeccion, crearNavegacionColeccion,
  type EntradaConsultaColeccionSolicitudesEvento, type ParametrosLecturaColeccion,
} from "./consultar-coleccion-solicitudes-evento.js";

type DatosEvento = Pick<SolicitudInicialEvento,
  "solicitudId" | "unidadId" | "fechaEvento" | "cantidadPersonas" | "serviciosSolicitados">;
type EntradaContextual = DatosEvento & { establecimientoId: string };
export type SolicitudContextual = Readonly<EntradaContextual & { modalidad: ModalidadEvento; estado: "registrada" }>;

export interface ContextoSolicitudes {
  identidad: PuertoIdentidad;
  modalidadUnidadPublica(establecimientoId: string, unidadId: string): ModalidadEvento | undefined;
  guardar(solicitud: SolicitudContextual, clienteId: string): boolean;
  listar(titularId: string, parametros: ParametrosLecturaColeccion): { solicitudes: SolicitudContextual[]; hayMas: boolean };
}

export interface UnidadTrabajoSolicitudesContextuales {
  ejecutar<T>(modo: "lectura" | "escritura", operacion: (ctx: ContextoSolicitudes) => T): T;
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}
function esIdentificador(valor: unknown): valor is string {
  return typeof valor === "string" && valor.trim().length > 0;
}

const camposEntrada = [
  "solicitudId", "establecimientoId", "unidadId", "fechaEvento", "cantidadPersonas", "serviciosSolicitados",
];

function leerEntrada(valor: unknown): EntradaContextual | undefined {
  if (!esRegistro(valor) || Object.keys(valor).length !== camposEntrada.length ||
      !camposEntrada.every(campo => Object.hasOwn(valor, campo))) return undefined;
  const { solicitudId, establecimientoId, unidadId, fechaEvento, cantidadPersonas, serviciosSolicitados } = valor;
  if (!esIdentificador(solicitudId) || !esIdentificador(establecimientoId) || !esIdentificador(unidadId) ||
      !esRegistro(fechaEvento) || Object.keys(fechaEvento).length !== 3 ||
      typeof fechaEvento.anio !== "number" || typeof fechaEvento.mes !== "number" ||
      typeof fechaEvento.dia !== "number" || typeof cantidadPersonas !== "number" ||
      !Array.isArray(serviciosSolicitados) || !serviciosSolicitados.every(esIdentificador)) return undefined;
  return {
    solicitudId, establecimientoId, unidadId,
    fechaEvento: { anio: fechaEvento.anio, mes: fechaEvento.mes, dia: fechaEvento.dia },
    cantidadPersonas, serviciosSolicitados,
  };
}

function autorizar(identidad: PuertoIdentidad, credencial: string | undefined, rol: RolUsuario) {
  const resultado = identidad.resolverPrincipal(credencial);
  if (resultado.estado === "credencial-invalida") return { estado: "sin-credencial" } as const;
  if (resultado.estado === "fallo-tecnico") return { estado: "fallo-tecnico" } as const;
  if (!resultado.principal.roles.includes(rol)) return { estado: "prohibida" } as const;
  return { estado: "permitida", usuarioId: resultado.principal.usuarioId } as const;
}

export class SolicitudesContextualesDemo {
  constructor(private readonly trabajo: UnidadTrabajoSolicitudesContextuales) {}

  registrar(credencial: string | undefined, cuerpo: unknown) {
    try {
      return this.trabajo.ejecutar("escritura", ctx => {
        const acceso = autorizar(ctx.identidad, credencial, "cliente");
        if (acceso.estado !== "permitida") return acceso;
        const entrada = leerEntrada(cuerpo);
        if (!entrada) return { estado: "entrada-invalida" } as const;
        const modalidad = ctx.modalidadUnidadPublica(entrada.establecimientoId, entrada.unidadId);
        if (!modalidad) return { estado: "unidad-no-encontrada" } as const;
        if (validarSolicitudInicialEvento({ ...entrada, modalidad, clienteId: acceso.usuarioId }).length) {
          return { estado: "entrada-invalida" } as const;
        }
        const solicitud: SolicitudContextual = { ...entrada, modalidad, estado: "registrada" };
        return ctx.guardar(solicitud, acceso.usuarioId)
          ? { estado: "registrada", solicitud } as const
          : { estado: "id-duplicado" } as const;
      });
    } catch {
      return { estado: "fallo-tecnico" } as const;
    }
  }

  bandeja(credencial: string | undefined, entrada: EntradaConsultaColeccionSolicitudesEvento | undefined) {
    try {
      return this.trabajo.ejecutar("lectura", ctx => {
        const acceso = autorizar(ctx.identidad, credencial, "propietario");
        if (acceso.estado !== "permitida") return acceso;
        const paginacion = entrada && validarPaginacionColeccion(entrada);
        if (!paginacion || "campos" in paginacion) return { estado: "entrada-invalida" } as const;
        const { solicitudes, hayMas } = ctx.listar(acceso.usuarioId, paginacion);
        return { estado: "consultada", solicitudes, navegacion: crearNavegacionColeccion(paginacion, hayMas) } as const;
      });
    } catch {
      return { estado: "fallo-tecnico" } as const;
    }
  }
}
