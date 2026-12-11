// DH-UX02-01/02 · Configuración de canchas independientes y divisibles por el propietario titular.
// Una sola transacción (`BEGIN IMMEDIATE` del repositorio CF01) coordina: altas M03, revisión espacial CF01,
// declaración del propietario, activación, compromisos externos y cobertura. Cualquier fallo revierte todo.
// Reutiliza CF01 como única autoridad de disponibilidad física: no crea una segunda fuente.

import { canonizarPropuestaEspacial, prepararRevisionEspacial } from "../../recursos/aplicacion/configuracion-cf01.js";
import type { PuertoEspacioCf01 } from "../../recursos/aplicacion/puerto-espacio-cf01.js";
import type { AsignacionFisica, RevisionFisica } from "../../recursos/dominio/configuracion-espacial.js";
import { civilCf01, instanteCivilCf01, type PeriodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import { ErrorCf01, type GestionOcupacionCf01 } from "./gestion-ocupacion-cf01.js";
import type { ResultadoCf01 } from "./puerto-ocupacion-cf01.js";
import { VENTANA_DECLARACION, type DeclaracionCf01, type PuertoDeclaracionesCf01, type TipoDeclaracion,
  type VentanaDeclaracion } from "./puerto-declaraciones-cf01.js";
import { detalleConflictos, type CompromisoAfectado } from "../dominio/conflictos-compromisos.js";

export const LIMITES_CONFIGURACION_CANCHAS = { altas: 20, divisiones: 10, compromisos: 50, historial: 50,
  separaciones: 10, retiros: 20 } as const;

/** D-08 (ADM01): compromisos (incluidos los bloqueos operativos) de las canchas indicadas con fin posterior a `desde`. */
export type LecturaCompromisosCanchas = (establecimientoId: string, recursos: readonly string[], desde: number,
  ahora: number) => readonly CompromisoAfectado[];
export type SeparacionCancha = Readonly<{ principal: string; conservar: "completa" | "partes" }>;
const MAX_DESPLAZAMIENTOS = 12;
const DIA_MS = 86_400_000;

export type CanalCompromiso = "presencial" | "telefono" | "whatsapp" | "otro";
export type CompromisoDeclarado = Readonly<{ cancha: string; periodo: PeriodoOperativo; canal: CanalCompromiso; motivo?: string }>;
export type EntradaConfiguracionCanchas = Readonly<{
  revisionEsperada: number | null;
  vigenciaDesde?: string;
  altas: readonly Readonly<{ ref: string; nombre: string }>[];
  divisiones: readonly Readonly<{ principal: string; partes: readonly [string, string] }>[];
  /** D-08 (ADM01): separaciones de canchas divisibles y retiros de canchas independientes. */
  separaciones?: readonly SeparacionCancha[];
  retiros?: readonly string[];
  activar: readonly string[];
  declaracion: Readonly<{
    tipo: Exclude<TipoDeclaracion, "requiere_revision">;
    hasta?: string;
    compromisos: readonly CompromisoDeclarado[];
  }>;
}>;
export type EntradaDeclaracion = Readonly<{ tipo: TipoDeclaracion; revisionEspacial: number; hasta?: string }>;

export type CanchaEstablecimiento = Readonly<{ recursoId: string; nombre: string; activo: boolean }>;

/** M03: inventario de canchas del establecimiento, dentro de la transacción en curso. */
export interface PuertoCanchasEstablecimiento {
  canchas(establecimientoId: string): readonly CanchaEstablecimiento[];
  crear(establecimientoId: string, recursoId: string, nombre: string): void;
  activar(establecimientoId: string, recursoId: string): void;
}

/** Requisitos de publicación de M02/M03/M04 y validación técnica OBS01, dentro de la transacción en curso. */
export interface PuertoPreparacionCanchas {
  horarioRegistrado(establecimientoId: string): boolean;
  politicaRegistrada(establecimientoId: string): boolean;
  configuracionComercial(recursoId: string): "heredada" | "propia";
  validacionTecnica(establecimientoId: string, ahora: number): boolean;
}

export type PendienteCancha = "asignacion_espacial" | "horario" | "politica_comercial" | "activacion"
  | "declaracion_propietario" | "validacion_tecnica" | "vigencia_programada";
export type SiguientePaso = "registrar_horario" | "registrar_politica_comercial" | "configurar_canchas"
  | "declarar_compromisos" | "activar_canchas" | "validacion_tecnica_pendiente" | "listo";

type Papel = { tipo: "independiente" } | { tipo: "divisible"; divisiones: string[] } | { tipo: "division"; principalId: string };

function papeles(revision: RevisionFisica | undefined): Map<string, Papel> {
  const resultado = new Map<string, Papel>();
  const asignaciones = revision?.asignaciones ?? [];
  const contiene = (a: readonly string[], b: readonly string[]) => b.length < a.length && b.every(u => a.includes(u));
  for (const { recursoId, unidades } of asignaciones) {
    const divisiones = asignaciones.filter(o => o.recursoId !== recursoId && contiene(unidades, o.unidades)).map(o => o.recursoId);
    const principal = asignaciones.find(o => o.recursoId !== recursoId && contiene(o.unidades, unidades));
    resultado.set(recursoId, divisiones.length ? { tipo: "divisible", divisiones }
      : principal ? { tipo: "division", principalId: principal.recursoId } : { tipo: "independiente" });
  }
  return resultado;
}

const normalizarNombre = (nombre: string) => nombre.trim().toLocaleLowerCase("es-PE").normalize("NFC");

/** Ventana civil de Lima: inicio y fin exclusivo al día siguiente de `hasta` (1–92 fechas civiles). */
export function ventanaDeclaracion(inicio: number, hasta: string | undefined): VentanaDeclaracion | undefined {
  const fechaInicio = civilCf01(inicio).slice(0, 10);
  const medianoche = instanteCivilCf01(fechaInicio + "T00:00:00");
  if (medianoche === undefined) return;
  const finPredeterminado = medianoche + VENTANA_DECLARACION.predeterminada * DIA_MS;
  const fin = hasta === undefined ? finPredeterminado : (instanteCivilCf01(hasta + "T00:00:00") ?? NaN) + DIA_MS;
  if (!Number.isFinite(fin)) return;
  const fechas = Math.round((fin - medianoche) / DIA_MS);
  if (fechas < VENTANA_DECLARACION.minima || fechas > VENTANA_DECLARACION.maxima || !(inicio < fin)) return;
  return { inicio, fin };
}

export class ConfiguracionCanchasCf01 {
  constructor(
    private readonly gestion: GestionOcupacionCf01,
    private readonly espacio: PuertoEspacioCf01,
    private readonly declaraciones: PuertoDeclaracionesCf01,
    private readonly canchas: PuertoCanchasEstablecimiento,
    private readonly preparacion: PuertoPreparacionCanchas,
    private readonly nuevoId: () => string,
    private readonly compromisosCanchas?: LecturaCompromisosCanchas,
    /** D-08: sin `ahora`, la composición usa su propio reloj (el mismo que el de la gestión CF01). */
    private readonly materializar?: (establecimientoId: string, ahora?: number) => void,
  ) {}

  estado(token: string | undefined, id: string) {
    // D-08: las salidas ya vigentes se materializan antes de leer (escritura idempotente propia, fuera del corte).
    try { this.materializar?.(id); } catch { /* la lectura informa igualmente la salida efectiva */ }
    return this.gestion.leerPropietario(token, id, "espacio:leer", (_actor, ahora) => this.estadoEn(id, ahora));
  }

  configurar(token: string | undefined, id: string, clave: string, entrada: EntradaConfiguracionCanchas): ResultadoCf01 {
    const peticion = JSON.stringify(entrada);
    return this.gestion.mutarPropietario(token, id, clave, "configuracion-canchas", peticion, "espacio:escribir",
      (actor, ahora) => {
        const resultado = this.aplicar(id, actor, ahora, entrada);
        return { estado: 201, dato: { resultado, estado: this.estadoEn(id, ahora) } };
      });
  }

  listarDeclaraciones(token: string | undefined, id: string) {
    return this.gestion.leerPropietario(token, id, "espacio:leer", (_actor, ahora) => {
      const historial = this.declaraciones.listarDeclaraciones(id, ahora, LIMITES_CONFIGURACION_CANCHAS.historial);
      return { establecimientoId: id,
        vigente: historial.find(d => d.estado === "vigente" || d.estado === "requiere_revision") ?? null, historial };
    });
  }

  declarar(token: string | undefined, id: string, clave: string, entrada: EntradaDeclaracion): ResultadoCf01 {
    return this.gestion.mutarPropietario(token, id, clave, "declaracion-compromisos", JSON.stringify(entrada),
      "espacio:escribir", (actor, ahora) => {
        const revision = this.espacio.revisiones(id).find(r => r.revision === entrada.revisionEspacial);
        if (!revision) throw new ErrorCf01(409, "revision_desactualizada");
        const ventana = ventanaDeclaracion(Math.max(revision.desde, Math.ceil(ahora / 1000) * 1000), entrada.hasta);
        if (!ventana) throw new ErrorCf01(400);
        if (entrada.tipo === "compromisos_registrados" && this.gestion.compromisosExternos(id, ventana.inicio, ventana.fin) === 0) {
          throw new ErrorCf01(409, "declaracion_incompleta");
        }
        const declaracion = this.declaraciones.registrarDeclaracion(id, actor, entrada.tipo, revision.revision, ventana, ahora);
        if (!declaracion) throw new ErrorCf01(409, "compromisos_no_acreditados");
        return { estado: 201, dato: declaracion };
      });
  }

  revocarDeclaracion(token: string | undefined, id: string, declaracionId: string, clave: string, motivo: string): ResultadoCf01 {
    return this.gestion.mutarPropietario(token, id, clave, "revocacion-declaracion", JSON.stringify({ declaracionId, motivo }),
      "espacio:escribir", (actor, ahora) => {
        const resultado = this.declaraciones.revocarDeclaracion(id, declaracionId, actor, motivo, ahora);
        if (resultado === "inexistente") throw new ErrorCf01(404);
        if (resultado === "inactiva") throw new ErrorCf01(409, "declaracion_inactiva");
        return { estado: 200, dato: resultado };
      });
  }

  private aplicar(id: string, actor: string, ahora: number, entrada: EntradaConfiguracionCanchas) {
    // 1. Revisión esperada.
    const historia = this.espacio.revisiones(id);
    const ultima = historia.at(-1);
    if ((ultima?.revision ?? null) !== entrada.revisionEsperada) throw new ErrorCf01(409, "revision_desactualizada");

    // 2. Nombres y referencias. Las canchas que ya salieron de la distribución no vuelven a ella.
    this.materializar?.(id, ahora);
    const historicas = new Set(historia.flatMap(r => r.asignaciones.map(a => a.recursoId)));
    const enUltima = new Set((ultima?.asignaciones ?? []).map(a => a.recursoId));
    const existentes = this.canchas.canchas(id);
    const porId = new Map(existentes.map(c => [c.recursoId, c]));
    const refs = new Set(entrada.altas.map(a => a.ref));
    if (refs.size !== entrada.altas.length || entrada.altas.some(a => porId.has(a.ref))) throw new ErrorCf01(400);
    const nombres = new Set<string>();
    for (const nombre of [...existentes.map(c => c.nombre), ...entrada.altas.map(a => a.nombre)]) {
      const clave = normalizarNombre(nombre);
      if (nombres.has(clave)) throw new ErrorCf01(409, "nombre_duplicado");
      nombres.add(clave);
    }
    const creados = entrada.altas.map(a => ({ ref: a.ref, recursoId: this.nuevoId(), nombre: a.nombre.trim() }));
    const resolver = (referencia: string): string => {
      const creado = creados.find(c => c.ref === referencia);
      if (creado) return creado.recursoId;
      if (porId.has(referencia)) return referencia;
      throw new ErrorCf01(400);
    };

    // 3. Asignaciones: independientes por defecto; una división ocupa una unidad propia y la principal, su unión.
    const anterior = ultima;
    const actuales = new Map((anterior?.asignaciones ?? []).map(a => [a.recursoId, a.unidades]));
    const papelesActuales = papeles(anterior);
    const independiente = (r: string) => (papelesActuales.get(r)?.tipo ?? "independiente") === "independiente";

    // 3a. D-08: separaciones y retiros. Lo que sale conserva su recurso, sus unidades y su historial.
    const salen = new Set<string>();
    const separados: { principal: string; conservar: "completa" | "partes"; salen: string[] }[] = [];
    const tocados = new Set<string>();
    for (const separacion of entrada.separaciones ?? []) {
      const principal = resolver(separacion.principal);
      const papel = papelesActuales.get(principal);
      if (papel?.tipo !== "divisible" || tocados.has(principal)) throw new ErrorCf01(409, "division_invalida");
      const quitar = separacion.conservar === "completa" ? papel.divisiones : [principal];
      [principal, ...papel.divisiones].forEach(r => tocados.add(r));
      quitar.forEach(r => salen.add(r));
      separados.push({ principal, conservar: separacion.conservar, salen: [...quitar] });
    }
    const retirados: string[] = [];
    for (const referencia of entrada.retiros ?? []) {
      const recurso = resolver(referencia);
      if (!enUltima.has(recurso) || !independiente(recurso) || tocados.has(recurso) || salen.has(recurso)) {
        throw new ErrorCf01(409, "division_invalida");
      }
      salen.add(recurso);
      retirados.push(recurso);
    }

    // 3b. Divisiones y combinaciones: las partes pueden ser canchas nuevas o independientes existentes (conservan sus
    // unidades); la principal puede ser nueva o una independiente existente. No se divide lo que ya es divisible o
    // división; para reorganizar una cancha dividida se separa primero.
    const enDivision = new Set<string>();
    const principales = new Map<string, [string, string]>();
    for (const division of entrada.divisiones) {
      const principal = resolver(division.principal);
      const partes = division.partes.map(resolver) as [string, string];
      const miembros = [principal, ...partes];
      if (new Set(miembros).size !== 3 || miembros.some(m => enDivision.has(m) || salen.has(m) || tocados.has(m)
        || (historicas.has(m) && !enUltima.has(m)) || !independiente(m))) throw new ErrorCf01(409, "division_invalida");
      miembros.forEach(m => enDivision.add(m));
      principales.set(principal, partes);
    }
    const todos = [...existentes.map(c => c.recursoId), ...creados.map(c => c.recursoId)]
      .filter(r => !salen.has(r) && !(historicas.has(r) && !enUltima.has(r))).sort();
    const altasUnidades: string[] = [];
    const nuevaUnidad = () => {
      const alias = `nueva-${altasUnidades.length + 1}`;
      altasUnidades.push(alias);
      return alias;
    };
    const propuestas = new Map<string, string[]>();
    for (const recursoId of todos) {
      if (principales.has(recursoId)) continue;
      const unidades = actuales.get(recursoId);
      propuestas.set(recursoId, unidades ? [...unidades] : [nuevaUnidad()]);
    }
    for (const [principal, partes] of principales) propuestas.set(principal, partes.flatMap(p => propuestas.get(p)!));
    const asignacionesPropuestas: AsignacionFisica[] = todos.map(recursoId => ({ recursoId, unidades: propuestas.get(recursoId)! }));

    // 4. Altas M03 (inactivas); el disparador M04 registra la procedencia de cada recurso.
    for (const creado of creados) this.canchas.crear(id, creado.recursoId, creado.nombre);

    // 5. Vigencia: explícita, o el primer segundo seguro desplazado tras los compromisos que la abarcan.
    // D-08: las canchas que salen o cambian de unidades exigen que no quede ningún compromiso suyo posterior.
    const recompuestas = [...actuales.keys()].filter(r => {
      const nuevas = propuestas.get(r);
      return !nuevas || [...nuevas].sort().join("|") !== [...actuales.get(r)!].sort().join("|");
    });
    const compromisosAfectados = (instante: number) => recompuestas.length && this.compromisosCanchas
      ? this.compromisosCanchas(id, recompuestas, instante, ahora) : [];
    let desde: number;
    const minimo = Math.max(Math.ceil(ahora / 1000) * 1000, (anterior?.desde ?? -Infinity) + 1000);
    if (entrada.vigenciaDesde !== undefined) {
      const explicita = instanteCivilCf01(entrada.vigenciaDesde);
      if (explicita === undefined) throw new ErrorCf01(400);
      if (explicita < ahora || (anterior && explicita <= anterior.desde)) throw new ErrorCf01(409, "vigencia_invalida");
      desde = explicita;
      const conflictos = compromisosAfectados(desde);
      if (conflictos.length) {
        throw new ErrorCf01(409, "ocupacion_incompatible", { ...detalleConflictos(conflictos),
          vigenciaSugerida: civilCf01(Math.ceil(Math.max(...conflictos.map(c => c.finMs)) / 1000) * 1000) });
      }
    } else {
      desde = minimo;
      const posteriores = compromisosAfectados(desde);
      if (posteriores.length) desde = Math.max(desde, Math.ceil(Math.max(...posteriores.map(c => c.finMs)) / 1000) * 1000);
      for (let intento = 0; intento < MAX_DESPLAZAMIENTOS; intento++) {
        const fin = this.gestion.finCompromisoQueAbarca(id, desde, ahora);
        if (fin === undefined) break;
        desde = Math.ceil(fin / 1000) * 1000;
      }
    }
    const vigenciaDesde = civilCf01(desde);
    const propuesta = { revisionEsperada: entrada.revisionEsperada, vigenciaDesde, altasUnidades,
      asignaciones: asignacionesPropuestas };
    const fuera = new Set([...salen, ...[...historicas].filter(r => !enUltima.has(r))]);
    const preparada = prepararRevisionEspacial(this.espacio, id, propuesta, desde, this.nuevoId, fuera);
    if (!preparada) throw new ErrorCf01(409, "division_invalida");

    // 6. Revisión espacial protegida: compromisos que abarcan `desde` o posteriores sobre unidades afectadas.
    if (this.gestion.bloqueaRevision(id, desde, anterior, preparada.revision.asignaciones, ahora)) {
      const conflictos = compromisosAfectados(desde);
      throw new ErrorCf01(409, "ocupacion_incompatible", conflictos.length ? detalleConflictos(conflictos) : undefined);
    }

    // 7. Revisión espacial con la huella de la propuesta canónica.
    const revision = preparada.revision.revision;
    this.espacio.guardar(id, preparada.revision, preparada.altas, actor, ahora, canonizarPropuestaEspacial(propuesta));

    // 8. Declaración del propietario para la revisión nueva.
    const declaracionEntrada = entrada.declaracion;
    if (declaracionEntrada.tipo === "sin_compromisos_pendientes" && declaracionEntrada.compromisos.length > 0) {
      throw new ErrorCf01(400);
    }
    const ventana = ventanaDeclaracion(desde, declaracionEntrada.hasta);
    if (!ventana) throw new ErrorCf01(400);
    const declaracion = this.declaraciones.registrarDeclaracion(id, actor, declaracionEntrada.tipo, revision, ventana, ahora);
    if (!declaracion) throw new ErrorCf01(409, "compromisos_no_acreditados");

    // 9. Activación de las canchas solicitadas que cumplen los requisitos comerciales.
    const horario = this.preparacion.horarioRegistrado(id);
    const politica = this.preparacion.politicaRegistrada(id);
    const activados: string[] = [];
    const noActivados: { recursoId: string; pendientes: PendienteCancha[] }[] = [];
    const activos = new Set(existentes.filter(c => c.activo).map(c => c.recursoId));
    for (const recursoId of [...new Set(entrada.activar.map(resolver))]) {
      if (!todos.includes(recursoId)) throw new ErrorCf01(409, "division_invalida");
      if (activos.has(recursoId)) continue;
      const pendientes: PendienteCancha[] = [...(horario ? [] : ["horario" as const]),
        ...(politica ? [] : ["politica_comercial" as const])];
      if (pendientes.length) {
        noActivados.push({ recursoId, pendientes });
        continue;
      }
      this.canchas.activar(id, recursoId);
      activos.add(recursoId);
      activados.push(recursoId);
    }

    // 10. Compromisos externos con las guardas del alta CF01 (exclusión, cobertura y compromisos comerciales).
    const compromisosRegistrados = declaracionEntrada.compromisos.map(compromiso => {
      const registrado = this.gestion.registrarEnCurso(id, { tipo: "compromiso_externo", canal: compromiso.canal,
        periodo: compromiso.periodo, recursoId: resolver(compromiso.cancha), revisionEspacialEsperada: revision,
        ...(compromiso.motivo !== undefined ? { motivo: compromiso.motivo } : {}) }, actor, ahora);
      return (registrado.dato as { ocupacionId: string }).ocupacionId;
    });

    // 11. Coherencia de (B) y cobertura efectiva de la revisión nueva.
    if (declaracionEntrada.tipo === "compromisos_registrados"
      && this.gestion.compromisosExternos(id, ventana.inicio, ventana.fin) === 0) throw new ErrorCf01(409, "declaracion_incompleta");
    if (!this.gestion.cubre(id, { inicio: ventana.inicio, fin: ventana.inicio + 1, revision }, ahora)) {
      throw new ErrorCf01(409, "compromisos_no_acreditados");
    }
    // 12. D-08: una salida ya vigente se materializa en la misma transacción; una programada, al llegar su vigencia.
    if (salen.size && desde <= ahora) this.materializar?.(id, ahora);
    return { revisionEspacial: revision, vigenteDesde: vigenciaDesde,
      recursosCreados: creados.map(({ ref, recursoId, nombre }) => ({ ref, recursoId, nombre })),
      activados, noActivados, declaracionId: declaracion.declaracionId, compromisosRegistrados,
      retirados, separados };
  }

  private estadoEn(id: string, ahora: number) {
    // La última revisión registrada (vigente o programada) es la configuración que el titular administra.
    // La revisión vigente es la de mayor `desde` ≤ ahora; la disponibilidad (CF02) se resuelve por bloque y nunca
    // anticipa una revisión programada. Ambas se informan por separado (OBS-UX02-BE-01).
    const historia = this.espacio.revisiones(id);
    const base = historia.at(-1);
    const vigente = historia.filter(r => r.desde <= ahora).at(-1);
    const roles = papeles(base);
    const rolesVigentes = papeles(vigente);
    const horario = this.preparacion.horarioRegistrado(id);
    const politica = this.preparacion.politicaRegistrada(id);
    const validacion = this.preparacion.validacionTecnica(id, ahora);
    const cubierta = base !== undefined && this.gestion.cubre(id, { inicio: Math.max(ahora, base.desde),
      fin: Math.max(ahora, base.desde) + 1, revision: base.revision }, ahora);
    const declaracion: DeclaracionCf01 | { estado: "ausente" } = base === undefined ? { estado: "ausente" }
      : this.declaraciones.listarDeclaraciones(id, ahora, LIMITES_CONFIGURACION_CANCHAS.historial)
        .find(d => d.revisionEspacial === base.revision) ?? { estado: "ausente" };
    // D-08 (ADM01): canchas fuera de la distribución (retiradas o separadas) y salidas programadas.
    const historicas = new Set(historia.flatMap(r => r.asignaciones.map(a => a.recursoId)));
    const salidasProgramadas = historia.filter(r => r.desde > ahora).flatMap(r => {
      const previa = historia.filter(x => x.desde < r.desde).at(-1);
      const papelesPrevios = papeles(previa);
      const enRevision = new Set(r.asignaciones.map(a => a.recursoId));
      return (previa?.asignaciones ?? []).filter(a => !enRevision.has(a.recursoId)).map(a => ({ recursoId: a.recursoId,
        desde: new Date(r.desde).toISOString(),
        motivo: papelesPrevios.get(a.recursoId)?.tipo === "independiente" ? "retiro" as const : "separacion" as const }));
    });
    const todasLasCanchas = this.canchas.canchas(id);
    const nombres = new Map(todasLasCanchas.map(c => [c.recursoId, c.nombre]));
    const canchas = todasLasCanchas.map(cancha => {
      const papel = roles.get(cancha.recursoId);
      const papelVigente = rolesVigentes.get(cancha.recursoId)?.tipo ?? null;
      const fuera = !papel && historicas.has(cancha.recursoId);
      if (fuera) {
        return { recursoId: cancha.recursoId, nombre: cancha.nombre, activo: cancha.activo && papelVigente !== null,
          tipo: "independiente" as const, papelVigente, fueraDeDistribucion: true,
          configuracionComercial: this.preparacion.configuracionComercial(cancha.recursoId), publicable: false,
          pendientes: [] as PendienteCancha[] };
      }
      const pendientes: PendienteCancha[] = [
        ...(papel ? [] : ["asignacion_espacial" as const]),
        ...(horario ? [] : ["horario" as const]),
        ...(politica ? [] : ["politica_comercial" as const]),
        ...(cancha.activo ? [] : ["activacion" as const]),
        ...(cubierta ? [] : ["declaracion_propietario" as const]),
        ...(validacion ? [] : ["validacion_tecnica" as const]),
        ...(papel && papelVigente === null ? ["vigencia_programada" as const] : []),
      ];
      return { recursoId: cancha.recursoId, nombre: cancha.nombre, activo: cancha.activo, ...(papel ?? { tipo: "independiente" }),
        papelVigente, fueraDeDistribucion: false, configuracionComercial: this.preparacion.configuracionComercial(cancha.recursoId),
        publicable: pendientes.length === 0, pendientes };
    });
    const enDistribucion = canchas.filter(c => !c.fueraDeDistribucion);
    const siguientePaso: SiguientePaso = !horario ? "registrar_horario"
      : !politica ? "registrar_politica_comercial"
        : enDistribucion.length === 0 || enDistribucion.some(c => c.pendientes.includes("asignacion_espacial")) ? "configurar_canchas"
          : !cubierta ? "declarar_compromisos"
            : enDistribucion.some(c => !c.activo) ? "activar_canchas"
              : !validacion ? "validacion_tecnica_pendiente" : "listo";
    return {
      establecimientoId: id, consultadaEn: new Date(ahora).toISOString(),
      revisionEspacial: base?.revision ?? null, vigenteDesde: base ? civilCf01(base.desde) : null,
      estadoRevision: base === undefined ? null : base.desde > ahora ? "programada" : "vigente",
      revisionVigente: vigente ? { revisionEspacial: vigente.revision, vigenteDesde: civilCf01(vigente.desde) } : null,
      horario: horario ? "registrado" : "pendiente", politicaComercial: politica ? "registrada" : "pendiente",
      validacionTecnica: validacion ? "vigente" : "pendiente", cobertura: cubierta ? "acreditada" : "indeterminada",
      declaracion, canchas, siguientePaso,
      salidasProgramadas: salidasProgramadas.map(s => ({ ...s, nombre: nombres.get(s.recursoId) ?? s.recursoId })),
    };
  }
}
