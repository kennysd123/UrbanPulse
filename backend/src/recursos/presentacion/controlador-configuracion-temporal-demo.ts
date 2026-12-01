import type { IncomingMessage, ServerResponse } from "node:http";
import { interpretarFechaPublica } from "../../disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.js";
import type { ExtremoCompleto } from "../../disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../disponibilidad/dominio/referencia-temporal.js";
import type { ConsultarConfiguracionTemporalDemo } from "../aplicacion/consultar-configuracion-temporal-demo.js";
import { ERRORES_RECURSOS_PROPIOS, RUTA_RECURSO_PROPIO } from "./controlador-recursos-propios-demo.js";

export const RUTA_HORARIOS_ATENCION = "/api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion";
export const RUTA_BLOQUES_PROPIOS = `${RUTA_RECURSO_PROPIO}/bloques`;
const RUTA_TEMPORAL = /^\/api\/v1\/propietario\/establecimientos\/([^/]*)\/(?:horarios-atencion|recursos\/([^/]*)\/bloques)$/;

export function esDestinoConfiguracionTemporal(destino: string): boolean {
  const ruta = destino.replace(/^https?:\/\/[^/?#]+/i, "").split(/[?#]/, 1)[0];
  return RUTA_TEMPORAL.test(ruta);
}

export const ERRORES_CONFIGURACION_TEMPORAL = {
  "entrada-invalida": [400, "entrada_invalida", "La petición no cumple el contrato de configuración temporal."],
  "sin-credencial": ERRORES_RECURSOS_PROPIOS["sin-credencial"],
  prohibida: ERRORES_RECURSOS_PROPIOS.prohibida,
  "no-encontrado": ERRORES_RECURSOS_PROPIOS["no-encontrado"],
  "metodo-no-permitido": ERRORES_RECURSOS_PROPIOS["metodo-no-permitido"],
  "modalidad-incompatible": [409, "modalidad_incompatible", "La consulta de bloques requiere una cancha compatible."],
  "error-interno": ERRORES_RECURSOS_PROPIOS["error-interno"],
  "fallo-tecnico": ERRORES_RECURSOS_PROPIOS["fallo-tecnico"],
} as const;

function proyectarExtremo({ fecha, hora }: ExtremoCompleto) {
  const dosDigitos = (numero: number) => String(numero).padStart(2, "0");
  return {
    fecha: [String(fecha.anio).padStart(4, "0"), dosDigitos(fecha.mes), dosDigitos(fecha.dia)].join("-"),
    hora: [hora.hora, hora.minuto].map(dosDigitos).join(":"),
  };
}

export class ControladorConfiguracionTemporalDemo {
  constructor(private readonly caso: ConsultarConfiguracionTemporalDemo) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const destino = req.url ?? "";
    const separador = destino.indexOf("?");
    const ruta = separador < 0 ? destino : destino.slice(0, separador);
    const query = separador < 0 ? undefined : destino.slice(separador + 1);
    const coincidencia = RUTA_TEMPORAL.exec(ruta);
    const cuerpo = req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0;
    const responder = (codigo: number, dato: unknown) => {
      const contenido = JSON.stringify(dato);
      if (cuerpo && !req.readableEnded) {
        res.shouldKeepAlive = false;
        req.resume();
      }
      res.writeHead(codigo, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(contenido),
        "Cache-Control": "no-store",
        ...(codigo === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
        ...(codigo === 405 ? { Allow: "GET" } : {}),
        ...(!res.shouldKeepAlive ? { Connection: "close" } : {}),
      });
      res.end(req.method === "HEAD" ? undefined : contenido);
    };
    const error = (estado: keyof typeof ERRORES_CONFIGURACION_TEMPORAL) => {
      const [codigo, id, mensaje] = ERRORES_CONFIGURACION_TEMPORAL[estado];
      responder(codigo, { error: id, mensaje });
    };
    if (!coincidencia || destino.includes("#")) return error("entrada-invalida");
    if (req.method !== "GET") return error("metodo-no-permitido");
    if (cuerpo) return error("entrada-invalida");

    let establecimientoId: string;
    let recursoId: string | undefined;
    let fechaIso: string | undefined;
    try {
      establecimientoId = decodeURIComponent(coincidencia[1]);
      if (coincidencia[2] !== undefined) {
        recursoId = decodeURIComponent(coincidencia[2]);
        const par = query?.split("=");
        if (!par || par.length !== 2 || decodeURIComponent(par[0]) !== "fecha") return error("entrada-invalida");
        fechaIso = decodeURIComponent(par[1]);
      } else if (query !== undefined) {
        return error("entrada-invalida");
      }
    } catch {
      return error("entrada-invalida");
    }

    try {
      const credencial = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization ?? "")?.[1];
      if (recursoId === undefined) {
        const lectura = this.caso.ejecutar(credencial, establecimientoId, { tipo: "horarios" });
        if (lectura.estado === "bloques") return error("error-interno");
        if (lectura.estado !== "horarios") return error(lectura.estado);
        return responder(200, {
          establecimientoId,
          horariosAtencion: lectura.horarios.map(({ dias, horaApertura, horaCierre }) => ({ dias, horaApertura, horaCierre })),
        });
      }

      const fecha = fechaIso && interpretarFechaPublica(fechaIso);
      if (!fecha) return error("entrada-invalida");
      const lectura = this.caso.ejecutar(credencial, establecimientoId, { tipo: "bloques", recursoId, fecha });
      if (lectura.estado === "horarios") return error("error-interno");
      if (lectura.estado !== "bloques") return error(lectura.estado);
      const { resultado } = lectura;
      const base = { establecimientoId, recursoId, fecha: fechaIso, referenciaTemporal: REFERENCIA_FUNCIONAL };
      if (resultado.tipo === "configuracion-registrada") {
        return responder(200, {
          ...base,
          estadoConfiguracion: "registrada",
          revisionConfiguracion: resultado.revision,
          bloques: resultado.bloques.map(({ bloqueId, inicio, fin }) => ({
            bloqueId, inicio: proyectarExtremo(inicio), fin: proyectarExtremo(fin),
          })),
        });
      }
      return responder(200, {
        ...base, estadoConfiguracion: "indeterminada", bloques: [],
        motivo: resultado.tipo === "configuracion-ausente" ? "configuracion_ausente" : "revisiones_multiples",
      });
    } catch {
      if (!res.headersSent) error("error-interno");
      else res.destroy();
    }
  }
}
