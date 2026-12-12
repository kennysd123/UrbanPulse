/**
 * Configuración oficial del backend de UrbanPulse, leída y validada una sola vez al arrancar el proceso.
 *
 * Reutiliza las variables históricas `URBANPULSE_USUARIOS_*` y `URBANPULSE_PAGOS_MODO`, de modo que las pruebas y
 * los lanzadores anteriores siguen funcionando sin cambios. Añade solo:
 * - `URBANPULSE_ENTORNO`: desarrollo | demostracion | pruebas | sandbox | produccion. Si falta, se deduce del modo de
 *   pagos (compatibilidad): `demostracion` → demostracion, `sandbox` → sandbox y, en otro caso, desarrollo.
 * - `URBANPULSE_USUARIOS_HOST`: dirección de escucha; solo loopback (127.0.0.1 o ::1). Por defecto 127.0.0.1.
 * - `URBANPULSE_SENAL_DETENER`: archivo opcional cuya aparición solicita un cierre ordenado (lanzador oficial).
 * - `URBANPULSE_MEDIA_*` (ADM01-E): almacenamiento de fotografías; ver `multimedia/infraestructura/configuracion-multimedia.ts`.
 *   Predeterminado: deshabilitado. Las credenciales R2 se leen de un archivo privado fuera del repositorio.
 *
 * Los mensajes de error nombran la variable afectada, nunca su valor.
 */

import { ErrorConfiguracionMultimedia, leerConfiguracionMultimedia, type ConfiguracionMultimedia }
  from "./multimedia/infraestructura/configuracion-multimedia.js";

export type EntornoUrbanPulse = "desarrollo" | "demostracion" | "pruebas" | "sandbox" | "produccion";
export type ModoPagosConfigurado = "deshabilitado" | "demostracion" | "sandbox";

export const ENTORNOS: readonly EntornoUrbanPulse[] = ["desarrollo", "demostracion", "pruebas", "sandbox", "produccion"];

/** Modo de pagos admitido por cada entorno. El proveedor de demostración solo existe en `demostracion`. */
const PAGOS_POR_ENTORNO: Readonly<Record<EntornoUrbanPulse, ModoPagosConfigurado | null>> = {
  desarrollo: "deshabilitado",
  pruebas: "deshabilitado",
  demostracion: "demostracion",
  sandbox: "sandbox",
  // Producción futura: reconocida para distinguirla, pero no habilitada (pagos reales sin aprobación, ADR-012).
  produccion: null,
};

const HOSTS_PERMITIDOS = new Set(["127.0.0.1", "::1"]);

export class ErrorConfiguracion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorConfiguracion";
  }
}

export type LimitesAcceso = Readonly<{
  ventanaMs: number;
  porRed: number;
  porCorreo: number;
  global: number;
  simultaneas: number;
}>;

/** Datos mínimos para abrir la base y operar sobre identidades (arranque y aprovisionamiento). */
export type ConfiguracionBase = Readonly<{
  entorno: EntornoUrbanPulse;
  modoPagos: ModoPagosConfigurado;
  rutaBase: string;
  vigenciaSesionMs: number;
}>;

/** Configuración completa del servidor HTTPS. */
export type ConfiguracionBackend = ConfiguracionBase & Readonly<{
  origen: string;
  host: string;
  puerto: number;
  tlsClave: string;
  tlsCert: string;
  documentacion: boolean;
  registroClientes: boolean;
  limites: LimitesAcceso;
  senalDetener: string | null;
  multimedia: ConfiguracionMultimedia;
}>;

type Entorno = Readonly<Record<string, string | undefined>>;

function requerido(env: Entorno, nombre: string): string {
  const valor = env[nombre];
  if (!valor) throw new ErrorConfiguracion(`Falta la variable ${nombre}.`);
  return valor;
}

function entero(env: Entorno, nombre: string, predeterminado: number, maximo: number): number {
  const bruto = env[nombre];
  if (bruto === undefined) return predeterminado;
  const valor = Number(bruto);
  if (!/^\d+$/.test(bruto) || !Number.isSafeInteger(valor) || valor < 1 || valor > maximo) {
    throw new ErrorConfiguracion(`${nombre} debe ser un entero entre 1 y ${maximo}.`);
  }
  return valor;
}

function habilitado(env: Entorno, nombre: string): boolean {
  const valor = env[nombre] ?? "0";
  if (valor !== "0" && valor !== "1") throw new ErrorConfiguracion(`${nombre} debe ser 0 o 1.`);
  return valor === "1";
}

function modoPagosDe(valor: string | undefined): ModoPagosConfigurado | undefined {
  if (valor === undefined || valor === "") return undefined;
  if (valor === "deshabilitado" || valor === "demostracion" || valor === "sandbox") return valor;
  throw new ErrorConfiguracion("URBANPULSE_PAGOS_MODO debe ser deshabilitado, demostracion o sandbox.");
}

function entornoDe(valor: string | undefined, pagos: ModoPagosConfigurado | undefined): EntornoUrbanPulse {
  if (valor === undefined || valor === "") {
    return pagos === "demostracion" ? "demostracion" : pagos === "sandbox" ? "sandbox" : "desarrollo";
  }
  if (!(ENTORNOS as readonly string[]).includes(valor)) {
    throw new ErrorConfiguracion(`URBANPULSE_ENTORNO debe ser uno de: ${ENTORNOS.join(", ")}.`);
  }
  return valor as EntornoUrbanPulse;
}

/** Entorno, modo de pagos coherente, base y vigencia de sesión. */
export function leerConfiguracionBase(env: Entorno): ConfiguracionBase {
  const pagosDeclarados = modoPagosDe(env.URBANPULSE_PAGOS_MODO);
  const entorno = entornoDe(env.URBANPULSE_ENTORNO, pagosDeclarados);
  const pagosEntorno = PAGOS_POR_ENTORNO[entorno];
  if (pagosEntorno === null) {
    throw new ErrorConfiguracion("El entorno produccion aún no está habilitado: no hay despliegue ni pagos reales aprobados.");
  }
  if (pagosDeclarados !== undefined && pagosDeclarados !== pagosEntorno) {
    throw new ErrorConfiguracion(`URBANPULSE_PAGOS_MODO=${pagosDeclarados} no corresponde al entorno ${entorno} (admite ${pagosEntorno}).`);
  }
  return {
    entorno,
    modoPagos: pagosEntorno,
    rutaBase: requerido(env, "URBANPULSE_USUARIOS_SQLITE"),
    vigenciaSesionMs: entero(env, "URBANPULSE_USUARIOS_SESION_MIN", 60, 1440) * 60_000,
  };
}

/** Configuración completa del servidor HTTPS oficial. */
export function leerConfiguracion(env: Entorno): ConfiguracionBackend {
  const base = leerConfiguracionBase(env);
  const host = env.URBANPULSE_USUARIOS_HOST || "127.0.0.1";
  if (!HOSTS_PERMITIDOS.has(host)) {
    throw new ErrorConfiguracion("URBANPULSE_USUARIOS_HOST solo admite 127.0.0.1 o ::1 (escucha local).");
  }
  const origen = requerido(env, "URBANPULSE_USUARIOS_ORIGEN");
  let url: URL;
  try {
    url = new URL(origen);
  } catch {
    throw new ErrorConfiguracion("URBANPULSE_USUARIOS_ORIGEN no es una URL válida.");
  }
  if (url.protocol !== "https:" || url.origin !== origen) {
    throw new ErrorConfiguracion("URBANPULSE_USUARIOS_ORIGEN debe ser un origen HTTPS exacto (https://host:puerto).");
  }
  return {
    ...base,
    origen,
    host,
    puerto: entero(env, "URBANPULSE_USUARIOS_PUERTO", 3443, 65_535),
    tlsClave: requerido(env, "URBANPULSE_USUARIOS_TLS_CLAVE"),
    tlsCert: requerido(env, "URBANPULSE_USUARIOS_TLS_CERT"),
    documentacion: habilitado(env, "URBANPULSE_USUARIOS_DOCS"),
    registroClientes: habilitado(env, "URBANPULSE_USUARIOS_REGISTRO"),
    limites: {
      ventanaMs: entero(env, "URBANPULSE_USUARIOS_VENTANA_SEG", 60, 3600) * 1000,
      porRed: entero(env, "URBANPULSE_USUARIOS_LIMITE_RED", 20, 10_000),
      porCorreo: entero(env, "URBANPULSE_USUARIOS_LIMITE_CORREO", 5, 1000),
      global: entero(env, "URBANPULSE_USUARIOS_LIMITE_GLOBAL", 120, 10_000),
      simultaneas: entero(env, "URBANPULSE_USUARIOS_DERIVACIONES", 2, 4),
    },
    senalDetener: env.URBANPULSE_SENAL_DETENER || null,
    multimedia: multimediaDe(env, base.entorno),
  };
}

function multimediaDe(env: Entorno, entorno: EntornoUrbanPulse): ConfiguracionMultimedia {
  try {
    return leerConfiguracionMultimedia(env, entorno);
  } catch (error) {
    if (error instanceof ErrorConfiguracionMultimedia) throw new ErrorConfiguracion(error.message);
    throw error;
  }
}
