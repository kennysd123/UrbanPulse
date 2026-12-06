import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import type { AlcanceCf01 } from "../aplicacion/puerto-ocupacion-cf01.js";
import { textRef, idCf01, objetoCf01, revisionCf01 } from "../dominio/validacion-cf01.js";
import { periodoOperativo } from "../dominio/periodo-operativo-cf01.js";
import type { AutoridadPilotoM04 } from "./autoridad-piloto-m04.js";
import { huellaJson } from "./identidad-base-disponibilidad.js";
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

export class AutoridadCf01 {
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
      if ((identidad.version !== 5 && identidad.version !== 6 && identidad.version !== 7) || manifiesto.instancia !== identidad.instancia || manifiesto.entorno !== politica.entorno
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

  revocar(principal: string, id: string, motivo: string): void {
    if (!textRef(motivo)) throw new Error("Revocación inválida");
    enEscritura(this.db, () => {
      this.base.privada(principal);
      if ((this.base.identidad().version !== 5 && this.base.identidad().version !== 6 && this.base.identidad().version !== 7) || this.db.prepare(
        "UPDATE cf01_acreditaciones SET revocada_en=?,revocada_por=?,motivo_revocacion=? WHERE id=? AND revocada_en IS NULL",
      ).run(this.reloj(), principal, motivo, id).changes !== 1) throw new Error("Revocación no aplicada");
    });
  }

  autoriza(id: string, alcance: AlcanceCf01, ahora: number): boolean {
    try {
      if (!this.db.isTransaction) return false;
      const politica = this.politica();
      const contexto = this.contexto(id, politica);
      if (!contexto) return false;
      const aplicada = alcance.huellaPropuesta === undefined
        ? this.db.prepare("SELECT huella_propuesta FROM cf01_espacio WHERE establecimiento_id=? AND revision=?")
          .get(id, alcance.revision)?.huella_propuesta
        : huellaJson(alcance.huellaPropuesta);
      for (const fila of this.db.prepare("SELECT registro,huella FROM cf01_acreditaciones WHERE establecimiento_id=? AND revocada_en IS NULL").all(id)) {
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

  private contexto(id: string, politica: PoliticaPiloto): string | undefined {
    const contexto = this.base.contexto(id, politica);
    if (!contexto || (contexto.base.version !== 5 && contexto.base.version !== 6 && contexto.base.version !== 7) || contexto.base.entornoVinculado !== politica.entorno
      || contexto.recursos.length === 0) return;
    const horario = this.db.prepare("SELECT revision FROM disponibilidad_selector WHERE establecimiento_id=?").get(id);
    return huellaJson({ contexto, horario: horario?.revision ?? null });
  }
}
