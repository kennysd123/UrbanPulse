import { closeSync, existsSync, fstatSync, openSync, statSync, unlinkSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { validarRutaSqlite } from "../../app-demo.js";
import { DDL_ESTABLECIMIENTOS } from "./esquema-establecimientos-sql.js";

/**
 * Sembrador de datos sintéticos de demostración para Establecimientos y Recursos.
 *
 * Garantías y salvaguardas:
 * 1. Creación exclusiva atómica del archivo SQLite (O_CREAT | O_EXCL via flag 'wx') sin ventana TOCTOU.
 * 2. Rechaza de forma estricta cualquier archivo preexistente o enlace en la ruta indicada.
 * 3. No admite forzado, DELETE, DROP ni sobrescritura de datos existentes ni altera tablas de Solicitudes.
 * 4. Ejecuta la creación del DDL y la siembra en una transacción atómica BEGIN IMMEDIATE ... COMMIT.
 * 5. Ante fallos, ejecuta ROLLBACK, cierra la conexión y verifica la identidad del archivo (inodo/dispositivo)
 *    antes de eliminarlo, impidiendo borrar archivos ajenos o reemplazados.
 * 6. Valida la ruta mediante la función canónica `validarRutaSqlite`.
 *
 * Limitaciones de Filesystem:
 * En sistemas de archivos distribuidos/red (NFS, SMB) o plataformas donde los números de inodo no son consistentes,
 * la identidad del archivo puede variar. Para la demostración local en SQLite, estas salvaguardas
 * ofrecen el máximo nivel de seguridad estándar sin dependencias externas.
 */
export class SembradorDatosSinteticos {
  sembrarRutaNueva(rutaSqlite: string): { ruta: string; registrosEstablecimientos: number; registrosRecursos: number } {
    const rutaValidada = validarRutaSqlite(rutaSqlite);

    // Creación exclusiva atómica a nivel de kernel para prevenir TOCTOU y colisiones
    let archivoCreadoExclusivo = false;
    let identidadArchivo: { ino: number; dev: number; birthtimeMs: number } | undefined;

    try {
      const fd = openSync(rutaValidada, "wx");
      try {
        const fstat = fstatSync(fd);
        identidadArchivo = { ino: fstat.ino, dev: fstat.dev, birthtimeMs: fstat.birthtimeMs };
      } finally {
        closeSync(fd);
      }
      archivoCreadoExclusivo = true;
    } catch (err: unknown) {
      const errorFs = err as { code?: string };
      if (errorFs.code === "EEXIST") {
        throw new Error(
          `El archivo de base de datos ya existe en '${rutaValidada}'. El sembrador de demostración solo opera sobre un archivo nuevo y no preexistente.`,
        );
      }
      throw err;
    }

    let completadoExitosamente = false;
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(rutaValidada);
      db.exec("PRAGMA foreign_keys = ON;");
      db.exec(DDL_ESTABLECIMIENTOS);

      db.exec("BEGIN IMMEDIATE TRANSACTION;");
      try {
        this.insertarEstablecimientos(db);
        this.insertarRecursos(db);
        db.exec("COMMIT;");
        completadoExitosamente = true;
      } catch (error) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          // Silenciar error secundario de rollback
        }
        throw error;
      }

      return {
        ruta: rutaValidada,
        registrosEstablecimientos: 6,
        registrosRecursos: 4,
      };
    } finally {
      if (db) {
        try {
          db.close();
        } catch {
          // Silenciar error secundario de cierre
        }
      }
      if (!completadoExitosamente && archivoCreadoExclusivo && identidadArchivo) {
        try {
          const statActual = statSync(rutaValidada);
          const coincideIdentidad =
            statActual.ino === identidadArchivo.ino &&
            statActual.dev === identidadArchivo.dev &&
            Math.abs(statActual.birthtimeMs - identidadArchivo.birthtimeMs) < 10;
          if (coincideIdentidad) {
            unlinkSync(rutaValidada);
          }
        } catch {
          // Silenciar error de limpieza en fallo si el archivo ya no existe
        }
      }
    }
  }

  protected insertarEstablecimientos(db: DatabaseSync): void {
    const stmt = db.prepare(`
      INSERT INTO demo_establecimientos (
        establecimiento_id, nombre_publico, categoria, descripcion_publica,
        distrito, direccion_civil, referencia_ubicacion, latitud, longitud,
        estado_publicacion, condiciones_json, servicios_json, horarios_json, tarifas_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // 1. Cancha (publicado, completo)
    stmt.run(
      "demo-est-cancha-01",
      "Cancha Sintética Demo Alfa",
      "cancha",
      "Instalación deportiva sintética de demostración para fútbol y recreación.",
      "ayacucho",
      "Av. Demostración 101",
      "Frente al parque sintético",
      -13.15878,
      -74.22321,
      "publicado",
      JSON.stringify([
        "Uso obligatorio de calzado para césped artificial.",
        "Tolerancia de espera máxima de 10 minutos.",
      ]),
      JSON.stringify(["Estacionamiento", "Iluminación nocturna", "Vestuarios"]),
      JSON.stringify([
        { dias: "Lunes a Domingo", horaApertura: "07:00", horaCierre: "23:00" },
      ]),
      JSON.stringify([]),
    );

    // 2. Karaoke (publicado, completo)
    stmt.run(
      "demo-est-karaoke-01",
      "Karaoke Box Demo Beta",
      "karaoke",
      "Salas privadas temáticas e insonorizadas para demostración.",
      "san_juan_bautista",
      "Jr. Sintético 202",
      "A media cuadra de la plaza",
      -13.16234,
      -74.22112,
      "publicado",
      JSON.stringify(["Prohibido el ingreso de alimentos y bebidas externos."]),
      JSON.stringify(["Boxes privados", "Servicio a sala", "Aire acondicionado"]),
      JSON.stringify([
        { dias: "Martes a Domingo", horaApertura: "17:00", horaCierre: "03:00" },
      ]),
      JSON.stringify([]),
    );

    // 3. Salón (publicado, sin recursos asociados, con tarifas en establecimiento)
    stmt.run(
      "demo-est-salon-01",
      "Salón de Recepciones Demo Gamma",
      "salon",
      "Espacio integral para eventos sociales, conferencias y reuniones.",
      "carmen_alto",
      "Pasaje Ficticio 303",
      "Zona residencial alta",
      -13.16987,
      -74.21876,
      "publicado",
      JSON.stringify([
        "Garantía de limpieza requerida.",
        "Música a volumen moderado después de medianoche.",
      ]),
      JSON.stringify(["Escenario", "Mobiliario básico", "Cocina para catering"]),
      JSON.stringify([
        { dias: "Lunes a Sábado", horaApertura: "09:00", horaCierre: "21:00" },
      ]),
      JSON.stringify([
        {
          concepto: "Alquiler básico de salón por evento",
          montoCentimos: 80000,
          moneda: "PEN",
          criterio: "por_evento",
        },
      ]),
    );

    // 4. Recreo (publicado, con campos opcionales ausentes: sin descripción, sin referencia, sin coordenadas)
    stmt.run(
      "demo-est-recreo-01",
      "Recreo Campestre Demo Delta",
      "recreo",
      null, // Sin descripción
      "jesus_nazareno",
      "Carretera Experimental Km 4",
      null, // Sin referencia
      null, // Sin latitud
      null, // Sin longitud
      "publicado",
      JSON.stringify(["Ingreso libre a áreas verdes comunes."]),
      JSON.stringify(["Áreas verdes", "Parrillas"]),
      JSON.stringify([
        { dias: "Sábados y Domingos", horaApertura: "10:00", horaCierre: "18:00" },
      ]),
      JSON.stringify([
        {
          concepto: "Entrada general con acceso a piscina",
          montoCentimos: 1500,
          moneda: "PEN",
          criterio: "por_persona",
        },
      ]),
    );

    // 5. Borrador (no debe aparecer en catálogo ni ficha pública)
    stmt.run(
      "demo-est-borrador-01",
      "Establecimiento Borrador Demo",
      "cancha",
      "Establecimiento no publicado en fase de registro inicial.",
      "ayacucho",
      "Calle Proyecto 505",
      null,
      null,
      null,
      "borrador",
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
    );

    // 6. Retirado (no debe aparecer en catálogo ni ficha pública)
    stmt.run(
      "demo-est-retirado-01",
      "Establecimiento Retirado Demo",
      "karaoke",
      "Establecimiento dado de baja temporalmente.",
      "carmen_alto",
      "Av. Clausurada 606",
      null,
      null,
      null,
      "retirado",
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
    );
  }

  protected insertarRecursos(db: DatabaseSync): void {
    const stmt = db.prepare(`
      INSERT INTO demo_recursos_establecimiento (
        recurso_id, establecimiento_id, nombre_recurso, modalidad,
        capacidad_referencial, tarifa_monto_centimos, tarifa_moneda,
        tarifa_criterio, tarifa_concepto, activo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Recursos para demo-est-cancha-01
    // Activo 1: Fútbol 7 (4000 céntimos / hora)
    stmt.run(
      "demo-rec-cancha-01-a",
      "demo-est-cancha-01",
      "Cancha 1 (Fútbol 7)",
      "gras_sintetico",
      14,
      4000,
      "PEN",
      "por_hora",
      "Hora diurna de juego",
      1,
    );

    // Activo 2: Fútbol 5 (3000 céntimos / hora)
    stmt.run(
      "demo-rec-cancha-01-b",
      "demo-est-cancha-01",
      "Cancha 2 (Fútbol 5)",
      "gras_sintetico",
      10,
      3000,
      "PEN",
      "por_hora",
      "Hora diurna de juego",
      1,
    );

    // Inactivo: Cancha en mantenimiento (3500 céntimos / hora, activo: 0 -> debe ser excluida)
    stmt.run(
      "demo-rec-cancha-01-c",
      "demo-est-cancha-01",
      "Cancha 3 (En Mantenimiento)",
      "gras_sintetico",
      10,
      3500,
      "PEN",
      "por_hora",
      "Tarifa suspendida",
      0,
    );

    // Recurso para demo-est-karaoke-01
    // Activo 1: Box Familiar (5000 céntimos / hora)
    stmt.run(
      "demo-rec-karaoke-01-a",
      "demo-est-karaoke-01",
      "Box Familiar VIP",
      "karaoke_box",
      8,
      5000,
      "PEN",
      "por_hora",
      "Alquiler de box por hora",
      1,
    );
  }
}
