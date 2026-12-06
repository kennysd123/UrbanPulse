import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type {
  Bloque,
  Canon,
  CanonGrasV2,
  Evidencia,
  InicioHttp,
  Instantanea,
  Oferta,
} from "./puertos-inicio-gras.js";

export const FIXTURE_CANON_V2_BYTES = 30_417;
export const FIXTURE_CANON_V2_SHA256 =
  "a9c25430ced55a8884cc1e7567d8929c5da3796d01ef5ce70e8cef7d6101f3f5";

const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);

const sorted = <T>(items: readonly T[], by: (x: T) => string | number) =>
  [...items].sort((a, b) => cmp(by(a), by(b)));

const blocks = (items: readonly Bloque[]) =>
  [...items].sort((a, b) => cmp(a.inicioMs, b.inicioMs) || cmp(a.clave, b.clave));

const scope = (items: readonly Evidencia[]) =>
  sorted(items, (e) => e.productor).map((e) => [
    e.productor,
    e.revision,
    e.huella,
    e.estado,
    e.desdeMs,
    e.hastaMs,
  ]);

const pricing = (a: Oferta["adelanto"]) => (a === null ? null : [a.tipo, a.valor]);

const revisions = (r: Oferta["revisiones"]) => [
  r.titular,
  r.politica,
  r.configuracion,
  r.espacio,
  r.malla,
];

const selection = (s: { bloques: readonly Bloque[] }) =>
  blocks(s.bloques).map((b) => [
    b.clave,
    b.inicioMs,
    b.finMs,
    b.revisionMalla,
    b.franja,
    b.tarifaCentimos,
  ]);

function encode(purpose: string, ...fields: unknown[]): Canon {
  const texto = JSON.stringify([purpose, 2, ...fields]);
  const bytes = Buffer.from(texto, "utf8");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return { bytes, sha256 };
}

/** Implementación única compartida de CanonGrasV2 alineada con canon-v2-referencia.md (R4). */
export const CANON_GRAS_V2: CanonGrasV2 = {
  canonHttp: (e: InicioHttp) =>
    encode(
      "urbanpulse.gras.inicio.http",
      e.establecimientoId,
      e.recursoId,
      [...e.clavesDeBloque].sort(cmp),
      e.condicionesVersion,
      e.opcion ?? null,
    ),
  canonCondiciones: (c: Oferta) =>
    encode(
      "urbanpulse.gras.cf02.condiciones",
      c.establecimientoId,
      c.recursoId,
      c.propietarioId,
      revisions(c.revisiones),
      c.huellaComposicion,
      scope(c.evidencias),
      [...c.unidades].sort(cmp),
      selection(c),
      "PEN",
      c.modalidad,
      pricing(c.adelanto),
      c.totalCentimos,
      c.adelantoCentimos,
    ),
  canonInstantanea: (s: Instantanea) =>
    encode(
      "urbanpulse.gras.inicio.instantanea",
      "M05",
      s.procesoId,
      s.clienteId,
      s.establecimientoId,
      s.recursoId,
      s.retencionId,
      s.propietarioId,
      revisions(s.revisiones),
      s.condicionesVersion,
      s.huellaComposicion,
      scope(s.evidencias),
      selection(s),
      [...s.unidades].sort(cmp),
      s.inicioUsoMs,
      s.finUsoMs,
      s.adquiridaEnMs,
      s.venceEnMs,
      "PEN",
      s.modoPago,
      s.opcionEfectiva,
      s.totalCentimos,
      s.adelantoCentimos,
      s.requeridoCentimos,
    ),
  canonClaveInterna: (k: Readonly<{ perfil: "https"; procesoId: string }>) =>
    encode("urbanpulse.gras.m08.clave-interna", k.perfil, "M05", k.procesoId, "fijar_obligacion_inicio"),
  canonFijacion: (f) =>
    encode(
      "urbanpulse.gras.m08.fijacion",
      f.perfil,
      f.actorId,
      "cliente",
      "fijar_obligacion_inicio",
      "M05",
      f.procesoId,
      f.claveInterna,
      f.huellaInstantanea,
    ),
};

export interface VectorCanonV2 {
  readonly id: string;
  readonly funcion: "canonHttp" | "canonCondiciones" | "canonInstantanea" | "canonClaveInterna" | "canonFijacion";
  readonly entrada: Record<string, unknown>;
  readonly bytesHex?: string;
  readonly sha256: string;
}

export interface ArchivoVectoresCanonV2 {
  readonly version: 2;
  readonly vectors: readonly VectorCanonV2[];
}

/** Carga y verifica el fixture portátil canon-v2-vectores.json sobre bytes crudos antes de deserializar. */
export function cargarFixtureCanonV2(ruta: string): ArchivoVectoresCanonV2 {
  const bytes = readFileSync(ruta);
  if (bytes.length !== FIXTURE_CANON_V2_BYTES) {
    throw new Error(`Tamaño inesperado en fixture canon v2: ${bytes.length}`);
  }
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== FIXTURE_CANON_V2_SHA256) {
    throw new Error(`Huella SHA-256 inválida en fixture canon v2: ${sha256}`);
  }
  const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as ArchivoVectoresCanonV2;
  if (parsed?.version !== 2 || !Array.isArray(parsed.vectors) || parsed.vectors.length !== 12) {
    throw new Error("Estructura inválida en fixture canon v2");
  }
  return parsed;
}
