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

type Manifiesto = NonNullable<ReturnType<typeof manifiesto>>;
type Contexto = NonNullable<ReturnType<AutoridadPilotoM04["contexto"]>>;
type EstadoFinal = "revocada" | "sustituida" | "invalidada" | "vencida";
type Evaluacion = { estado: "ausente" } | { estado: "vigente"; id: string }
  | { estado: "invalidada" | "vencida"; id: string; motivo: string };
type Registro = { id: string; emitidaEn: number; emisor: Operador; manifiesto: Manifiesto; contexto: Contexto };

export class AutoridadPilotoM04 {
  constructor(private readonly db: DatabaseSync, private readonly composicion: string,
    private readonly politica: () => PoliticaPiloto, private readonly ahora = Date.now) {}

  identidad() {
    const fila = this.db.prepare("SELECT instancia,huella_esquema,entorno FROM disponibilidad_instancia WHERE unica=1").get();
    const version = this.db.prepare("PRAGMA user_version").get()?.user_version;
    const familia = this.db.prepare("PRAGMA application_id").get()?.application_id;
    if (familia !== APLICACION_HTTPS || !fila || !idValido(fila.instancia)
      || (version !== 4 && version !== 5 && version !== 6 && version !== 7 && version !== 8) || fila.huella_esquema !== huellaEsquema(this.db)) {
      throw new Error("Base de piloto incompatible");
    }
    return { instancia: fila.instancia, entornoVinculado: fila.entorno, version, esquema: String(fila.huella_esquema),
      perfil: "piloto-https", composicion: this.composicion,
      escritores: version === 8 ? escritoresM08R2B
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
    if (!fila || typeof fila.registro !== "string") throw new Error("Acreditación inexistente");
    const registro = JSON.parse(fila.registro) as Registro;
    if (registro.id !== id || huellaJson(registro) !== fila.huella) throw new Error("Integridad inválida");
    const evento = this.db.prepare("SELECT estado,operador,instante,motivo FROM disponibilidad_acreditaciones_eventos WHERE acreditacion_id=?").get(id);
    if (evento) return { registro, huella: fila.huella, estado: evento.estado, evento };
    const evaluacion = this.evaluar(String(fila.establecimiento_id), this.ahora());
    if (evaluacion.estado === "ausente" || evaluacion.id !== id) {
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
  evaluarComercialGras(establecimientoId: string, ahora: number):
    | Readonly<{ estado: "acreditado"; id: string; huella: string; modo: "cubierto" | "excluido"; emitidaEn: number; venceEn: number }>
    | Readonly<{ estado: "no_acreditado" | "revocado" | "vencido" }> {
    const ev = this.evaluar(establecimientoId, ahora);
    if (ev.estado === "ausente") return { estado: "no_acreditado" };
    if (ev.estado === "vencida") return { estado: "vencido" };
    if (ev.estado === "invalidada") return { estado: "revocado" };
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
    if (evaluacion.estado === "invalidada" || evaluacion.estado === "vencida") {
      this.efectoRevocar(evaluacion.id, "piloto-https", evaluacion.motivo, evaluacion.estado);
    }
    return evaluacion.estado === "vigente";
  }

  private evaluar(establecimientoId: string, ahora: number): Evaluacion {
    const fila = this.db.prepare(
      "SELECT a.id,a.registro,a.huella FROM disponibilidad_acreditaciones_vigentes v "
      + "JOIN disponibilidad_acreditaciones a ON a.id=v.acreditacion_id AND a.establecimiento_id=v.establecimiento_id "
      + "LEFT JOIN disponibilidad_acreditaciones_eventos x ON x.acreditacion_id=a.id WHERE v.establecimiento_id=? AND x.acreditacion_id IS NULL",
    ).get(establecimientoId);
    if (!fila || typeof fila.id !== "string") return { estado: "ausente" };
    const id = fila.id;
    const invalida = (motivo: string): Evaluacion => ({ estado: "invalidada", id, motivo });
    try {
      if (typeof fila.registro !== "string") return invalida("Registro no verificable");
      const registro = JSON.parse(fila.registro) as Registro;
      const m = manifiesto(registro.manifiesto);
      if (!m || registro.id !== id || huellaJson(registro) !== fila.huella || !entero(registro.emitidaEn)
        || ahora < registro.emitidaEn || m.establecimientoId !== establecimientoId) return invalida("Integridad o vigencia no verificable");
      if (ahora >= m.venceEn) return { estado: "vencida", id, motivo: "Vigencia agotada" };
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
      if (Math.max(ahora, this.ahora()) >= m.venceEn) return { estado: "vencida", id, motivo: "Vigencia agotada" };
      return { estado: "vigente", id };
    } catch {
      return invalida("No se pudo verificar el contexto técnico y operativo");
    }
  }
}
