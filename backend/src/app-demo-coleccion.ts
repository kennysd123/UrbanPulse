import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validarRutaSqlite } from "./app-demo.js";
import { RepositorioSolicitudesEventoSql } from "./solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { RepositorioColeccionSolicitudesEventoSql } from "./solicitudes/infraestructura/repositorio-coleccion-solicitudes-evento-sql.js";
import { ServidorDemoSolicitudesHttp } from "./solicitudes/presentacion/servidor-demo-solicitudes-http.js";

async function iniciar(): Promise<void> {
  const ruta = validarRutaSqlite(process.env["URBANPULSE_SQLITE_PATH"]);
  const db = new DatabaseSync(ruta);
  try {
    const repositorio = new RepositorioSolicitudesEventoSql(db);
    const servidor = new ServidorDemoSolicitudesHttp({ registro: repositorio, lecturaIndividual: repositorio,
      lecturaColeccion: new RepositorioColeccionSolicitudesEventoSql(db) });
    const info = await servidor.iniciar(Number(process.env["URBANPULSE_PUERTO"]) || 3000);
    console.log(`Demostración local: solo datos sintéticos, sin identidad ni autorización real. ${info.url}/api/v1/demo/solicitudes-evento`);
    let cerrando = false;
    const cerrar = async (): Promise<void> => {
      if (cerrando) return;
      cerrando = true;
      await servidor.detener(); db.close();
    };
    process.once("SIGINT", () => { void cerrar(); });
    process.once("SIGTERM", () => { void cerrar(); });
  } catch (error) { db.close(); throw error; }
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  void iniciar().catch(error => { console.error(error); process.exitCode = 1; });
}
