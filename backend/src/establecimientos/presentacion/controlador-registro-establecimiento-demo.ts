import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  EntradaRegistro, RegistrarEstablecimientoDemo,
} from "../aplicacion/registrar-establecimiento-demo.js";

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

const cabecerasIdentidad = [
  "x-usuario-id", "x-user-id", "x-propietario-id", "x-owner-id", "x-titular-id",
  "x-rol", "x-role", "x-roles", "x-privilegios",
];

export function esDestinoRegistroEstablecimiento(url: string): boolean {
  return url.split("?", 1)[0] === RUTA_REGISTRO_ESTABLECIMIENTO;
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

function responder(req: IncomingMessage, res: ServerResponse, estado: number, datos: object): void {
  req.resume();
  const cuerpo = JSON.stringify(datos);
  res.writeHead(estado, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(cuerpo),
    "Cache-Control": "no-store",
    ...(estado === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
    ...(estado === 405 ? { Allow: "POST" } : {}),
    ...(estado === 413 ? { Connection: "close" } : {}),
  });
  res.end(req.method === "HEAD" ? undefined : cuerpo);
}

export class ControladorRegistroEstablecimientoDemo {
  constructor(private readonly registro: RegistrarEstablecimientoDemo) {}

  async manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "POST") {
      const [estado, error, mensaje] = ERRORES_REGISTRO_ESTABLECIMIENTO["metodo-no-permitido"];
      responder(req, res, estado, { error, mensaje });
      return;
    }
    const valores = req.headersDistinct.authorization;
    const credencial = valores?.length === 1 ? /^Bearer ([^\s]+)$/i.exec(valores[0])?.[1] : undefined;
    const resultado = await this.registro.registrar(credencial, () => leerEntrada(req));
    if (resultado.estado === "registrado") {
      responder(req, res, 201, resultado.borrador);
      return;
    }
    const [estado, error, mensaje] = ERRORES_REGISTRO_ESTABLECIMIENTO[resultado.estado];
    responder(req, res, estado, { error, mensaje });
  }
}
