import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { abrirBaseHttps } from "./piloto/infraestructura/base-https.js";
import { GestionEstablecimientos } from "./establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "./establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { crearHttpEstablecimientos } from "./establecimientos/presentacion/http-establecimientos-https.js";
import { RepositorioRecursosHttps } from "./recursos/infraestructura/repositorio-recursos-https.js";
import { ConsultarAgendaGrasHttps } from "./disponibilidad/aplicacion/consultar-agenda-gras-https.js";
import { RepositorioHorariosM04 } from "./disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { crearHttpAgendaGras } from "./disponibilidad/presentacion/http-agenda-gras-https.js";
import { crearServidorDemoPublica, type ObservabilidadDemo } from "./demo-publica/presentacion/http-demo-publica.js";
import { openapiDemoPublica } from "./demo-publica/presentacion/openapi-demo-publica.js";
import { atenderSaludRuntime, openapiSaludRuntime } from "./runtime/presentacion/salud-runtime.js";
import { logRuntime } from "./runtime/infraestructura/log-runtime.js";

export interface PersistenciaDemo {
  db: DatabaseSync;
  disponible(): boolean;
  cerrar(): void;
}

export function componerDemoPublica(
  persistencia: PersistenciaDemo, webDist: string, observabilidad: ObservabilidadDemo,
) {
  const repo = new RepositorioEstablecimientosHttps(persistencia.db);
  const recursos = new RepositorioRecursosHttps(persistencia.db);
  const horarios = new RepositorioHorariosM04(persistencia.db);
  const gestion = new GestionEstablecimientos({
    resolverPrincipal: () => ({ estado: "credencial-invalida" }),
    esPropietarioElegible: () => false,
  }, repo, randomUUID, Date.now, {
    leer: consulta => horarios.leer(consulta),
    listarGrasActivos: id => recursos.listarGrasActivos(id),
  });
  return crearServidorDemoPublica({
    webDist, observabilidad,
    establecimientos: crearHttpEstablecimientos(gestion, ""),
    agenda: crearHttpAgendaGras(new ConsultarAgendaGrasHttps(
      id => repo.publicacion(id), id => recursos.grasActivoPorId(id), horarios,
    )),
    disponibleSqlite: () => persistencia.disponible(),
    cerrarSqlite: () => persistencia.cerrar(),
  });
}

async function iniciar() {
  let persistencia: PersistenciaDemo | undefined;
  try {
    if (process.argv.length === 3 && process.argv[2] === "--openapi") {
      console.log(JSON.stringify(openapiDemoPublica(openapiSaludRuntime), null, 2));
      return;
    }
    if (process.argv.length !== 2 || !process.env.URBANPULSE_WEB_DIST ||
      process.env.URBANPULSE_SQLITE_PATH !== "/data/urbanpulse.sqlite") throw new Error("Configuración inválida");
    const adaptador: {
      abrirSqliteDemo(ruta: string, abrir: typeof abrirBaseHttps): PersistenciaDemo;
    } = await import(new URL("../../scripts/demo-sqlite.mjs", import.meta.url).href);
    persistencia = adaptador.abrirSqliteDemo(process.env.URBANPULSE_SQLITE_PATH, abrirBaseHttps);
    const runtime = await componerDemoPublica(persistencia, process.env.URBANPULSE_WEB_DIST, { atenderSaludRuntime, logRuntime });
    await runtime.escuchar(8080, "0.0.0.0");
    let detener = false;
    const cerrar = () => {
      if (detener) return;
      detener = true;
      void runtime.cerrar().catch(() => { process.exitCode = 1; });
    };
    process.on("SIGTERM", cerrar);
    process.on("SIGINT", cerrar);
  } catch {
    logRuntime("startup_failed");
    try {
      persistencia?.cerrar();
    } catch {
      logRuntime("shutdown_failed");
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) void iniciar();
