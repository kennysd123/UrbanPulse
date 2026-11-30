import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import {
  AutorizacionPropietario,
  type EvidenciaTitularidad,
} from "../../../src/establecimientos/aplicacion/autorizacion-propietario.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import {
  DDL_TITULARIDAD_DEMO,
  RepositorioTitularidadDemoSql,
} from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import {
  DDL_IDENTIDAD_DEMO,
  RepositorioIdentidadDemoSql,
} from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

function preparar(t: TestContext) {
  const directorio = mkdtempSync(join(tmpdir(), "urbanpulse-titularidad-"));
  const ruta = join(directorio, "fixture.sqlite");
  const a = new DatabaseSync(ruta, { enableForeignKeyConstraints: false });
  const b = new DatabaseSync(ruta, { enableForeignKeyConstraints: false });
  t.after(() => {
    if (a.isOpen) a.close();
    b.close();
    rmSync(directorio, { recursive: true, force: true });
  });

  a.exec(DDL_ESTABLECIMIENTOS);
  a.exec(DDL_IDENTIDAD_DEMO);
  a.exec(DDL_TITULARIDAD_DEMO);
  a.exec(`
    INSERT INTO demo_usuarios VALUES ('a', 1), ('b', 1), ('c', 1), ('d', 0);
    INSERT INTO demo_usuarios_roles VALUES
      ('a', 'propietario'), ('b', 'propietario'), ('c', 'cliente'), ('d', 'propietario');
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
    VALUES ('e1', 'Propio 1', 'cancha', 'ayacucho', 'Av. de prueba', 'publicado'),
      ('e2', 'Propio 2', 'karaoke', 'ayacucho', 'Av. de prueba', 'borrador'),
      ('legado', 'Legado público', 'cancha', 'ayacucho', 'Av. de prueba', 'publicado');
    CREATE TABLE efecto_fixture (establecimiento_id TEXT NOT NULL);
  `);
  const operador = { autoridad: Symbol("operador designado"), autor: "operador-sintetico" };
  const repoUsuarios = new RepositorioIdentidadDemoSql(a);
  const servicio = new ServicioIdentidadDemo(repoUsuarios, operador.autoridad, () => 2_000);
  const repoB = new RepositorioIdentidadDemoSql(b);
  const repo = new RepositorioTitularidadDemoSql(a, (conexion) => {
    repoUsuarios.verificarParticipacion(conexion);
    return servicio;
  });
  const politica = new AutorizacionPropietario(
    servicio, repo, repo, operador, () => true, () => 2_000,
  );

  return { a, b, operador, repo, repoB, servicio, politica };
}

function evidencia(establecimientoId: string, titularId: string): EvidenciaTitularidad {
  return { establecimientoId, titularId, referencia: "acta-fixture", origen: "registro-sintetico" };
}

test("T01: operador designado asigna dos establecimientos con evidencia y autor trazables", (t) => {
  const { a, b, operador, politica, repo } = preparar(t);
  const antes = a.prepare("SELECT * FROM demo_establecimientos ORDER BY establecimiento_id").all();
  for (const id of ["e1", "e2"]) {
    assert.equal(politica.asignarInicial(operador.autoridad, id, "a", evidencia(id, "a")), "asignada");
    assert.equal(repo.buscarPropio(id, "a")?.establecimientoId, id);
  }
  const vinculos = b.prepare("SELECT * FROM demo_establecimientos_titularidad ORDER BY establecimiento_id").all();
  assert.deepEqual(vinculos.map((fila) => ({ ...fila })), ["e1", "e2"].map((id) => ({
    establecimiento_id: id, titular_id: "a", referencia: "acta-fixture", origen: "registro-sintetico",
    autor: "operador-sintetico", fecha: 2_000,
  })));
  assert.deepEqual(a.prepare("SELECT * FROM demo_establecimientos ORDER BY establecimiento_id").all(), antes);
  assert.equal(repo.buscarPropio("legado", "a"), undefined);
  assert.equal(a.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.equal(b.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
});

test("T02: rechaza operador ajeno, evidencia contradictoria o insuficiente y destinatarios inelegibles", (t) => {
  const { a, operador, politica } = preparar(t);
  assert.equal(politica.asignarInicial(Symbol("otro"), "e1", "a", evidencia("e1", "a")), "denegada");
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", evidencia("e1", "b")), "denegada");
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", evidencia("e2", "a")), "denegada");
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", {
    ...evidencia("e1", "a"), referencia: "",
  }), "denegada");
  for (const titular of ["sin-cuenta", "c", "d"]) {
    assert.equal(politica.asignarInicial(operador.autoridad, "e1", titular, evidencia("e1", titular)), "denegada");
  }
  assert.equal(politica.asignarInicial(operador.autoridad, "sin-establecimiento", "a",
    evidencia("sin-establecimiento", "a")), "denegada");
  assert.equal(a.prepare("SELECT count(*) AS total FROM demo_establecimientos_titularidad").get()?.total, 0);
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", evidencia("e1", "a")), "asignada");
  const original = a.prepare("SELECT * FROM demo_establecimientos_titularidad").all();
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "b", evidencia("e1", "b")), "denegada");
  assert.deepEqual(a.prepare("SELECT * FROM demo_establecimientos_titularidad").all(), original);
  assert.throws(() => a.exec("DELETE FROM demo_establecimientos WHERE establecimiento_id = 'e1'"));
});

test("T02: no escribe cuando la elegibilidad participa en otra conexión o fallan las claves foráneas", (t) => {
  const { a, operador, servicio, repoB, politica } = preparar(t);
  const desconectado = new RepositorioTitularidadDemoSql(a, (conexion) => {
    repoB.verificarParticipacion(conexion);
    return servicio;
  });
  const alternativa = new AutorizacionPropietario(
    servicio, desconectado, desconectado, operador, () => true,
  );
  assert.equal(alternativa.asignarInicial(operador.autoridad, "e1", "a", evidencia("e1", "a")),
    "fallo-tecnico");
  assert.equal(a.isTransaction, false);
  a.exec("PRAGMA foreign_keys = OFF");
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", evidencia("e1", "a")), "fallo-tecnico");
  assert.equal(a.prepare("SELECT count(*) AS total FROM demo_establecimientos_titularidad").get()?.total, 0);
});

test("P03: revalida en la transacción, confirma un efecto, revierte el fallo y reacredita tras contención", (t) => {
  const { a, b, operador, politica, servicio } = preparar(t);
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", evidencia("e1", "a")), "asignada");
  const emision = servicio.emitir(operador.autoridad, "a");
  assert.equal(emision.estado, "emitida");
  if (emision.estado !== "emitida") throw new Error("Falta la credencial de prueba");

  const solicitud = {
    credencial: emision.credencial,
    operacion: "escribir" as const,
    leerIdentificador: () => "e1",
    validarContenido: () => true,
  };
  const autorizar = () => {
    const permiso = politica.autorizar(solicitud);
    assert.equal(permiso.estado, "permitida");
    if (permiso.estado !== "permitida") throw new Error("Autorización preliminar de prueba ausente");
    return permiso;
  };
  const efecto = () => {
    assert.equal(a.isTransaction, true);
    a.exec("INSERT INTO efecto_fixture VALUES ('e1')");
    return undefined;
  };
  const total = () => b.prepare("SELECT count(*) AS total FROM efecto_fixture").get()?.total;

  const preliminar = autorizar();
  b.exec("UPDATE demo_establecimientos_titularidad SET titular_id = 'b' WHERE establecimiento_id = 'e1'");
  assert.equal(politica.ejecutarEfectoAutorizado(preliminar, efecto), "no-encontrada");
  assert.equal(total(), 0);

  b.exec("UPDATE demo_establecimientos_titularidad SET titular_id = 'a' WHERE establecimiento_id = 'e1'");
  const vigente = autorizar();
  assert.equal(politica.ejecutarEfectoAutorizado({ ...vigente }, efecto), "prohibida");
  assert.equal(total(), 0);
  assert.equal(politica.ejecutarEfectoAutorizado(vigente, efecto), "ejecutado");
  assert.equal(total(), 1);

  assert.equal(politica.ejecutarEfectoAutorizado(autorizar(), () => {
    efecto();
    throw new Error("Fallo de fixture después de preparar el efecto");
  }), "fallo-tecnico");
  assert.equal(total(), 1);
  assert.equal(a.isTransaction, false);

  const previoAContencion = autorizar();
  b.exec("BEGIN IMMEDIATE");
  try {
    b.exec("UPDATE demo_establecimientos_titularidad SET titular_id = 'b' WHERE establecimiento_id = 'e1'");
    assert.equal(politica.ejecutarEfectoAutorizado(previoAContencion, efecto), "fallo-tecnico");
    assert.equal(a.isTransaction, false);
    assert.equal(total(), 1);
    b.exec("COMMIT");
  } finally {
    if (b.isTransaction) b.exec("ROLLBACK");
  }
  assert.equal(politica.ejecutarEfectoAutorizado(previoAContencion, efecto), "no-encontrada");
  assert.equal(total(), 1);
});

test("H01/X05: un rollback fallido cierra la conexión compartida sin confirmar el efecto", (t) => {
  const { a, b, operador, repo, repoB, servicio, politica } = preparar(t);
  assert.equal(politica.asignarInicial(operador.autoridad, "e1", "a", evidencia("e1", "a")), "asignada");
  const emision = servicio.emitir(operador.autoridad, "a");
  assert.equal(emision.estado, "emitida");
  if (emision.estado !== "emitida") throw new Error("Falta la credencial de prueba");

  const solicitud = {
    credencial: emision.credencial,
    operacion: "escribir" as const,
    leerIdentificador: () => "e1",
    validarContenido: () => true,
  };
  const permiso = politica.autorizar(solicitud);
  assert.equal(permiso.estado, "permitida");
  if (permiso.estado !== "permitida") throw new Error("Falta la autorización de prueba");

  const confirmar = a.prepare("COMMIT");
  const exec = a.exec.bind(a);
  let rollbackIntentado = false;
  t.mock.method(a, "exec", (sql: string) => {
    if (sql === "ROLLBACK") {
      rollbackIntentado = true;
      throw new Error("Detalle de rollback inyectado");
    }
    return exec(sql);
  });

  assert.equal(politica.ejecutarEfectoAutorizado(permiso, () => {
    a.exec("INSERT INTO efecto_fixture VALUES ('e1')");
    throw new Error("Detalle de operación inyectado");
  }), "fallo-tecnico");
  assert.equal(rollbackIntentado, true);
  assert.equal(a.isOpen, false);
  assert.throws(() => confirmar.run());
  assert.equal(b.prepare("SELECT count(*) AS total FROM efecto_fixture").get()?.total, 0);

  assert.deepEqual(servicio.resolverPrincipal(emision.credencial), { estado: "fallo-tecnico" });
  assert.deepEqual(servicio.emitir(operador.autoridad, "a"), { estado: "fallo-tecnico" });
  assert.throws(() => repo.buscarPropio("e1", "a"));
  assert.equal(politica.asignarInicial(operador.autoridad, "e2", "a", evidencia("e2", "a")), "fallo-tecnico");
  let efectoReintentado = false;
  assert.equal(politica.ejecutarEfectoAutorizado(permiso, () => {
    efectoReintentado = true;
    return undefined;
  }), "fallo-tecnico");
  assert.equal(efectoReintentado, false);

  const identidadSana = new ServicioIdentidadDemo(repoB, operador.autoridad, () => 2_000);
  const repoSano = new RepositorioTitularidadDemoSql(b, (conexion) => {
    repoB.verificarParticipacion(conexion);
    return identidadSana;
  });
  const politicaSana = new AutorizacionPropietario(identidadSana, repoSano, repoSano, operador, () => true);
  assert.equal(politicaSana.autorizar(solicitud).estado, "permitida");
  assert.equal(politicaSana.asignarInicial(operador.autoridad, "e2", "b", evidencia("e2", "b")), "asignada");
  assert.equal(repoSano.buscarPropio("e2", "b")?.establecimientoId, "e2");
});

test("H01: un COMMIT fallido revierte la escritura y conserva la conexión sana", (t) => {
  const { a, b, repo } = preparar(t);
  a.exec(`
    CREATE TABLE padre_fixture (id TEXT PRIMARY KEY);
    CREATE TABLE hijo_fixture (
      padre_id TEXT REFERENCES padre_fixture(id) DEFERRABLE INITIALLY DEFERRED
    );
  `);
  let escrituraPreparada = false;
  assert.throws(() => repo.ejecutar(() => {
    a.exec("INSERT INTO hijo_fixture VALUES ('sin-padre')");
    escrituraPreparada = true;
    return "fin";
  }), { message: "Unidad de trabajo de titularidad no disponible" });
  assert.equal(escrituraPreparada, true);
  assert.equal(a.isOpen, true);
  assert.equal(a.isTransaction, false);
  assert.equal(b.prepare("SELECT count(*) AS total FROM hijo_fixture").get()?.total, 0);
  assert.equal(repo.ejecutar(() => {
    a.exec("INSERT INTO padre_fixture VALUES ('presente'); INSERT INTO hijo_fixture VALUES ('presente')");
    return "fin";
  }), "fin");
  assert.equal(b.prepare("SELECT count(*) AS total FROM hijo_fixture").get()?.total, 1);
});
