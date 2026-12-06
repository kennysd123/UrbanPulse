import { esFechaCivilValida } from "../../disponibilidad/dominio/periodo-temporal.js";
import type {
  Bloque,
  ErrorInicio,
  Evidencia,
  InicioHttp,
  Instantanea,
  Oferta,
  Opcion,
  Operacion,
  Resultado,
} from "../aplicacion/puertos-inicio-gras.js";

export const DURACION_BLOQUE_GRAS_MS = 3_600_000;
export const RETENCION_GRAS_MS = 600_000;
export const VENTANA_CUOTA_MS = 60_000;
export const MAX_INICIOS_VENTANA = 5;
export const HORIZONTE_DIAS_LIMA = 30;
export const MAX_BLOQUES_OPERACION_GRAS = 24;

const OFFSET_LIMA_MS = -5 * 3_600_000;
const MS_POR_DIA = 86_400_000;
const REGEX_ID = /^[A-Za-z0-9_-]{1,64}$/;
const REGEX_CLAVE_HTTP = /^[A-Za-z0-9_-]{16,128}$/;
const REGEX_SHA256 = /^[0-9a-f]{64}$/;

export function esIdPublicoValido(valor: unknown): valor is string {
  return typeof valor === "string" && REGEX_ID.test(valor);
}

export function esClaveHttpValida(valor: unknown): valor is string {
  return typeof valor === "string" && REGEX_CLAVE_HTTP.test(valor);
}

export function esSha256Valido(valor: unknown): valor is string {
  return typeof valor === "string" && REGEX_SHA256.test(valor);
}

export function esClaveBloqueValida(clave: unknown, recursoId: string): clave is string {
  if (typeof clave !== "string") return false;
  const partes = clave.split(".");
  if (partes.length !== 4) return false;
  const [prefijo, recurso, fechaStr, horaStr] = partes;
  if (prefijo !== "g1" || recurso !== recursoId) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaStr) || !/^([01]\d|2[0-3])$/.test(horaStr)) {
    return false;
  }
  const [anio, mes, dia] = fechaStr.split("-").map(Number);
  return esFechaCivilValida({ anio, mes, dia });
}

export function validarEntradaInicioHttp(entrada: unknown): Resultado<InicioHttp> {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    return { ok: false, error: "ENTRADA_INVALIDA" };
  }
  const obj = entrada as Record<string, unknown>;
  const llavesPermitidas = new Set([
    "establecimientoId",
    "recursoId",
    "clavesDeBloque",
    "condicionesVersion",
    "opcion",
  ]);
  for (const llave of Object.keys(obj)) {
    if (!llavesPermitidas.has(llave)) {
      return { ok: false, error: "ENTRADA_INVALIDA" };
    }
  }
  if (!esIdPublicoValido(obj.establecimientoId) || !esIdPublicoValido(obj.recursoId)) {
    return { ok: false, error: "ENTRADA_INVALIDA" };
  }
  if (typeof obj.condicionesVersion !== "string" || obj.condicionesVersion.length === 0) {
    return { ok: false, error: "ENTRADA_INVALIDA" };
  }
  if (!Array.isArray(obj.clavesDeBloque) || obj.clavesDeBloque.length === 0) {
    return { ok: false, error: "ENTRADA_INVALIDA" };
  }
  const vistas = new Set<string>();
  for (let i = 0; i < obj.clavesDeBloque.length; i++) {
    if (!(i in obj.clavesDeBloque)) {
      return { ok: false, error: "ENTRADA_INVALIDA" };
    }
    const clave = obj.clavesDeBloque[i];
    if (!esClaveBloqueValida(clave, obj.recursoId) || vistas.has(clave)) {
      return { ok: false, error: "ENTRADA_INVALIDA" };
    }
    vistas.add(clave);
  }
  if (Object.hasOwn(obj, "opcion")) {
    if (obj.opcion !== "total" && obj.opcion !== "adelanto") {
      return { ok: false, error: "ENTRADA_INVALIDA" };
    }
  }
  const validada: InicioHttp = Object.hasOwn(obj, "opcion")
    ? {
        establecimientoId: obj.establecimientoId,
        recursoId: obj.recursoId,
        clavesDeBloque: [...(obj.clavesDeBloque as string[])],
        condicionesVersion: obj.condicionesVersion,
        opcion: obj.opcion as Opcion,
      }
    : {
        establecimientoId: obj.establecimientoId,
        recursoId: obj.recursoId,
        clavesDeBloque: [...(obj.clavesDeBloque as string[])],
        condicionesVersion: obj.condicionesVersion,
      };
  return { ok: true, valor: validada };
}

function diaCivilLimaIndice(utcMs: number): number {
  const lima = new Date(utcMs + OFFSET_LIMA_MS);
  return Math.floor(
    Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate()) / MS_POR_DIA,
  );
}

export function ordenarBloques(bloques: readonly Bloque[]): Bloque[] {
  return [...bloques].sort((a, b) =>
    a.inicioMs < b.inicioMs
      ? -1
      : a.inicioMs > b.inicioMs
        ? 1
        : a.clave < b.clave
          ? -1
          : a.clave > b.clave
            ? 1
            : 0,
  );
}

export function validarSeleccionOferta(
  entrada: InicioHttp,
  oferta: Oferta,
  ahoraMs: number,
): Resultado<Readonly<{ bloques: readonly Bloque[]; inicioUsoMs: number; finUsoMs: number }>> {
  if (
    oferta.establecimientoId !== entrada.establecimientoId ||
    oferta.recursoId !== entrada.recursoId ||
    oferta.moneda !== "PEN" ||
    oferta.unidades.length === 0
  ) {
    return { ok: false, error: "SELECCION_INCOMPATIBLE" };
  }
  if (
    oferta.bloques.length !== entrada.clavesDeBloque.length ||
    oferta.bloques.length === 0 ||
    oferta.bloques.length > MAX_BLOQUES_OPERACION_GRAS
  ) {
    return { ok: false, error: "SELECCION_INCOMPATIBLE" };
  }

  const ordenados = ordenarBloques(oferta.bloques);
  const clavesEntrada = new Set(entrada.clavesDeBloque);
  const clavesOferta = new Set<string>();
  const hoyIndice = diaCivilLimaIndice(ahoraMs);
  const maxIndice = hoyIndice + HORIZONTE_DIAS_LIMA - 1;

  let sumaTarifas = 0;
  for (let i = 0; i < ordenados.length; i++) {
    const b = ordenados[i];
    if (
      !clavesEntrada.has(b.clave) ||
      clavesOferta.has(b.clave) ||
      !Number.isSafeInteger(b.inicioMs) ||
      !Number.isSafeInteger(b.finMs) ||
      b.finMs - b.inicioMs !== DURACION_BLOQUE_GRAS_MS ||
      !Number.isSafeInteger(b.tarifaCentimos) ||
      b.tarifaCentimos < 1
    ) {
      return { ok: false, error: "SELECCION_INCOMPATIBLE" };
    }
    clavesOferta.add(b.clave);

    if (b.inicioMs <= ahoraMs) {
      return { ok: false, error: "SELECCION_INCOMPATIBLE" };
    }
    const indiceBloque = diaCivilLimaIndice(b.inicioMs);
    if (indiceBloque < hoyIndice || indiceBloque > maxIndice) {
      return { ok: false, error: "SELECCION_INCOMPATIBLE" };
    }

    if (i > 0 && ordenados[i - 1].finMs !== b.inicioMs) {
      return { ok: false, error: "SELECCION_INCOMPATIBLE" };
    }
    sumaTarifas += b.tarifaCentimos;
  }

  if (
    !Number.isSafeInteger(sumaTarifas) ||
    sumaTarifas !== oferta.totalCentimos ||
    oferta.totalCentimos < 1
  ) {
    return { ok: false, error: "SELECCION_INCOMPATIBLE" };
  }

  return {
    ok: true,
    valor: {
      bloques: ordenados,
      inicioUsoMs: ordenados[0].inicioMs,
      finUsoMs: ordenados[ordenados.length - 1].finMs,
    },
  };
}

export function validarCoberturaEvidencias(
  evidencias: readonly Evidencia[],
  inicioUsoMs: number,
  finUsoMs: number,
): boolean {
  if (evidencias.length === 0) return false;
  const productores = new Set<string>();
  for (const ev of evidencias) {
    if (productores.has(ev.productor)) return false;
    productores.add(ev.productor);
    if (ev.estado !== "cubierto" && ev.estado !== "excluido") return false;
    if (ev.desdeMs > inicioUsoMs || ev.hastaMs < finUsoMs) return false;
  }
  return true;
}

export function validarImporteYOpconEfectiva(
  oferta: Oferta,
  opcionEntrada: Opcion | undefined,
  opcionEfectiva: Opcion | null,
  requeridoCentimos: number | null,
): ErrorInicio | null {
  if (oferta.modalidad === "eleccion") {
    if (opcionEntrada === undefined) return "ENTRADA_INVALIDA";
    if (opcionEfectiva !== opcionEntrada) return "SELECCION_INCOMPATIBLE";
  } else {
    if (opcionEntrada !== undefined && opcionEntrada !== oferta.modalidad) {
      return "ENTRADA_INVALIDA";
    }
    if (opcionEfectiva !== oferta.modalidad) return "SELECCION_INCOMPATIBLE";
  }

  if (
    requeridoCentimos === null ||
    !Number.isSafeInteger(requeridoCentimos) ||
    requeridoCentimos < 1 ||
    requeridoCentimos > oferta.totalCentimos
  ) {
    return "SELECCION_INCOMPATIBLE";
  }

  if (oferta.modalidad === "total") {
    if (oferta.adelantoCentimos !== null || requeridoCentimos !== oferta.totalCentimos) {
      return "SELECCION_INCOMPATIBLE";
    }
  } else {
    if (
      oferta.adelantoCentimos === null ||
      !Number.isSafeInteger(oferta.adelantoCentimos) ||
      oferta.adelantoCentimos < 1 ||
      oferta.adelantoCentimos > oferta.totalCentimos
    ) {
      return "SELECCION_INCOMPATIBLE";
    }
    const esperado =
      opcionEfectiva === "total" ? oferta.totalCentimos : oferta.adelantoCentimos;
    if (requeridoCentimos !== esperado) {
      return "SELECCION_INCOMPATIBLE";
    }
  }

  return null;
}

export function proyectarOperacion(
  instantanea: Instantanea,
  obligacionId: string,
  operacionId: string,
  ahoraMs: number,
): Operacion {
  const bloquesOrdenados = ordenarBloques(instantanea.bloques);
  return {
    procesoId: instantanea.procesoId,
    retencionId: instantanea.retencionId,
    obligacionId,
    operacionId,
    estado: ahoraMs < instantanea.venceEnMs ? "retenida" : "expirada",
    estadoObligacion: "pendiente",
    adquiridaEn: new Date(instantanea.adquiridaEnMs).toISOString(),
    venceEn: new Date(instantanea.venceEnMs).toISOString(),
    moneda: instantanea.moneda,
    totalCentimos: instantanea.totalCentimos,
    adelantoCentimos: instantanea.adelantoCentimos,
    modalidadPago: instantanea.modoPago,
    opcion: instantanea.opcionEfectiva,
    requeridoCentimos: instantanea.requeridoCentimos,
    condicionesVersion: instantanea.condicionesVersion,
    clavesDeBloque: bloquesOrdenados.map((b) => b.clave),
    desglose: bloquesOrdenados.map((b) => ({
      claveDeBloque: b.clave,
      franja: b.franja,
      tarifaCentimos: b.tarifaCentimos,
    })),
  };
}
