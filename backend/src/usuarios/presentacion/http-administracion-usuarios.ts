import type { IncomingMessage, ServerResponse } from "node:http";
import { AdministracionUsuarios, ESTADOS_CUENTA, ESTADOS_SOLICITUD, FalloAdministracion, ROLES,
  type FiltroSolicitudes, type FiltroUsuarios } from "../aplicacion/administracion-usuarios.js";
import { DESAFIO_SESION, ERRORES_USUARIOS, LIMITE_JSON, leerToken } from "./http-usuarios.js";

/** ADM01: rutas HTTP de solicitudes del rol propietario y administración de cuentas (N1–N9). */
export const RUTAS_ADM01_USUARIOS = {
  solicitudesPropias: "/api/v1/usuarios/solicitudes-propietario",
  solicitudesAdmin: "/api/v1/admin/solicitudes-propietario",
  usuariosAdmin: "/api/v1/admin/usuarios",
  resumenAdmin: "/api/v1/admin/resumen",
} as const;

const PATRON_ID = /^[A-Za-z0-9_-]{1,64}$/;
const CABECERAS_IDENTIDAD = ["x-usuario-id", "x-rol", "x-roles", "x-propietario-id", "x-cliente-id", "x-permisos"];

class FalloHttp extends Error { constructor(readonly estado: 400 | 405 | 413 | 415) { super("Petición inválida"); } }

const ERRORES_EXTRA = {
  413: { error: "solicitud_demasiado_grande", mensaje: "El cuerpo supera el límite permitido." },
  415: { error: "tipo_contenido_no_admitido", mensaje: "Se requiere JSON UTF-8." },
} as const;

function responder(res: ServerResponse, estado: number, datos?: unknown) {
  res.statusCode = estado;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (estado === 401) res.setHeader("WWW-Authenticate", DESAFIO_SESION);
  if (datos === undefined) { res.end(); return; }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

function leerJson(req: IncomingMessage): Promise<unknown> {
  const tipo = req.headersDistinct["content-type"];
  if (tipo?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(tipo[0])) {
    return Promise.reject(new FalloHttp(415));
  }
  if (Number(req.headers["content-length"]) > LIMITE_JSON) return Promise.reject(new FalloHttp(413));
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    const fin = (error?: FalloHttp, valor?: unknown) => {
      req.off("data", recibir);
      partes.length = 0;
      if (error) reject(error); else resolve(valor);
    };
    const recibir = (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_JSON) fin(new FalloHttp(413)); else partes.push(parte);
    };
    req.on("data", recibir);
    req.once("error", () => fin(new FalloHttp(400)));
    req.once("close", () => fin(new FalloHttp(400)));
    req.once("end", () => {
      try { fin(undefined, JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes)))); }
      catch { fin(new FalloHttp(400)); }
    });
  });
}

function consulta(raw: string, admitidos: readonly string[]): Record<string, string> {
  const valores: Record<string, string> = Object.create(null);
  if (!raw) return valores;
  for (const par of raw.split("&")) {
    const i = par.indexOf("=");
    const k = i < 0 ? par : par.slice(0, i);
    if (i < 0 || !admitidos.includes(k) || Object.hasOwn(valores, k)) throw new FalloHttp(400);
    try { valores[k] = decodeURIComponent(par.slice(i + 1).replace(/\+/g, " ")); } catch { throw new FalloHttp(400); }
  }
  return valores;
}

function pagina(p: Record<string, string>) {
  const leer = (v: string | undefined, base: number, min: number, max: number) => {
    if (v === undefined) return base;
    if (!/^(0|[1-9][0-9]*)$/.test(v) || Number(v) < min || Number(v) > max) throw new FalloHttp(400);
    return Number(v);
  };
  return { limite: leer(p.limite, 20, 1, 50), desplazamiento: leer(p.desplazamiento, 0, 0, 10000) };
}

function busqueda(q: string | undefined): string | undefined {
  if (q === undefined) return;
  const limpio = q.trim();
  if (!limpio || [...limpio].length > 120) throw new FalloHttp(400);
  return limpio;
}

type Ruta =
  | { tipo: "propias" } | { tipo: "solicitudes" } | { tipo: "solicitud"; id: string } | { tipo: "decision"; id: string }
  | { tipo: "usuarios" } | { tipo: "usuario"; id: string } | { tipo: "estado-usuario"; id: string } | { tipo: "resumen" };

const METODOS: Record<Ruta["tipo"], readonly string[]> = {
  propias: ["GET", "POST"], solicitudes: ["GET"], solicitud: ["GET"], decision: ["PATCH"],
  usuarios: ["GET"], usuario: ["GET"], "estado-usuario": ["PATCH"], resumen: ["GET"],
};

function reconocer(ruta: string): Ruta | undefined | "id-invalido" {
  const R = RUTAS_ADM01_USUARIOS;
  if (ruta === R.solicitudesPropias) return { tipo: "propias" };
  if (ruta === R.solicitudesAdmin) return { tipo: "solicitudes" };
  if (ruta === R.usuariosAdmin) return { tipo: "usuarios" };
  if (ruta === R.resumenAdmin) return { tipo: "resumen" };
  for (const [base, simple, compuesta] of [[R.solicitudesAdmin, "solicitud", "decision"], [R.usuariosAdmin, "usuario", "estado-usuario"]] as const) {
    if (!ruta.startsWith(base + "/")) continue;
    const partes = ruta.slice(base.length + 1).split("/");
    if (partes.length > 2 || (partes.length === 2 && partes[1] !== "estado")) return;
    if (!PATRON_ID.test(partes[0])) return "id-invalido";
    return partes.length === 1 ? { tipo: simple, id: partes[0] } : { tipo: compuesta, id: partes[0] };
  }
}

export function crearHttpAdministracionUsuarios(servicio: AdministracionUsuarios, origen: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const [ruta, ...resto] = (req.url ?? "").split("?");
    const raw = resto.join("?");
    const destino = reconocer(ruta);
    if (destino === undefined) return false;
    try {
      if (destino === "id-invalido") throw new FalloHttp(400);
      const metodo = req.method ?? "";
      if (!METODOS[destino.tipo].includes(metodo)) {
        res.setHeader("Allow", METODOS[destino.tipo].join(", "));
        responder(res, 405, ERRORES_USUARIOS[405]);
        return true;
      }
      if (CABECERAS_IDENTIDAD.some(h => h in req.headersDistinct)) throw new FalloHttp(400);
      const token = leerToken(req);
      if (metodo !== "GET") {
        if (req.headers.origin !== origen) { responder(res, 403, ERRORES_USUARIOS[403]); return true; }
        if (raw) throw new FalloHttp(400);
        const entrada = await leerJson(req);
        if (destino.tipo === "propias") {
          // Sin `Location`: la solicitud propia se consulta en la colección N2 (no hay recurso individual del solicitante).
          responder(res, 201, servicio.solicitar(token, entrada));
        } else if (destino.tipo === "decision") responder(res, 200, servicio.decidir(token, destino.id, entrada));
        else if (destino.tipo === "estado-usuario") responder(res, 200, servicio.cambiarEstado(token, destino.id, entrada));
        return true;
      }
      if (req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0) throw new FalloHttp(400);
      switch (destino.tipo) {
        case "propias": if (raw) throw new FalloHttp(400); responder(res, 200, servicio.propias(token)); break;
        case "solicitud": if (raw) throw new FalloHttp(400); responder(res, 200, servicio.solicitud(token, destino.id)); break;
        case "usuario": if (raw) throw new FalloHttp(400); responder(res, 200, servicio.usuario(token, destino.id)); break;
        case "resumen": if (raw) throw new FalloHttp(400); responder(res, 200, servicio.resumen(token)); break;
        case "solicitudes": {
          const p = consulta(raw, ["estado", "q", "limite", "desplazamiento"]);
          const estado = p.estado === undefined ? undefined : ESTADOS_SOLICITUD.find(e => e === p.estado);
          if (p.estado !== undefined && !estado) throw new FalloHttp(400);
          const filtro: FiltroSolicitudes = { estado, q: busqueda(p.q) };
          responder(res, 200, servicio.listarSolicitudes(token, filtro, pagina(p)));
          break;
        }
        case "usuarios": {
          const p = consulta(raw, ["q", "rol", "estado", "limite", "desplazamiento"]);
          const rol = p.rol === undefined ? undefined : ROLES.find(r => r === p.rol);
          const estado = p.estado === undefined ? undefined : ESTADOS_CUENTA.find(e => e === p.estado);
          if ((p.rol !== undefined && !rol) || (p.estado !== undefined && !estado)) throw new FalloHttp(400);
          const filtro: FiltroUsuarios = { q: busqueda(p.q), rol, estado };
          responder(res, 200, servicio.listarUsuarios(token, filtro, pagina(p)));
          break;
        }
        default: throw new FalloHttp(405);
      }
    } catch (error) {
      if (error instanceof FalloAdministracion) {
        const d = error.detalle;
        if (d.estado === 409) {
          const { estado: _e, ...cuerpo } = d;
          responder(res, 409, cuerpo);
        } else responder(res, d.estado, ERRORES_USUARIOS[d.estado]);
      } else if (error instanceof FalloHttp) {
        responder(res, error.estado, error.estado === 413 || error.estado === 415 ? ERRORES_EXTRA[error.estado] : ERRORES_USUARIOS[error.estado]);
      } else if (!res.headersSent) responder(res, 503, ERRORES_USUARIOS[503]);
      else res.destroy();
    } finally {
      req.resume();
    }
    return true;
  };
}
