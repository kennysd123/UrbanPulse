// CF02 · Reglas puras de selección, precedencia, tarifa, importes PEN y cobertura (DF-A03–DF-A07).
// Recibe hechos ya leídos de sus autoridades; no lee puertos ni serializa la versión canónica.

import {
  civilLimaAMs, enteroEnRango, horasDeFranja, MAX_CENTIMOS, MAX_PUNTOS_BASICOS, partesLima, PATRON_ID_COMERCIAL,
  type Adelanto, type Franja, type Modo, type Opcion, type PoliticaGras,
} from "../../establecimientos/dominio/politica-comercial-gras.js";

export const DURACION_BLOQUE_MS = 3_600_000;
/**
 * D2 (R4): cota comercial de 1 a 24 bloques consecutivos por operación Gras (cruce de medianoche admitido).
 * Rige CF02 (consultar y reevaluar); la agenda informativa M04-R2 no se sujeta a esta cota.
 */
export const MAX_BLOQUES_SELECCION = 24;
const PATRON_CLAVE = /^g1\.([A-Za-z0-9_-]{1,64})\.(\d{4}-\d{2}-\d{2})\.([01]\d|2[0-3])$/;
const PATRON_SHA256 = /^[a-f0-9]{64}$/;

export type ClaveBloque = Readonly<{ clave: string; recursoId: string; fecha: string; hora: number; inicioEsperadoMs: number }>;
export type BloqueMalla = Readonly<{ clave: string; inicioMs: number; finMs: number; revisionMalla: number }>;
export type BloqueTarifado = BloqueMalla & Readonly<{ franja: Franja["tipo"]; tarifaCentimos: number }>;
export type EvidenciaCobertura = Readonly<{
  productor: string; revision: string; huella: string; estado: "cubierto" | "excluido"; desdeMs: number; hastaMs: number;
}>;
export type Ocupacion = Readonly<{ unidades: readonly string[]; inicioMs: number; finMs: number }>;

/** Identificador opaco M04 `g1.<recursoId>.<AAAA-MM-DD>.<HH>`; la fecha es la fecha civil de inicio. */
export function leerClave(clave: unknown): ClaveBloque | undefined {
  if (typeof clave !== "string") return;
  const m = PATRON_CLAVE.exec(clave);
  if (!m) return;
  const hora = Number(m[3]);
  const inicioEsperadoMs = civilLimaAMs(m[2], hora);
  if (inicioEsperadoMs === undefined) return;
  return { clave, recursoId: m[1], fecha: m[2], hora, inicioEsperadoMs };
}

export type FalloSeleccion = "ENTRADA_INVALIDA" | "SELECCION_INCOMPATIBLE";

/**
 * Forma de la selección: claves ASCII válidas (ENTRADA_INVALIDA) del mismo recurso, únicas y con como
 * máximo 24 bloques (SELECCION_INCOMPATIBLE en dominio, D2). La continuidad se verifica en la malla.
 */
export function validarClaves(recursoId: unknown, claves: unknown): readonly ClaveBloque[] | FalloSeleccion {
  if (typeof recursoId !== "string" || !PATRON_ID_COMERCIAL.test(recursoId) || !Array.isArray(claves)
    || claves.length < 1) return "ENTRADA_INVALIDA";
  const leidas: ClaveBloque[] = [];
  for (let i = 0; i < claves.length; i++) {
    if (!Object.hasOwn(claves, i)) return "ENTRADA_INVALIDA";
    const clave = leerClave(claves[i]);
    if (!clave) return "ENTRADA_INVALIDA";
    leidas.push(clave);
  }
  if (leidas.length > MAX_BLOQUES_SELECCION) return "SELECCION_INCOMPATIBLE";
  if (new Set(leidas.map(c => c.clave)).size !== leidas.length) return "SELECCION_INCOMPATIBLE";
  if (leidas.some(c => c.recursoId !== recursoId)) return "SELECCION_INCOMPATIBLE";
  return leidas;
}

/**
 * Cada clave debe resolverse individualmente en la malla del corte, con inicio igual al civil de su
 * clave, 60 min exactos, sin empates y consecutiva con la siguiente. Devuelve el orden canónico.
 */
export function ordenarSeleccion(claves: readonly ClaveBloque[], malla: readonly BloqueMalla[])
  : readonly BloqueMalla[] | "SELECCION_INCOMPATIBLE" {
  const bloques: BloqueMalla[] = [];
  for (const clave of claves) {
    const candidatos = malla.filter(b => b.clave === clave.clave);
    if (candidatos.length !== 1) return "SELECCION_INCOMPATIBLE";
    const [b] = candidatos;
    if (!enteroEnRango(b.inicioMs, 0, MAX_CENTIMOS) || !enteroEnRango(b.finMs, 0, MAX_CENTIMOS)
      || !enteroEnRango(b.revisionMalla, 1, MAX_CENTIMOS) || b.inicioMs !== clave.inicioEsperadoMs
      || b.finMs - b.inicioMs !== DURACION_BLOQUE_MS) return "SELECCION_INCOMPATIBLE";
    bloques.push({ clave: b.clave, inicioMs: b.inicioMs, finMs: b.finMs, revisionMalla: b.revisionMalla });
  }
  bloques.sort((a, b) => a.inicioMs - b.inicioMs || (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
  for (let i = 1; i < bloques.length; i++) {
    if (bloques[i].inicioMs === bloques[i - 1].inicioMs || bloques[i].inicioMs !== bloques[i - 1].finMs) {
      return "SELECCION_INCOMPATIBLE";
    }
  }
  return bloques;
}

export type MotivoNoUtilizable =
  | "franja_no_cubre" | "franja_ambigua" | "importe_fuera_de_rango" | "adelanto_invalido";

/**
 * Tarifa de cada bloque según la franja que contiene su hora civil de inicio completa (sin prorrateo).
 * Bloques de 60 min alineados a HH:00 nunca cruzan un límite de franja HH:00; se verifica igualmente
 * que el bloque completo [h, h+1) quede dentro de una sola franja.
 */
export function tarifar(bloques: readonly BloqueMalla[], politica: PoliticaGras)
  : Readonly<{ bloques: readonly BloqueTarifado[]; totalCentimos: number }> | MotivoNoUtilizable {
  return sumar(bloques.map(b => tarifarBloque(b, politica)));
}

function tarifarBloque(b: BloqueMalla, politica: PoliticaGras): BloqueTarifado | MotivoNoUtilizable {
  const inicio = partesLima(b.inicioMs);
  const fin = partesLima(b.finMs - 1);
  if (inicio.minuto !== 0 || inicio.segundo !== 0 || fin.hora !== inicio.hora) return "franja_no_cubre";
  const contienen = politica.franjas.filter(f => horasDeFranja(f).includes(inicio.hora));
  if (contienen.length === 0) return "franja_no_cubre";
  if (contienen.length > 1) return "franja_ambigua";
  const [franja] = contienen;
  return { ...b, franja: franja.tipo, tarifaCentimos: franja.tarifaCentimos };
}

/** Suma entera ampliada (BigInt) en céntimos PEN, dentro de [1, MAX_SAFE_INTEGER]. */
function sumar(tarifados: readonly (BloqueTarifado | MotivoNoUtilizable)[])
  : Readonly<{ bloques: readonly BloqueTarifado[]; totalCentimos: number }> | MotivoNoUtilizable {
  let total = 0n;
  for (const t of tarifados) {
    if (typeof t === "string") return t;
    total += BigInt(t.tarifaCentimos);
  }
  if (total < 1n || total > BigInt(MAX_CENTIMOS)) return "importe_fuera_de_rango";
  return { bloques: tarifados as readonly BloqueTarifado[], totalCentimos: Number(total) };
}

// ---------------------------------------------------------------------------------------------
// D4 mínima (R4): revisiones comerciales por bloque sin alterar canon v2.

/**
 * Historial solo de anexión evaluable sin ambigüedad (I1): números de revisión enteros positivos y
 * estrictamente crecientes, con inicio de vigencia estrictamente creciente en el mismo orden. Solo así la
 * revisión aplicable a cada instante es única y la del último bloque determina las de los anteriores.
 */
export function historialCoherente(revisiones: readonly Readonly<{ revision: number; desdeMs: number }>[]): boolean {
  for (let i = 0; i < revisiones.length; i++) {
    const r = revisiones[i];
    if (!r || !enteroEnRango(r.revision, 1, MAX_CENTIMOS) || !enteroEnRango(r.desdeMs, 0, MAX_CENTIMOS)) return false;
    if (i > 0 && (r.revision <= revisiones[i - 1].revision || r.desdeMs <= revisiones[i - 1].desdeMs)) return false;
  }
  return true;
}

/**
 * Reconstrucción determinista `rb = max{ r <= rÚlt : desde_r <= inicio_b }` desde la revisión del último
 * bloque y el historial inmutable. `null` si ninguna revisión aplica (herencia M03 o ausencia M02).
 */
export function revisionReconstruida(revisiones: readonly Readonly<{ revision: number; desdeMs: number }>[],
  revisionUltima: number | null, inicioMs: number): number | null {
  let rb: number | null = null;
  if (revisionUltima === null) return null;
  for (const r of revisiones) {
    if (r.revision <= revisionUltima && r.desdeMs <= inicioMs && (rb === null || r.revision > rb)) rb = r.revision;
  }
  return rb;
}

/** Compatibilidad D4 (`compatible = idéntico`): misma modalidad y mismo par de adelanto (o ausencia). */
export function condicionesIdenticas(a: PoliticaGras, b: PoliticaGras): boolean {
  if (a.modalidadPago !== b.modalidadPago) return false;
  if (a.adelanto === null || b.adelanto === null) return a.adelanto === b.adelanto;
  return a.adelanto.tipo === b.adelanto.tipo && a.adelanto.valor === b.adelanto.valor;
}

/**
 * Tarifa individual por bloque con la política efectiva vigente en su inicio civil, sin prorrateo, suma
 * exacta PEN y modalidad/adelanto comunes. Diferencias de revisión no rechazan por sí mismas; condiciones
 * de pago no idénticas sí (`condiciones_incompatibles` → SELECCION_INCOMPATIBLE).
 */
export function tarifarPorBloque(bloques: readonly BloqueMalla[], politicas: readonly PoliticaGras[])
  : Readonly<{ bloques: readonly BloqueTarifado[]; totalCentimos: number; modalidadPago: Modo; adelanto: Adelanto | null }>
  | MotivoNoUtilizable | "condiciones_incompatibles" {
  if (bloques.length < 1 || bloques.length !== politicas.length) return "franja_no_cubre";
  const [primera] = politicas;
  if (politicas.some(p => !condicionesIdenticas(primera, p))) return "condiciones_incompatibles";
  const suma = sumar(bloques.map((b, i) => tarifarBloque(b, politicas[i])));
  if (typeof suma === "string") return suma;
  return { ...suma, modalidadPago: primera.modalidadPago, adelanto: primera.adelanto };
}

/**
 * Importe de adelanto DF-M08: fijo en céntimos o porcentual en puntos básicos con aritmética entera
 * ampliada y un único redondeo mitad hacia arriba. Debe quedar en [1, total]; total sin adelanto.
 */
export function calcularAdelanto(totalCentimos: number, modalidad: Modo, adelanto: Adelanto | null)
  : number | null | "adelanto_invalido" {
  if (modalidad === "total") return adelanto === null ? null : "adelanto_invalido";
  if (!adelanto || !enteroEnRango(totalCentimos, 1, MAX_CENTIMOS)) return "adelanto_invalido";
  let monto: bigint;
  if (adelanto.tipo === "fijo" && enteroEnRango(adelanto.valor, 1, MAX_CENTIMOS)) {
    monto = BigInt(adelanto.valor);
  } else if (adelanto.tipo === "porcentaje_pb" && enteroEnRango(adelanto.valor, 1, MAX_PUNTOS_BASICOS)) {
    const escala = BigInt(MAX_PUNTOS_BASICOS);
    monto = (BigInt(totalCentimos) * BigInt(adelanto.valor) * 2n + escala) / (2n * escala);
  } else {
    return "adelanto_invalido";
  }
  if (monto < 1n || monto > BigInt(totalCentimos)) return "adelanto_invalido";
  return Number(monto);
}

/** Opción efectiva: única y determinista en modalidad obligatoria; elección exige opción explícita. */
export function resolverOpcion(modalidad: Modo, opcion: Opcion | undefined): Opcion | null | "ENTRADA_INVALIDA" {
  if (modalidad === "eleccion") return opcion ?? null;
  if (opcion !== undefined && opcion !== modalidad) return "ENTRADA_INVALIDA";
  return modalidad;
}

/**
 * Cobertura acreditada (DF-A07): productores únicos, cada uno con revisión, huella y ventana que
 * contiene [inicio, fin), y todos los productores requeridos presentes. La ausencia de filas no basta.
 */
export function coberturaCompleta(evidencias: readonly EvidenciaCobertura[], requeridos: readonly string[],
  inicioMs: number, finMs: number): boolean {
  const productores = new Set<string>();
  for (const e of evidencias) {
    if (!e || typeof e.productor !== "string" || !e.productor || productores.has(e.productor)
      || typeof e.revision !== "string" || !e.revision || typeof e.huella !== "string" || !PATRON_SHA256.test(e.huella)
      || (e.estado !== "cubierto" && e.estado !== "excluido")
      || !enteroEnRango(e.desdeMs, 0, MAX_CENTIMOS) || !enteroEnRango(e.hastaMs, 0, MAX_CENTIMOS)
      || e.desdeMs > inicioMs || e.hastaMs < finMs) return false;
    productores.add(e.productor);
  }
  return requeridos.every(p => productores.has(p));
}

/** Incompatibilidad: intersección de unidades y de intervalos semiabiertos. */
export function incompatible(a: Ocupacion, b: Ocupacion): boolean {
  return a.inicioMs < b.finMs && b.inicioMs < a.finMs && a.unidades.some(u => b.unidades.includes(u));
}

/** Retención activa solo si ahora < venceEn (expirada a igualdad, sin renovación). */
export function retencionActiva(venceMs: number, ahoraMs: number): boolean {
  return ahoraMs < venceMs;
}

/** DF-A02: horizonte de 30 fechas civiles America/Lima que incluye la fecha actual como primera. */
export const HORIZONTE_FECHAS_CIVILES = 30;

function indiceFechaCivil(fecha: string): number {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(0);
  d.setUTCFullYear(anio, mes - 1, dia);
  return Math.round(d.getTime() / 86_400_000);
}

/**
 * Elegibilidad temporal DF-A02 de una selección ya resuelta en la malla: todo inicio de bloque posterior a
 * ahora (inicio <= ahora es pasado, igual que M05) y con fecha civil Lima en [hoy, hoy + 29]. Basta un bloque
 * inadmisible para rechazar la selección completa. M05 conserva la revalidación dentro de su escritura.
 */
export function temporalmenteElegible(bloques: readonly BloqueMalla[], ahoraMs: number): boolean {
  const hoy = indiceFechaCivil(partesLima(ahoraMs).fecha);
  return bloques.every(b => {
    const dia = indiceFechaCivil(partesLima(b.inicioMs).fecha);
    return b.inicioMs > ahoraMs && dia >= hoy && dia <= hoy + HORIZONTE_FECHAS_CIVILES - 1;
  });
}
