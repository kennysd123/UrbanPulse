// M02 · Aplicación de la política comercial de gras bajo titularidad (tarea 1.1, R3 Backend First).
// Declara los tipos de intercambio del bootstrap que este carril produce o consume y los puertos de
// corte/escritura. La composición real (cortes ligados a la conexión común) pertenece a A4.

import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { autorizarPropietario } from "./autorizacion-propietario.js";
import {
  finDeVigencia, instanteVigencia, interpretarPoliticaPut, PATRON_ID_COMERCIAL, textoVigencia, validarNuevaRevision,
  type Adelanto, type Franja, type Modo, type RevisionPolitica,
} from "../dominio/politica-comercial-gras.js";

export type Id = string;
export type Sha256 = string;
export type MsUtc = number;
export type Centimos = number;
export type FechaCivil = string;
export type Revision = number;
export type Actor = Readonly<{ id: Id; rol: "cliente" | "propietario" | "administrador" }>;
export type Vigencia = Readonly<{ desdeMs: MsUtc; hastaMs: MsUtc | null }>;
export type Titularidad = Readonly<{ propietarioId: Id; revisionTitular: string }>;

declare const corteBrand: unique symbol;
declare const escrituraBrand: unique symbol;
/** Corte de lectura emitido por quien abre la frontera; la marca sola no acredita una conexión activa. */
export type Corte = Readonly<{ [corteBrand]: true }>;
export type Escritura = Corte & Readonly<{ [escrituraBrand]: true }>;

/** Productor M02 → CF02, M05 y M08 (bootstrap). */
export interface LecturaTitularM02 {
  titular(corte: Corte, establecimientoId: Id): Titularidad | null;
}

/** Comprobación en tiempo de ejecución de que el corte/scope sigue emitido y ligado a su transacción. */
export interface VerificadorCortes {
  exigirCorte(corte: Corte): void;
  exigirEscritura(scope: Escritura): void;
}

/** Frontera transaccional de un caso de uso autónomo de M02/M03 (A4 puede inyectar la común). */
export interface ControlAmbito {
  leer<T>(operacion: (corte: Corte) => T): T;
  escribir<T>(operacion: (scope: Escritura) => T): T;
}

export type FichaComercial = Readonly<{ categoria: string; estadoPublicacion: string }>;

export interface LecturaPoliticaM02 extends LecturaTitularM02 {
  establecimiento(corte: Corte, establecimientoId: Id): FichaComercial | null;
  politicas(corte: Corte, establecimientoId: Id): readonly RevisionPolitica[];
}

export interface AlmacenPoliticaM02 extends LecturaPoliticaM02 {
  registrarPolitica(scope: Escritura, establecimientoId: Id, revision: RevisionPolitica): void;
}

export const CONFLICTOS_COMERCIALES = [
  "revision_desactualizada", "vigencia_invalida", "restriccion_comercial",
  "establecimiento_retirado", "modalidad_incompatible", "politica_no_registrada",
] as const;
export type ConflictoComercial = typeof CONFLICTOS_COMERCIALES[number];
export type EstadoErrorComercial = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503;

export class ErrorComercialGras extends Error {
  constructor(readonly estado: EstadoErrorComercial, readonly codigo?: ConflictoComercial) {
    super("Operación comercial de gras denegada");
  }
}

export type PoliticaComercialGrasRespuesta = Readonly<{
  establecimientoId: Id; revision: Revision | null; vigenteDesde: string | null;
  modalidadPago: Modo; adelanto: Adelanto | null; franjas: readonly Franja[];
}>;

export type PermisoComercialGras = "comercial-gras:leer" | "comercial-gras:escribir";
export type EvaluadorPermisoComercial = (usuarioId: Id, permiso: PermisoComercialGras) => boolean;
const permisoPropietario: EvaluadorPermisoComercial = () => true;

/** Sesión M01 verificada y rol propietario; el titular se acredita después dentro del corte. */
export function autorizarComercial(identidad: PuertoIdentidad, token: string | undefined,
  permiso: PermisoComercialGras, evaluar: EvaluadorPermisoComercial = permisoPropietario): Id {
  const acceso = autorizarPropietario(identidad, token, id => evaluar(id, permiso));
  if (acceso.estado !== "permitida") {
    throw new ErrorComercialGras(acceso.estado === "sin-credencial" ? 401 : acceso.estado === "prohibida" ? 403 : 503);
  }
  return acceso.usuarioId;
}

/** Titularidad vigente revalidada en el corte; un tercero recibe el mismo 404 que un inexistente. */
export function exigirTitular(lectura: LecturaPoliticaM02, corte: Corte, establecimientoId: Id, actorId: Id) {
  const titular = lectura.titular(corte, establecimientoId);
  const ficha = lectura.establecimiento(corte, establecimientoId);
  if (!titular || !ficha || titular.propietarioId !== actorId) throw new ErrorComercialGras(404);
  return { titular, ficha };
}

export function proyectarPolitica(establecimientoId: Id, revision: RevisionPolitica): PoliticaComercialGrasRespuesta {
  return {
    establecimientoId, revision: revision.revision, vigenteDesde: textoVigencia(revision.desdeMs),
    modalidadPago: revision.politica.modalidadPago, adelanto: revision.politica.adelanto,
    franjas: revision.politica.franjas,
  };
}

export function vigenciaDePolitica(revisiones: readonly RevisionPolitica[], revision: RevisionPolitica): Vigencia {
  return { desdeMs: revision.desdeMs, hastaMs: finDeVigencia(revisiones, revision.desdeMs) };
}

/** Casos de uso HTTPS de M02: consultar y registrar revisiones de la política general de gras. */
export class GestionPoliticaComercialGras {
  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly ambito: ControlAmbito,
    private readonly almacen: AlmacenPoliticaM02,
    private readonly reloj: () => number = Date.now,
    private readonly permiso: EvaluadorPermisoComercial = permisoPropietario,
  ) {}

  autorizar(token: string | undefined, permiso: PermisoComercialGras): Id {
    return autorizarComercial(this.identidad, token, permiso, this.permiso);
  }

  leer(token: string | undefined, establecimientoId: string): PoliticaComercialGrasRespuesta {
    if (!PATRON_ID_COMERCIAL.test(establecimientoId)) throw new ErrorComercialGras(400);
    return this.ambito.leer(corte => {
      const actor = this.autorizar(token, "comercial-gras:leer");
      const { ficha } = exigirTitular(this.almacen, corte, establecimientoId, actor);
      if (ficha.categoria !== "cancha") throw new ErrorComercialGras(404);
      const ultima = this.almacen.politicas(corte, establecimientoId).at(-1);
      if (!ultima) throw new ErrorComercialGras(404, "politica_no_registrada");
      return proyectarPolitica(establecimientoId, ultima);
    });
  }

  guardar(token: string | undefined, establecimientoId: string, entrada: unknown) {
    if (!PATRON_ID_COMERCIAL.test(establecimientoId)) throw new ErrorComercialGras(400);
    const put = interpretarPoliticaPut(entrada);
    if (!put) throw new ErrorComercialGras(400);
    const desdeMs = instanteVigencia(put.vigenteDesde);
    if (desdeMs === undefined) throw new ErrorComercialGras(400);
    return this.ambito.escribir(scope => {
      const actor = this.autorizar(token, "comercial-gras:escribir");
      const { titular, ficha } = exigirTitular(this.almacen, scope, establecimientoId, actor);
      if (ficha.estadoPublicacion === "retirado") throw new ErrorComercialGras(409, "establecimiento_retirado");
      if (ficha.categoria !== "cancha") throw new ErrorComercialGras(409, "modalidad_incompatible");
      const ahora = this.reloj();
      if (!Number.isSafeInteger(ahora) || ahora < 0) throw new ErrorComercialGras(503);
      const ultima = this.almacen.politicas(scope, establecimientoId).at(-1);
      const motivo = validarNuevaRevision(ultima, put.revisionEsperada, desdeMs, ahora);
      if (motivo) throw new ErrorComercialGras(409, motivo);
      const nueva: RevisionPolitica = {
        revision: (ultima?.revision ?? 0) + 1, desdeMs, politica: put.politica,
        actorId: actor, registradaEnMs: ahora, revisionTitular: titular.revisionTitular,
      };
      this.almacen.registrarPolitica(scope, establecimientoId, nueva);
      return { estado: ultima ? 200 as const : 201 as const, cuerpo: proyectarPolitica(establecimientoId, nueva) };
    });
  }
}
