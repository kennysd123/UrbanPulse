/**
 * Punto de entrada oficial y único del backend de UrbanPulse.
 *
 *   node dist/<salida>/src/main.js                                  → servidor HTTPS con la composición oficial
 *   node dist/<salida>/src/main.js --aprovisionar <rol> <correo>    → alta de propietario/administrador por el operador
 *
 * Lee y valida la configuración (`configuracion.ts`), abre la base SQLite v9 (con copia previa `VACUUM INTO` si
 * migra una base existente), compone la aplicación (`app.ts`) y
 * escucha solo en loopback. Cierre ordenado con SIGINT, SIGTERM o la señal de archivo del lanzador oficial.
 * El antiguo adaptador `app-usuarios.ts` se retiró: sus consumidores arrancan este archivo directamente.
 */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:https";
import { userInfo } from "node:os";
import type { DatabaseSync } from "node:sqlite";
import { componerAcceso, componerAplicacion, verificarBaseDelEntorno } from "./app.js";
import { ErrorConfiguracion, leerConfiguracion, leerConfiguracionBase } from "./configuracion.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_VIGENTES, respaldarAntesDeMigrar } from "./piloto/infraestructura/base-https.js";
import type { AccesoUsuarios } from "./usuarios/aplicacion/acceso-usuarios.js";
import { validarDatosAcceso } from "./usuarios/dominio/datos-acceso.js";

async function aprovisionar(acceso: AccesoUsuarios): Promise<void> {
  const [, , operacion, rol, correo, ...extra] = process.argv;
  if (operacion !== "--aprovisionar" || (rol !== "propietario" && rol !== "administrador")
    || !correo || extra.length || process.stdin.isTTY) throw new Error("Operación inválida");
  // El actor proviene de la cuenta efectiva del sistema con acceso al archivo protegido.
  const operador = userInfo().username;
  const partes: Buffer[] = [];
  let bytes = 0;
  for await (const parte of process.stdin) {
    const buffer = Buffer.from(parte);
    bytes += buffer.length;
    if (bytes > 512) throw new Error("Entrada inválida");
    partes.push(buffer);
  }
  const datos = validarDatosAcceso({
    correo, contrasena: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.concat(partes)),
  });
  if (!datos || !await acceso.aprovisionar(datos, rol, operador)) throw new Error("Provisión denegada");
  console.info("Cuenta aprovisionada.");
}

function abrir(rutaBase: string): DatabaseSync {
  const copia = respaldarAntesDeMigrar(rutaBase, MIGRACIONES_HTTPS_VIGENTES);
  if (copia) console.info(`Copia previa a la migración: ${copia}`);
  return abrirBaseHttps(rutaBase, MIGRACIONES_HTTPS_VIGENTES);
}

async function ejecutarAprovisionamiento(): Promise<void> {
  const config = leerConfiguracionBase(process.env);
  const db = abrir(config.rutaBase);
  try {
    verificarBaseDelEntorno(db, config);
    await aprovisionar(componerAcceso(db, config).acceso);
  } finally {
    db.close();
  }
}

function iniciarServidor(): void {
  const config = leerConfiguracion(process.env);
  const db = abrir(config.rutaBase);
  let aplicacion: ReturnType<typeof componerAplicacion>;
  let tls: { key: Buffer; cert: Buffer };
  try {
    verificarBaseDelEntorno(db, config);
    aplicacion = componerAplicacion(db, config);
    tls = { key: readFileSync(config.tlsClave), cert: readFileSync(config.tlsCert) };
  } catch (error) {
    db.close();
    throw error;
  }

  const servidor = createServer({
    ...tls,
    minVersion: "TLSv1.2", headersTimeout: 10_000, requestTimeout: 15_000, connectionsCheckingInterval: 1000,
  }, (req, res) => {
    void aplicacion.atender(req, res);
  });

  let cerrando = false;
  let vigilancia: NodeJS.Timeout | undefined;
  const liberar = () => {
    if (vigilancia) clearInterval(vigilancia);
    aplicacion.cerrar();
    if (db.isOpen) db.close();
  };
  const cerrar = (motivo: string) => {
    if (cerrando) return;
    cerrando = true;
    console.info(`Cierre ordenado del backend (${motivo}).`);
    // Deja de aceptar conexiones, cierra las inactivas y, como máximo en 5 s, también las activas.
    servidor.close();
    servidor.closeIdleConnections();
    setTimeout(() => servidor.closeAllConnections(), 5000).unref();
  };

  servidor.on("error", (error: NodeJS.ErrnoException) => {
    console.error(error.code === "EADDRINUSE"
      ? `El puerto ${config.puerto} ya está en uso.`
      : "No se pudo iniciar el servidor HTTPS del backend.");
    liberar();
    process.exitCode = 1;
  });
  servidor.once("close", liberar);
  process.once("SIGINT", () => cerrar("SIGINT"));
  process.once("SIGTERM", () => cerrar("SIGTERM"));
  if (config.senalDetener) {
    const senal = config.senalDetener;
    vigilancia = setInterval(() => { if (existsSync(senal)) cerrar("señal del lanzador"); }, 500);
    vigilancia.unref();
  }

  servidor.listen(config.puerto, config.host, () => {
    const anfitrion = config.host.includes(":") ? `[${config.host}]` : config.host;
    console.info(`UrbanPulse backend (${config.entorno}, pagos ${config.modoPagos}) en https://${anfitrion}:${config.puerto}`);
    if (config.documentacion) console.info(`Swagger UI en https://${anfitrion}:${config.puerto}/docs`);
  });
}

async function principal(): Promise<void> {
  if (process.argv.length > 2) await ejecutarAprovisionamiento();
  else iniciarServidor();
}

principal().catch((error: unknown) => {
  console.error(error instanceof ErrorConfiguracion
    ? `Configuración inválida: ${error.message}`
    : "No se pudo completar la operación del backend.");
  process.exitCode = 1;
});
