import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { ConciliacionMultimedia } from "../aplicacion/conciliacion-multimedia.js";
import { GestionFotografias } from "../aplicacion/gestion-fotografias.js";
import type { AlmacenObjetos, ProcesadorImagenes, PuertosEntidades } from "../aplicacion/puertos.js";
import { crearHttpFotografias } from "../presentacion/http-fotografias.js";
import { AlmacenObjetosLocal } from "./almacen-objetos-local.js";
import { AlmacenObjetosR2 } from "./almacen-objetos-r2.js";
import type { ConfiguracionMultimedia } from "./configuracion-multimedia.js";
import { ProcesadorImagenesSharp } from "./procesador-imagenes-sharp.js";
import { RepositorioFotografiasSql } from "./repositorio-fotografias-sql.js";

export function crearAlmacen(config: ConfiguracionMultimedia): AlmacenObjetos | undefined {
  if (config.proveedor === "local") return new AlmacenObjetosLocal(config.directorio);
  if (config.proveedor === "r2") return new AlmacenObjetosR2(config.r2);
  return undefined;
}

/**
 * Composición de la capacidad multimedia sobre la base oficial (ADM01-E): sin otro proceso, cola ni servicio.
 * La conciliación corre al componer y cada minuto (sin retener el proceso).
 */
export function componerMultimedia(db: DatabaseSync, opciones: Readonly<{
  configuracion: ConfiguracionMultimedia;
  identidad: PuertoIdentidad;
  entidades: PuertosEntidades;
  origen: string;
  /** Pruebas: almacenamiento y procesador aislados. */
  almacen?: AlmacenObjetos;
  procesador?: ProcesadorImagenes;
  ahora?: () => number;
  conciliacionPeriodica?: boolean;
  /** Pruebas deterministas: sin pasada inmediata tras eliminar, reemplazar o fallar (la periódica y la manual siguen). */
  limpiezaInmediata?: boolean;
}>) {
  const almacen = opciones.almacen ?? crearAlmacen(opciones.configuracion);
  const repo = new RepositorioFotografiasSql(db);
  const ahora = opciones.ahora ?? Date.now;
  const conciliacion = new ConciliacionMultimedia(repo, almacen, ahora);
  const gestion = new GestionFotografias(opciones.identidad, opciones.entidades, repo, almacen,
    opciones.procesador ?? new ProcesadorImagenesSharp(), opciones.configuracion.prefijo, randomUUID, ahora,
    () => { if (opciones.limpiezaInmediata ?? true) conciliacion.agendar(); });
  let ciclo: NodeJS.Timeout | undefined;
  if (opciones.conciliacionPeriodica ?? true) {
    conciliacion.agendar();
    ciclo = setInterval(() => conciliacion.agendar(), 60_000);
    ciclo.unref();
  }
  return {
    gestion,
    conciliacion,
    almacen,
    atender: crearHttpFotografias(gestion, opciones.origen),
    cerrar() {
      if (ciclo) clearInterval(ciclo);
      if (almacen instanceof AlmacenObjetosR2) almacen.cerrar();
    },
  };
}
