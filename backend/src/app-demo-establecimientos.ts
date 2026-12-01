import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validarRutaSqlite } from "./app-demo.js";
import { GestionarRecursosPropiosDemo } from "./recursos/aplicacion/gestionar-recursos-propios-demo.js";
import { ConsultarConfiguracionTemporalDemo } from "./recursos/aplicacion/consultar-configuracion-temporal-demo.js";
import { RepositorioRecursosPropiosDemoSql } from "./recursos/infraestructura/repositorio-recursos-propios-demo-sql.js";
import { ControladorRecursosPropiosDemo } from "./recursos/presentacion/controlador-recursos-propios-demo.js";
import { ControladorConfiguracionTemporalDemo } from "./recursos/presentacion/controlador-configuracion-temporal-demo.js";
import { RevisarBloquesCanchaDemo } from "./recursos/aplicacion/revisar-bloques-cancha-demo.js";
import { esBaseRevisionBloquesPiloto, RepositorioRevisionBloquesPilotoSql } from "./recursos/infraestructura/repositorio-revision-bloques-piloto-sql.js";
import { ControladorRevisionBloquesPiloto } from "./recursos/presentacion/controlador-revision-bloques-piloto.js";
import { AutorizacionPropietario } from "./establecimientos/aplicacion/autorizacion-propietario.js";
import { SolicitudesContextualesDemo } from "./solicitudes/aplicacion/solicitudes-contextuales-demo.js";
import {
  DDL_SOLICITUDES_CONTEXTUALES_DEMO, RepositorioSolicitudesContextualesDemoSql,
} from "./solicitudes/infraestructura/repositorio-solicitudes-contextuales-demo-sql.js";
import { ControladorSolicitudesContextualesDemo } from "./solicitudes/presentacion/controlador-solicitudes-contextuales-demo.js";
import { ControladorDisponibilidadPublicaCancha } from "./disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "./disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { RepositorioAgendaPublicaCanchaSql } from "./disponibilidad/infraestructura/repositorio-agenda-publica-cancha-sql.js";
import type { PuertoNotificacionAgendaPublica } from "./disponibilidad/aplicacion/puerto-notificacion-agenda-publica.js";
import { AdaptadorSocketAgendaPublica } from "./disponibilidad/infraestructura/adaptador-socket-agenda-publica.js";
import { ServidorSocketAgendaPublica } from "./disponibilidad/infraestructura/servidor-socket-agenda-publica.js";
import { DDL_BLOQUES_CONFIGURADOS_CANCHA } from "./disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ACREDITACION_SINTETICA_CANCHA_DEMO } from "./disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.js";
import { DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO } from "./disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.js";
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
import { ConsultarBorradoresPropietarioDemo } from "./establecimientos/aplicacion/consultar-borradores-propietario-demo.js";
import { EditarBorradorPropietarioDemo } from "./establecimientos/aplicacion/editar-borrador-propietario-demo.js";
import { RegistrarEstablecimientoDemo } from "./establecimientos/aplicacion/registrar-establecimiento-demo.js";
import {
  DDL_TITULARIDAD_DEMO, RepositorioTitularidadDemoSql,
} from "./establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { ControladorRegistroEstablecimientoDemo } from "./establecimientos/presentacion/controlador-registro-establecimiento-demo.js";
import { ServicioIdentidadDemo } from "./usuarios/aplicacion/servicio-identidad-demo.js";
import {
  DDL_IDENTIDAD_DEMO, RepositorioIdentidadDemoSql,
} from "./usuarios/infraestructura/repositorio-identidad-demo-sql.js";

export function componerRegistroPrivadoDemo(
  db: DatabaseSync,
  piloto = false,
  notificadorAgenda?: PuertoNotificacionAgendaPublica,
) {
  const cuentas = { propietario: "demo-propietario-rf08", cliente: "demo-cliente-rf08" };
  const operador = Symbol("operador del registro sintético");
  const repoUsuarios = new RepositorioIdentidadDemoSql(db);
  db.exec(DDL_IDENTIDAD_DEMO);
  db.exec(DDL_TITULARIDAD_DEMO);
  db.exec("BEGIN IMMEDIATE");
  try {
    const cuenta = db.prepare(`
      INSERT INTO demo_usuarios (usuario_id, habilitada) VALUES (?, 1)
      ON CONFLICT(usuario_id) DO NOTHING
    `);
    const agregarRol = db.prepare("INSERT INTO demo_usuarios_roles (usuario_id, rol) VALUES (?, ?)");
    for (const [rol, usuario] of Object.entries(cuentas)) {
      if (cuenta.run(usuario).changes === 1) agregarRol.run(usuario, rol);
    }
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
  const identidad = new ServicioIdentidadDemo(repoUsuarios, operador);
  const repo = new RepositorioTitularidadDemoSql(db, (conexion) => {
    repoUsuarios.verificarParticipacion(conexion);
    return repoUsuarios;
  });
  // La variante habilitada concede el permiso de alta a los propietarios de su base sintética.
  const registro = new RegistrarEstablecimientoDemo(identidad, repo, () => true);
  const consulta = new ConsultarBorradoresPropietarioDemo(identidad, repo, () => true);
  const edicion = new EditarBorradorPropietarioDemo(identidad, repo, () => true);
  const asignacionSintetica = new AutorizacionPropietario(
    identidad, repo, repo, { autoridad: operador, autor: "operador-local-sembrado-contextual" }, () => false,
  );
  const identidadEnConexion = (conexion: DatabaseSync) => {
    repoUsuarios.verificarParticipacion(conexion);
    return identidad;
  };
  const trabajoRecursos = () => new RepositorioRecursosPropiosDemoSql(db, identidadEnConexion, piloto);
  return {
    controlador: new ControladorRegistroEstablecimientoDemo(registro, consulta, edicion),
    recursosPropios: () => new ControladorRecursosPropiosDemo(
      new GestionarRecursosPropiosDemo(trabajoRecursos(), () => `demo-rec-${randomUUID()}`),
    ),
    configuracionTemporal: () => new ControladorConfiguracionTemporalDemo(
      new ConsultarConfiguracionTemporalDemo(trabajoRecursos()),
    ),
    revisionBloques: () => piloto ? new ControladorRevisionBloquesPiloto(
      new RevisarBloquesCanchaDemo(trabajoRecursos(), new RepositorioRevisionBloquesPilotoSql(db)),
      notificadorAgenda,
    ) : undefined,
    solicitudesContextuales: () => {
      db.exec(DDL_SOLICITUDES_CONTEXTUALES_DEMO);
      const trabajo = new RepositorioSolicitudesContextualesDemoSql(db, conexion => {
        repoUsuarios.verificarParticipacion(conexion);
        return identidad;
      });
      return new ControladorSolicitudesContextualesDemo(new SolicitudesContextualesDemo(trabajo));
    },
    asignarTitularSintetico: (establecimientoId: string) => asignacionSintetica.asignarInicial(
      operador, establecimientoId, cuentas.propietario, {
        establecimientoId, titularId: cuentas.propietario,
        referencia: "sembrado-unidades-evento-demo", origen: "operador-local",
      },
    ),
    emitir: (rol: keyof typeof cuentas) => identidad.emitir(operador, cuentas[rol]),
    revocar: (credencialId: string) => identidad.revocar(operador, credencialId),
  };
}

async function iniciar(): Promise<void> {
  const ruta = validarRutaSqlite(process.env["URBANPULSE_SQLITE_PATH"]);
  const db = new DatabaseSync(ruta);

  try {
    const piloto = process.env["URBANPULSE_RF09D_PILOTO"] === "1";
    if (piloto && (!esBaseRevisionBloquesPiloto(db) || process.env["URBANPULSE_REGISTRO_PRIVADO"] !== "1" ||
        process.env["URBANPULSE_AGENDA_CANCHA_R3"] !== "1")) {
      throw new Error("RF09-D requiere una SQLite sembrada para el piloto y los perfiles privado y R3.");
    }
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec(DDL_SOLICITUDES_EVENTO);
    db.exec(DDL_ESTABLECIMIENTOS);
    db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
    db.exec(DDL_ACREDITACION_SINTETICA_CANCHA_DEMO);
    db.exec(DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO);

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

    const tiempoReal = process.env["URBANPULSE_AGENDA_TIEMPO_REAL"] === "1"
      && process.env["URBANPULSE_AGENDA_CANCHA_R3"] === "1";
    let socketAgenda: ServidorSocketAgendaPublica | undefined;
    let adaptadorSocket: AdaptadorSocketAgendaPublica | undefined;
    const notificadorAgenda: PuertoNotificacionAgendaPublica | undefined = tiempoReal
      ? { notificarCambio: (cambio) => adaptadorSocket?.notificarCambio(cambio) }
      : undefined;

    const perfilPrivado = process.env["URBANPULSE_REGISTRO_PRIVADO"] === "1"
      ? componerRegistroPrivadoDemo(db, piloto, notificadorAgenda)
      : undefined;
    const servidor = new ServidorDemoSolicitudesHttp({
      registro: repoSolicitudes,
      lecturaIndividual: repoSolicitudes,
      lecturaColeccion: repoColeccion,
      catalogoEstablecimientos: controladorCatalogo,
      fichaEstablecimiento: controladorFicha,
      conEstablecimientos: true,
      disponibilidadCancha: new ControladorDisponibilidadPublicaCancha(
        new RepositorioDisponibilidadPublicaCanchaSql(db, undefined, undefined, piloto),
      ),
      agendaCancha: process.env["URBANPULSE_AGENDA_CANCHA_R3"] === "1"
        ? new ControladorDisponibilidadPublicaCancha(new RepositorioAgendaPublicaCanchaSql(db, undefined, piloto), "agenda")
        : undefined,
      registroEstablecimiento: perfilPrivado?.controlador,
      solicitudesContextuales: perfilPrivado?.solicitudesContextuales(),
      recursosPropios: perfilPrivado?.recursosPropios(),
      configuracionTemporal: perfilPrivado?.configuracionTemporal(),
      revisionBloques: perfilPrivado?.revisionBloques(),
      alDetener: async () => { await socketAgenda?.cerrar(); },
    });
    if (tiempoReal) {
      socketAgenda = new ServidorSocketAgendaPublica(servidor.obtenerServidorHttp(), db);
      adaptadorSocket = new AdaptadorSocketAgendaPublica(socketAgenda);
    }

    const info = await servidor.iniciar(Number(process.env["URBANPULSE_PUERTO"]) || 3000);
    console.log(
      `Demostración local completa (Solicitudes + Establecimientos): solo datos sintéticos. Documentación: ${info.url}/docs`,
    );

    let cerrando = false;
    const cerrar = async (): Promise<void> => {
      if (cerrando) return;
      cerrando = true;
      await servidor.detener();
      if (db.isOpen) db.close();
    };

    process.once("SIGINT", () => {
      void cerrar();
    });
    process.once("SIGTERM", () => {
      void cerrar();
    });
  } catch (error) {
    if (db.isOpen) db.close();
    throw error;
  }
}

function administrarCredencial(args: string[]): void {
  const [accion, argumento] = args;
  const emitir = accion === "--emitir-credencial" && (argumento === "propietario" || argumento === "cliente");
  const revocar = accion === "--revocar-credencial" && !!argumento;
  if (args.length !== 2 || (!emitir && !revocar)
    || process.env["URBANPULSE_REGISTRO_PRIVADO"] !== "1"
    || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Use la variante de registro en una consola local privada e interactiva.");
  }
  const db = new DatabaseSync(validarRutaSqlite(process.env["URBANPULSE_SQLITE_PATH"]));
  try {
    db.exec(DDL_ESTABLECIMIENTOS);
    const demo = componerRegistroPrivadoDemo(db);
    if (emitir && (argumento === "propietario" || argumento === "cliente")) {
      const resultado = demo.emitir(argumento);
      if (resultado.estado !== "emitida") throw new Error("Emisión denegada.");
      process.stdout.write(`CredencialId: ${resultado.credencialId}\nBearer temporal (introducir en Authorize): ${resultado.credencial}\n`);
    } else {
      if (demo.revocar(argumento) !== "revocada") throw new Error("Revocación denegada.");
      process.stdout.write("Credencial revocada.\n");
    }
  } finally {
    if (db.isOpen) db.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  if (process.argv.length > 2) {
    try {
      administrarCredencial(process.argv.slice(2));
    } catch {
      console.error("Operación de credencial no disponible. Consulte el README de la demo.");
      process.exitCode = 1;
    }
  } else {
    void iniciar().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
  }
}
