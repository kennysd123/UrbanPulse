import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  EntradaRegistro, RegistrarEstablecimientoDemo,
} from "../aplicacion/registrar-establecimiento-demo.js";

import type {
  ConsultarBorradoresPropietarioDemo, EntradaPaginacionBorradores,
} from "../aplicacion/consultar-borradores-propietario-demo.js";

export const RUTA_REGISTRO_ESTABLECIMIENTO = "/api/v1/propietario/establecimientos";
export const LIMITE_REGISTRO_ESTABLECIMIENTO = 64 * 1024;

export const ERRORES_REGISTRO_ESTABLECIMIENTO = {
  "sin-credencial": [401, "credencial_invalida", "Se requiere una credencial válida."],
  prohibida: [403, "operacion_denegada", "El principal no tiene permiso de registro."],
  "entrada-invalida": [400, "entrada_invalida", "Los datos del establecimiento no cumplen el contrato."],
  "tipo-no-admitido": [415, "tipo_contenido_no_soportado", "Utilice application/json."],
  "demasiado-grande": [413, "peticion_demasiado_grande", "El cuerpo excede el límite permitido."],
  "id-duplicado": [409, "id_duplicado", "No se pudo asignar un identificador disponible."],
  "fallo-tecnico": [503, "servicio_no_disponible", "El registro no está disponible."],
  "metodo-no-permitido": [405, "metodo_no_permitido", "Utilice POST."],
} as const;

export const ERRORES_LISTADO_BORRADORES = {
  "sin-credencial": ERRORES_REGISTRO_ESTABLECIMIENTO["sin-credencial"],
  prohibida: [403, "operacion_denegada", "El principal no tiene permiso de consulta."],
  "entrada-invalida": [400, "entrada_invalida", "La petición no cumple el contrato del listado."],
  "fallo-tecnico": [503, "servicio_no_disponible", "El listado no está disponible."],
  "metodo-no-permitido": [405, "metodo_no_permitido", "Utilice GET o POST."],
} as const;

const cabecerasIdentidad = [
  "x-usuario-id", "x-user-id", "x-propietario-id", "x-owner-id", "x-titular-id",
  "x-rol", "x-role", "x-roles", "x-privilegios",
];

export function esDestinoRegistroEstablecimiento(url: string): boolean {
  return url.split("?", 1)[0] === RUTA_REGISTRO_ESTABLECIMIENTO;
}

export function esDestinoListadoBorradores(destino: string): boolean {
  return destino.split(/[?#]/, 1)[0] === RUTA_REGISTRO_ESTABLECIMIENTO
    || /^https?:\/\/[^/?#]+\/api\/v1\/propietario\/establecimientos(?:[?#]|$)/i.test(destino);
}

function leerPaginacion(req: IncomingMessage): EntradaPaginacionBorradores | undefined {
  const destino = req.url ?? "";
  const [ruta] = destino.split("?", 1);
  if (ruta !== RUTA_REGISTRO_ESTABLECIMIENTO || destino.includes("#")
    || req.headers["transfer-encoding"] !== undefined
    || Number(req.headers["content-length"] ?? 0) > 0
    || cabecerasIdentidad.some((nombre) => nombre in req.headersDistinct)) {
    return undefined;
  }

  const inicioConsulta = destino.indexOf("?");
  const consulta = inicioConsulta === -1 ? "" : destino.slice(inicioConsulta + 1);
  const entrada: { limite?: number; desplazamiento?: number } = {};
  if (!consulta) return entrada;

  for (const parte of consulta.split("&")) {
    const match = /^(limite|desplazamiento)=(0|[1-9][0-9]*)$/.exec(parte);
    if (!match) return undefined;
    const campo = match[1] as keyof EntradaPaginacionBorradores;
    if (Object.hasOwn(entrada, campo)) return undefined;
    entrada[campo] = Number(match[2]);
  }
  return entrada;
}

async function leerEntrada(req: IncomingMessage): Promise<EntradaRegistro> {
  if ((req.url ?? "").includes("?") || cabecerasIdentidad.some((nombre) => nombre in req.headersDistinct)) {
    return { estado: "entrada-invalida" };
  }
  const tipos = req.headersDistinct["content-type"];
  if (tipos?.length !== 1 || !/^application\/json(?:\s*;.*)?$/i.test(tipos[0].trim())) {
    return { estado: "tipo-no-admitido" };
  }

  const partes: Buffer[] = [];
  let total = 0;
  // El iterador conserva la conexión para poder devolver 413 antes de descartar el resto.
  for await (const parte of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(parte) ? parte : Buffer.from(parte);
    total += bytes.length;
    if (total > LIMITE_REGISTRO_ESTABLECIMIENTO) return { estado: "demasiado-grande" };
    partes.push(bytes);
  }
  try {
    const texto = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(partes));
    return { estado: "recibida", contenido: JSON.parse(texto) as unknown };
  } catch {
    return { estado: "entrada-invalida" };
  }
}

function responder(
  req: IncomingMessage, res: ServerResponse, estado: number, datos: object, permitir?: string,
): void {
  req.resume();
  const cuerpo = JSON.stringify(datos);
  res.writeHead(estado, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(cuerpo),
    "Cache-Control": "no-store",
    ...(estado === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
    ...(permitir ? { Allow: permitir } : {}),
    ...(estado === 413 || (req.method === "GET"
      && (req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0))
      ? { Connection: "close" } : {}),
  });
  res.end(req.method === "HEAD" ? undefined : cuerpo);
}

export class ControladorRegistroEstablecimientoDemo {
  constructor(
    private readonly registro: RegistrarEstablecimientoDemo,
    private readonly consulta?: ConsultarBorradoresPropietarioDemo,
  ) {}

  get conListado(): boolean {
    return this.consulta !== undefined;
  }

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const valores = req.headersDistinct.authorization;
    const credencial = valores?.length === 1 ? /^Bearer ([^\s]+)$/i.exec(valores[0])?.[1] : undefined;

    if (req.method === "GET" && this.consulta) {
      const resultado = this.consulta.consultar(credencial, () => leerPaginacion(req));
      if (resultado.estado === "consultada") {
        responder(req, res, 200, resultado.coleccion);
      } else {
        const [estado, error, mensaje] = ERRORES_LISTADO_BORRADORES[resultado.estado];
        responder(req, res, estado, { error, mensaje });
      }
      return;
    }

    if (req.method !== "POST") {
      const errores = this.conListado ? ERRORES_LISTADO_BORRADORES : ERRORES_REGISTRO_ESTABLECIMIENTO;
      const [estado, error, mensaje] = errores["metodo-no-permitido"];
      responder(req, res, estado, { error, mensaje }, this.conListado ? "GET, POST" : "POST");
      return;
    }
    const resultado = await this.registro.registrar(credencial, () => leerEntrada(req));
    if (resultado.estado === "registrado") {
      responder(req, res, 201, resultado.borrador);
      return;
    }
    const [estado, error, mensaje] = ERRORES_REGISTRO_ESTABLECIMIENTO[resultado.estado];
    responder(req, res, estado, { error, mensaje });
  }
}
