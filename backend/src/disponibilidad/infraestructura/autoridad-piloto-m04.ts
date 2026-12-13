import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { APLICACION_HTTPS, enEscritura } from "../../piloto/infraestructura/base-https.js";
import { formaCerrada, PATRON_ID_M04 } from "../dominio/horarios-https.js";
import { huellaEsquema, huellaJson } from "./identidad-base-disponibilidad.js";
import { textoOperativo, type PoliticaPiloto } from "./politica-operativa-piloto.js";

const escritores = ["m01-usuarios", "m02-establecimientos", "m03-recursos", "m04-horarios", "m04-cli-acreditaciones"] as const;
const escritoresCf01 = [...escritores, "m03-configuracion-espacial", "m04-ocupaciones", "m04-cli-cf01"] as const;
const escritoresIncrementoA = [
  ...escritoresCf01,
  "m02-comercial",
  "m03-comercial",
  "m05-inicio-gras",
  "m08-obligacion-inicio",
] as const;
const escritoresIncrementoB = [
  ...escritoresIncrementoA,
  "m08-continuidad-gras",
  "m05-confirmacion-reserva-gras",
] as const;
const escritoresM08R2B = [...escritoresIncrementoB, "m08-continuidad-financiera-r2b"] as const;
/** ADM01 (v9): administración de cuentas y establecimientos, y CLI de acreditación de instancia. */
const escritoresAdm01 = [...escritoresM08R2B, "m01-administracion", "m02-administracion", "m04-cli-instancia"] as const;
/** ADM01-E (v10): metadatos multimedia de M02/M03; no escriben disponibilidad, ocupación, reservas ni pagos. */
const escritoresAdm01E = [...escritoresAdm01, "m02-m03-multimedia"] as const;
const escritoresUx03 = [...escritoresAdm01E, "m02-correcciones-ubicacion", "m04-limites-recurso"] as const;
/** D-05: vigencia máxima de la acreditación de instancia por entorno; producción sin habilitar. */
const VIGENCIA_INSTANCIA_DEMOSTRACION_MS = 7 * 24 * 3_600_000;
const VIGENCIA_INSTANCIA_OTROS_MS = 24 * 3_600_000;
export function vigenciaMaximaInstancia(entorno: string): number | undefined {
  if (/produc/i.test(entorno)) return;
  return /^demostracion(?:-[a-z0-9]+)?$/.test(entorno) ? VIGENCIA_INSTANCIA_DEMOSTRACION_MS : VIGENCIA_INSTANCIA_OTROS_MS;
}
const alcanceTemporal = "todo-el-ambito-afectado";
type Fuente = { id: string; estado: "excluida" | "conciliada_sin_compromisos" | "cubierta"; evidencia: string };
type Operador = PoliticaPiloto["operadores"][number];

function entero(n: unknown): n is number { return typeof n === "number" && Number.isSafeInteger(n) && n >= 0; }
function idValido(value: unknown): value is string { return typeof value === "string" && PATRON_ID_M04.test(value); }

function manifiesto(valor: unknown) {
  if (!formaCerrada(valor, ["instancia", "entorno", "establecimientoId", "incluirNuevosRecursos", "venceEn",
    "alcanceTemporal", "alcanceEspacial", "aislamiento", "evidenciaImportaciones", "inventarioFuentes", "fuentesExternas"])
    || !idValido(valor.instancia) || !textoOperativo(valor.entorno) || !idValido(valor.establecimientoId)
    || typeof valor.incluirNuevosRecursos !== "boolean" || !entero(valor.venceEn)
    || valor.alcanceTemporal !== alcanceTemporal || !textoOperativo(valor.alcanceEspacial)
    || !textoOperativo(valor.aislamiento) || !textoOperativo(valor.evidenciaImportaciones)
    || !textoOperativo(valor.inventarioFuentes) || !Array.isArray(valor.fuentesExternas)) return;
  const fuentes: Fuente[] = [];
  for (const f of valor.fuentesExternas) {
    if (!formaCerrada(f, ["id", "estado", "evidencia"]) || !textoOperativo(f.id) || !textoOperativo(f.evidencia)
      || (f.estado !== "excluida" && f.estado !== "conciliada_sin_compromisos" && f.estado !== "cubierta") || fuentes.some(x => x.id === f.id)) return;
    fuentes.push({ id: f.id, estado: f.estado, evidencia: f.evidencia });
  }
  return {
    instancia: valor.instancia, entorno: valor.entorno, establecimientoId: valor.establecimientoId,
    incluirNuevosRecursos: valor.incluirNuevosRecursos, venceEn: valor.venceEn, alcanceTemporal, alcanceEspacial: valor.alcanceEspacial,
    aislamiento: valor.aislamiento, evidenciaImportaciones: valor.evidenciaImportaciones,
    inventarioFuentes: valor.inventarioFuentes, fuentesExternas: fuentes,
  };
}

/** D-05: manifiesto de ámbito de instancia; mismas comprobaciones que OBS01 salvo el establecimiento. */
function manifiestoInstancia(valor: unknown) {
  if (!formaCerrada(valor, ["ambito", "instancia", "entorno", "venceEn", "alcanceTemporal", "alcanceEspacial", "aislamiento",
    "evidenciaImportaciones", "inventarioFuentes", "fuentesExternas"]) || valor.ambito !== "instancia") return;
  const { ambito: _ambito, ...resto } = valor;
  const base = manifiesto({ ...resto, establecimientoId: "instancia", incluirNuevosRecursos: true });
  if (!base) return;
  return { ambito: "instancia" as const, instancia: base.instancia, entorno: base.entorno, venceEn: base.venceEn,
    alcanceTemporal: base.alcanceTemporal, alcanceEspacial: base.alcanceEspacial, aislamiento: base.aislamiento,
    evidenciaImportaciones: base.evidenciaImportaciones, inventarioFuentes: base.inventarioFuentes, fuentesExternas: base.fuentesExternas };
}

type Manifiesto = NonNullable<ReturnType<typeof manifiesto>>;
type ManifiestoInstancia = NonNullable<ReturnType<typeof manifiestoInstancia>>;
type Contexto = NonNullable<ReturnType<AutoridadPilotoM04["contexto"]>>;
type ContextoInstancia = Readonly<{ base: ReturnType<AutoridadPilotoM04["identidad"]>; revisionOperativa: string; politica: string }>;
type EstadoFinal = "revocada" | "sustituida" | "invalidada" | "vencida";
type Ambito = "establecimiento" | "instancia";
type Evaluacion = { estado: "ausente" } | { estado: "vigente"; id: string; ambito: Ambito }
  | { estado: "invalidada" | "vencida"; id: string; motivo: string; ambito: Ambito };
type Registro = { id: string; emitidaEn: number; emisor: Operador; manifiesto: Manifiesto; contexto: Contexto };
type RegistroInstancia = { id: string; emitidaEn: number; emisor: Operador; manifiesto: ManifiestoInstancia; contexto: ContextoInstancia };
/** D-05/D-07: cobertura de la declaración del propietario para un periodo (la inyecta la composición, vía CF01). */
export type CoberturaDeclaracionPeriodo = (establecimientoId: string, desdeMs: number, hastaMs: number, ahora: number, recursoId?: string) => boolean;

export class AutoridadPilotoM04 {
  private declaraciones?: CoberturaDeclaracionPeriodo;

  constructor(private readonly db: DatabaseSync, private readonly composicion: string,
    private readonly politica: () => PoliticaPiloto, private readonly ahora = Date.now) {}

  /** D-05: la disponibilidad pública acreditada solo por la instancia exige la declaración vigente del periodo. */
  vincularDeclaraciones(cobertura: CoberturaDeclaracionPeriodo): void {
    this.declaraciones = cobertura;
  }

  identidad() {
    const fila = this.db.prepare("SELECT instancia,huella_esquema,entorno FROM disponibilidad_instancia WHERE unica=1").get();
    const version = this.db.prepare("PRAGMA user_version").get()?.user_version;
    const familia = this.db.prepare("PRAGMA application_id").get()?.application_id;
    if (familia !== APLICACION_HTTPS || !fila || !idValido(fila.instancia)
      || (version !== 4 && version !== 5 && version !== 6 && version !== 7 && version !== 8 && version !== 9 && version !== 10 && version !== 11)
      || fila.huella_esquema !== huellaEsquema(this.db)) {
      throw new Error("Base de piloto incompatible");
    }
    return { instancia: fila.instancia, entornoVinculado: fila.entorno, version, esquema: String(fila.huella_esquema),
      perfil: "piloto-https", composicion: this.composicion,
      escritores: version === 11 ? escritoresUx03 : version === 10 ? escritoresAdm01E : version === 9 ? escritoresAdm01 : version === 8 ? escritoresM08R2B
        : version === 7 ? escritoresIncrementoB : version === 6 ? escritoresIncrementoA : version === 5 ? escritoresCf01 : escritores,
      importadorHabilitado: false } as const;
  }

  contexto(establecimientoId: string, politica: PoliticaPiloto) {
    const base = this.identidad();
    const negocio = this.procedenciaNegocio(establecimientoId);
    if (!negocio) return;
    return { base, revisionOperativa: politica.revisionOperativa, politica: huellaJson(politica), procedencia: negocio.procedencia,
      recursos: negocio.recursos };
  }

  /**
   * DH-UX02-01: procedencia de negocio de la ficha (titular, ubicación y versión de alcance) y recursos con
   * procedencia M04, sin la política operativa ni la huella de composición. La reutiliza la declaración del
   * propietario; OBS01 la compone con la identidad técnica en `contexto`.
   */
  procedenciaNegocio(establecimientoId: string): Readonly<{ procedencia: string; recursos: string[] }> | undefined {
    const procedencia = this.db.prepare(
      "SELECT t.titular_id,t.referencia,t.origen,t.actor,t.fecha,e.categoria,e.distrito,e.direccion,e.latitud,e.longitud,COALESCE(v.version,0) AS version FROM establecimientos e "
      + "JOIN establecimientos_titularidad t ON t.establecimiento_id=e.id LEFT JOIN disponibilidad_alcance_version v ON v.establecimiento_id=e.id WHERE e.id=? AND e.estado!='retirado'",
    ).get(establecimientoId);
    if (!procedencia || procedencia.origen !== "alta-https" || procedencia.referencia !== establecimientoId
      || procedencia.categoria !== "cancha") return;
    const filas = this.db.prepare(
      "SELECT r.id,r.modalidad,p.recurso_id FROM recursos r LEFT JOIN disponibilidad_procedencia_recurso p "
      + "ON p.recurso_id=r.id AND p.establecimiento_id=r.establecimiento_id WHERE r.establecimiento_id=? ORDER BY r.id",
    ).all(establecimientoId);
    if (filas.some(f => !idValido(f.id) || f.modalidad !== "gras_sintetico" || f.recurso_id !== f.id)) return;
    return { procedencia: huellaJson(procedencia), recursos: filas.map(f => String(f.id)) };
  }

  privada(principal: string): PoliticaPiloto {
    const p = this.politica();
    if (!p.operadores.some(o => o.principal === principal)) throw new Error("Operador no autorizado");
    return p;
  }

  emitir(principal: string, valor: unknown): string {
    const entrada = manifiesto(valor);
    if (!entrada) throw new Error("Manifiesto incompleto o no conciliado");
    return enEscritura(this.db, () => {
      const politica = this.privada(principal);
      const operador = politica.operadores.find(o => o.principal === principal)!;
      if (entrada.entorno !== politica.entorno) throw new Error("Entorno operativo incorrecto");
      this.db.prepare("UPDATE disponibilidad_instancia SET entorno=? WHERE unica=1 AND entorno IS NULL").run(politica.entorno);
      const contexto = this.contexto(entrada.establecimientoId, politica);
      const emitidaEn = this.ahora();
      if (!contexto || entrada.venceEn <= emitidaEn || entrada.instancia !== contexto.base.instancia
        || contexto.base.entornoVinculado !== politica.entorno) throw new Error("Ámbito o vigencia no acreditados");
      const id = randomUUID();
      const registro = { id, emitidaEn, emisor: operador, manifiesto: entrada, contexto };
      const anterior = this.db.prepare("SELECT acreditacion_id FROM disponibilidad_acreditaciones_vigentes WHERE establecimiento_id=?")
        .get(entrada.establecimientoId)?.acreditacion_id;
      if (typeof anterior === "string") this.efectoRevocar(anterior, principal, "Nueva acreditación", "sustituida");
      this.db.prepare("INSERT INTO disponibilidad_acreditaciones VALUES (?,?,?,?)")
        .run(id, entrada.establecimientoId, JSON.stringify(registro), huellaJson(registro));
      this.db.prepare("INSERT INTO disponibilidad_acreditaciones_vigentes VALUES (?,?)").run(entrada.establecimientoId, id);
      return id;
    });
  }

  consultar(principal: string, id?: string): unknown {
    const politica = this.privada(principal);
    if (!id) return { ...this.identidad(), entorno: politica.entorno, revisionOperativa: politica.revisionOperativa };
    const fila = this.db.prepare("SELECT registro,huella,establecimiento_id FROM disponibilidad_acreditaciones WHERE id=?").get(id);
    if (!fila && this.tieneInstancia()) return this.consultarInstancia(id);
    if (!fila || typeof fila.registro !== "string") throw new Error("Acreditación inexistente");
    const registro = JSON.parse(fila.registro) as Registro;
    if (registro.id !== id || huellaJson(registro) !== fila.huella) throw new Error("Integridad inválida");
    const evento = this.db.prepare("SELECT estado,operador,instante,motivo FROM disponibilidad_acreditaciones_eventos WHERE acreditacion_id=?").get(id);
    if (evento) return { registro, huella: fila.huella, estado: evento.estado, evento };
    const evaluacion = this.evaluar(String(fila.establecimiento_id), this.ahora());
    if (evaluacion.estado === "ausente" || evaluacion.id !== id || evaluacion.ambito !== "establecimiento") {
      return { registro, huella: fila.huella, estado: "invalidada", motivo: "Sin vínculo al selector de acreditaciones" };
    }
    return { registro, huella: fila.huella, estado: evaluacion.estado,
      ...("motivo" in evaluacion ? { motivo: evaluacion.motivo } : {}) };
  }

  revocar(principal: string, id: string, motivo: string): void {
    if (!textoOperativo(motivo)) throw new Error("Motivo inválido");
    enEscritura(this.db, () => {
      this.privada(principal);
      this.efectoRevocar(id, principal, motivo, "revocada");
    });
  }

  private efectoRevocar(id: string, principal: string, motivo: string, estado: EstadoFinal): void {
    const eliminado = this.db.prepare("DELETE FROM disponibilidad_acreditaciones_vigentes WHERE acreditacion_id=?").run(id);
    if (eliminado.changes !== 1) throw new Error("Acreditación ya inactiva o inexistente");
    this.db.prepare("INSERT INTO disponibilidad_acreditaciones_eventos VALUES (?,?,?,?,?)")
      .run(id, estado, principal, this.ahora(), motivo);
  }

  permite(establecimientoId: string, ahora: number): boolean {
    return this.evaluar(establecimientoId, ahora).estado === "vigente";
  }

  /** Evaluación OBS01 real para Incremento A/B: en v7 exige `cubierta` (rechaza `excluida`). */
  evaluarComercialGras(establecimientoId: string, ahora: number, periodo?: Readonly<{ desdeMs: number; hastaMs: number; recursoId?: string }>):
    | Readonly<{ estado: "acreditado"; id: string; huella: string; modo: "cubierto" | "excluido"; emitidaEn: number; venceEn: number }>
    | Readonly<{ estado: "no_acreditado" | "revocado" | "vencido" }> {
    const ev = this.evaluar(establecimientoId, ahora);
    if (ev.estado === "ausente") return { estado: "no_acreditado" };
    if (ev.estado === "vencida") return { estado: "vencido" };
    if (ev.estado === "invalidada") return { estado: "revocado" };
    if (ev.ambito === "instancia") {
      const fila = this.db.prepare("SELECT registro,huella FROM disponibilidad_acreditacion_instancia WHERE id=?").get(ev.id);
      if (typeof fila?.registro !== "string" || typeof fila.huella !== "string") return { estado: "no_acreditado" };
      const registro = JSON.parse(fila.registro) as RegistroInstancia;
      if (registro.manifiesto.fuentesExternas.find(f => f.id === "reservas-confirmadas-comerciales")?.estado !== "cubierta") {
        return { estado: "no_acreditado" };
      }
      // D-05/D-07: la instancia no aprueba datos de negocio; el periodo exige la declaración vigente del propietario.
      if (periodo && !(this.declaraciones?.(establecimientoId, periodo.desdeMs, periodo.hastaMs, ahora, periodo.recursoId) ?? false)) {
        return { estado: "no_acreditado" };
      }
      return { estado: "acreditado", id: ev.id, huella: fila.huella, modo: "cubierto", emitidaEn: registro.emitidaEn,
        venceEn: registro.manifiesto.venceEn };
    }
    const fila = this.db
      .prepare("SELECT registro, huella FROM disponibilidad_acreditaciones WHERE id=?")
      .get(ev.id) as { registro?: string; huella?: string } | undefined;
    if (!fila?.registro || !fila?.huella) return { estado: "no_acreditado" };
    const registro = JSON.parse(fila.registro) as Registro;
    const version = Number(this.db.prepare("PRAGMA user_version").get()?.user_version ?? 0);
    const confirmadas = registro.manifiesto.fuentesExternas.find(
      (f) => f.id === "reservas-confirmadas-comerciales",
    );
    if (!confirmadas) return { estado: "no_acreditado" };
    if (version >= 7) {
      if (confirmadas.estado !== "cubierta") return { estado: "no_acreditado" };
    } else if (confirmadas.estado !== "excluida") {
      return { estado: "no_acreditado" };
    }
    return {
      estado: "acreditado",
      id: ev.id,
      huella: fila.huella,
      modo: confirmadas.estado === "cubierta" ? "cubierto" : "excluido",
      emitidaEn: registro.emitidaEn,
      venceEn: registro.manifiesto.venceEn,
    };
  }

  autorizarEfecto(establecimientoId: string, ahora: number): boolean {
    if (!this.db.isTransaction) throw new Error("Se requiere una transacción");
    const evaluacion = this.evaluar(establecimientoId, ahora);
    if ((evaluacion.estado === "invalidada" || evaluacion.estado === "vencida") && evaluacion.ambito === "instancia") {
      this.finalizarInstancia(evaluacion.id, "piloto-https", evaluacion.motivo, evaluacion.estado);
    } else if (evaluacion.estado === "invalidada" || evaluacion.estado === "vencida") {
      this.efectoRevocar(evaluacion.id, "piloto-https", evaluacion.motivo, evaluacion.estado);
    }
    return evaluacion.estado === "vigente";
  }

  /**
   * D-05: emite la acreditación técnica de ámbito de instancia. Solo el operador inscrito; sustituye la vigente.
   * Vigencia máxima: 7 días en demostración y 24 horas en otros entornos; producción sin habilitar.
   */
  emitirInstancia(principal: string, valor: unknown): string {
    const entrada = manifiestoInstancia(valor);
    if (!entrada) throw new Error("Manifiesto incompleto o no conciliado");
    if (entrada.fuentesExternas.find(f => f.id === "reservas-confirmadas-comerciales")?.estado !== "cubierta") {
      throw new Error("Manifiesto incompleto o no conciliado");
    }
    return enEscritura(this.db, () => {
      const politica = this.privada(principal);
      const operador = politica.operadores.find(o => o.principal === principal)!;
      const base = this.identidad();
      if (base.version < 9) throw new Error("Base sin acreditación de instancia");
      if (entrada.entorno !== politica.entorno) throw new Error("Entorno operativo incorrecto");
      const maximo = vigenciaMaximaInstancia(politica.entorno);
      if (maximo === undefined) throw new Error("Entorno sin acreditación de instancia habilitada");
      this.db.prepare("UPDATE disponibilidad_instancia SET entorno=? WHERE unica=1 AND entorno IS NULL").run(politica.entorno);
      const identidad = this.identidad();
      const emitidaEn = this.ahora();
      if (entrada.venceEn <= emitidaEn || entrada.venceEn - emitidaEn > maximo || entrada.instancia !== identidad.instancia
        || identidad.entornoVinculado !== politica.entorno) throw new Error("Ámbito o vigencia no acreditados");
      const id = randomUUID();
      const contexto: ContextoInstancia = { base: identidad, revisionOperativa: politica.revisionOperativa, politica: huellaJson(politica) };
      const registro: RegistroInstancia = { id, emitidaEn, emisor: operador, manifiesto: entrada, contexto };
      const anterior = this.db.prepare("SELECT id FROM disponibilidad_acreditacion_instancia WHERE vigente=1").get()?.id;
      if (typeof anterior === "string") this.finalizarInstancia(anterior, principal, "Nueva acreditación", "sustituida");
      this.db.prepare("INSERT INTO disponibilidad_acreditacion_instancia(id,registro,huella,emitida_en,vence_en,vigente) VALUES (?,?,?,?,?,1)")
        .run(id, JSON.stringify(registro), huellaJson(registro), emitidaEn, entrada.venceEn);
      return id;
    });
  }

  revocarInstancia(principal: string, id: string, motivo: string): void {
    if (!textoOperativo(motivo)) throw new Error("Motivo inválido");
    enEscritura(this.db, () => {
      this.privada(principal);
      this.finalizarInstancia(id, principal, motivo, "revocada");
    });
  }

  /** ADM01 (resumen administrativo): estado técnico de la acreditación de instancia, sin datos del manifiesto. */
  estadoInstancia(ahora: number): Readonly<{ estado: "vigente" | "ausente" | "vencida" | "invalidada"; venceEn?: string }> {
    try {
      const ev = this.evaluarInstanciaGlobal(ahora);
      if (ev.estado !== "vigente") return { estado: ev.estado };
      const vence = this.db.prepare("SELECT vence_en FROM disponibilidad_acreditacion_instancia WHERE id=?").get(ev.id)?.vence_en;
      return { estado: "vigente", venceEn: new Date(Number(vence)).toISOString() };
    } catch {
      return { estado: "invalidada" };
    }
  }

  private tieneInstancia(): boolean {
    return this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='disponibilidad_acreditacion_instancia'").get() !== undefined;
  }

  private consultarInstancia(id: string): unknown {
    const fila = this.db.prepare("SELECT registro,huella,estado_final,finalizada_en,finalizada_por,motivo FROM disponibilidad_acreditacion_instancia WHERE id=?").get(id);
    if (!fila || typeof fila.registro !== "string") throw new Error("Acreditación inexistente");
    const registro = JSON.parse(fila.registro) as RegistroInstancia;
    if (registro.id !== id || huellaJson(registro) !== fila.huella) throw new Error("Integridad inválida");
    if (fila.estado_final !== null) {
      return { registro, huella: fila.huella, ambito: "instancia", estado: fila.estado_final,
        evento: { operador: fila.finalizada_por, instante: fila.finalizada_en, motivo: fila.motivo } };
    }
    const global = this.evaluarInstanciaGlobal(this.ahora());
    return { registro, huella: fila.huella, ambito: "instancia", estado: global.estado,
      ...("motivo" in global ? { motivo: global.motivo } : {}) };
  }

  private finalizarInstancia(id: string, principal: string, motivo: string, estado: EstadoFinal): void {
    const cambio = this.db.prepare("UPDATE disponibilidad_acreditacion_instancia SET vigente=NULL,estado_final=?,finalizada_en=?,"
      + "finalizada_por=?,motivo=? WHERE id=? AND vigente=1").run(estado, this.ahora(), principal, motivo.slice(0, 256), id);
    if (cambio.changes !== 1) throw new Error("Acreditación ya inactiva o inexistente");
  }

  /** Comprobaciones técnicas de la acreditación de instancia vigente, sin la procedencia de la ficha. */
  private evaluarInstanciaGlobal(ahora: number): Evaluacion {
    if (!this.tieneInstancia()) return { estado: "ausente" };
    const fila = this.db.prepare("SELECT id,registro,huella,emitida_en,vence_en FROM disponibilidad_acreditacion_instancia WHERE vigente=1").get();
    if (!fila || typeof fila.id !== "string") return { estado: "ausente" };
    const id = fila.id;
    const invalida = (motivo: string): Evaluacion => ({ estado: "invalidada", id, motivo, ambito: "instancia" });
    try {
      if (typeof fila.registro !== "string") return invalida("Registro no verificable");
      const registro = JSON.parse(fila.registro) as RegistroInstancia;
      const m = manifiestoInstancia(registro.manifiesto);
      if (!m || registro.id !== id || huellaJson(registro) !== fila.huella || !entero(registro.emitidaEn)
        || registro.emitidaEn !== fila.emitida_en || m.venceEn !== fila.vence_en || ahora < registro.emitidaEn) {
        return invalida("Integridad o vigencia no verificable");
      }
      if (Math.max(ahora, this.ahora()) >= m.venceEn) return { estado: "vencida", id, motivo: "Vigencia agotada", ambito: "instancia" };
      const politica = this.politica();
      const maximo = vigenciaMaximaInstancia(politica.entorno);
      if (maximo === undefined || m.venceEn - registro.emitidaEn > maximo) return invalida("Vigencia no admitida en el entorno");
      const base = this.identidad();
      if (m.instancia !== base.instancia || m.entorno !== politica.entorno || base.entornoVinculado !== politica.entorno
        || huellaJson(base) !== huellaJson(registro.contexto.base)) return invalida("Base, entorno o composición distintos");
      if (registro.contexto.politica !== huellaJson(politica) || !politica.operadores.some(o => o.principal === registro.emisor.principal
        && o.referencia === registro.emisor.referencia)) return invalida("Registro o revisión operativa distintos");
      return { estado: "vigente", id, ambito: "instancia" };
    } catch {
      return invalida("No se pudo verificar el contexto técnico y operativo");
    }
  }

  /**
   * D-05: precedencia. Si el establecimiento tiene o tuvo una acreditación propia, solo cuenta esa; si nunca la
   * tuvo, la de instancia acredita cuando supera sus comprobaciones y la procedencia de la ficha es verificable.
   */
  private evaluar(establecimientoId: string, ahora: number): Evaluacion {
    const propia = this.evaluarEstablecimiento(establecimientoId, ahora);
    if (propia.estado !== "ausente") return propia;
    if (this.db.prepare("SELECT 1 FROM disponibilidad_acreditaciones WHERE establecimiento_id=? LIMIT 1").get(establecimientoId)) {
      return propia;
    }
    const global = this.evaluarInstanciaGlobal(ahora);
    if (global.estado !== "vigente") return global;
    try {
      return this.procedenciaNegocio(establecimientoId) ? global : { estado: "ausente" };
    } catch {
      return { estado: "ausente" };
    }
  }

  private evaluarEstablecimiento(establecimientoId: string, ahora: number): Evaluacion {
    const fila = this.db.prepare(
      "SELECT a.id,a.registro,a.huella FROM disponibilidad_acreditaciones_vigentes v "
      + "JOIN disponibilidad_acreditaciones a ON a.id=v.acreditacion_id AND a.establecimiento_id=v.establecimiento_id "
      + "LEFT JOIN disponibilidad_acreditaciones_eventos x ON x.acreditacion_id=a.id WHERE v.establecimiento_id=? AND x.acreditacion_id IS NULL",
    ).get(establecimientoId);
    if (!fila || typeof fila.id !== "string") return { estado: "ausente" };
    const id = fila.id;
    const invalida = (motivo: string): Evaluacion => ({ estado: "invalidada", id, motivo, ambito: "establecimiento" });
    try {
      if (typeof fila.registro !== "string") return invalida("Registro no verificable");
      const registro = JSON.parse(fila.registro) as Registro;
      const m = manifiesto(registro.manifiesto);
      if (!m || registro.id !== id || huellaJson(registro) !== fila.huella || !entero(registro.emitidaEn)
        || ahora < registro.emitidaEn || m.establecimientoId !== establecimientoId) return invalida("Integridad o vigencia no verificable");
      if (ahora >= m.venceEn) return { estado: "vencida", id, motivo: "Vigencia agotada", ambito: "establecimiento" };
      const politica = this.politica();
      const vigente = this.contexto(establecimientoId, politica);
      const previo = registro.contexto;
      if (!vigente || previo.procedencia !== vigente.procedencia) return invalida("Procedencia o ámbito de la ficha no acreditados");
      if (m.instancia !== vigente.base.instancia || m.entorno !== politica.entorno
        || huellaJson(vigente.base) !== huellaJson(previo.base)) return invalida("Base, entorno o composición distintos");
      if (previo.politica !== vigente.politica || !politica.operadores.some(o => o.principal === registro.emisor.principal
        && o.referencia === registro.emisor.referencia)) return invalida("Registro o revisión operativa distintos");
      const conocidos = new Set(previo.recursos);
      if (!previo.recursos.every(recurso => vigente.recursos.includes(recurso))
        || (!m.incluirNuevosRecursos && vigente.recursos.some(recurso => !conocidos.has(recurso)))) {
        return invalida("Conjunto de recursos fuera del ámbito acreditado");
      }
      if (Math.max(ahora, this.ahora()) >= m.venceEn) return { estado: "vencida", id, motivo: "Vigencia agotada", ambito: "establecimiento" };
      return { estado: "vigente", id, ambito: "establecimiento" };
    } catch {
      return invalida("No se pudo verificar el contexto técnico y operativo");
    }
  }
}
