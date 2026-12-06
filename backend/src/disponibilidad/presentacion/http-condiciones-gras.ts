// HTTP CF02 · GET /api/v1/recursos/{recursoId}/condiciones-gras (público, sin efectos ni retención).
// fecha civil, clavesDeBloque repetidas como parámetros query y opción opcional. Sin montar: A4 compone.

import type { IncomingMessage, ServerResponse } from "node:http";
import { ERRORES_USUARIOS } from "../../usuarios/presentacion/http-usuarios.js";
import { responderJson } from "../../establecimientos/presentacion/http-politica-comercial-gras.js";
import type { Condiciones, ConsultaPublicaCondicionesGras, ErrorInicio, Opcion } from "../aplicacion/condiciones-gras-cf02.js";
import { MAX_BLOQUES_SELECCION } from "../dominio/resolver-condiciones-gras.js";

export const RUTA_CONDICIONES_GRAS = "/api/v1/recursos/{recursoId}/condiciones-gras";
const patronRuta = /^\/api\/v1\/recursos\/([^/?#]+)\/condiciones-gras$/;

export const ERRORES_CONDICIONES_GRAS = {
  ENTRADA_INVALIDA: { estado: 400, cuerpo: { error: "ENTRADA_INVALIDA", mensaje: "La consulta no es válida." } },
  SELECCION_INCOMPATIBLE: {
    estado: 400, cuerpo: { error: "SELECCION_INCOMPATIBLE", mensaje: "Seleccione bloques consecutivos, únicos y vigentes del recurso." },
  },
  NO_ENCONTRADO: { estado: 404, cuerpo: { error: "NO_ENCONTRADO", mensaje: "Recurso no disponible." } },
  NO_DISPONIBLE: { estado: 503, cuerpo: ERRORES_USUARIOS[503] },
} as const;
const METODO_NO_PERMITIDO = ERRORES_USUARIOS[405];

class ConsultaInvalida extends Error {}

/**
 * Parámetros cerrados: fecha única, clavesDeBloque repetible (DTO de 1 a 24 elementos; más de 24 falla la
 * validación estructural con ENTRADA_INVALIDA, D2), opcion opcional y única.
 */
export function leerConsultaCondiciones(raw: string): { fecha: string; claves: string[]; opcion?: Opcion } {
  let fecha: string | undefined;
  let opcion: string | undefined;
  const claves: string[] = [];
  if (!raw) throw new ConsultaInvalida();
  for (const par of raw.split("&")) {
    const i = par.indexOf("=");
    if (i <= 0) throw new ConsultaInvalida();
    let valor: string;
    try {
      valor = decodeURIComponent(par.slice(i + 1));
    } catch {
      throw new ConsultaInvalida();
    }
    const clave = par.slice(0, i);
    if (clave === "clavesDeBloque") {
      if (claves.length === MAX_BLOQUES_SELECCION) throw new ConsultaInvalida();
      claves.push(valor);
    }
    else if (clave === "fecha" && fecha === undefined) fecha = valor;
    else if (clave === "opcion" && opcion === undefined) opcion = valor;
    else throw new ConsultaInvalida();
  }
  if (fecha === undefined || !claves.length || (opcion !== undefined && opcion !== "total" && opcion !== "adelanto")) {
    throw new ConsultaInvalida();
  }
  return { fecha, claves, ...(opcion !== undefined ? { opcion: opcion as Opcion } : {}) };
}

/** Vista HTTP oneOf: Libre con resumen; No disponible / Por verificar sin oferta utilizable. */
export function vistaCondiciones(condiciones: Condiciones) {
  if (condiciones.cobertura !== "Libre") {
    return { recursoId: condiciones.recursoId, cobertura: condiciones.cobertura, moneda: "PEN" as const };
  }
  const { oferta } = condiciones;
  return {
    recursoId: oferta.recursoId, cobertura: "Libre" as const, condicionesVersion: condiciones.condicionesVersion,
    moneda: "PEN" as const,
    desglose: oferta.bloques.map(b => ({ claveDeBloque: b.clave, franja: b.franja, tarifaCentimos: b.tarifaCentimos })),
    totalCentimos: oferta.totalCentimos, modalidadPago: oferta.modalidad, adelanto: oferta.adelanto,
    ...(condiciones.requeridoCentimos !== null ? { requeridoCentimos: condiciones.requeridoCentimos } : {}),
  };
}

function errorHttp(error: ErrorInicio) {
  return error === "ENTRADA_INVALIDA" || error === "SELECCION_INCOMPATIBLE" || error === "NO_ENCONTRADO"
    ? ERRORES_CONDICIONES_GRAS[error] : ERRORES_CONDICIONES_GRAS.NO_DISPONIBLE;
}

export function crearHttpCondicionesGras(consulta: ConsultaPublicaCondicionesGras) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const destino = req.url ?? "";
    const corte = destino.indexOf("?");
    const ruta = corte < 0 ? destino : destino.slice(0, corte);
    const coincidencia = patronRuta.exec(ruta);
    if (!coincidencia) return false;
    try {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        if (req.method === "HEAD") {
          res.statusCode = 405;
          res.setHeader("Cache-Control", "no-store");
          res.end();
        } else {
          responderJson(res, 405, METODO_NO_PERMITIDO);
        }
        return true;
      }
      if (destino.includes("#") || req.headers["transfer-encoding"] !== undefined
        || Number(req.headers["content-length"] ?? 0) > 0) throw new ConsultaInvalida();
      let recursoId: string;
      try {
        recursoId = decodeURIComponent(coincidencia[1]);
      } catch {
        throw new ConsultaInvalida();
      }
      const { fecha, claves, opcion } = leerConsultaCondiciones(corte < 0 ? "" : destino.slice(corte + 1));
      const resultado = consulta.consultar({ recursoId, fecha, clavesDeBloque: claves, ...(opcion ? { opcion } : {}) });
      if (resultado.ok) {
        responderJson(res, 200, vistaCondiciones(resultado.valor));
      } else {
        const { estado, cuerpo } = errorHttp(resultado.error);
        responderJson(res, estado, cuerpo);
      }
    } catch (error) {
      const { estado, cuerpo } = error instanceof ConsultaInvalida
        ? ERRORES_CONDICIONES_GRAS.ENTRADA_INVALIDA : ERRORES_CONDICIONES_GRAS.NO_DISPONIBLE;
      responderJson(res, estado, cuerpo);
    } finally {
      req.resume();
    }
    return true;
  };
}
