// HTTP M02 · GET/PUT /api/v1/establecimientos/{establecimientoId}/politica-comercial-gras.
// Adaptador sin montar: A4 lo compone en HTTPS (tarea 4.1/5.1). Sesión por cookie, Origin exacto en PUT.

import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, ERRORES_USUARIOS, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { cabecerasIdentidad } from "./controlador-registro-establecimiento-demo.js";
import { ERRORES_M02 } from "./http-establecimientos-https.js";
import { ErrorComercialGras, type ConflictoComercial, type GestionPoliticaComercialGras } from "../aplicacion/politica-comercial-gras.js";

export const RUTA_POLITICA_COMERCIAL_GRAS = "/api/v1/establecimientos/{establecimientoId}/politica-comercial-gras";
const patronRuta = /^\/api\/v1\/establecimientos\/([^/?#]+)\/politica-comercial-gras$/;
/** D9 (R4): cuerpo JSON UTF-8 cerrado de los PUT M02/M03 comerciales, máximo 16 384 bytes. */
export const LIMITE_CUERPO_COMERCIAL_GRAS = 16_384;

export const ERRORES_COMERCIALES_GRAS = {
  400: ERRORES_USUARIOS[400],
  401: ERRORES_USUARIOS[401],
  403: ERRORES_USUARIOS[403],
  404: ERRORES_USUARIOS[404],
  405: ERRORES_USUARIOS[405],
  409: { error: "conflicto", mensaje: "La operación entra en conflicto con el estado vigente." },
  413: ERRORES_M02[413],
  415: ERRORES_M02[415],
  503: ERRORES_USUARIOS[503],
} as const;

export const CONFLICTOS_COMERCIALES_GRAS: Readonly<Record<ConflictoComercial, { error: ConflictoComercial; mensaje: string }>> = {
  revision_desactualizada: { error: "revision_desactualizada", mensaje: "La revisión esperada ya no es la vigente; vuelva a consultar." },
  vigencia_invalida: { error: "vigencia_invalida", mensaje: "La vigencia debe ser futura y posterior a la última registrada." },
  restriccion_comercial: { error: "restriccion_comercial", mensaje: "La configuración incumple una restricción obligatoria de la política." },
  establecimiento_retirado: { error: "establecimiento_retirado", mensaje: "El establecimiento retirado solo admite consulta." },
  modalidad_incompatible: { error: "modalidad_incompatible", mensaje: "La operación solo aplica a canchas de gras." },
  politica_no_registrada: { error: "politica_no_registrada", mensaje: "El establecimiento aún no registra política comercial de gras." },
};

export function responderJson(res: ServerResponse, estado: number, datos: unknown): void {
  res.statusCode = estado;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

export function cuerpoDeError(error: unknown): { estado: number; cuerpo: { error: string; mensaje: string } } {
  if (error instanceof ErrorComercialGras) {
    if (error.codigo) return { estado: error.estado, cuerpo: CONFLICTOS_COMERCIALES_GRAS[error.codigo] };
    return { estado: error.estado, cuerpo: ERRORES_COMERCIALES_GRAS[error.estado] };
  }
  return { estado: 503, cuerpo: ERRORES_COMERCIALES_GRAS[503] };
}

export function responderError(res: ServerResponse, error: unknown): void {
  const { estado, cuerpo } = cuerpoDeError(error);
  if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
  responderJson(res, estado, cuerpo);
}

export function declaraCuerpo(req: IncomingMessage): boolean {
  return req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0;
}

/** Rechaza identidades aportadas por cabecera: el actor proviene solo de la sesión backend. */
export function exigirSinIdentidadDeclarada(req: IncomingMessage): void {
  if ([...cabecerasIdentidad, "x-cliente-id", "x-permisos"].some(h => h in req.headersDistinct)) {
    throw new ErrorComercialGras(400);
  }
}

export function decodificarSegmento(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new ErrorComercialGras(400);
  }
}

export async function leerJsonComercial(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])) {
    throw new ErrorComercialGras(415);
  }
  if (Number(req.headers["content-length"]) > LIMITE_CUERPO_COMERCIAL_GRAS) throw new ErrorComercialGras(413);
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    let cerrado = false;
    const finalizar = (error?: ErrorComercialGras, resultado?: unknown) => {
      if (cerrado) return;
      cerrado = true;
      req.off("data", recibir);
      partes.length = 0;
      if (error) reject(error);
      else resolve(resultado);
    };
    const recibir = (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CUERPO_COMERCIAL_GRAS) finalizar(new ErrorComercialGras(413));
      else partes.push(parte);
    };
    req.on("data", recibir);
    req.once("error", () => finalizar(new ErrorComercialGras(400)));
    req.once("end", () => {
      try {
        finalizar(undefined, JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(Buffer.concat(partes))));
      } catch {
        finalizar(new ErrorComercialGras(400));
      }
    });
    req.once("close", () => finalizar(new ErrorComercialGras(400)));
  });
}

/** Controlador HTTP privado de la política comercial de gras del titular (M02). */
export function crearHttpPoliticaComercialGras(gestion: GestionPoliticaComercialGras, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const destino = req.url ?? "";
    const [ruta, ...consulta] = destino.split("?");
    const coincidencia = patronRuta.exec(ruta);
    if (!coincidencia) return false;
    const metodo = req.method ?? "";
    try {
      if (metodo !== "GET" && metodo !== "PUT") {
        res.setHeader("Allow", "GET, PUT");
        responderJson(res, 405, ERRORES_COMERCIALES_GRAS[405]);
        return true;
      }
      const token = leerToken(req);
      gestion.autorizar(token, metodo === "GET" ? "comercial-gras:leer" : "comercial-gras:escribir");
      if (metodo === "PUT" && req.headers.origin !== origen) throw new ErrorComercialGras(403);
      if (consulta.length || destino.includes("#")) throw new ErrorComercialGras(400);
      exigirSinIdentidadDeclarada(req);
      const establecimientoId = decodificarSegmento(coincidencia[1]);
      if (metodo === "GET") {
        if (declaraCuerpo(req)) throw new ErrorComercialGras(400);
        responderJson(res, 200, gestion.leer(token, establecimientoId));
      } else {
        const resultado = gestion.guardar(token, establecimientoId, await leerJsonComercial(req));
        responderJson(res, resultado.estado, resultado.cuerpo);
      }
    } catch (error) {
      responderError(res, error);
    } finally {
      req.resume();
    }
    return true;
  };
}
