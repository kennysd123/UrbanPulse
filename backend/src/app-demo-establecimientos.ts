import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validarRutaSqlite } from "./app-demo.js";
import {
  DDL_SOLICITUDES_EVENTO,
  RepositorioSolicitudesEventoSql,
} from "./solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { RepositorioColeccionSolicitudesEventoSql } from "./solicitudes/infraestructura/repositorio-coleccion-solicitudes-evento-sql.js";
import { ServidorDemoSolicitudesHttp } from "./solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { DDL_ESTABLECIMIENTOS } from "./establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioRecursosPublicosSql } from "./recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "./establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { RepositorioCatalogoEstablecimientosSql } from "./establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { ControladorCatalogoEstablecimientos } from "./establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { ControladorFichaEstablecimiento } from "./establecimientos/presentacion/controlador-ficha-establecimiento.js";

async function iniciar(): Promise<void> {
  const ruta = validarRutaSqlite(process.env["URBANPULSE_SQLITE_PATH"]);
  const db = new DatabaseSync(ruta);

  try {
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec(DDL_SOLICITUDES_EVENTO);
    db.exec(DDL_ESTABLECIMIENTOS);

    const repoSolicitudes = new RepositorioSolicitudesEventoSql(db);
    const repoColeccion = new RepositorioColeccionSolicitudesEventoSql(db);
    const repoRecursos = new RepositorioRecursosPublicosSql(db);
    const repoFicha = new RepositorioFichaEstablecimientoSql(db);
    const repoCatalogo = new RepositorioCatalogoEstablecimientosSql(db, repoRecursos);

    const controladorCatalogo = new ControladorCatalogoEstablecimientos(repoCatalogo);
    const controladorFicha = new ControladorFichaEstablecimiento(
      repoFicha,
      repoRecursos,
      repoFicha,
    );

    const servidor = new ServidorDemoSolicitudesHttp({
      registro: repoSolicitudes,
      lecturaIndividual: repoSolicitudes,
      lecturaColeccion: repoColeccion,
      catalogoEstablecimientos: controladorCatalogo,
      fichaEstablecimiento: controladorFicha,
      conEstablecimientos: true,
    });

    const info = await servidor.iniciar(Number(process.env["URBANPULSE_PUERTO"]) || 3000);
    console.log(
      `Demostración local completa (Solicitudes + Establecimientos): solo datos sintéticos. Documentación: ${info.url}/docs`,
    );

    let cerrando = false;
    const cerrar = async (): Promise<void> => {
      if (cerrando) return;
      cerrando = true;
      await servidor.detener();
      db.close();
    };

    process.once("SIGINT", () => {
      void cerrar();
    });
    process.once("SIGTERM", () => {
      void cerrar();
    });
  } catch (error) {
    db.close();
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  void iniciar().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
