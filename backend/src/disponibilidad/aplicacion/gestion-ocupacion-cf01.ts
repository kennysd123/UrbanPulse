import { autorizarPropietario } from "../../establecimientos/aplicacion/autorizacion-propietario.js";
import { canonizarPropuestaEspacial, prepararRevisionEspacial, type PropuestaEspacialCf01 } from "../../recursos/aplicacion/configuracion-cf01.js";
import type { PuertoEspacioCf01 } from "../../recursos/aplicacion/puerto-espacio-cf01.js";
import { resolverComposicion } from "../../recursos/dominio/configuracion-espacial.js";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { instanteCivilCf01, type PeriodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import type { AlcanceCf01, ClaseOcupacion, ClaveCf01, FiltrosOcupacionCf01, OcupacionCf01, PuertoOcupacionCf01, ResultadoCf01 } from "./puerto-ocupacion-cf01.js";
import type { AutoridadEstablecimientoM04 } from "./gestion-horario-m04.js";

export const conflictosCf01 = ["establecimiento_retirado", "modalidad_incompatible", "revision_desactualizada",
  "vigencia_invalida", "compromisos_no_acreditados", "ocupacion_incompatible", "clave_idempotencia_reutilizada"] as const;
type Conflicto = typeof conflictosCf01[number];
export class ErrorCf01 extends Error {
  constructor(readonly estado: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503, readonly codigo?: Conflicto) {
    super("Operación CF01 denegada");
  }
}

type Alta = { tipo: ClaseOcupacion; categoria?: string; canal?: string; periodo: PeriodoOperativo;
  recursoId: string; revisionEspacialEsperada: number; motivo?: string };
type Revision = Omit<Alta, "tipo"> & { revisionEsperada: number };
type Revocacion = { revisionEsperada: number; motivo: string };
type Permiso = "espacio:leer" | "espacio:escribir" | "ocupacion:leer" | "ocupacion:escribir";

export class GestionOcupacionCf01 {
  constructor(private readonly identidad: PuertoIdentidad, private readonly establecimientos: AutoridadEstablecimientoM04,
    private readonly espacio: PuertoEspacioCf01, private readonly ocupaciones: PuertoOcupacionCf01,
    private readonly cobertura: (id: string, alcance: AlcanceCf01, ahora: number) => boolean,
    private readonly nuevoId: () => string, private readonly reloj = Date.now,
    private readonly permiso: (actor: string, permiso: Permiso) => boolean = () => true,
    private readonly compromisosComerciales?: Readonly<{
      compromete(id: string, desde: number, ahora: number): boolean;
      interfiere(id: string, unidades: readonly string[], inicio: number, fin: number, ahora: number): boolean;
    }>) {}

  comprobar(token: string | undefined, id: string, permiso: Permiso, origen = true) {
    const acceso = autorizarPropietario(this.identidad, token, actor => this.permiso(actor, permiso));
    if (acceso.estado !== "permitida") throw new ErrorCf01(acceso.estado === "sin-credencial" ? 401 : acceso.estado === "prohibida" ? 403 : 503);
    if (!origen) throw new ErrorCf01(403);
    const ficha = this.establecimientos.propia(id, acceso.usuarioId);
    if (!ficha) throw new ErrorCf01(404);
    if (ficha.categoria !== "cancha") throw new ErrorCf01(409, "modalidad_incompatible");
    return { ficha, actor: acceso.usuarioId };
  }

  configuracion(token: string | undefined, id: string, instante?: number) {
    return this.ocupaciones.leer(() => {
      this.comprobar(token, id, "espacio:leer");
      const ahora = this.reloj();
      const desde = instante ?? ahora;
      const historia = this.espacio.revisiones(id);
      const vigente = historia.findLast(revision => revision.desde <= desde);
      return {
        establecimientoId: id, unidades: this.espacio.unidades(id), asignaciones: vigente?.asignaciones ?? [],
        revision: vigente?.revision ?? null, revisionUltima: historia.at(-1)?.revision ?? null,
        vigenteDesde: vigente ? new Date(vigente.desde).toISOString() : null,
        cobertura: vigente && this.cobertura(id, { inicio: desde, fin: desde + 1, revision: vigente.revision }, ahora)
          ? "acreditada" : "indeterminada",
        historial: historia.map(revision => ({ revision: revision.revision, vigenteDesde: new Date(revision.desde).toISOString() })),
      };
    });
  }

  configurar(token: string | undefined, id: string, clave: string, propuesta: PropuestaEspacialCf01) {
    const canonica = canonizarPropuestaEspacial(propuesta);
    return this.mutar(token, id, clave, "configuracion", canonica, (actor, ahora) => {
      const ultima = this.espacio.revisiones(id).at(-1);
      if ((ultima?.revision ?? null) !== propuesta.revisionEsperada) throw new ErrorCf01(409, "revision_desactualizada");
      const desde = instanteCivilCf01(propuesta.vigenciaDesde);
      if (desde === undefined) throw new ErrorCf01(400);
      if (desde < ahora || (ultima && desde <= ultima.desde)) throw new ErrorCf01(409, "vigencia_invalida");
      const preparada = prepararRevisionEspacial(this.espacio, id, propuesta, desde, this.nuevoId);
      if (!preparada) throw new ErrorCf01(400);
      this.exigirCobertura(id, { inicio: desde, fin: desde + 1, revision: preparada.revision.revision,
        huellaPropuesta: canonica }, ahora);
      if (this.ocupaciones.compromete(id, desde) || this.compromisosComerciales?.compromete(id, desde, ahora)) {
        throw new ErrorCf01(409, "ocupacion_incompatible");
      }
      this.espacio.guardar(id, preparada.revision, preparada.altas, actor, ahora, canonica);
      return { estado: ultima ? 200 : 201, dato: { establecimientoId: id, revision: preparada.revision.revision,
        vigenteDesde: propuesta.vigenciaDesde, unidades: this.espacio.unidades(id), asignaciones: preparada.revision.asignaciones } };
    });
  }

  listar(token: string | undefined, id: string, periodo: PeriodoOperativo, filtros: FiltrosOcupacionCf01) {
    return this.ocupaciones.leer(() => {
      this.comprobar(token, id, "ocupacion:leer");
      const historia = this.espacio.revisiones(id);
      const revision = historia.findLast(r => r.desde <= periodo.inicio);
      const recursos = this.espacio.recursos(id);
      if (filtros.recursoId && !recursos.some(r => r.id === filtros.recursoId)) throw new ErrorCf01(404);
      const completa = revision && recursos.length > 0
        && (filtros.recursoId ? [filtros.recursoId] : recursos.map(r => r.id)).every(r =>
          resolverComposicion(historia, r, periodo.inicio, periodo.fin))
        && this.cobertura(id, { inicio: periodo.inicio, fin: periodo.fin, revision: revision.revision }, this.reloj());
      const filas = this.ocupaciones.listar(id, periodo.inicio, periodo.fin, filtros);
      const fin = filtros.cursor + filtros.limite;
      return { establecimientoId: id, periodo: periodo.civil, cobertura: completa ? "acreditada" : "indeterminada",
        ocupaciones: filas.slice(0, filtros.limite).map(({ ocupacion, actual }) => ({ ...this.dto(ocupacion), esRevisionActual: actual })),
        cursorSiguiente: filas.length > filtros.limite ? String(fin) : null };
    });
  }

  alta(token: string | undefined, id: string, clave: string, alta: Alta) {
    return this.mutar(token, id, clave, "alta", JSON.stringify(alta), (actor, ahora) =>
      this.guardarActiva(id, this.nuevoId(), alta, 1, actor, ahora));
  }

  revisar(token: string | undefined, id: string, ocupacionId: string, clave: string, revision: Revision) {
    return this.mutar(token, id, clave, "revision", JSON.stringify({ ocupacionId, revision }), (actor, ahora) => {
      const actual = this.exigirActual(id, ocupacionId, revision.revisionEsperada, ahora);
      return this.guardarActiva(id, ocupacionId, { ...revision, tipo: actual.tipo }, actual.revision + 1, actor, ahora);
    });
  }

  revocar(token: string | undefined, id: string, ocupacionId: string, clave: string, entrada: Revocacion) {
    return this.mutar(token, id, clave, "revocacion", JSON.stringify({ ocupacionId, entrada }), (actor, ahora) => {
      const actual = this.exigirActual(id, ocupacionId, entrada.revisionEsperada, ahora);
      const anterior = this.espacio.revisiones(id).find(r => r.revision === actual.revisionEspacial);
      const unidades = anterior?.asignaciones.find(a => a.recursoId === actual.recursoId)?.unidades;
      if (!unidades) throw new ErrorCf01(409, "compromisos_no_acreditados");
      const revocada = { ...actual, revision: actual.revision + 1, estado: "revocada", motivo: entrada.motivo, efectivaEn: ahora } as const;
      this.ocupaciones.guardar(id, revocada, unidades, actor);
      return { estado: 200, dato: this.dto(revocada) };
    });
  }

  private exigirActual(id: string, ocupacionId: string, esperada: number, ahora: number) {
    const actual = this.ocupaciones.actual(id, ocupacionId);
    if (!actual) throw new ErrorCf01(404);
    if (actual.revision !== esperada || actual.estado !== "vigente") throw new ErrorCf01(409, "revision_desactualizada");
    if (!this.espacio.recursos(id).some(r => r.id === actual.recursoId && r.activo)) throw new ErrorCf01(409, "modalidad_incompatible");
    if (actual.periodo.fin <= ahora) throw new ErrorCf01(409, "vigencia_invalida");
    this.exigirCobertura(id, { inicio: Math.max(ahora, actual.periodo.inicio), fin: actual.periodo.fin,
      revision: actual.revisionEspacial }, ahora);
    return actual;
  }

  private exigirCobertura(id: string, alcance: AlcanceCf01, ahora: number) {
    if (!this.cobertura(id, alcance, ahora)) throw new ErrorCf01(409, "compromisos_no_acreditados");
  }

  private guardarActiva(id: string, ocupacionId: string, alta: Alta, revision: number, actor: string, ahora: number): ResultadoCf01 {
    const recurso = this.espacio.recursos(id).find(r => r.id === alta.recursoId);
    if (!recurso) throw new ErrorCf01(404);
    if (!recurso.activo) throw new ErrorCf01(409, "modalidad_incompatible");
    if (alta.periodo.inicio < ahora) throw new ErrorCf01(409, "vigencia_invalida");
    if (alta.tipo === "restriccion" ? !alta.categoria || alta.canal : !alta.canal || alta.categoria) throw new ErrorCf01(400);
    const { inicio, fin } = alta.periodo;
    const resuelta = resolverComposicion(this.espacio.revisiones(id), alta.recursoId, inicio, fin);
    if (!resuelta) throw new ErrorCf01(409, "compromisos_no_acreditados");
    if (resuelta.revision !== alta.revisionEspacialEsperada) throw new ErrorCf01(409, "revision_desactualizada");
    this.exigirCobertura(id, { inicio, fin, revision: resuelta.revision }, ahora);
    if (this.ocupaciones.interfiere(id, resuelta.unidades, inicio, fin, ocupacionId)
      || this.compromisosComerciales?.interfiere(id, resuelta.unidades, inicio, fin, ahora)) {
      throw new ErrorCf01(409, "ocupacion_incompatible");
    }
    const ocupacion = { id: ocupacionId, revision, revisionEspacial: resuelta.revision, recursoId: alta.recursoId,
      tipo: alta.tipo, categoria: alta.categoria, canal: alta.canal, motivo: alta.motivo, periodo: alta.periodo,
      estado: "vigente", efectivaEn: ahora } as const;
    this.ocupaciones.guardar(id, ocupacion, resuelta.unidades, actor);
    return { estado: revision === 1 ? 201 : 200, dato: this.dto(ocupacion) };
  }

  private dto(o: OcupacionCf01) {
    const { id, efectivaEn, periodo, canal, categoria, motivo, ...campos } = o;
    return { ocupacionId: id, ...campos, ...(canal ? { canal } : {}), ...(categoria ? { categoria } : {}),
      ...(motivo ? { motivo } : {}), periodo: periodo.civil, efectivaEn: new Date(efectivaEn).toISOString() };
  }

  private mutar(token: string | undefined, id: string, clave: string, comando: string, peticion: string,
    operacion: (actor: string, ahora: number) => ResultadoCf01): ResultadoCf01 {
    return this.ocupaciones.escribir(() => {
      const { ficha, actor } = this.comprobar(token, id, comando === "configuracion" ? "espacio:escribir" : "ocupacion:escribir");
      const key: ClaveCf01 = { actor, establecimientoId: id, comando, clave };
      const anterior = this.ocupaciones.anterior(key);
      if (anterior) {
        if (anterior.peticion !== peticion) throw new ErrorCf01(409, "clave_idempotencia_reutilizada");
        return anterior.respuesta;
      }
      if (ficha.estadoPublicacion === "retirado") throw new ErrorCf01(409, "establecimiento_retirado");
      const resultado = operacion(actor, this.reloj());
      this.ocupaciones.registrarResultado(key, peticion, resultado);
      return resultado;
    });
  }
}
