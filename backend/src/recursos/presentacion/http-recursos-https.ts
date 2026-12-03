import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, ERRORES_USUARIOS, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { esIdentificadorEstablecimientoValido } from "../../establecimientos/aplicacion/consultar-ficha-establecimiento.js";
import { LIMITE_CUERPO_M02 } from "../../establecimientos/dominio/gestion-https.js";
import { cabecerasIdentidad } from "../../establecimientos/presentacion/controlador-registro-establecimiento-demo.js";
import {
  ErrorRecursosHttps, type CodigoConflictoRecurso, type GestionRecursosHttps, type PermisoRecurso,
} from "../aplicacion/gestion-https.js";

const BASE = "/api/v1/propietario/establecimientos";
export const RUTA_RECURSOS_HTTPS = `${BASE}/{establecimientoId}/recursos`;
export const RUTA_RECURSO_HTTPS = `${RUTA_RECURSOS_HTTPS}/{recursoId}`;
export const RUTA_ACTIVAR_RECURSO_HTTPS = `${RUTA_RECURSO_HTTPS}/activar`;
export const RUTA_DESACTIVAR_RECURSO_HTTPS = `${RUTA_RECURSO_HTTPS}/desactivar`;

export const ERRORES_CONFLICTO_M03: Readonly<Record<CodigoConflictoRecurso, { error: CodigoConflictoRecurso; mensaje: string }>> = {
  establecimiento_retirado: { error: "establecimiento_retirado", mensaje: "El establecimiento retirado solo admite consulta." },
  modalidad_incompatible: { error: "modalidad_incompatible", mensaje: "El recurso tiene una modalidad incompatible con la categoría." },
  compromisos_no_acreditados: {
    error: "compromisos_no_acreditados",
    mensaje: "El piloto carece de evidencia completa de compromisos para desactivar el recurso.",
  },
};

export const ERRORES_M03 = {
  400: ERRORES_USUARIOS[400],
  401: ERRORES_USUARIOS[401],
  403: ERRORES_USUARIOS[403],
  404: ERRORES_USUARIOS[404],
  405: ERRORES_USUARIOS[405],
  413: { error: "solicitud_demasiado_grande", mensaje: "El cuerpo supera el límite permitido." },
  415: { error: "tipo_contenido_no_admitido", mensaje: "Se requiere JSON UTF-8." },
  503: ERRORES_USUARIOS[503],
} as const;

function responder(res: ServerResponse, estado: number, datos: unknown): void {
  res.statusCode = estado;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

function validarConsulta(raw: string): Record<string, string> {
  const valores: Record<string, string> = Object.create(null);
  if (!raw) return valores;
  for (const par of raw.split("&")) {
    const i = par.indexOf("=");
    if (i < 0) throw new ErrorRecursosHttps(400);
    const k = par.slice(0, i);
    if ((k !== "limite" && k !== "desplazamiento") || Object.hasOwn(valores, k)) {
      throw new ErrorRecursosHttps(400);
    }
    try {
      valores[k] = decodeURIComponent(par.slice(i + 1).replace(/\+/g, " "));
    } catch {
      throw new ErrorRecursosHttps(400);
    }
  }
  return valores;
}

function paginacion(p: Record<string, string>) {
  const leer = (valor: string | undefined, base: number, min: number, max: number) => {
    if (valor === undefined) return base;
    const n = Number(valor);
    if (!/^(0|[1-9][0-9]*)$/.test(valor) || n < min || n > max) throw new ErrorRecursosHttps(400);
    return n;
  };
  return { limite: leer(p.limite, 20, 1, 50), desplazamiento: leer(p.desplazamiento, 0, 0, 10000) };
}

async function leerJson(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])) {
    throw new ErrorRecursosHttps(415);
  }
  if (Number(req.headers["content-length"]) > LIMITE_CUERPO_M02) throw new ErrorRecursosHttps(413);
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    const finalizar = (error?: ErrorRecursosHttps, resultado?: unknown) => {
      req.off("data", recibir);
      partes.length = 0;
      if (error) reject(error);
      else resolve(resultado);
    };
    const recibir = (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CUERPO_M02) finalizar(new ErrorRecursosHttps(413));
      else partes.push(parte);
    };
    req.on("data", recibir);
    req.once("error", () => finalizar(new ErrorRecursosHttps(400)));
    req.once("close", () => finalizar(new ErrorRecursosHttps(400)));
    req.once("end", () => {
      try {
        finalizar(undefined, JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes))));
      } catch {
        finalizar(new ErrorRecursosHttps(400));
      }
    });
  });
}

function permisoPorOperacion(metodo: string, accion: string | undefined): PermisoRecurso {
  if (accion === "activar") return "recursos:activar";
  if (accion === "desactivar") return "recursos:desactivar";
  if (metodo === "POST") return "recursos:crear";
  if (metodo === "PATCH") return "recursos:editar";
  return "recursos:leer";
}

/** Controlador HTTP privado para el inventario de recursos propios en el piloto HTTPS. */
export function crearHttpRecursos(gestion: GestionRecursosHttps, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const destino = req.url ?? "";
    const [ruta, ...consultaPartes] = destino.split("?");
    const consulta = consultaPartes.join("?");
    const coincidencia = /^\/api\/v1\/propietario\/establecimientos\/([^/]+)\/recursos(?:\/([^/]+)(?:\/(activar|desactivar))?)?$/.exec(ruta);
    if (!coincidencia) return false;

    const establecimientoRaw = coincidencia[1];
    const recursoRaw = coincidencia[2];
    const accion = coincidencia[3] as "activar" | "desactivar" | undefined;
    const detalle = recursoRaw !== undefined;
    const metodos = accion ? ["POST"] : detalle ? ["GET", "PATCH"] : ["GET", "POST"];
    const metodo = req.method ?? "";
    const token = leerToken(req);

    try {
      if (!metodos.includes(metodo)) {
        res.setHeader("Allow", metodos.join(", "));
        responder(res, 405, ERRORES_M03[405]);
        return true;
      }

      const permiso = permisoPorOperacion(metodo, accion);
      gestion.autorizar(token, permiso);

      if (metodo !== "GET" && req.headers.origin !== origen) {
        throw new ErrorRecursosHttps(403);
      }
      if (destino.includes("#")) throw new ErrorRecursosHttps(400);

      let establecimientoId: string;
      let recursoId: string | undefined;
      try {
        establecimientoId = decodeURIComponent(establecimientoRaw);
        recursoId = recursoRaw !== undefined ? decodeURIComponent(recursoRaw) : undefined;
      } catch {
        throw new ErrorRecursosHttps(400);
      }
      if (!esIdentificadorEstablecimientoValido(establecimientoId) ||
          (recursoId !== undefined && !esIdentificadorEstablecimientoValido(recursoId))) {
        throw new ErrorRecursosHttps(400);
      }

      if ([...cabecerasIdentidad, "x-cliente-id", "x-permisos"].some(h => h in req.headersDistinct)) {
        throw new ErrorRecursosHttps(400);
      }

      const sinCuerpo = metodo === "GET" || accion !== undefined;
      if (sinCuerpo && (req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0)) {
        throw new ErrorRecursosHttps(400);
      }

      if (metodo === "GET") {
        if (!detalle) {
          const page = paginacion(validarConsulta(consulta));
          responder(res, 200, gestion.listar(token, establecimientoId, page.limite, page.desplazamiento));
        } else {
          if (consultaPartes.length) throw new ErrorRecursosHttps(400);
          responder(res, 200, gestion.detalle(token, establecimientoId, recursoId!));
        }
      } else if (accion !== undefined) {
        if (consultaPartes.length) throw new ErrorRecursosHttps(400);
        const resultado = accion === "activar"
          ? gestion.activar(token, establecimientoId, recursoId!)
          : gestion.desactivar(token, establecimientoId, recursoId!);
        responder(res, 200, resultado);
      } else {
        if (consultaPartes.length) throw new ErrorRecursosHttps(400);
        gestion.prevalidarContexto(token, permiso, establecimientoId, recursoId);
        const entrada = await leerJson(req);
        if (metodo === "POST") {
          const resultado = gestion.alta(token, establecimientoId, entrada);
          res.setHeader("Location", `${BASE}/${establecimientoId}/recursos/${resultado.recurso.recursoId}`);
          responder(res, 201, resultado);
        } else {
          responder(res, 200, gestion.editar(token, establecimientoId, recursoId!, entrada));
        }
      }
    } catch (error) {
      if (error instanceof ErrorRecursosHttps) {
        if (error.estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
        const cuerpo = error.estado === 409 && error.codigo
          ? ERRORES_CONFLICTO_M03[error.codigo]
          : ERRORES_M03[error.estado === 409 ? 503 : error.estado];
        responder(res, error.estado, cuerpo);
      } else {
        responder(res, 503, ERRORES_M03[503]);
      }
    } finally {
      req.resume();
    }
    return true;
  };
}
