import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { componerRegistroPrivadoDemo } from "./app-demo-establecimientos.js";
import { fechasAgendaDemo, sembrarEvidenciaAgendaDemo } from "./disponibilidad/infraestructura/sembrar-agenda-publica-cancha-demo.js";
import { AutorizacionPropietario } from "./establecimientos/aplicacion/autorizacion-propietario.js";
import { RepositorioTitularidadDemoSql } from "./establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { SembradorDatosSinteticos } from "./establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { sembrarRevisionBloquesPiloto } from "./recursos/infraestructura/sembrar-revision-bloques-piloto-demo.js";
import { registrarSolicitudEvento } from "./solicitudes/aplicacion/registrar-solicitud-evento.js";
import { SolicitudesContextualesDemo } from "./solicitudes/aplicacion/solicitudes-contextuales-demo.js";
import { DDL_SOLICITUDES_CONTEXTUALES_DEMO, RepositorioSolicitudesContextualesDemoSql } from "./solicitudes/infraestructura/repositorio-solicitudes-contextuales-demo-sql.js";
import { DDL_SOLICITUDES_EVENTO, RepositorioSolicitudesEventoSql } from "./solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { sembrarUnidadesEventoDemo, UNIDADES_EVENTO_DEMO } from "./solicitudes/infraestructura/sembrar-solicitudes-contextuales-demo.js";
import { ServicioIdentidadDemo } from "./usuarios/aplicacion/servicio-identidad-demo.js";
import { RepositorioIdentidadDemoSql } from "./usuarios/infraestructura/repositorio-identidad-demo-sql.js";

export const escenarioA = {
  establecimientoId: "demo-est-cancha-integracion-a",
  recursoId: "demo-rec-cancha-integracion-a",
  vecinoId: "demo-rec-cancha-integracion-a-vecina",
  propietarioId: "demo-propietario-expansion-2",
};

function sembrarCanchaPublica(db: DatabaseSync, fecha: string): void {
  db.prepare(`
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
    VALUES (?, 'Cancha Pública Integrada Alfa', 'cancha', 'ayacucho', 'Dirección sintética A', 'publicado')
  `).run(escenarioA.establecimientoId);
  const recurso = db.prepare(`
    INSERT INTO demo_recursos_establecimiento
      (recurso_id, establecimiento_id, nombre_recurso, modalidad, activo)
    VALUES (?, ?, ?, 'gras_sintetico', 1)
  `);
  recurso.run(escenarioA.recursoId, escenarioA.establecimientoId, "Cancha Alfa");
  recurso.run(escenarioA.vecinoId, escenarioA.establecimientoId, "Cancha vecina Alfa");
  sembrarEvidenciaAgendaDemo(db, fecha, escenarioA);
  db.prepare(`
    INSERT INTO demo_rf09d_revision_vigente
      SELECT recurso_id, fecha_inicio, revision FROM demo_configuraciones_cancha WHERE recurso_id = ?
  `).run(escenarioA.recursoId);
}

async function sembrarPanelYEventos(db: DatabaseSync, fecha: string): Promise<void> {
  const perfil = componerRegistroPrivadoDemo(db, true);
  const operador = Symbol("siembra integrada");
  const usuarios = new RepositorioIdentidadDemoSql(db);
  const identidad = new ServicioIdentidadDemo(usuarios, operador);
  const titulares = new RepositorioTitularidadDemoSql(db, conexion => {
    usuarios.verificarParticipacion(conexion);
    return usuarios;
  });
  const asignacion = new AutorizacionPropietario(
    identidad, titulares, titulares, { autoridad: operador, autor: "operador-local-integracion" }, () => false,
  );
  db.prepare("INSERT INTO demo_usuarios (usuario_id, habilitada) VALUES (?, 1)").run(escenarioA.propietarioId);
  db.prepare("INSERT INTO demo_usuarios_roles (usuario_id, rol) VALUES (?, 'propietario')")
    .run(escenarioA.propietarioId);
  sembrarUnidadesEventoDemo(db);
  const [salon, recreo] = UNIDADES_EVENTO_DEMO;
  for (const establecimientoId of ["demo-est-borrador-01", "demo-est-karaoke-01", salon.establecimientoId]) {
    if (perfil.asignarTitularSintetico(establecimientoId) !== "asignada") {
      throw new Error("No se pudo asignar un establecimiento al primer titular");
    }
  }
  for (const establecimientoId of [escenarioA.establecimientoId, recreo.establecimientoId]) {
    if (asignacion.asignarInicial(operador, establecimientoId, escenarioA.propietarioId, {
      establecimientoId, titularId: escenarioA.propietarioId,
      referencia: "sembrado-entorno-funcional", origen: "operador-local",
    }) !== "asignada") throw new Error("No se pudo asignar un establecimiento al segundo titular");
  }

  db.exec(DDL_SOLICITUDES_EVENTO);
  db.exec(DDL_SOLICITUDES_CONTEXTUALES_DEMO);
  const [anio, mes, dia] = fecha.split("-").map(Number) as [number, number, number];
  const datos = { fechaEvento: { anio, mes, dia }, cantidadPersonas: 20, serviciosSolicitados: [] };
  const autonomas = new RepositorioSolicitudesEventoSql(db);
  const contextuales = new SolicitudesContextualesDemo(new RepositorioSolicitudesContextualesDemoSql(
    db, conexion => {
      usuarios.verificarParticipacion(conexion);
      return identidad;
    },
  ));
  const cliente = perfil.emitir("cliente");
  if (cliente.estado !== "emitida") throw new Error("Emisión sintética no disponible");
  try {
    for (const { establecimientoId, unidadId, modalidad } of UNIDADES_EVENTO_DEMO) {
      const autonoma = await registrarSolicitudEvento({
        ...datos, solicitudId: `demo-integracion-autonoma-${modalidad}`,
        clienteId: "demo-cliente-rf08", unidadId: "ambiente-demo", modalidad,
      }, autonomas);
      const contextual = contextuales.registrar(cliente.credencial, {
        ...datos, solicitudId: `demo-integracion-contextual-${modalidad}`, establecimientoId, unidadId,
      });
      if (autonoma.estado !== "registrada" || contextual.estado !== "registrada") {
        throw new Error("No se pudieron registrar las solicitudes sintéticas");
      }
    }
  } finally {
    if (perfil.revocar(cliente.credencialId) !== "revocada") throw new Error("Revocación sintética fallida");
  }
}

export async function sembrarEntornoFuncionalDemo(destino: string | undefined, fecha: string) {
  if (!destino) throw new Error("Indique una ruta SQLite externa nueva y una fecha civil.");
  const fechas = fechasAgendaDemo(fecha);
  const { ruta } = new SembradorDatosSinteticos().sembrarRutaNueva(destino);
  const db = new DatabaseSync(ruta);
  try {
    db.exec("PRAGMA foreign_keys = ON");
    const piloto = sembrarRevisionBloquesPiloto(db, fecha, "ausencia");
    sembrarCanchaPublica(db, fecha);
    await sembrarPanelYEventos(db, fecha);
    if (db.prepare("PRAGMA foreign_key_check").get() ||
        db.prepare("SELECT count(*) AS total FROM demo_cortes_sinteticos_cancha WHERE activo = 1").get()?.total !== 1 ||
        db.prepare(`
          SELECT 1 FROM demo_configuraciones_cancha c
          LEFT JOIN demo_rf09d_revision_vigente v
            ON v.recurso_id = c.recurso_id AND v.fecha = c.fecha_inicio AND v.revision = c.revision
          WHERE v.revision IS NULL
        `).get()) throw new Error("La SQLite sintética no cumple las invariantes iniciales");
    return { ruta, fechas, escenarioA, escenarioB: { ...piloto, propietarioId: "demo-propietario-rf08" }, unidades: UNIDADES_EVENTO_DEMO };
  } finally {
    db.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  void sembrarEntornoFuncionalDemo(process.argv[2], process.argv[3] ?? "").then(
    resumen => console.log(JSON.stringify(resumen, null, 2)),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : "Siembra sintética fallida.");
      process.exitCode = 1;
    },
  );
}
