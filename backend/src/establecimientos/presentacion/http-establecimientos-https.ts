import type { IncomingMessage, ServerResponse } from "node:http";
import { DESAFIO_SESION, ERRORES_USUARIOS, leerToken } from "../../usuarios/presentacion/http-usuarios.js";
import { ErrorGestion, type GestionEstablecimientos } from "../aplicacion/gestion-https.js";
import { esIdentificadorEstablecimientoValido } from "../aplicacion/consultar-ficha-establecimiento.js";
import { LIMITE_CUERPO_M02 } from "../dominio/gestion-https.js";

import { cabecerasIdentidad } from "./controlador-registro-establecimiento-demo.js";

export const RUTAS_M02 = {
  publico: "/api/v1/establecimientos", propietario: "/api/v1/propietario/establecimientos",
  admin: "/api/v1/admin/establecimientos",
} as const;

export const ERRORES_M02 = {
  400: ERRORES_USUARIOS[400], 401: ERRORES_USUARIOS[401], 403: ERRORES_USUARIOS[403],
  404: ERRORES_USUARIOS[404], 405: ERRORES_USUARIOS[405], 503: ERRORES_USUARIOS[503],
  409: { error: "conflicto_estado", mensaje: "La operación no corresponde al estado vigente." },
  413: { error: "solicitud_demasiado_grande", mensaje: "El cuerpo supera el límite permitido." },
  415: { error: "tipo_contenido_no_admitido", mensaje: "Se requiere JSON UTF-8." },
} as const;

function responder(res: ServerResponse, estado: number, datos: unknown) {
  res.statusCode = estado;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

function validarConsulta(raw: string, filtros: readonly string[]) {
  const valores: Record<string, string> = Object.create(null);
  if (!raw) return valores;
  for (const par of raw.split("&")) {
    const i = par.indexOf("=");
    if (i < 0) throw new ErrorGestion(400);
    const k = par.slice(0, i);
    if (!filtros.includes(k) || Object.hasOwn(valores, k)) throw new ErrorGestion(400);
    try {
      valores[k] = decodeURIComponent(par.slice(i + 1).replace(/\+/g, " "));
    } catch { throw new ErrorGestion(400); }
  }
  return valores;
}

function paginacion(p: Record<string,string>) {
  const leer = (valor: string | undefined, base: number, min: number, max: number) => {
    if (valor === undefined) return base;
    const n = Number(valor);
    if (!/^(0|[1-9][0-9]*)$/.test(valor) || n < min || n > max) throw new ErrorGestion(400);
    return n;
  };
  return { limite: leer(p.limite, 20, 1, 50), desplazamiento: leer(p.desplazamiento, 0, 0, 10000) };
}

async function leerJson(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])) {
    throw new ErrorGestion(415);
  }
  if (Number(req.headers["content-length"]) > LIMITE_CUERPO_M02) throw new ErrorGestion(413);
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    const finalizar = (error?: ErrorGestion, resultado?: unknown) => {
      req.off("data", recibir);
      partes.length = 0;
      if (error) reject(error);
      else resolve(resultado);
    };
    const recibir = (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CUERPO_M02) finalizar(new ErrorGestion(413));
      else partes.push(parte);
    };
    req.on("data", recibir);
    req.once("error", () => finalizar(new ErrorGestion(400)));
    req.once("close", () => finalizar(new ErrorGestion(400)));
    req.once("end", () => {
      try {
        finalizar(undefined, JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes))));
      } catch {
        finalizar(new ErrorGestion(400));
      }
    });
  });
}

export function crearHttpEstablecimientos(gestion: GestionEstablecimientos, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, ...consultaPartes] = (req.url ?? "").split("?");
    const consulta = consultaPartes.join("?");
    const perfil = (Object.keys(RUTAS_M02) as (keyof typeof RUTAS_M02)[])
      .find(k => ruta === RUTAS_M02[k] || ruta.startsWith(RUTAS_M02[k] + "/"));
    if (!perfil) return false;
    const cola = ruta.slice(RUTAS_M02[perfil].length);
    const coleccion = cola === "";
    const cambioEstado = perfil === "admin" && /^\/[^/]+\/estado-publicacion$/.test(cola);
    if (!coleccion && !cambioEstado && cola.slice(1).includes("/")) return false;
    const id = coleccion ? undefined : cambioEstado ? cola.split("/")[1] : cola.slice(1);
    const metodos = perfil === "publico" ? ["GET"] : perfil === "propietario"
      ? coleccion ? ["GET", "POST"] : ["GET", "PATCH"] : cambioEstado ? ["PATCH"] : ["GET"];
    const metodo = req.method ?? "";
    const token = leerToken(req);
    try {
      if (!metodos.includes(metodo)) {
        res.setHeader("Allow", metodos.join(", "));
        responder(res, 405, ERRORES_M02[405]);
        return true;
      }
      let actor: string | undefined;
      if (perfil === "propietario") actor = gestion.autorizar(token,
        metodo === "POST" ? "alta" : metodo === "PATCH" ? "edicion" : "lectura-propia");
      if (perfil === "admin") actor = gestion.autorizar(token, cambioEstado ? "publicar" : "revision");
      if (metodo !== "GET" && req.headers.origin !== origen) throw new ErrorGestion(403);
      if (id !== undefined && !esIdentificadorEstablecimientoValido(id)) throw new ErrorGestion(400);
      const fichaPropia = perfil === "propietario" && id !== undefined ? gestion.propia(id, actor!) : undefined;
      const fichaRevision = perfil === "admin" && id !== undefined ? gestion.revision(id) : undefined;
      if ([...cabecerasIdentidad, "x-cliente-id", "x-permisos"]
        .some(h => h in req.headersDistinct)) throw new ErrorGestion(400);

      if (metodo === "GET") {
        if (req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0) {
          throw new ErrorGestion(400);
        }
        if (!coleccion) {
          if (consultaPartes.length) throw new ErrorGestion(400);
          responder(res, 200, fichaPropia ?? fichaRevision ?? gestion.detallePublicado(id!));
        } else {
          const campos = ["limite", "desplazamiento"];
          const p = validarConsulta(consulta, perfil === "publico" ? [...campos,"q","categoria","distrito","ubicacion"] : campos);
          const page = paginacion(p);
          responder(res, 200, perfil === "publico" ? await gestion.catalogo({
            ...page, q: p.q, categoria: p.categoria, distrito: p.distrito, ubicacion: p.ubicacion,
          }) : gestion.coleccion(actor!, page.limite, page.desplazamiento, perfil === "propietario"));
        }
      } else {
        if (consultaPartes.length) throw new ErrorGestion(400);
        const entrada = await leerJson(req);
        if (metodo === "POST") {
          const ficha = gestion.alta(token, entrada);
          res.setHeader("Location", RUTAS_M02.propietario + "/" + ficha.establecimientoId);
          responder(res, 201, ficha);
        } else {
          responder(res, 200, cambioEstado ? gestion.transicion(token, id!, entrada) : gestion.editar(token, id!, entrada));
        }
      }
    } catch (error) {
      const estado = error instanceof ErrorGestion ? error.estado : 503;
      if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
      responder(res, estado, ERRORES_M02[estado]);
    } finally {
      req.resume();
    }
    return true;
  };
}
