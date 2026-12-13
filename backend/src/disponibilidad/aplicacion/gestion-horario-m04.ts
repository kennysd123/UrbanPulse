import { autorizarPropietario } from "../../establecimientos/aplicacion/autorizacion-propietario.js";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { fechaValida, generarBloques, hoyLima, interpretarHorario, PATRON_ID_M04,
  solapaVigencia, vigente, desplazar, type Horario, type LimiteCancha, interpretarLimite, comoHorario } from "../dominio/horarios-https.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";
import { civilLima, detalleConflictos, diaSiguienteAlUltimo, type CompromisoAfectado } from "../dominio/conflictos-compromisos.js";

/** D-06 (ADM01): compromisos (Reservas, retenciones vigentes y compromisos externos CF01) con fin posterior a `desdeMs`. */
export type LecturaCompromisosHorario = (establecimientoId: string, desdeMs: number, ahora: number) => readonly CompromisoAfectado[];
const DESFASE_LIMA_MS = 5 * 3_600_000;
const HORA_MS = 3_600_000;

export const permisosM04 = ["disponibilidad:leer", "disponibilidad:horarios:escribir"] as const;
export type PermisoM04 = typeof permisosM04[number];

/** Conflictos históricos documentados en `M04Conflicto`; D-06 añade `horario_incompatible` (fragmento ADM01). */
export const conflictosM04Historicos = ["establecimiento_retirado", "modalidad_incompatible", "revision_desactualizada",
  "configuracion_ya_registrada", "vigencia_invalida", "solapamiento_entre_vigencias", "compromisos_no_acreditados"] as const;
export const conflictosM04 = [...conflictosM04Historicos, "horario_incompatible"] as const;
export type ConflictoM04 = typeof conflictosM04[number] | "establecimiento_suspendido";
export class ErrorM04 extends Error {
  constructor(readonly estado: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503, readonly codigo?: ConflictoM04,
    readonly detalle?: Readonly<Record<string, unknown>>) {
    super("Configuración temporal denegada");
  }
}

/**
 * D-06: un compromiso es incompatible si alguna de sus horas estaba abierta con la historia anterior y queda cerrada
 * con la historia resultante (incluido el arrastre tras la medianoche). Las restricciones no exigen apertura.
 */
export function compromisosIncompatibles(anterior: readonly Horario[], resultante: readonly Horario[],
  compromisos: readonly CompromisoAfectado[], limitesAntes: readonly LimiteCancha[] = [],
  limitesDespues: readonly LimiteCancha[] = limitesAntes): CompromisoAfectado[] {
  const abiertas = new Map<string, Set<string>>();
  const horas = (historia: readonly Horario[], clave: string, fecha: string) => {
    const id = clave + fecha;
    let conjunto = abiertas.get(id);
    if (!conjunto) {
      conjunto = new Set(generarBloques(historia, fecha, "horario", clave === "a|" ? limitesAntes : limitesDespues).bloques.filter(b => b.inicio.fecha === fecha).map(b => b.inicio.hora));
      abiertas.set(id, conjunto);
    }
    return conjunto;
  };
  return compromisos.filter(c => {
    for (let t = c.inicioMs - (c.inicioMs % HORA_MS); t < c.finMs; t += HORA_MS) {
      const { fecha, hora } = civilLima(t);
      const etiqueta = `${hora}:00`;
      if (horas(anterior, "a|", fecha).has(etiqueta) && !horas(resultante, "r|", fecha).has(etiqueta)) return true;
    }
    return false;
  });
}

type CorteEspacial = Readonly<{ desde: number; asignaciones: readonly {
  recursoId: string; unidades: readonly string[];
}[] }>;

/** Una reserva de la completa también protege las partes ocupadas, aun con un cambio espacial programado. */
function afectaCancha(cortes: readonly CorteEspacial[], recursoId: string, compromiso: CompromisoAfectado) {
  if (recursoId === compromiso.recursoId) return true;
  return cortes.some((corte, i) => {
    if (corte.desde >= compromiso.finMs || cortes[i + 1]?.desde <= compromiso.inicioMs) return false;
    const propias = corte.asignaciones.find(a => a.recursoId === recursoId)?.unidades;
    const ocupadas = corte.asignaciones.find(a => a.recursoId === compromiso.recursoId)?.unidades;
    return propias?.some(u => ocupadas?.includes(u));
  });
}

function proyectarLimite(establecimientoId: string, recursoId: string, revisionGeneral: string,
  limites: readonly LimiteCancha[], hoy: string) {
  const ultimo = limites.at(-1), actual = vigente(limites, hoy);
  return { establecimientoId, recursoId, revisionGeneral, revisionHorario: ultimo?.id ?? null,
    vigenteDesde: ultimo?.desde ?? null, dias: ultimo?.dias ?? null, revisionVigente: actual?.id ?? null,
    diasVigentes: actual?.dias ?? null,
    estadoVigenciaUltima: !ultimo ? "sin_programacion" : ultimo === actual ? "vigente" : "pendiente" };
}

function rechazarConflictos(afectados: readonly CompromisoAfectado[], desde: string) {
  if (!afectados.length) return;
  const sugerida = diaSiguienteAlUltimo(afectados)!;
  throw new ErrorM04(409, "horario_incompatible", { ...detalleConflictos(afectados),
    vigenciaSugerida: sugerida > desde ? sugerida : desde });
}

export interface AutoridadEstablecimientoM04 {
  estadoAdministrativo?(id: string): { estado: string };
  propia(id: string, titular: string): { categoria: string; estadoPublicacion: string } | undefined;
}
export interface AutoridadRecursoM04 {
  buscar(establecimientoId: string, recursoId: string): { modalidad: string } | undefined;
}
export interface AlmacenHorariosM04 {
  leer<T>(efecto: () => T): T;
  escribir<T>(efecto: () => T): T;
  historia(establecimientoId: string): readonly Horario[];
  limites(id: string, recursoId: string): readonly LimiteCancha[];
  cortesEspaciales(id: string): readonly CorteEspacial[];
  guardarLimite(id: string, recursoId: string, h: LimiteCancha, anterior: string | null, actor: string, ahora: number): void;
  procedenciaRecurso(establecimientoId: string, recursoId: string): boolean;
  guardar(establecimientoId: string, horario: Horario, anterior: string | null, actor: string, ahora: number): void;
}

function proyeccionHorario(establecimientoId: string, historia: readonly Horario[], hoy: string) {
  const ultima = historia.at(-1);
  const actual = vigente(historia, hoy);
  return {
    establecimientoId, referenciaTemporal: REFERENCIA_FUNCIONAL, estadoHorario: ultima ? "registrado" : "ausente",
    dias: ultima?.dias ?? [], estadoVigenciaUltima: !ultima ? "sin_programacion" : ultima === actual ? "vigente" : "pendiente",
    revisionVigente: actual?.id ?? null, ...(ultima ? { revisionHorario: ultima.id, vigenteDesde: ultima.desde } : {}),
  };
}

export class GestionHorarioM04 {
  constructor(private readonly identidad: PuertoIdentidad, private readonly establecimientos: AutoridadEstablecimientoM04,
    private readonly recursos: AutoridadRecursoM04, private readonly almacen: AlmacenHorariosM04,
    private readonly autoridad: (id: string, ahora: number) => boolean, private readonly nuevoId: () => string,
    private readonly permiso: (actor: string, permiso: PermisoM04) => boolean = (_actor, p) => permisosM04.includes(p),
    private readonly reloj = Date.now,
    private readonly compromisos?: LecturaCompromisosHorario) {}

  prevalidar(token: string | undefined, permiso: PermisoM04, id: string, recursoId?: string, origenValido = true): string {
    const acceso = autorizarPropietario(this.identidad, token, actor => this.permiso(actor, permiso));
    if (acceso.estado !== "permitida") {
      throw new ErrorM04(acceso.estado === "sin-credencial" ? 401 : acceso.estado === "prohibida" ? 403 : 503);
    }
    if (!origenValido) throw new ErrorM04(403);
    if (!PATRON_ID_M04.test(id) || (recursoId !== undefined && !PATRON_ID_M04.test(recursoId))) throw new ErrorM04(400);
    const ficha = this.establecimientos.propia(id, acceso.usuarioId);
    if (!ficha) throw new ErrorM04(404);
    const recurso = recursoId === undefined ? undefined : this.recursos.buscar(id, recursoId);
    if (recursoId !== undefined && !recurso) throw new ErrorM04(404);
    if (permiso === "disponibilidad:horarios:escribir" && ficha.estadoPublicacion === "retirado") {
      throw new ErrorM04(409, "establecimiento_retirado");
    }
    if (permiso === "disponibilidad:horarios:escribir" && this.establecimientos.estadoAdministrativo?.(id).estado === "suspendido") {
      throw new ErrorM04(409, "establecimiento_suspendido");
    }
    if (ficha.categoria !== "cancha" || (recurso && recurso.modalidad !== "gras_sintetico")) {
      throw new ErrorM04(409, "modalidad_incompatible");
    }
    return acceso.usuarioId;
  }

  horario(token: string | undefined, id: string) {
    return this.almacen.leer(() => {
      this.prevalidar(token, "disponibilidad:leer", id);
      return proyeccionHorario(id, this.almacen.historia(id), hoyLima(this.reloj()));
    });
  }

  bloques(token: string | undefined, id: string, recursoId: string, fecha: string) {
    return this.almacen.leer(() => {
      this.prevalidar(token, "disponibilidad:leer", id, recursoId);
      if (!fechaValida(fecha)) throw new ErrorM04(400);
      return { establecimientoId: id, recursoId, fecha, referenciaTemporal: REFERENCIA_FUNCIONAL,
        ...(this.almacen.procedenciaRecurso(id, recursoId)
          ? generarBloques(this.almacen.historia(id), fecha, recursoId, this.almacen.limites(id, recursoId))
          : { estadoConfiguracion: "indeterminada", motivo: "procedencia_no_acreditada", bloques: [], revisionesHorario: [] }) };
    });
  }

  limite(token: string | undefined, id: string, recursoId: string) {
    return this.almacen.leer(() => {
      this.prevalidar(token, "disponibilidad:leer", id, recursoId);
      const general = this.almacen.historia(id).at(-1);
      if (!general) throw new ErrorM04(409, "compromisos_no_acreditados");
      return proyectarLimite(id, recursoId, general.id, this.almacen.limites(id, recursoId), hoyLima(this.reloj()));
    });
  }

  editarLimite(token: string | undefined, id: string, recursoId: string, cuerpo: unknown) {
    const resultado = this.almacen.escribir(() => {
      const actor = this.prevalidar(token, "disponibilidad:horarios:escribir", id, recursoId);
      const entrada = interpretarLimite(cuerpo, recursoId);
      if (!entrada) throw new ErrorM04(400);
      const historia = this.almacen.historia(id), general = historia.at(-1);
      if (!general || !this.compromisos || !this.almacen.procedenciaRecurso(id, recursoId)) {
        throw new ErrorM04(409, "compromisos_no_acreditados");
      }
      const limites = this.almacen.limites(id, recursoId), ultimo = limites.at(-1);
      if (entrada.revisionGeneralEsperada !== general.id || entrada.revisionEsperada !== (ultimo?.id ?? null)) {
        throw new ErrorM04(409, "revision_desactualizada");
      }
      const ahora = this.reloj(), hoy = hoyLima(ahora);
      const desde = entrada.vigenteDesde;
      if (ultimo?.desde === desde && JSON.stringify(ultimo.dias) === JSON.stringify(entrada.dias)) {
        return { estado: 200, dato: { ...proyectarLimite(id, recursoId, general.id, limites, hoy), cambioAplicado: false } };
      }
      if (desde < hoy || !vigente(historia, desde) || (ultimo && (desde <= hoy || desde < ultimo.desde))) {
        throw new ErrorM04(409, "vigencia_invalida");
      }
      const nuevo = { id: this.nuevoId(), desde, dias: entrada.dias };
      const vispera = desplazar(desde, -1), semana = comoHorario(nuevo);
      if (semana && solapaVigencia(vispera ? comoHorario(vigente(limites, vispera)) : undefined, semana)) {
        throw new ErrorM04(409, "solapamiento_entre_vigencias");
      }
      const inicio = Date.parse(desde + "T00:00:00Z") + DESFASE_LIMA_MS;
      const cortes = this.almacen.cortesEspaciales(id);
      const aplicable = cortes.findLast(c => c.desde <= Math.max(inicio, ahora));
      if (aplicable && !aplicable.asignaciones.some(a => a.recursoId === recursoId)
        && cortes.some(c => c.desde <= aplicable.desde && c.asignaciones.some(a => a.recursoId === recursoId))) {
        throw new ErrorM04(409, "vigencia_invalida");
      }
      const compromisos = this.compromisos(id, inicio, ahora).filter(c => afectaCancha(cortes, recursoId, c));
      const siguientes = [...limites, nuevo];
      rechazarConflictos(compromisosIncompatibles(historia, historia, compromisos, limites, siguientes), desde);
      if (!this.autoridad(id, ahora)) return null;
      this.almacen.guardarLimite(id, recursoId, nuevo, ultimo?.id ?? null, actor, ahora);
      return { estado: ultimo ? 200 : 201,
        dato: { ...proyectarLimite(id, recursoId, general.id, siguientes, hoy), cambioAplicado: true } };
    });
    if (!resultado) throw new ErrorM04(409, "compromisos_no_acreditados");
    return resultado;
  }

  editar(token: string | undefined, id: string, cuerpo: unknown) {
    const resultado = this.almacen.escribir(() => {
      const actor = this.prevalidar(token, "disponibilidad:horarios:escribir", id);
      const entrada = interpretarHorario(cuerpo);
      if (!entrada) throw new ErrorM04(400);
      const historia = this.almacen.historia(id);
      const ultima = historia.at(-1);
      if (entrada.revisionEsperada === null && ultima) throw new ErrorM04(409, "configuracion_ya_registrada");
      if (entrada.revisionEsperada !== (ultima?.id ?? null)) throw new ErrorM04(409, "revision_desactualizada");
      const ahora = this.reloj();
      const hoy = hoyLima(ahora);
      if (ultima?.desde === entrada.vigenteDesde && JSON.stringify(ultima.dias) === JSON.stringify(entrada.dias)) {
        return { estado: 200, dato: { ...proyeccionHorario(id, historia, hoy), cambioAplicado: false } };
      }
      if (entrada.vigenteDesde < hoy || (ultima && (entrada.vigenteDesde <= hoy || entrada.vigenteDesde < ultima.desde))) {
        throw new ErrorM04(409, "vigencia_invalida");
      }
      const proxima = { id: this.nuevoId(), desde: entrada.vigenteDesde, dias: entrada.dias };
      const vispera = desplazar(proxima.desde, -1);
      if (solapaVigencia(vispera ? vigente(historia, vispera) : undefined, proxima)) {
        throw new ErrorM04(409, "solapamiento_entre_vigencias");
      }
      // D-06 (ADM01): el universo completo de compromisos posteriores al inicio civil de la vigencia nueva.
      if (this.compromisos) {
        const inicioCivil = Date.parse(proxima.desde + "T00:00:00Z") + DESFASE_LIMA_MS;
        const resultante = [...historia, proxima];
        const porCancha = new Map<string, CompromisoAfectado[]>();
        for (const c of this.compromisos(id, inicioCivil, ahora)) {
          const lista = porCancha.get(c.recursoId) ?? [];
          lista.push(c);
          porCancha.set(c.recursoId, lista);
        }
        const afectados = [...porCancha].flatMap(([recursoId, lista]) =>
          compromisosIncompatibles(historia, resultante, lista, this.almacen.limites(id, recursoId)));
        rechazarConflictos(afectados, proxima.desde);
      }
      if (!this.autoridad(id, ahora)) return null;
      this.almacen.guardar(id, proxima, ultima?.id ?? null, actor, ahora);
      return { estado: ultima ? 200 : 201, dato: { ...proyeccionHorario(id, [...historia, proxima], hoy), cambioAplicado: true } };
    });
    if (!resultado) throw new ErrorM04(409, "compromisos_no_acreditados");
    return resultado;
  }
}
