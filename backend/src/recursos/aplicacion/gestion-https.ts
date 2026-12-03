import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { autorizarPropietario } from "../../establecimientos/aplicacion/autorizacion-propietario.js";
import type { CategoriaEstablecimiento } from "../../establecimientos/dominio/establecimiento.js";
import type { EstadoPublicacion } from "../../establecimientos/dominio/gestion-https.js";
import {
  aplicarCambiosRecurso, leerCambiosRecurso, MODALIDAD_POR_CATEGORIA, type RecursoPrivadoDemo,
} from "../dominio/recurso-privado-demo.js";

export type PermisoRecurso =
  | "recursos:leer"
  | "recursos:crear"
  | "recursos:editar"
  | "recursos:activar"
  | "recursos:desactivar";

export const PERMISOS_PROPIETARIO_RECURSOS: ReadonlySet<PermisoRecurso> = new Set([
  "recursos:leer",
  "recursos:crear",
  "recursos:editar",
  "recursos:activar",
  "recursos:desactivar",
]);

export type CodigoConflictoRecurso =
  | "establecimiento_retirado"
  | "modalidad_incompatible"
  | "compromisos_no_acreditados";

export type EstadoErrorRecursos = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503;

export class ErrorRecursosHttps extends Error {
  constructor(readonly estado: EstadoErrorRecursos, readonly codigo?: CodigoConflictoRecurso) {
    super("Operación M03 denegada");
  }
}

export interface PuertoEstablecimientoPropio {
  propia(establecimientoId: string, titularId: string): {
    categoria: CategoriaEstablecimiento;
    estadoPublicacion: EstadoPublicacion;
  } | undefined;
}

export interface AlmacenRecursosHttps {
  leer<T>(operacion: () => T): T;
  escribir<T>(operacion: () => T): T;
  listar(establecimientoId: string, limite: number, desplazamiento: number): RecursoPrivadoDemo[];
  buscar(establecimientoId: string, recursoId: string): RecursoPrivadoDemo | undefined;
  insertar(recurso: RecursoPrivadoDemo): void;
  editar(recurso: RecursoPrivadoDemo): void;
  activar(establecimientoId: string, recursoId: string): RecursoPrivadoDemo;
}

export type EvaluadorPermisoRecurso = (usuarioId: string, permiso: PermisoRecurso) => boolean;

/** Casos de uso privados HTTPS para el inventario y actividad de recursos propios (M03 R1). */
export class GestionRecursosHttps {
  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly establecimientos: PuertoEstablecimientoPropio,
    private readonly datos: AlmacenRecursosHttps,
    private readonly idNuevo: () => string,
    private readonly permiso: EvaluadorPermisoRecurso = (_usuarioId, p) => PERMISOS_PROPIETARIO_RECURSOS.has(p),
  ) {}

  autorizar(token: string | undefined, permiso: PermisoRecurso): string {
    const resultado = autorizarPropietario(this.identidad, token, id => this.permiso(id, permiso));
    if (resultado.estado !== "permitida") {
      throw new ErrorRecursosHttps(resultado.estado === "sin-credencial" ? 401 : resultado.estado === "prohibida" ? 403 : 503);
    }
    return resultado.usuarioId;
  }

  prevalidarContexto(token: string | undefined, permiso: PermisoRecurso,
    establecimientoId: string, recursoId?: string): void {
    this.datos.leer(() => {
      const titular = this.autorizar(token, permiso);
      if (!this.establecimientos.propia(establecimientoId, titular)) throw new ErrorRecursosHttps(404);
      if (recursoId !== undefined && !this.datos.buscar(establecimientoId, recursoId)) {
        throw new ErrorRecursosHttps(404);
      }
    });
  }

  listar(token: string | undefined, establecimientoId: string, limite: number, desplazamiento: number) {
    return this.datos.leer(() => {
      const titular = this.autorizar(token, "recursos:leer");
      if (!this.establecimientos.propia(establecimientoId, titular)) throw new ErrorRecursosHttps(404);
      const filas = this.datos.listar(establecimientoId, limite + 1, desplazamiento);
      const hayMas = filas.length > limite;
      const siguiente = desplazamiento + limite;
      const limiteNavegacionAlcanzado = hayMas && siguiente > 10000;
      return {
        recursos: filas.slice(0, limite),
        navegacion: {
          limite,
          desplazamiento,
          hayMas,
          siguienteDesplazamiento: hayMas && !limiteNavegacionAlcanzado ? siguiente : null,
          limiteNavegacionAlcanzado,
        },
      };
    });
  }

  detalle(token: string | undefined, establecimientoId: string, recursoId: string) {
    return this.datos.leer(() => {
      const titular = this.autorizar(token, "recursos:leer");
      if (!this.establecimientos.propia(establecimientoId, titular)) throw new ErrorRecursosHttps(404);
      const recurso = this.datos.buscar(establecimientoId, recursoId);
      if (!recurso) throw new ErrorRecursosHttps(404);
      return { recurso };
    });
  }

  alta(token: string | undefined, establecimientoId: string, entrada: unknown) {
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "recursos:crear");
      const est = this.establecimientos.propia(establecimientoId, titular);
      if (!est) throw new ErrorRecursosHttps(404);
      if (est.estadoPublicacion === "retirado") throw new ErrorRecursosHttps(409, "establecimiento_retirado");
      const cambios = leerCambiosRecurso(entrada, true);
      if (!cambios || cambios.nombre === undefined) throw new ErrorRecursosHttps(400);
      const modalidad = MODALIDAD_POR_CATEGORIA[est.categoria];
      const recurso: RecursoPrivadoDemo = {
        recursoId: this.idNuevo(),
        establecimientoId,
        modalidad,
        activo: false,
        ...aplicarCambiosRecurso({ nombre: cambios.nombre }, cambios),
      };
      this.datos.insertar(recurso);
      return { recurso };
    });
  }

  editar(token: string | undefined, establecimientoId: string, recursoId: string, entrada: unknown) {
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "recursos:editar");
      const est = this.establecimientos.propia(establecimientoId, titular);
      if (!est) throw new ErrorRecursosHttps(404);
      const actual = this.datos.buscar(establecimientoId, recursoId);
      if (!actual) throw new ErrorRecursosHttps(404);
      if (est.estadoPublicacion === "retirado") throw new ErrorRecursosHttps(409, "establecimiento_retirado");
      if (actual.modalidad !== MODALIDAD_POR_CATEGORIA[est.categoria]) {
        throw new ErrorRecursosHttps(409, "modalidad_incompatible");
      }
      const cambios = leerCambiosRecurso(entrada, false);
      if (!cambios) throw new ErrorRecursosHttps(400);
      const recurso: RecursoPrivadoDemo = {
        recursoId: actual.recursoId,
        establecimientoId,
        modalidad: actual.modalidad,
        activo: actual.activo,
        ...aplicarCambiosRecurso(actual, cambios),
      };
      this.datos.editar(recurso);
      return { recurso };
    });
  }

  activar(token: string | undefined, establecimientoId: string, recursoId: string) {
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "recursos:activar");
      const est = this.establecimientos.propia(establecimientoId, titular);
      if (!est) throw new ErrorRecursosHttps(404);
      const actual = this.datos.buscar(establecimientoId, recursoId);
      if (!actual) throw new ErrorRecursosHttps(404);
      if (est.estadoPublicacion === "retirado") throw new ErrorRecursosHttps(409, "establecimiento_retirado");
      if (actual.modalidad !== MODALIDAD_POR_CATEGORIA[est.categoria]) {
        throw new ErrorRecursosHttps(409, "modalidad_incompatible");
      }
      if (actual.activo) return { recurso: actual, cambioAplicado: false };
      const recurso = this.datos.activar(establecimientoId, actual.recursoId);
      return { recurso, cambioAplicado: true };
    });
  }

  desactivar(token: string | undefined, establecimientoId: string, recursoId: string) {
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "recursos:desactivar");
      const est = this.establecimientos.propia(establecimientoId, titular);
      if (!est) throw new ErrorRecursosHttps(404);
      const actual = this.datos.buscar(establecimientoId, recursoId);
      if (!actual) throw new ErrorRecursosHttps(404);
      if (est.estadoPublicacion === "retirado") throw new ErrorRecursosHttps(409, "establecimiento_retirado");
      if (actual.modalidad !== MODALIDAD_POR_CATEGORIA[est.categoria]) {
        throw new ErrorRecursosHttps(409, "modalidad_incompatible");
      }
      if (actual.activo) throw new ErrorRecursosHttps(409, "compromisos_no_acreditados");
      return { recurso: actual, cambioAplicado: false };
    });
  }
}
