import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { consultarBloquesConfiguradosCancha } from "../../../src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.js";
import {
  DDL_BLOQUES_CONFIGURADOS_CANCHA,
  RepositorioBloquesConfiguradosCanchaSql,
} from "../../../src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";

const fechaIso = "2028-02-29";
const fechaSiguienteIso = "2028-03-01";
const fecha = { anio: 2028, mes: 2, dia: 29 };
const fechaSiguiente = { anio: 2028, mes: 3, dia: 1 };
const entrada = { recursoId: "cancha-1", fecha };

function crearBase(t: TestContext): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(DDL_ESTABLECIMIENTOS);
  db.exec(`
    INSERT INTO demo_establecimientos (
      establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, horarios_json
    ) VALUES ('est-1', 'Demo', 'cancha', 'ayacucho', 'Centro', '["Atención 09:00 a 18:00"]');

    INSERT INTO demo_recursos_establecimiento (
      recurso_id, establecimiento_id, nombre_recurso, modalidad, activo
    ) VALUES
      ('cancha-1', 'est-1', 'Cancha 1', 'gras_sintetico', 1),
      ('cancha-2', 'est-1', 'Cancha 2', 'gras_sintetico', 0),
      ('karaoke-1', 'est-1', 'Sala 1', 'karaoke_box', 1);
  `);
  return db;
}

function crearConfiguraciones(db: DatabaseSync): void {
  db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
}

function registrarRevision(db: DatabaseSync, recursoId: string, dia: string, revision: string): void {
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(recursoId, dia, revision);
}

function insertarBloque(
  db: DatabaseSync,
  bloqueId: string,
  inicio: number,
  fin: number,
  opciones: { recursoId?: string; dia?: string; revision?: string; fechaFin?: string } = {},
): void {
  const { recursoId = "cancha-1", dia = fechaIso, revision = "r1", fechaFin = dia } = opciones;
  db.prepare("INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(recursoId, dia, revision, bloqueId, inicio, fechaFin, fin);
}

test("el esquema aditivo habilita claves foráneas y conserva los recursos existentes", (t) => {
  const db = crearBase(t);
  const recursosAntes = db.prepare("SELECT * FROM demo_recursos_establecimiento ORDER BY recurso_id").all();
  db.exec("PRAGMA foreign_keys = OFF");
  crearConfiguraciones(db);
  crearConfiguraciones(db);
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.deepEqual(db.prepare("SELECT * FROM demo_recursos_establecimiento ORDER BY recurso_id").all(), recursosAntes);

  assert.throws(() => registrarRevision(db, "ajeno", fechaIso, "r1"), /FOREIGN KEY/);
  assert.throws(() => insertarBloque(db, "b1", 540, 600), /FOREIGN KEY/);
  registrarRevision(db, "cancha-1", fechaIso, "r1");
  assert.throws(() => registrarRevision(db, "cancha-1", fechaIso, "r1"), /UNIQUE/);
  insertarBloque(db, "b1", 540, 600);
  assert.throws(() => insertarBloque(db, "b1", 540, 600), /UNIQUE/);
  assert.throws(() => insertarBloque(db, "b1", 600, 660, { revision: "r2" }), /FOREIGN KEY/);
  registrarRevision(db, "cancha-1", fechaIso, "r2");
  insertarBloque(db, "b1", 600, 660, { revision: "r2" });

  assert.throws(() => db.exec("DELETE FROM demo_configuraciones_cancha"), /FOREIGN KEY/);
  assert.throws(() => db.exec("DELETE FROM demo_recursos_establecimiento WHERE recurso_id = 'cancha-1'"), /FOREIGN KEY/);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("el esquema rechaza minutos, extremos e identidades inválidos", (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-1", fechaIso, "r1");
  for (const [inicio, fin] of [[-1, 600], [540, 1440], [540.5, 600], [540, 540], [600, 540]]) {
    assert.throws(() => insertarBloque(db, "b1", inicio, fin), /CHECK/);
  }
  assert.throws(() => insertarBloque(db, " ", 540, 600), /CHECK/);
  assert.throws(() => insertarBloque(db, "b1", 540, 600, { fechaFin: "2028-2-29" }), /CHECK/);
  assert.throws(() => insertarBloque(db, "b1", 540, 600, { fechaFin: "2028-02-28" }), /CHECK/);
  assert.throws(() => registrarRevision(db, "cancha-1", fechaIso, ""), /CHECK/);
  assert.throws(() => registrarRevision(db, "cancha-1", "2028-2-29", "r2"), /CHECK/);
});

test("Horario comercial sin revisión: la consulta devuelve ausencia y no escribe", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-2", fechaIso, "ajena");
  registrarRevision(db, "cancha-1", fechaSiguienteIso, "otra-fecha");
  const cambiosAntes = db.prepare("SELECT total_changes() AS cambios").get()?.cambios;
  db.exec("PRAGMA query_only = ON");
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);

  assert.deepEqual(await consultarBloquesConfiguradosCancha(entrada, repositorio), { tipo: "configuracion-ausente" });
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha({ ...entrada, fecha: fechaSiguiente }, repositorio),
    { tipo: "configuracion-registrada", revision: "otra-fecha", bloques: [] },
  );
  assert.equal(db.prepare("SELECT total_changes() AS cambios").get()?.cambios, cambiosAntes);
});

test("Configuración registrada de una cancha inactiva: conserva identidad y estado", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-2", fechaIso, "r-inactiva");
  insertarBloque(db, "b1", 540, 600, { recursoId: "cancha-2", revision: "r-inactiva" });
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);

  assert.deepEqual(
    await consultarBloquesConfiguradosCancha({ recursoId: "cancha-2", fecha }, repositorio),
    {
      tipo: "configuracion-registrada",
      revision: "r-inactiva",
      bloques: [{
        bloqueId: "b1",
        inicio: { fecha, hora: { hora: 9, minuto: 0 } },
        fin: { fecha, hora: { hora: 10, minuto: 0 } },
        referencia: "America/Lima",
      }],
    },
  );
  assert.equal(db.prepare("SELECT activo FROM demo_recursos_establecimiento WHERE recurso_id = ?").get("cancha-2")?.activo, 0);
});

test("Identidad y modalidad: usa ID exacto y excluye un karaoke con configuración", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "karaoke-1", fechaIso, "r1");
  insertarBloque(db, "b1", 540, 600, { recursoId: "karaoke-1" });
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);

  for (const recursoId of ["CANCHA-1", " cancha-1 ", "inexistente"]) {
    assert.deepEqual(
      await consultarBloquesConfiguradosCancha({ recursoId, fecha }, repositorio),
      { tipo: "recurso-inexistente" },
    );
  }
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha({ recursoId: "karaoke-1", fecha }, repositorio),
    { tipo: "modalidad-fuera-de-alcance" },
  );
});

test("Dos revisiones registradas: evita elegir o mezclar incluso con IDs de bloque repetidos", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-1", fechaIso, "r1");
  registrarRevision(db, "cancha-1", fechaIso, "r2");
  insertarBloque(db, "b1", 540, 600);
  db.exec("PRAGMA ignore_check_constraints = ON");
  db.prepare("UPDATE demo_bloques_configurados_cancha SET inicio_minuto = ?").run(9007199254740992n);
  db.exec("PRAGMA ignore_check_constraints = OFF");
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);
  assert.deepEqual(await consultarBloquesConfiguradosCancha(entrada, repositorio), { tipo: "multiples-revisiones" });
  insertarBloque(db, "b1", 660, 720, { revision: "r2" });
  assert.deepEqual(await consultarBloquesConfiguradosCancha(entrada, repositorio), { tipo: "multiples-revisiones" });
});

test("Bloques exactos junto a medianoche: preserva orden, duraciones y extremos", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-1", fechaIso, "r1");
  registrarRevision(db, "cancha-2", fechaIso, "r1");
  registrarRevision(db, "cancha-1", fechaSiguienteIso, "r1");
  insertarBloque(db, "ajeno-recurso", 540, 600, { recursoId: "cancha-2" });
  insertarBloque(db, "ajeno-fecha", 540, 600, { dia: fechaSiguienteIso });
  insertarBloque(db, "madrugada", 1380, 30, { fechaFin: fechaSiguienteIso });
  insertarBloque(db, "noche", 1320, 1380);
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);

  assert.deepEqual(await consultarBloquesConfiguradosCancha(entrada, repositorio), {
    tipo: "configuracion-registrada",
    revision: "r1",
    bloques: [
      {
        bloqueId: "noche",
        inicio: { fecha, hora: { hora: 22, minuto: 0 } },
        fin: { fecha, hora: { hora: 23, minuto: 0 } },
        referencia: "America/Lima",
      },
      {
        bloqueId: "madrugada",
        inicio: { fecha, hora: { hora: 23, minuto: 0 } },
        fin: { fecha: fechaSiguiente, hora: { hora: 0, minuto: 30 } },
        referencia: "America/Lima",
      },
    ],
  });
});

test("Empate de inicio: ordena por ID binario y conserva solapamientos", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-1", fechaIso, "r1");
  insertarBloque(db, "a", 540, 600);
  insertarBloque(db, "Z", 540, 660);
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);
  const resultado = await consultarBloquesConfiguradosCancha(entrada, repositorio);

  assert.equal(resultado.tipo, "configuracion-registrada");
  assert.deepEqual(resultado.bloques.map(({ bloqueId, fin }) => [bloqueId, fin.hora.hora]), [["Z", 11], ["a", 10]]);
});

test("Fuente inaccesible: esquema sin preparar devuelve fallo de lectura", async (t) => {
  const db = crearBase(t);
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, repositorio),
    { tipo: "fallo-tecnico", causa: "lectura-fallida" },
  );
});

test("Configuración inconsistente: fecha final no gregoriana devuelve fallo de datos", async (t) => {
  const db = crearBase(t);
  crearConfiguraciones(db);
  registrarRevision(db, "cancha-1", fechaIso, "r1");
  insertarBloque(db, "valido", 540, 600);
  insertarBloque(db, "invalido", 660, 720, { fechaFin: "2028-02-30" });
  const repositorio = new RepositorioBloquesConfiguradosCanchaSql(db);
  assert.deepEqual(
    await consultarBloquesConfiguradosCancha(entrada, repositorio),
    { tipo: "fallo-tecnico", causa: "datos-invalidos" },
  );
});
