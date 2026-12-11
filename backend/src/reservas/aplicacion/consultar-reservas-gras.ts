import { createHash } from "node:crypto";
import { proyectarEstadoOperacion, type EstadoOperacionGras } from "../dominio/confirmacion-gras.js";
import { esIdPublicoValido, ordenarBloques, proyectarOperacion } from "../dominio/seleccion-gras.js";
import { esErrorContencion } from "./iniciar-operacion-gras.js";
import type {
  Actor,
  AmbitoInicioGras,
  Centimos,
  Corte,
  Id,
  LecturaTitularM02,
  Modo,
  MsUtc,
  Operacion,
  Opcion,
  RepositorioInicioGras,
} from "./puertos-inicio-gras.js";
import type { ResumenFinancieroPuertoM08, RevalidacionSesionM01 } from "./puertos-confirmacion-gras.js";
import type { RepositorioReservasGras, ReservaPersistida } from "./repositorio-reservas-gras.js";
import { rangoCivilReservas, type FiltrosReservasPropietario } from "../dominio/rango-civil-reservas.js";

export type { FiltrosReservasPropietario };

export type ErrorConsultaReservas =
  | "ENTRADA_INVALIDA"
  | "SESION_REQUERIDA"
  | "ROL_NO_PERMITIDO"
  | "NO_ENCONTRADO"
  | "CONTENCION_TEMPORAL"
  | "RESULTADO_INCIERTO";

export type ResultadoConsulta<T> =
  | Readonly<{ ok: true; valor: T }>
  | Readonly<{ ok: false; error: ErrorConsultaReservas }>;

/** E2-B: proyección de operación A ampliada (campos históricos A + `confirmada` y `reservaId`). */
export type OperacionGrasB = Readonly<Omit<Operacion, "estado"> & { estado: EstadoOperacionGras; reservaId: Id | null }>;

export type ResumenFinancieroDto =
  | Readonly<{
      estado: "verificado";
      aplicadoCentimos: Centimos | null;
      pendienteCentimos: Centimos | null;
      recepcionPosterior: null;
    }>
  | Readonly<{ estado: "no_verificable" }>;

type BaseReservaDto = Readonly<{
  reservaId: Id;
  estado: "confirmada";
  establecimientoId: Id;
  recursoId: Id;
  clavesDeBloque: readonly string[];
  inicioUso: string;
  finUso: string;
  confirmadaEn: string;
  moneda: "PEN";
  totalCentimos: Centimos;
  requeridoCentimos: Centimos;
  opcion: Opcion;
  modalidadPago: Modo;
  desglose: readonly Readonly<{ claveDeBloque: string; franja: "diurna" | "nocturna"; tarifaCentimos: Centimos }>[];
  resumenFinanciero: ResumenFinancieroDto;
}>;

/**
 * UX02 R3 (OBS-VP-09): identificación de la cancha y del establecimiento de una Reserva del cliente.
 * Son los datos actuales de M03/M02 leídos en el mismo corte, no una instantánea histórica (`fuente`);
 * `null` si la ficha ya no es legible. La Reserva y sus importes no dependen de estos datos.
 */
export type IdentificacionReservaDto = Readonly<{
  fuente: "datos_actuales";
  recurso: Readonly<{ nombre: string; activo: boolean }> | null;
  establecimiento: Readonly<{
    nombre: string;
    distrito: string;
    direccion: string;
    referencia: string | null;
    coordenadas: Readonly<{ latitud: number; longitud: number }> | null;
  }> | null;
}>;

export interface LecturaIdentificacionReservaM05 {
  identificacion(corte: Corte, establecimientoId: Id, recursoId: Id): IdentificacionReservaDto;
}

export type ReservaClienteDto = Readonly<BaseReservaDto & { procesoId: Id; identificacion: IdentificacionReservaDto | null }>;
export type ReservaPropietarioDto = Readonly<BaseReservaDto & { clienteRef: string }>;
export type PaginaReservas<T> = Readonly<{ reservas: readonly T[]; siguienteCursor: string | null }>;

/** DH-B09: referencia opaca, estable por establecimiento, no reversible al identificador del cliente. */
export interface ReferenciaOpacaClienteM05 {
  referencia(establecimientoId: Id, clienteId: Id): string;
}

export type DependenciasConsultaReservasGras = Readonly<{
  ambito: AmbitoInicioGras;
  repoInicio: RepositorioInicioGras;
  repoReservas: RepositorioReservasGras;
  m02: LecturaTitularM02;
  autorizacion: RevalidacionSesionM01;
  resumenM08: ResumenFinancieroPuertoM08;
  referenciaCliente: ReferenciaOpacaClienteM05;
  /** UX02 R3: opcional; sin él, `identificacion` es `null`. */
  identificacion?: LecturaIdentificacionReservaM05;
}>;

export const LIMITE_PAGINA_RESERVAS_DEFECTO = 20;
export const LIMITE_PAGINA_RESERVAS_MAXIMO = 50;

export interface ConsultasReservasGras {
  consultarOperacion(actor: Actor, procesoId: Id): ResultadoConsulta<OperacionGrasB>;
  listarPropias(actor: Actor, limite?: number, cursor?: string): ResultadoConsulta<PaginaReservas<ReservaClienteDto>>;
  detallePropia(actor: Actor, reservaId: Id): ResultadoConsulta<ReservaClienteDto>;
  listarDeEstablecimiento(
    actor: Actor,
    establecimientoId: Id,
    limite?: number,
    cursor?: string,
    filtros?: FiltrosReservasPropietario,
  ): ResultadoConsulta<PaginaReservas<ReservaPropietarioDto>>;
}

type PosicionCursor = Readonly<{ inicioMs: MsUtc; reservaId: Id }>;

function huellaAmbito(ambito: string): string {
  return createHash("sha256").update(ambito, "utf8").digest("base64url").slice(0, 22);
}

/** Cursor opaco ligado al ámbito autorizado (cliente o establecimiento + titular revalidado). */
export function codificarCursor(ambito: string, posicion: PosicionCursor): string {
  return Buffer.from(JSON.stringify({ v: 1, a: huellaAmbito(ambito), i: posicion.inicioMs, r: posicion.reservaId }), "utf8").toString(
    "base64url",
  );
}

export function decodificarCursor(ambito: string, cursor: string): PosicionCursor | null {
  if (typeof cursor !== "string" || cursor.length === 0 || cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(cursor)) {
    return null;
  }
  try {
    const datos = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(cursor, "base64url"))) as Record<
      string,
      unknown
    >;
    if (!datos || typeof datos !== "object" || Object.keys(datos).length !== 4) return null;
    if (datos.v !== 1 || datos.a !== huellaAmbito(ambito)) return null;
    if (!Number.isSafeInteger(datos.i) || (datos.i as number) < 0) return null;
    if (typeof datos.r !== "string" || !esIdPublicoValido(datos.r)) return null;
    return { inicioMs: datos.i as number, reservaId: datos.r };
  } catch {
    return null;
  }
}

function limiteValido(limite: number | undefined): number | null {
  if (limite === undefined) return LIMITE_PAGINA_RESERVAS_DEFECTO;
  return Number.isSafeInteger(limite) && limite >= 1 && limite <= LIMITE_PAGINA_RESERVAS_MAXIMO ? limite : null;
}

function esImporteNulable(valor: unknown): valor is Centimos | null {
  return valor === null || (Number.isSafeInteger(valor) && (valor as number) >= 0);
}

export function crearConsultasReservasGras(deps: DependenciasConsultaReservasGras): ConsultasReservasGras {
  const { ambito, repoInicio, repoReservas, m02, autorizacion, resumenM08, referenciaCliente, identificacion } = deps;

  function resumenDe(corte: Corte, reserva: ReservaPersistida): ResumenFinancieroDto {
    try {
      const r = resumenM08.resumen(corte, { autoridad: "M05", procesoId: reserva.identidad.procesoId });
      const ins = reserva.instantanea;
      if (
        !r ||
        r.moneda !== "PEN" ||
        r.totalCentimos !== ins.totalCentimos ||
        r.requeridoCentimos !== ins.requeridoCentimos ||
        r.recepcionPosterior !== null ||
        !esImporteNulable(r.aplicadoCentimos) ||
        !esImporteNulable(r.pendienteCentimos) ||
        (r.aplicadoCentimos !== null && r.pendienteCentimos !== null && r.aplicadoCentimos + r.pendienteCentimos !== r.totalCentimos)
      ) {
        return { estado: "no_verificable" };
      }
      return {
        estado: "verificado",
        aplicadoCentimos: r.aplicadoCentimos,
        pendienteCentimos: r.pendienteCentimos,
        recepcionPosterior: null,
      };
    } catch {
      return { estado: "no_verificable" };
    }
  }

  function base(corte: Corte, reserva: ReservaPersistida): BaseReservaDto {
    const ins = reserva.instantanea;
    const bloques = ordenarBloques(ins.bloques);
    return {
      reservaId: reserva.reservaId,
      estado: "confirmada",
      establecimientoId: ins.establecimientoId,
      recursoId: ins.recursoId,
      clavesDeBloque: bloques.map((b) => b.clave),
      inicioUso: new Date(ins.inicioUsoMs).toISOString(),
      finUso: new Date(ins.finUsoMs).toISOString(),
      confirmadaEn: new Date(reserva.confirmadaEnMs).toISOString(),
      moneda: ins.moneda,
      totalCentimos: ins.totalCentimos,
      requeridoCentimos: ins.requeridoCentimos,
      opcion: ins.opcionEfectiva,
      modalidadPago: ins.modoPago,
      desglose: bloques.map((b) => ({ claveDeBloque: b.clave, franja: b.franja, tarifaCentimos: b.tarifaCentimos })),
      resumenFinanciero: resumenDe(corte, reserva),
    };
  }

  function comoCliente(corte: Corte, reserva: ReservaPersistida): ReservaClienteDto {
    const ins = reserva.instantanea;
    let lugar: IdentificacionReservaDto | null = null;
    try {
      lugar = identificacion?.identificacion(corte, ins.establecimientoId, ins.recursoId) ?? null;
    } catch {
      lugar = null;
    }
    return { ...base(corte, reserva), procesoId: reserva.identidad.procesoId, identificacion: lugar };
  }

  function enLecturaAutorizada<T>(
    actor: Actor,
    rol: "cliente" | "propietario",
    fn: (corte: Corte, ahoraMs: MsUtc) => ResultadoConsulta<T>,
  ): ResultadoConsulta<T> {
    if (!actor || !esIdPublicoValido(actor.id)) return { ok: false, error: "SESION_REQUERIDA" };
    if (actor.rol !== rol) return { ok: false, error: "ROL_NO_PERMITIDO" };
    try {
      return ambito.enLectura((corte, ahoraMs) => {
        const auth = autorizacion.revalidar(corte, ahoraMs, actor, rol);
        if (!auth.ok) {
          return { ok: false, error: auth.error === "ROL_NO_PERMITIDO" ? "ROL_NO_PERMITIDO" : "SESION_REQUERIDA" };
        }
        if (auth.valor.id !== actor.id) return { ok: false, error: "SESION_REQUERIDA" };
        if (auth.valor.rol !== rol) return { ok: false, error: "ROL_NO_PERMITIDO" };
        return fn(corte, ahoraMs);
      });
    } catch (error) {
      if (esErrorContencion(error)) return { ok: false, error: "CONTENCION_TEMPORAL" };
      return { ok: false, error: "RESULTADO_INCIERTO" };
    }
  }

  function paginar<T>(
    filas: readonly ReservaPersistida[],
    limite: number,
    ambitoCursor: string,
    proyectar: (r: ReservaPersistida) => T,
  ): PaginaReservas<T> {
    const visibles = filas.slice(0, limite);
    const ultima = visibles[visibles.length - 1];
    return {
      reservas: visibles.map(proyectar),
      siguienteCursor:
        filas.length > limite && ultima
          ? codificarCursor(ambitoCursor, { inicioMs: ultima.instantanea.inicioUsoMs, reservaId: ultima.reservaId })
          : null,
    };
  }

  return {
    consultarOperacion(actor, procesoId) {
      if (!esIdPublicoValido(procesoId)) {
        if (!actor || !esIdPublicoValido(actor.id)) return { ok: false, error: "SESION_REQUERIDA" };
        return { ok: false, error: "ENTRADA_INVALIDA" };
      }
      return enLecturaAutorizada(actor, "cliente", (corte, ahoraMs) => {
        const op = repoInicio.leerOperacionPorProceso(corte, procesoId);
        if (!op || op.instantanea.clienteId !== actor.id) return { ok: false, error: "NO_ENCONTRADO" };
        const reserva = repoReservas.reservaPorProceso(corte, procesoId);
        const historica = proyectarOperacion(op.instantanea, op.obligacionId, op.operacionId, ahoraMs);
        const reservaId = reserva?.reservaId ?? null;
        return {
          ok: true,
          valor: {
            ...historica,
            estado: proyectarEstadoOperacion(op.instantanea.venceEnMs, ahoraMs, reservaId),
            reservaId,
          },
        };
      });
    },

    listarPropias(actor, limite, cursor) {
      const lim = limiteValido(limite);
      if (lim === null) return { ok: false, error: "ENTRADA_INVALIDA" };
      return enLecturaAutorizada(actor, "cliente", (corte) => {
        const ambitoCursor = `cliente:${actor.id}`;
        const despuesDe = cursor === undefined ? null : decodificarCursor(ambitoCursor, cursor);
        if (cursor !== undefined && despuesDe === null) return { ok: false, error: "ENTRADA_INVALIDA" };
        const filas = repoReservas.paginaPorCliente(corte, actor.id, { despuesDe, limite: lim + 1 });
        return { ok: true, valor: paginar(filas, lim, ambitoCursor, (r) => comoCliente(corte, r)) };
      });
    },

    detallePropia(actor, reservaId) {
      if (!esIdPublicoValido(reservaId)) {
        if (!actor || !esIdPublicoValido(actor.id)) return { ok: false, error: "SESION_REQUERIDA" };
        return { ok: false, error: "ENTRADA_INVALIDA" };
      }
      return enLecturaAutorizada(actor, "cliente", (corte) => {
        const reserva = repoReservas.reservaPorId(corte, reservaId);
        if (!reserva || reserva.clienteId !== actor.id) return { ok: false, error: "NO_ENCONTRADO" };
        const dto = comoCliente(corte, reserva);
        // Spec consulta-reservas-gras: el detalle no presenta un resumen no verificable como definitivo.
        if (dto.resumenFinanciero.estado !== "verificado") return { ok: false, error: "RESULTADO_INCIERTO" };
        return { ok: true, valor: dto };
      });
    },

    listarDeEstablecimiento(actor, establecimientoId, limite, cursor, filtros = {}) {
      if (!esIdPublicoValido(establecimientoId)) {
        if (!actor || !esIdPublicoValido(actor.id)) return { ok: false, error: "SESION_REQUERIDA" };
        return { ok: false, error: "ENTRADA_INVALIDA" };
      }
      const lim = limiteValido(limite);
      if (lim === null) return { ok: false, error: "ENTRADA_INVALIDA" };
      // DH-UX02-04: rango civil de Lima (≤ 31 fechas) y recurso, validados antes de leer.
      const rango = rangoCivilReservas(filtros.desde, filtros.hasta);
      if (rango === undefined) return { ok: false, error: "ENTRADA_INVALIDA" };
      if (filtros.recursoId !== undefined && !esIdPublicoValido(filtros.recursoId)) {
        return { ok: false, error: "ENTRADA_INVALIDA" };
      }
      const filtrado = rango !== null || filtros.recursoId !== undefined;
      return enLecturaAutorizada(actor, "propietario", (corte) => {
        const titular = m02.titular(corte, establecimientoId);
        if (!titular || titular.propietarioId !== actor.id) return { ok: false, error: "NO_ENCONTRADO" };
        // El cursor se liga al conjunto exacto de filtros: uno emitido con otros filtros no se decodifica.
        const ambitoCursor = `establecimiento:${establecimientoId}:${actor.id}:${titular.revisionTitular}`
          + (filtrado ? `:f=${rango?.desde ?? ""}|${rango?.hasta ?? ""}|${filtros.recursoId ?? ""}` : "");
        const despuesDe = cursor === undefined ? null : decodificarCursor(ambitoCursor, cursor);
        if (cursor !== undefined && despuesDe === null) return { ok: false, error: "ENTRADA_INVALIDA" };
        const filas = repoReservas.paginaPorEstablecimiento(corte, establecimientoId, {
          despuesDe,
          limite: lim + 1,
          ...(rango ? { uso: { inicioMs: rango.inicioMs, finMs: rango.finMs } } : {}),
          ...(filtros.recursoId !== undefined ? { recursoId: filtros.recursoId } : {}),
        });
        return {
          ok: true,
          valor: paginar(filas, lim, ambitoCursor, (r) => ({
            ...base(corte, r),
            clienteRef: referenciaCliente.referencia(establecimientoId, r.clienteId),
          })),
        };
      });
    },
  };
}
