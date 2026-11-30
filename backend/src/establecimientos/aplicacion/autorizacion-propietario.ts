import type {
  PrincipalAutenticado,
  PuertoElegibilidadPropietario,
  PuertoIdentidad,
} from "../../usuarios/aplicacion/puerto-identidad.js";

export type AccesoPropietarioDenegado = { estado: "sin-credencial" | "prohibida" | "fallo-tecnico" };

export function autorizarPropietario(
  identidad: PuertoIdentidad,
  credencial: string | undefined,
  permiso: (usuarioId: string) => boolean,
): { estado: "permitida"; usuarioId: string } | AccesoPropietarioDenegado {
  const resultado = identidad.resolverPrincipal(credencial);
  if (resultado.estado === "credencial-invalida") return { estado: "sin-credencial" };
  if (resultado.estado === "fallo-tecnico") return { estado: "fallo-tecnico" };
  const { usuarioId, roles } = resultado.principal;
  if (!roles.includes("propietario") || !permiso(usuarioId)) return { estado: "prohibida" };
  return { estado: "permitida", usuarioId };
}

export type OperacionPrivada = "leer" | "escribir";

export interface ProyeccionAutorizada {
  readonly establecimientoId: string;
  readonly nombrePublico: string;
}

export interface EvidenciaTitularidad {
  readonly establecimientoId: string;
  readonly titularId: string;
  readonly referencia: string;
  readonly origen: string;
}

export interface VinculoTitularidad extends EvidenciaTitularidad {
  readonly autor: string;
  readonly fecha: number;
}

export interface RepositorioTitularidad {
  buscarPropio(establecimientoId: string, titularId: string): ProyeccionAutorizada | undefined;
  existeEstablecimiento(establecimientoId: string): boolean;
  insertarVinculoInicial(vinculo: VinculoTitularidad): boolean;
}

export interface ContextoTitularidad {
  readonly repositorio: RepositorioTitularidad;
  obtenerElegibilidad: () => PuertoElegibilidadPropietario;
}

export interface UnidadTrabajoTitularidad {
  ejecutar<T extends string>(operacion: (contexto: ContextoTitularidad) => T): T;
}

interface SolicitudPrivada {
  readonly credencial: string | undefined;
  readonly operacion: OperacionPrivada;
  leerIdentificador: () => string | undefined;
  validarContenido: () => boolean;
}

interface AutorizacionPermitida {
  readonly estado: "permitida";
  readonly operacion: OperacionPrivada;
  readonly principal: PrincipalAutenticado;
  readonly recurso: ProyeccionAutorizada;
}

type EstadoDenegacion = "sin-credencial" | "prohibida" | "entrada-invalida"
  | "no-encontrada" | "fallo-tecnico";

export type ResultadoAutorizacion =
  | AutorizacionPermitida
  | { readonly estado: EstadoDenegacion };

export type ResultadoAsignacion = "asignada" | "denegada" | "fallo-tecnico";

interface OperadorLocal {
  readonly autoridad: symbol;
  readonly autor: string;
}

function textoValido(texto: string | undefined): texto is string {
  return typeof texto === "string" && texto.length > 0
    && texto === texto.trim() && !/[\u0000-\u001f\u007f]/.test(texto);
}

export class AutorizacionPropietario {
  private readonly permisosEmitidos = new WeakSet<AutorizacionPermitida>();

  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly repositorio: RepositorioTitularidad,
    private readonly unidadTrabajo: UnidadTrabajoTitularidad,
    private readonly operadorLocal: OperadorLocal,
    private readonly permiteOperacion: (operacion: OperacionPrivada) => boolean,
    private readonly ahora: () => number = Date.now,
  ) {}

  autorizar(solicitud: SolicitudPrivada): ResultadoAutorizacion {
    try {
      const identidad = this.identidad.resolverPrincipal(solicitud.credencial);
      if (identidad.estado === "fallo-tecnico") return { estado: "fallo-tecnico" };
      if (identidad.estado === "credencial-invalida") return { estado: "sin-credencial" };

      const { principal } = identidad;
      if (!principal.roles.includes("propietario") || !this.permiteOperacion(solicitud.operacion)) {
        return { estado: "prohibida" };
      }

      const establecimientoId = solicitud.leerIdentificador();
      if (!textoValido(establecimientoId)) return { estado: "entrada-invalida" };

      const recurso = this.repositorio.buscarPropio(establecimientoId, principal.usuarioId);
      if (!recurso) return { estado: "no-encontrada" };
      if (!solicitud.validarContenido()) return { estado: "entrada-invalida" };

      const permiso: AutorizacionPermitida = Object.freeze({
        estado: "permitida", operacion: solicitud.operacion, principal, recurso: Object.freeze(recurso),
      });
      this.permisosEmitidos.add(permiso);
      return permiso;
    } catch {
      return { estado: "fallo-tecnico" };
    }
  }

  asignarInicial(
    autoridad: symbol,
    establecimientoId: string,
    titularId: string,
    evidencia: EvidenciaTitularidad,
  ): ResultadoAsignacion {
    if (autoridad !== this.operadorLocal.autoridad || !textoValido(this.operadorLocal.autor)
      || !textoValido(establecimientoId) || !textoValido(titularId)
      || !textoValido(evidencia.referencia) || !textoValido(evidencia.origen)
      || evidencia.establecimientoId !== establecimientoId || evidencia.titularId !== titularId) {
      return "denegada";
    }

    try {
      const fecha = this.ahora();
      if (!Number.isSafeInteger(fecha) || fecha < 0) return "fallo-tecnico";

      return this.unidadTrabajo.ejecutar(({ repositorio, obtenerElegibilidad }) => {
        if (!repositorio.existeEstablecimiento(establecimientoId)
          || !obtenerElegibilidad().esPropietarioElegible(titularId)) {
          return "denegada";
        }

        return repositorio.insertarVinculoInicial({
          establecimientoId, titularId, referencia: evidencia.referencia,
          origen: evidencia.origen, autor: this.operadorLocal.autor, fecha,
        }) ? "asignada" : "denegada";
      });
    } catch {
      return "fallo-tecnico";
    }
  }

  ejecutarEfectoAutorizado(
    autorizacion: AutorizacionPermitida,
    efecto: (recurso: ProyeccionAutorizada) => undefined,
  ): "ejecutado" | "prohibida" | "no-encontrada" | "fallo-tecnico" {
    if (autorizacion.operacion !== "escribir" || !this.permisosEmitidos.has(autorizacion)) {
      return "prohibida";
    }

    try {
      return this.unidadTrabajo.ejecutar(({ repositorio }) => {
        const recurso = repositorio.buscarPropio(
          autorizacion.recurso.establecimientoId,
          autorizacion.principal.usuarioId,
        );
        if (!recurso) return "no-encontrada";

        efecto(recurso);
        return "ejecutado";
      });
    } catch {
      return "fallo-tecnico";
    }
  }
}
