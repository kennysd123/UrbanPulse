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

export const LIMITES_CONFIGURACION_CANCHAS = { altas: 20, divisiones: 10, compromisos: 50, historial: 50 } as const;
const MAX_DESPLAZAMIENTOS = 12;
const DIA_MS = 86_400_000;

export type CanalCompromiso = "presencial" | "telefono" | "whatsapp" | "otro";
export type CompromisoDeclarado = Readonly<{ cancha: string; periodo: PeriodoOperativo; canal: CanalCompromiso; motivo?: string }>;
export type EntradaConfiguracionCanchas = Readonly<{
  revisionEsperada: number | null;
  vigenciaDesde?: string;
  altas: readonly Readonly<{ ref: string; nombre: string }>[];
  divisiones: readonly Readonly<{ principal: string; partes: readonly [string, string] }>[];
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
  ) {}

  estado(token: string | undefined, id: string) {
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

    // 2. Nombres y referencias.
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
    const enDivision = new Set<string>();
    const principales = new Map<string, [string, string]>();
    for (const division of entrada.divisiones) {
      const principal = resolver(division.principal);
      const partes = division.partes.map(resolver) as [string, string];
      const miembros = [principal, ...partes];
      if (new Set(miembros).size !== 3 || miembros.some(m => enDivision.has(m))
        || papelesActuales.get(principal)?.tipo !== undefined && papelesActuales.get(principal)?.tipo !== "independiente"
        || partes.some(p => actuales.has(p))) throw new ErrorCf01(409, "division_invalida");
      miembros.forEach(m => enDivision.add(m));
      principales.set(principal, partes);
    }
    const todos = [...existentes.map(c => c.recursoId), ...creados.map(c => c.recursoId)].sort();
    const altasUnidades: string[] = [];
    const nuevaUnidad = () => {
      const alias = `nueva-${altasUnidades.length + 1}`;
      altasUnidades.push(alias);
      return alias;
    };
    const propuestas = new Map<string, string[]>();
    for (const recursoId of todos) {
      if (principales.has(recursoId)) continue;
      const esParte = [...principales.values()].some(partes => partes.includes(recursoId));
      const unidades = !esParte ? actuales.get(recursoId) : undefined;
      propuestas.set(recursoId, unidades ? [...unidades] : [nuevaUnidad()]);
    }
    for (const [principal, partes] of principales) propuestas.set(principal, partes.flatMap(p => propuestas.get(p)!));
    const asignacionesPropuestas: AsignacionFisica[] = todos.map(recursoId => ({ recursoId, unidades: propuestas.get(recursoId)! }));

    // 4. Altas M03 (inactivas); el disparador M04 registra la procedencia de cada recurso.
    for (const creado of creados) this.canchas.crear(id, creado.recursoId, creado.nombre);

    // 5. Vigencia: explícita, o el primer segundo seguro desplazado tras los compromisos que la abarcan.
    let desde: number;
    const minimo = Math.max(Math.ceil(ahora / 1000) * 1000, (anterior?.desde ?? -Infinity) + 1000);
    if (entrada.vigenciaDesde !== undefined) {
      const explicita = instanteCivilCf01(entrada.vigenciaDesde);
      if (explicita === undefined) throw new ErrorCf01(400);
      if (explicita < ahora || (anterior && explicita <= anterior.desde)) throw new ErrorCf01(409, "vigencia_invalida");
      desde = explicita;
    } else {
      desde = minimo;
      for (let intento = 0; intento < MAX_DESPLAZAMIENTOS; intento++) {
        const fin = this.gestion.finCompromisoQueAbarca(id, desde, ahora);
        if (fin === undefined) break;
        desde = Math.ceil(fin / 1000) * 1000;
      }
    }
    const vigenciaDesde = civilCf01(desde);
    const propuesta = { revisionEsperada: entrada.revisionEsperada, vigenciaDesde, altasUnidades,
      asignaciones: asignacionesPropuestas };
    const preparada = prepararRevisionEspacial(this.espacio, id, propuesta, desde, this.nuevoId);
    if (!preparada) throw new ErrorCf01(409, "division_invalida");

    // 6. Revisión espacial protegida: compromisos que abarcan `desde` o posteriores sobre unidades afectadas.
    if (this.gestion.bloqueaRevision(id, desde, anterior, preparada.revision.asignaciones, ahora)) {
      throw new ErrorCf01(409, "ocupacion_incompatible");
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
    return { revisionEspacial: revision, vigenteDesde: vigenciaDesde,
      recursosCreados: creados.map(({ ref, recursoId, nombre }) => ({ ref, recursoId, nombre })),
      activados, noActivados, declaracionId: declaracion.declaracionId, compromisosRegistrados };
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
    const canchas = this.canchas.canchas(id).map(cancha => {
      const papel = roles.get(cancha.recursoId);
      const papelVigente = rolesVigentes.get(cancha.recursoId)?.tipo ?? null;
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
        papelVigente, configuracionComercial: this.preparacion.configuracionComercial(cancha.recursoId),
        publicable: pendientes.length === 0, pendientes };
    });
    const siguientePaso: SiguientePaso = !horario ? "registrar_horario"
      : !politica ? "registrar_politica_comercial"
        : canchas.length === 0 || canchas.some(c => c.pendientes.includes("asignacion_espacial")) ? "configurar_canchas"
          : !cubierta ? "declarar_compromisos"
            : canchas.some(c => !c.activo) ? "activar_canchas"
              : !validacion ? "validacion_tecnica_pendiente" : "listo";
    return {
      establecimientoId: id, consultadaEn: new Date(ahora).toISOString(),
      revisionEspacial: base?.revision ?? null, vigenteDesde: base ? civilCf01(base.desde) : null,
      estadoRevision: base === undefined ? null : base.desde > ahora ? "programada" : "vigente",
      revisionVigente: vigente ? { revisionEspacial: vigente.revision, vigenteDesde: civilCf01(vigente.desde) } : null,
      horario: horario ? "registrado" : "pendiente", politicaComercial: politica ? "registrada" : "pendiente",
      validacionTecnica: validacion ? "vigente" : "pendiente", cobertura: cubierta ? "acreditada" : "indeterminada",
      declaracion, canchas, siguientePaso,
    };
  }
}
