import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import type { AlcanceCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";
import type { DeclaracionCf01, EstadoDeclaracion, PuertoDeclaracionesCf01, RevocacionDeclaracion, TipoDeclaracion,
  VentanaDeclaracion } from "../aplicacion/puerto-declaraciones-cf01.js";
import { textRef, idCf01, objetoCf01, revisionCf01 } from "../dominio/validacion-cf01.js";
import { civilCf01, periodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import type { AutoridadPilotoM04 } from "./autoridad-piloto-m04.js";
import { huellaJson } from "./identidad-base-disponibilidad.js";
import { generarBloques } from "../dominio/horarios-https.js";
import { RepositorioHorariosM04 } from "./repositorio-horarios-m04.js";
import type { PoliticaPiloto } from "./politica-operativa-piloto.js";

const fuentesObligatorias = ["presencial", "telefono", "whatsapp", "otro"] as const;
function interpretar(valor: unknown) {
  if (!objetoCf01(valor, ["instancia", "entorno", "establecimientoId", "desde", "hasta", "zona", "venceEn",
    "revisionEspacial", "aislamientoFisico", "conciliacionHistorica", "fuentes"], ["huellaPropuesta"])
    || !idCf01(valor.instancia) || !idCf01(valor.establecimientoId) || !textRef(valor.entorno)
    || !revisionCf01(valor.revisionEspacial) || !revisionCf01(valor.venceEn) || !textRef(valor.aislamientoFisico)
    || !textRef(valor.conciliacionHistorica) || !Array.isArray(valor.fuentes)) return;
  const periodo = periodoOperativo(valor.desde, valor.hasta, valor.zona);
  if (!periodo) return;
  const huella = valor.huellaPropuesta;
  if (huella !== undefined && (typeof huella !== "string" || !/^[a-f0-9]{64}$/.test(huella))) return;
  const fuentes = new Set<string>();
  for (const fuente of valor.fuentes) {
    if (!objetoCf01(fuente, ["canal", "estado", "evidencia"])
      || typeof fuente.canal !== "string" || !fuentesObligatorias.some(canal => fuente.canal === canal)
      || fuentes.has(fuente.canal) || !textRef(fuente.evidencia)
      || (fuente.estado !== "excluida" && fuente.estado !== "conciliada")) return;
    fuentes.add(fuente.canal);
  }
  if (fuentes.size !== fuentesObligatorias.length) return;
  return { instancia: valor.instancia, entorno: valor.entorno, establecimientoId: valor.establecimientoId,
    periodo, revisionEspacial: valor.revisionEspacial, venceEn: valor.venceEn, huellaPropuesta: huella,
    aislamientoFisico: valor.aislamientoFisico, conciliacionHistorica: valor.conciliacionHistorica, fuentes: valor.fuentes };
}

type Manifiesto = NonNullable<ReturnType<typeof interpretar>>;
type Registro = { manifiesto: Manifiesto; contexto: string; principal: string; referencia: string; emitidaEn: number };

const ORIGEN_DECLARACION = "declaracion-propietario";
/** DH-UX02-01: registro íntegro de la declaración del titular, sin huella de composición del código. */
type RegistroDeclaracion = {
  origen: typeof ORIGEN_DECLARACION; establecimientoId: string; tipo: TipoDeclaracion; revisionEspacial: number;
  huellaPropuesta: string; ventana: VentanaDeclaracion; contexto: string; declarante: string; emitidaEn: number;
  /** D-07 (ADM01): revisión de horario conocida al declarar (franjas declaradas); ausente en declaraciones previas. */
  horario?: string | null;
  /** UX03: última revisión de cada cancha en el instante de la declaración. */
  limites?: readonly { recursoId: string; revision: string }[];
};
/** Contextos admitidos de la declaración: el vigente (sin horario) y los anteriores a ADM01 por revisión de horario. */
type ContextosDeclaracion = Readonly<{ vigente: string; legados: ReadonlyMap<string, string | null> }>;
const HORA_MS = 3_600_000;
const DESFASE_LIMA_MS = 5 * HORA_MS;
type FilaDeclaracion = { id: string; registro: string; huella: string; revocada_en: number | null; motivo_revocacion: string | null };

export class AutoridadCf01 implements PuertoDeclaracionesCf01 {
  constructor(private readonly db: DatabaseSync, private readonly base: AutoridadPilotoM04,
    private readonly politica: () => PoliticaPiloto, private readonly reloj = Date.now) {}

  emitir(principal: string, entrada: unknown): string {
    const manifiesto = interpretar(entrada);
    if (!manifiesto) throw new Error("Evidencia CF01 inválida");
    return enEscritura(this.db, () => {
      const politica = this.base.privada(principal);
      const emisor = politica.operadores.find(operador => operador.principal === principal)!;
      const ahora = this.reloj();
      const identidad = this.base.identidad();
      if (identidad.version < 5 || manifiesto.instancia !== identidad.instancia || manifiesto.entorno !== politica.entorno
        || ahora >= manifiesto.venceEn || manifiesto.periodo.fin <= ahora) throw new Error("Composición o vigencia incompatible");
      this.db.prepare("UPDATE disponibilidad_instancia SET entorno=? WHERE unica=1 AND entorno IS NULL").run(politica.entorno);
      const contexto = this.contexto(manifiesto.establecimientoId, politica);
      const ultima = this.db.prepare("SELECT MAX(revision) AS revision FROM cf01_espacio WHERE establecimiento_id=?")
        .get(manifiesto.establecimientoId)?.revision ?? 0;
      if (!contexto || (manifiesto.huellaPropuesta ? manifiesto.revisionEspacial !== Number(ultima) + 1
        : !this.db.prepare("SELECT 1 FROM cf01_espacio WHERE establecimiento_id=? AND revision=?")
          .get(manifiesto.establecimientoId, manifiesto.revisionEspacial))) throw new Error("Ámbito o revisión no acreditable");
      const registro: Registro = { manifiesto, contexto, principal, referencia: emisor.referencia, emitidaEn: ahora };
      const id = randomUUID();
      this.db.prepare("INSERT INTO cf01_acreditaciones(id,establecimiento_id,registro,huella) VALUES (?,?,?,?)")
        .run(id, manifiesto.establecimientoId, JSON.stringify(registro), huellaJson(registro));
      return id;
    });
  }

  autoriza(id: string, alcance: AlcanceCf01, ahora: number): boolean {
    try {
      if (!this.db.isTransaction) return false;
      const aplicada = alcance.huellaPropuesta === undefined
        ? this.db.prepare("SELECT huella_propuesta FROM cf01_espacio WHERE establecimiento_id=? AND revision=?")
          .get(id, alcance.revision)?.huella_propuesta
        : huellaJson(alcance.huellaPropuesta);
      const filas = this.db.prepare("SELECT registro,huella FROM cf01_acreditaciones WHERE establecimiento_id=? AND revocada_en IS NULL").all(id);
      const operador = filas.filter(fila => !this.esDeclaracion(fila.registro));
      const propietario = filas.filter(fila => this.esDeclaracion(fila.registro));
      if (operador.length && this.autorizaOperador(id, alcance, ahora, aplicada, operador)) return true;
      // DH-UX02-01: la declaración del titular cubre (A) y (B) en su revisión, ventana y contexto de negocio.
      if (!propietario.length) return false;
      const contextos = this.contextosDeclaracion(id);
      if (!contextos) return false;
      return propietario.some(fila => {
        const r = JSON.parse(String(fila.registro)) as RegistroDeclaracion;
        return huellaJson(r) === fila.huella && r.establecimientoId === id && this.contextoAdmitido(r, contextos)
          && (r.tipo === "sin_compromisos_pendientes" || r.tipo === "compromisos_registrados")
          && r.revisionEspacial === alcance.revision && r.huellaPropuesta === aplicada
          && r.ventana.inicio <= alcance.inicio && r.ventana.fin >= alcance.fin
          && r.emitidaEn <= ahora && r.ventana.fin > Math.max(ahora, this.reloj());
      });
    } catch {
      return false;
    }
  }

  private autorizaOperador(id: string, alcance: AlcanceCf01, ahora: number, aplicada: unknown,
    filas: readonly Record<string, unknown>[]): boolean {
    try {
      const politica = this.politica();
      const contexto = this.contexto(id, politica);
      if (!contexto) return false;
      for (const fila of filas) {
        const registro = JSON.parse(String(fila.registro)) as Registro;
        const m = registro.manifiesto;
        if (huellaJson(registro) !== fila.huella || contexto !== registro.contexto
          || m.establecimientoId !== id || m.revisionEspacial !== alcance.revision
          || m.periodo.inicio > alcance.inicio || m.periodo.fin < alcance.fin
          || registro.emitidaEn > ahora || m.venceEn <= Math.max(ahora, this.reloj())
          || !politica.operadores.some(o => o.principal === registro.principal && o.referencia === registro.referencia)) continue;
        if ((alcance.huellaPropuesta === undefined && m.huellaPropuesta === undefined) || m.huellaPropuesta === aplicada) return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  registrarDeclaracion(establecimientoId: string, declarante: string, tipo: TipoDeclaracion, revisionEspacial: number,
    ventana: VentanaDeclaracion, ahora: number): DeclaracionCf01 | undefined {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    const huellaPropuesta = this.db.prepare("SELECT huella_propuesta FROM cf01_espacio WHERE establecimiento_id=? AND revision=?")
      .get(establecimientoId, revisionEspacial)?.huella_propuesta;
    const contextos = this.contextosDeclaracion(establecimientoId);
    const contexto = contextos?.vigente;
    if (typeof huellaPropuesta !== "string" || !contexto || !(ventana.inicio < ventana.fin)) return;
    const horario = this.db.prepare("SELECT revision FROM disponibilidad_selector WHERE establecimiento_id=?").get(establecimientoId)?.revision;
    // Una declaración nueva sustituye la activa de la misma revisión; las de otras revisiones conservan su periodo.
    for (const fila of this.filasDeclaracion(establecimientoId)) {
      const r = JSON.parse(fila.registro) as RegistroDeclaracion;
      if (fila.revocada_en === null && r.revisionEspacial === revisionEspacial) {
        this.db.prepare("UPDATE cf01_acreditaciones SET revocada_en=?,revocada_por=?,motivo_revocacion=? WHERE id=? AND revocada_en IS NULL")
          .run(ahora, declarante, "Sustituida por una declaración nueva", fila.id);
      }
    }
    const limites = Number(this.db.prepare("PRAGMA user_version").get()?.user_version) >= 11
      ? this.db.prepare(`SELECT recurso_id, id FROM disponibilidad_limites_recurso
          WHERE establecimiento_id=? AND rowid IN
            (SELECT MAX(rowid) FROM disponibilidad_limites_recurso WHERE establecimiento_id=? GROUP BY recurso_id)
          ORDER BY recurso_id`).all(establecimientoId, establecimientoId)
        .map(f => ({ recursoId: String(f.recurso_id), revision: String(f.id) })) : [];
    const registro: RegistroDeclaracion = { origen: ORIGEN_DECLARACION, establecimientoId, tipo, revisionEspacial,
      ...(limites.length ? { limites } : {}),
      huellaPropuesta, ventana: { inicio: ventana.inicio, fin: ventana.fin }, contexto, declarante, emitidaEn: ahora,
      horario: typeof horario === "string" ? horario : null };
    const id = randomUUID();
    this.db.prepare("INSERT INTO cf01_acreditaciones(id,establecimiento_id,registro,huella) VALUES (?,?,?,?)")
      .run(id, establecimientoId, JSON.stringify(registro), huellaJson(registro));
    return this.declaracion({ id, registro: JSON.stringify(registro), huella: huellaJson(registro), revocada_en: null,
      motivo_revocacion: null }, ahora, contextos);
  }

  revocarDeclaracion(establecimientoId: string, declaracionId: string, actor: string, motivo: string,
    ahora: number): RevocacionDeclaracion {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    const fila = this.filasDeclaracion(establecimientoId).find(f => f.id === declaracionId);
    if (!fila) return "inexistente";
    if (fila.revocada_en !== null) return "inactiva";
    this.db.prepare("UPDATE cf01_acreditaciones SET revocada_en=?,revocada_por=?,motivo_revocacion=? WHERE id=? AND revocada_en IS NULL")
      .run(ahora, actor, motivo, declaracionId);
    return this.declaracion({ ...fila, revocada_en: ahora, motivo_revocacion: motivo }, ahora,
      this.contextosDeclaracion(establecimientoId));
  }

  listarDeclaraciones(establecimientoId: string, ahora: number, limite: number): DeclaracionCf01[] {
    const contextos = this.contextosDeclaracion(establecimientoId);
    return this.filasDeclaracion(establecimientoId).slice(0, limite).map(fila => this.declaracion(fila, ahora, contextos));
  }

  revocar(principal: string, id: string, motivo: string): void {
    if (!textRef(motivo)) throw new Error("Revocación inválida");
    enEscritura(this.db, () => {
      this.base.privada(principal);
      if (this.base.identidad().version < 5 || this.db.prepare(
        "UPDATE cf01_acreditaciones SET revocada_en=?,revocada_por=?,motivo_revocacion=? WHERE id=? AND revocada_en IS NULL",
      ).run(this.reloj(), principal, motivo, id).changes !== 1) throw new Error("Revocación no aplicada");
    });
  }

  private esDeclaracion(registro: unknown): boolean {
    try {
      return (JSON.parse(String(registro)) as { origen?: unknown }).origen === ORIGEN_DECLARACION;
    } catch {
      return false;
    }
  }

  private filasDeclaracion(establecimientoId: string): FilaDeclaracion[] {
    return this.db.prepare(`SELECT id,registro,huella,revocada_en,motivo_revocacion FROM cf01_acreditaciones
      WHERE establecimiento_id=? AND json_extract(registro,'$.origen')=?
      ORDER BY json_extract(registro,'$.emitidaEn') DESC, rowid DESC`).all(establecimientoId, ORIGEN_DECLARACION)
      .map(f => ({ id: String(f.id), registro: String(f.registro), huella: String(f.huella),
        revocada_en: f.revocada_en === null ? null : Number(f.revocada_en),
        motivo_revocacion: f.motivo_revocacion === null ? null : String(f.motivo_revocacion) }));
  }

  private declaracion(fila: FilaDeclaracion, ahora: number, contextos: ContextosDeclaracion | undefined): DeclaracionCf01 {
    const r = JSON.parse(fila.registro) as RegistroDeclaracion;
    const aplicada = this.db.prepare("SELECT huella_propuesta FROM cf01_espacio WHERE establecimiento_id=? AND revision=?")
      .get(r.establecimientoId, r.revisionEspacial)?.huella_propuesta;
    const estado: EstadoDeclaracion = fila.revocada_en !== null ? "revocada"
      : huellaJson(r) !== fila.huella || !contextos || !this.contextoAdmitido(r, contextos) || r.huellaPropuesta !== aplicada ? "invalidada"
        : r.ventana.fin <= ahora ? "vencida"
          : r.tipo === "requiere_revision" ? "requiere_revision" : "vigente";
    return {
      declaracionId: fila.id, origen: ORIGEN_DECLARACION, tipo: r.tipo, revisionEspacial: r.revisionEspacial,
      ventana: { inicio: civilCf01(r.ventana.inicio), fin: civilCf01(r.ventana.fin), zona: "America/Lima" },
      emitidaEn: new Date(r.emitidaEn).toISOString(), estado,
      ...(fila.revocada_en !== null ? { revocadaEn: new Date(fila.revocada_en).toISOString() } : {}),
      ...(fila.motivo_revocacion !== null ? { motivoRevocacion: fila.motivo_revocacion } : {}),
    };
  }

  /**
   * D-05/D-07: cobertura de la declaración del propietario para un periodo. Cada hora del periodo exige una
   * declaración (A) o (B) vigente para la revisión espacial aplicable a esa hora, con ventana que la contiene y con
   * la hora abierta según las franjas declaradas (la revisión de horario conocida al declarar). Las franjas que
   * abra un cambio posterior no quedan cubiertas: no se presume la ausencia de compromisos externos.
   */
  cubrePeriodo(establecimientoId: string, desdeMs: number, hastaMs: number, ahora: number, recursoId?: string): boolean {
    try {
      if (!(Number.isSafeInteger(desdeMs) && Number.isSafeInteger(hastaMs) && desdeMs < hastaMs)) return false;
      const contextos = this.contextosDeclaracion(establecimientoId);
      if (!contextos) return false;
      const vigentes = this.filasDeclaracion(establecimientoId).filter(f => f.revocada_en === null).map(f => {
        const r = JSON.parse(f.registro) as RegistroDeclaracion;
        return { r, valida: huellaJson(r) === f.huella && r.establecimientoId === establecimientoId
          && (r.tipo === "sin_compromisos_pendientes" || r.tipo === "compromisos_registrados")
          && r.emitidaEn <= ahora && r.ventana.fin > Math.max(ahora, this.reloj()) && this.contextoAdmitido(r, contextos) };
      }).filter(x => x.valida).map(x => x.r);
      if (!vigentes.length) return false;
      const horarios = new RepositorioHorariosM04(this.db);
      const historia = horarios.historia(establecimientoId);
      const limites = recursoId ? horarios.limites(establecimientoId, recursoId) : [];
      const espacio = this.db.prepare("SELECT revision,huella_propuesta FROM cf01_espacio WHERE establecimiento_id=? AND desde<=? ORDER BY desde DESC LIMIT 1");
      const abiertas = new Map<string, boolean>();
      for (let t = desdeMs - (desdeMs % HORA_MS); t < hastaMs; t += HORA_MS) {
        const aplicable = espacio.get(establecimientoId, t);
        if (!aplicable) return false;
        const local = new Date(t - DESFASE_LIMA_MS);
        const fecha = local.toISOString().slice(0, 10);
        const hora = `${String(local.getUTCHours()).padStart(2, "0")}:00`;
        const cubierta = vigentes.some(r => {
          if (r.revisionEspacial !== Number(aplicable.revision) || r.huellaPropuesta !== aplicable.huella_propuesta
            || r.ventana.inicio > t || r.ventana.fin < t + HORA_MS) return false;
          const franja = this.franjaDeclarada(r, contextos);
          if (franja === undefined || franja === null) return false;
          if (!recursoId && r.limites?.length) return false;
          const individual = r.limites?.find(l => l.recursoId === recursoId);
          const indiceLimite = individual ? limites.findIndex(l => l.id === individual.revision) : -1;
          if (individual && indiceLimite < 0) return false;
          const clave = `${franja}|${indiceLimite}|${fecha}|${hora}`;
          let abierta = abiertas.get(clave);
          if (abierta === undefined) {
            const indice = historia.findIndex(h => h.id === franja);
            abierta = indice >= 0 && generarBloques(historia.slice(0, indice + 1), fecha, "declaracion", limites.slice(0, indiceLimite + 1)).bloques
              .some(b => b.inicio.fecha === fecha && b.inicio.hora === hora);
            abiertas.set(clave, abierta);
          }
          return abierta;
        });
        if (!cubierta) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  private contextoAdmitido(r: RegistroDeclaracion, contextos: ContextosDeclaracion): boolean {
    return r.contexto === contextos.vigente ? r.horario !== undefined : contextos.legados.has(r.contexto) && r.horario === undefined;
  }

  /** Revisión de horario de las franjas declaradas: la registrada, o la del contexto anterior a ADM01. */
  private franjaDeclarada(r: RegistroDeclaracion, contextos: ContextosDeclaracion): string | null | undefined {
    if (r.horario !== undefined) return r.horario;
    return contextos.legados.get(r.contexto);
  }

  /**
   * D-07: contexto de negocio de la declaración: instancia y procedencia (titular y ubicación), sin la revisión de
   * horario ni la huella de composición. Las declaraciones previas a ADM01 incluían la revisión de horario: se admiten
   * si su contexto coincide con el anterior calculado para alguna revisión de horario del establecimiento, con la
   * misma instancia y procedencia; su ventana y sus franjas no se amplían.
   */
  private contextosDeclaracion(id: string): ContextosDeclaracion | undefined {
    try {
      const identidad = this.base.identidad();
      if (identidad.version < 5) return;
      const negocio = this.base.procedenciaNegocio(id);
      if (!negocio) return;
      const comun = { origen: ORIGEN_DECLARACION, instancia: identidad.instancia, procedencia: negocio.procedencia };
      const legados = new Map<string, string | null>([[huellaJson({ ...comun, horario: null }), null]]);
      for (const fila of this.db.prepare("SELECT id FROM disponibilidad_horarios WHERE establecimiento_id=? ORDER BY rowid").all(id)) {
        legados.set(huellaJson({ ...comun, horario: String(fila.id) }), String(fila.id));
      }
      return { vigente: huellaJson({ ...comun, alcance: "adm01-sin-horario" }), legados };
    } catch {
      return;
    }
  }

  private contexto(id: string, politica: PoliticaPiloto): string | undefined {
    const contexto = this.base.contexto(id, politica);
    if (!contexto || contexto.base.version < 5 || contexto.base.entornoVinculado !== politica.entorno
      || contexto.recursos.length === 0) return;
    const horario = this.db.prepare("SELECT revision FROM disponibilidad_selector WHERE establecimiento_id=?").get(id);
    return huellaJson({ contexto, horario: horario?.revision ?? null });
  }
}
