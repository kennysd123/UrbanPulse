// M03 · Aplicación de la configuración comercial versionada por recurso de gras (tarea 1.1).
// Produce revisiones de específicos y unidades acreditadas para CF02; consume titularidad y política M02.

import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import {
  autorizarComercial, ErrorComercialGras, exigirTitular,
  type ControlAmbito, type Corte, type Escritura, type EvaluadorPermisoComercial, type Id, type LecturaPoliticaM02,
  type PermisoComercialGras, type Revision,
} from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import {
  instanteVigencia, PATRON_ID_COMERCIAL, revisionAplicable, textoVigencia, validarNuevaRevision,
  type Adelanto, type Franja, type Modo, type RevisionPolitica,
} from "../../establecimientos/dominio/politica-comercial-gras.js";
import {
  interpretarConfiguracionPut, politicaEfectiva, resolverUnidades,
  type EspecificosGras, type ResolucionUnidades, type RevisionConfiguracion, type RevisionEspacial,
} from "../dominio/configuracion-comercial-gras.js";

export type RecursoComercial = Readonly<{ recursoId: Id; establecimientoId: Id; modalidad: string; activo: boolean }>;
export type ConsultaUnidades = Readonly<{ establecimientoId: Id; recursoId: Id; inicioMs: number; finMs: number }>;

/** Productor M03 → CF02 y M05: relación recurso/establecimiento, específicos, vigencias y unidades. */
export interface LecturaConfiguracionM03 {
  recurso(corte: Corte, recursoId: Id): RecursoComercial | null;
  configuraciones(corte: Corte, recursoId: Id): readonly RevisionConfiguracion[];
  espacio(corte: Corte, establecimientoId: Id): readonly RevisionEspacial[];
}

export interface AlmacenConfiguracionM03 extends LecturaConfiguracionM03 {
  registrarConfiguracion(scope: Escritura, recursoId: Id, revision: RevisionConfiguracion): void;
}

/** Unidades físicas de la selección resueltas sobre la revisión espacial M03 aplicable. */
export function unidadesDeSeleccion(lectura: LecturaConfiguracionM03, corte: Corte, consulta: ConsultaUnidades): ResolucionUnidades {
  return resolverUnidades(lectura.espacio(corte, consulta.establecimientoId), consulta.recursoId,
    consulta.inicioMs, consulta.finMs);
}

export type EspecificoRespuesta = Readonly<{ modalidadPago: Modo | null; adelanto: Adelanto | null; franjas: readonly Franja[] | null }>;
export type ConfiguracionComercialGrasRespuesta = Readonly<{
  recursoId: Id; revision: Revision | null; vigenteDesde: string | null;
  heredado: Readonly<{ modalidadPago: Modo; adelanto: Adelanto | null; franjas: readonly Franja[] }>;
  especifico: EspecificoRespuesta | null;
}>;

function proyectar(recursoId: Id, general: RevisionPolitica, configuracion: RevisionConfiguracion | undefined)
  : ConfiguracionComercialGrasRespuesta {
  const { modalidadPago, adelanto, franjas } = general.politica;
  const e: EspecificosGras | undefined = configuracion?.especificos;
  return {
    recursoId, revision: configuracion?.revision ?? null,
    vigenteDesde: configuracion ? textoVigencia(configuracion.desdeMs) : null,
    heredado: { modalidadPago, adelanto, franjas },
    especifico: e ? { modalidadPago: e.modalidadPago, adelanto: e.adelanto, franjas: e.franjas } : null,
  };
}

/**
 * Revisiones M02 que gobernarán [desde, ∞): la aplicable en desde y todas las posteriores.
 * El específico debe respetar las restricciones de cada una.
 */
export function politicasAfectadas(politicas: readonly RevisionPolitica[], desdeMs: number): readonly RevisionPolitica[] {
  const aplicable = revisionAplicable(politicas, desdeMs);
  return politicas.filter(p => p === aplicable || p.desdeMs > desdeMs);
}

/** Casos de uso HTTPS de M03: consultar herencia/específicos y registrar revisiones por recurso. */
export class GestionConfiguracionComercialGras {
  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly ambito: ControlAmbito,
    private readonly almacen: AlmacenConfiguracionM03,
    private readonly politicaM02: LecturaPoliticaM02,
    private readonly reloj: () => number = Date.now,
    private readonly permiso: EvaluadorPermisoComercial = () => true,
  ) {}

  autorizar(token: string | undefined, permiso: PermisoComercialGras): Id {
    return autorizarComercial(this.identidad, token, permiso, this.permiso);
  }

  private contexto(corte: Corte, token: string | undefined, permiso: PermisoComercialGras, recursoId: string) {
    const actor = this.autorizar(token, permiso);
    const recurso = this.almacen.recurso(corte, recursoId);
    if (!recurso) throw new ErrorComercialGras(404);
    const { ficha } = exigirTitular(this.politicaM02, corte, recurso.establecimientoId, actor);
    if (ficha.categoria !== "cancha" || recurso.modalidad !== "gras_sintetico") {
      throw permiso === "comercial-gras:leer" ? new ErrorComercialGras(404) : new ErrorComercialGras(409, "modalidad_incompatible");
    }
    return { actor, recurso, ficha };
  }

  leer(token: string | undefined, recursoId: string): ConfiguracionComercialGrasRespuesta {
    if (!PATRON_ID_COMERCIAL.test(recursoId)) throw new ErrorComercialGras(400);
    return this.ambito.leer(corte => {
      const { recurso } = this.contexto(corte, token, "comercial-gras:leer", recursoId);
      const general = this.politicaM02.politicas(corte, recurso.establecimientoId).at(-1);
      if (!general) throw new ErrorComercialGras(404, "politica_no_registrada");
      return proyectar(recursoId, general, this.almacen.configuraciones(corte, recursoId).at(-1));
    });
  }

  guardar(token: string | undefined, recursoId: string, entrada: unknown) {
    if (!PATRON_ID_COMERCIAL.test(recursoId)) throw new ErrorComercialGras(400);
    const put = interpretarConfiguracionPut(entrada);
    if (!put) throw new ErrorComercialGras(400);
    const desdeMs = instanteVigencia(put.vigenteDesde);
    if (desdeMs === undefined) throw new ErrorComercialGras(400);
    return this.ambito.escribir(scope => {
      const { actor, recurso, ficha } = this.contexto(scope, token, "comercial-gras:escribir", recursoId);
      if (ficha.estadoPublicacion === "retirado") throw new ErrorComercialGras(409, "establecimiento_retirado");
      const politicas = this.politicaM02.politicas(scope, recurso.establecimientoId);
      if (!politicas.length) throw new ErrorComercialGras(409, "politica_no_registrada");
      const ahora = this.reloj();
      if (!Number.isSafeInteger(ahora) || ahora < 0) throw new ErrorComercialGras(503);
      const ultima = this.almacen.configuraciones(scope, recursoId).at(-1);
      const motivo = validarNuevaRevision(ultima, put.revisionEsperada, desdeMs, ahora);
      if (motivo) throw new ErrorComercialGras(409, motivo);
      if (politicasAfectadas(politicas, desdeMs).some(p => !politicaEfectiva(p.politica, put.especificos).ok)) {
        throw new ErrorComercialGras(409, "restriccion_comercial");
      }
      const nueva: RevisionConfiguracion = {
        revision: (ultima?.revision ?? 0) + 1, desdeMs, especificos: put.especificos, actorId: actor, registradaEnMs: ahora,
      };
      this.almacen.registrarConfiguracion(scope, recursoId, nueva);
      return { estado: ultima ? 200 as const : 201 as const, cuerpo: proyectar(recursoId, politicas.at(-1)!, nueva) };
    });
  }
}
