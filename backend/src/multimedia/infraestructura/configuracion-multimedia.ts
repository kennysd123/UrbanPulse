import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { CredencialesR2 } from "./almacen-objetos-r2.js";

/**
 * Configuración multimedia (ADM01-E), leída una vez al arrancar. Los mensajes nombran variables o campos, nunca valores.
 *
 * - `URBANPULSE_MEDIA_PROVIDER`: `deshabilitado` (predeterminado) | `local` | `r2`.
 * - `URBANPULSE_MEDIA_LOCAL_DIR`: directorio absoluto persistente del adaptador local (fuera del repositorio).
 * - `URBANPULSE_MEDIA_R2_ARCHIVO`: ruta absoluta del archivo privado con `R2_ACCOUNT_ID`, `R2_ENDPOINT`, `R2_BUCKET_NAME`,
 *   `R2_REGION`, `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`. Sin archivo, esas variables se leen del entorno del proceso
 *   (nunca de variables `VITE_`). Las credenciales no se copian a archivos versionados ni a argumentos de procesos.
 * - `URBANPULSE_MEDIA_PREFIJO`: prefijo de las claves generadas (predeterminado `urbanpulse/<entorno>`).
 */
export type ConfiguracionMultimedia =
  | Readonly<{ proveedor: "deshabilitado"; prefijo: string }>
  | Readonly<{ proveedor: "local"; prefijo: string; directorio: string }>
  | Readonly<{ proveedor: "r2"; prefijo: string; r2: CredencialesR2 }>;

export class ErrorConfiguracionMultimedia extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorConfiguracionMultimedia";
  }
}

type Entorno = Readonly<Record<string, string | undefined>>;
const PATRON_PREFIJO = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*){0,5}$/;
const PATRON_BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

/** Lee un archivo `CLAVE=valor` (comentarios `#`, comillas opcionales) sin registrar su contenido. */
export function leerArchivoPrivado(ruta: string): Record<string, string> {
  if (!isAbsolute(ruta)) throw new ErrorConfiguracionMultimedia("URBANPULSE_MEDIA_R2_ARCHIVO debe ser una ruta absoluta.");
  let texto: string;
  try {
    texto = readFileSync(ruta, "utf8");
  } catch {
    throw new ErrorConfiguracionMultimedia("No se pudo leer el archivo privado indicado en URBANPULSE_MEDIA_R2_ARCHIVO.");
  }
  const valores: Record<string, string> = Object.create(null);
  for (const linea of texto.replace(/^﻿/, "").split(/\r?\n/)) {
    const t = linea.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) throw new ErrorConfiguracionMultimedia("El archivo privado R2 contiene una línea sin formato CLAVE=valor.");
    valores[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
  }
  return valores;
}

/** Valida la configuración R2 (estado OK/FALTANTE por campo, sin valores). */
export function credencialesR2(valores: Readonly<Record<string, string | undefined>>): CredencialesR2 {
  const campo = (nombre: string) => {
    const valor = valores[nombre]?.trim();
    if (!valor) throw new ErrorConfiguracionMultimedia(`Falta el campo ${nombre} de la configuración R2.`);
    return valor;
  };
  const proveedor = valores.URBANPULSE_MEDIA_PROVIDER?.trim();
  if (proveedor !== undefined && proveedor !== "" && proveedor !== "r2") {
    throw new ErrorConfiguracionMultimedia("El archivo privado R2 declara un proveedor distinto de r2.");
  }
  const cuenta = campo("R2_ACCOUNT_ID");
  if (!/^[0-9a-f]{32}$/.test(cuenta)) throw new ErrorConfiguracionMultimedia("R2_ACCOUNT_ID no tiene el formato esperado.");
  const bucket = campo("R2_BUCKET_NAME");
  if (!PATRON_BUCKET.test(bucket)) throw new ErrorConfiguracionMultimedia("R2_BUCKET_NAME no tiene el formato esperado.");
  if (campo("R2_REGION") !== "auto") throw new ErrorConfiguracionMultimedia("R2_REGION debe ser auto.");
  let endpoint: URL;
  try {
    endpoint = new URL(campo("R2_ENDPOINT"));
  } catch {
    throw new ErrorConfiguracionMultimedia("R2_ENDPOINT no es una URL válida.");
  }
  const hostsAutorizados = [`${cuenta}.r2.cloudflarestorage.com`, `${cuenta}.eu.r2.cloudflarestorage.com`];
  if (endpoint.protocol !== "https:" || !hostsAutorizados.includes(endpoint.hostname) || endpoint.port !== ""
    || (endpoint.pathname !== "/" && endpoint.pathname !== "") || endpoint.search || endpoint.username) {
    throw new ErrorConfiguracionMultimedia("R2_ENDPOINT debe ser el endpoint HTTPS de la cuenta R2, sin ruta ni bucket.");
  }
  return { cuenta, bucket, region: "auto", endpoint: endpoint.origin, claveAcceso: campo("R2_ACCESS_KEY_ID"),
    secreto: campo("R2_SECRET_ACCESS_KEY") };
}

export function leerConfiguracionMultimedia(env: Entorno, entorno: string): ConfiguracionMultimedia {
  const proveedor = env.URBANPULSE_MEDIA_PROVIDER?.trim() || "deshabilitado";
  const prefijo = env.URBANPULSE_MEDIA_PREFIJO?.trim() || `urbanpulse/${entorno}`;
  if (!PATRON_PREFIJO.test(prefijo) || prefijo.length > 120) {
    throw new ErrorConfiguracionMultimedia("URBANPULSE_MEDIA_PREFIJO solo admite segmentos en minúsculas, dígitos, - y _.");
  }
  if (proveedor === "deshabilitado") return { proveedor, prefijo };
  if (proveedor === "local") {
    const directorio = env.URBANPULSE_MEDIA_LOCAL_DIR?.trim();
    if (!directorio || !isAbsolute(directorio)) {
      throw new ErrorConfiguracionMultimedia("URBANPULSE_MEDIA_LOCAL_DIR debe ser un directorio absoluto.");
    }
    return { proveedor, prefijo, directorio };
  }
  if (proveedor === "r2") {
    const archivo = env.URBANPULSE_MEDIA_R2_ARCHIVO?.trim();
    const valores = archivo ? leerArchivoPrivado(archivo) : env;
    return { proveedor, prefijo, r2: credencialesR2(valores) };
  }
  throw new ErrorConfiguracionMultimedia("URBANPULSE_MEDIA_PROVIDER debe ser deshabilitado, local o r2.");
}
