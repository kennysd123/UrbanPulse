import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { EditarBorradorPropietarioDemo } from "../../../src/establecimientos/aplicacion/editar-borrador-propietario-demo.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import type { BorradorRegistrado } from "../../../src/establecimientos/aplicacion/registrar-establecimiento-demo.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import {
  DDL_TITULARIDAD_DEMO, RepositorioTitularidadDemoSql,
} from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import {
  DDL_IDENTIDAD_DEMO, RepositorioIdentidadDemoSql,
} from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

const dato: BorradorRegistrado = {
  establecimientoId: "demo-est-fixture", estadoPublicacion: "borrador",
  nombrePublico: "Cancha sintética", categoria: "cancha",
  ubicacion: { distrito: "ayacucho", direccionCivil: "Av. Demostración 101" },
};

function preparar(t: TestContext) {
  const carpeta = mkdtempSync(join(tmpdir(), "urbanpulse-registro-"));
  const ruta = join(carpeta, "fixture.sqlite");
  const escritura = new DatabaseSync(ruta);
  const observador = new DatabaseSync(ruta);
  t.after(() => {
    if (escritura.isOpen) escritura.close();
    observador.close();
    rmSync(carpeta, { recursive: true, force: true });
  });
  escritura.exec(DDL_ESTABLECIMIENTOS + DDL_IDENTIDAD_DEMO + DDL_TITULARIDAD_DEMO);
  escritura.exec(`
    INSERT INTO demo_usuarios VALUES ('propietario-fixture', 1), ('cliente-fixture', 1);
    INSERT INTO demo_usuarios_roles VALUES
      ('propietario-fixture', 'propietario'), ('cliente-fixture', 'cliente');
  `);
  const usuarios = new RepositorioIdentidadDemoSql(escritura);
  const repositorio = new RepositorioTitularidadDemoSql(escritura, (conexion) => {
    usuarios.verificarParticipacion(conexion);
    return usuarios;
  });
  const contar = () => [
    observador.prepare("SELECT count(*) AS n FROM demo_establecimientos").get()?.n,
    observador.prepare("SELECT count(*) AS n FROM demo_establecimientos_titularidad").get()?.n,
  ];
  return { escritura, observador, usuarios, repositorio, contar };
}

test("H02/R03: confirma un borrador y su evidencia juntos; colisión e inelegibilidad preservan el estado", (t) => {
  const { repositorio, observador, contar } = preparar(t);
  assert.equal(repositorio.registrarBorrador(dato, "cliente-fixture", 123), "prohibida");
  assert.deepEqual(contar(), [0, 0]);
  assert.equal(repositorio.registrarBorrador(dato, "propietario-fixture", 123), "registrado");
  assert.deepEqual(contar(), [1, 1]);
  const fila = observador.prepare(`
    SELECT e.estado_publicacion, v.titular_id, v.autor, v.origen, v.referencia, v.fecha
    FROM demo_establecimientos e JOIN demo_establecimientos_titularidad v USING (establecimiento_id)
  `).get();
  assert.deepEqual({ ...fila }, {
    estado_publicacion: "borrador", titular_id: "propietario-fixture", autor: "propietario-fixture",
    origen: "registro-propietario-demo", referencia: "registro:demo-est-fixture", fecha: 123,
  });
  assert.equal(repositorio.registrarBorrador(dato, "propietario-fixture", 124), "id-duplicado");
  assert.deepEqual(contar(), [1, 1]);
  assert.equal(observador.prepare("SELECT fecha FROM demo_establecimientos_titularidad").get()?.fecha, 123);
});

test("H02/R08: rechaza conexión externa y participación sin unidad activa antes de escribir", (t) => {
  const { escritura, observador, usuarios, contar } = preparar(t);
  const externo = new RepositorioIdentidadDemoSql(observador);
  const repositorio = new RepositorioTitularidadDemoSql(escritura, (conexion) => {
    externo.verificarParticipacion(conexion);
    return externo;
  });
  assert.throws(() => usuarios.verificarParticipacion(escritura));
  const prepararConsulta = escritura.prepare.bind(escritura);
  let escriturasPreparadas = 0;
  t.mock.method(escritura, "prepare", (sql: string) => {
    if (/^\s*INSERT INTO demo_establecimientos/u.test(sql)) escriturasPreparadas++;
    return prepararConsulta(sql);
  });
  assert.throws(() => repositorio.registrarBorrador(dato, "propietario-fixture", 123));
  assert.equal(escriturasPreparadas, 0);
  assert.deepEqual(contar(), [0, 0]);
});

const rechazarVinculo = `
  CREATE TRIGGER falla_vinculo BEFORE INSERT ON demo_establecimientos_titularidad
  WHEN EXISTS (SELECT 1 FROM demo_establecimientos WHERE establecimiento_id = NEW.establecimiento_id)
  BEGIN SELECT RAISE(ABORT, 'detalle privado de fixture'); END;
`;

test("H02/R07: revierte un borrador preparado ante fallo de vínculo o de COMMIT", (t) => {
  const { escritura, repositorio, contar } = preparar(t);
  escritura.exec(rechazarVinculo);
  assert.throws(() => repositorio.registrarBorrador(dato, "propietario-fixture", 123),
    { message: "Unidad de trabajo de titularidad no disponible" });
  assert.deepEqual(contar(), [0, 0]);
  assert.equal(escritura.isTransaction, false);
  escritura.exec(`
    DROP TRIGGER falla_vinculo;
    CREATE TABLE padre_fixture (id TEXT PRIMARY KEY);
    CREATE TABLE hijo_fixture (
      id TEXT REFERENCES padre_fixture(id) DEFERRABLE INITIALLY DEFERRED
    );
    CREATE TRIGGER falla_commit AFTER INSERT ON demo_establecimientos_titularidad
    BEGIN INSERT INTO hijo_fixture VALUES ('sin-padre'); END;
  `);
  assert.throws(() => repositorio.registrarBorrador(dato, "propietario-fixture", 123),
    { message: "Unidad de trabajo de titularidad no disponible" });
  assert.deepEqual(contar(), [0, 0]);
  assert.equal(escritura.isTransaction, false);
  assert.equal(escritura.isOpen, true);
});

test("H01/R09: un rollback fallido cierra la conexión después del borrador preparado", (t) => {
  const { escritura, observador, usuarios, repositorio, contar } = preparar(t);
  escritura.exec(rechazarVinculo);
  const confirmar = escritura.prepare("COMMIT");
  const exec = escritura.exec.bind(escritura);
  let rollback = false;
  let borradorPreparado = false;
  t.mock.method(escritura, "exec", (sql: string) => {
    if (sql === "ROLLBACK") {
      rollback = true;
      const fila = escritura.prepare("SELECT 1 AS existe FROM demo_establecimientos WHERE establecimiento_id = ?")
        .get(dato.establecimientoId);
      borradorPreparado = fila?.existe === 1;
      throw new Error("rollback simulado");
    }
    return exec(sql);
  });
  assert.throws(() => repositorio.registrarBorrador(dato, "propietario-fixture", 123),
    { message: "Unidad de trabajo de titularidad no disponible" });
  assert.equal(rollback, true);
  assert.equal(borradorPreparado, true);
  assert.equal(escritura.isOpen, false);
  assert.throws(() => confirmar.run());
  assert.throws(() => usuarios.esPropietarioElegible("propietario-fixture"));
  assert.throws(() => repositorio.buscarPropio(dato.establecimientoId, "propietario-fixture"));
  assert.deepEqual(contar(), [0, 0]);
  assert.equal(observador.isOpen, true);
});

test("E04: revalida elegibilidad, titularidad y estado si cambian después de autorizar el borrador", async (t) => {
  const { observador, usuarios, repositorio } = preparar(t);
  const titular = "propietario-fixture";
  assert.equal(repositorio.registrarBorrador(dato, titular, 123), "registrado");
  const operador = Symbol("credencial sintética para edición");
  const identidad = new ServicioIdentidadDemo(usuarios, operador);
  const credencial = identidad.emitir(operador, titular);
  assert.ok(credencial.estado === "emitida");
  const editor = new EditarBorradorPropietarioDemo(identidad, repositorio, () => true);
  const casos = [
    ["UPDATE demo_establecimientos_titularidad SET titular_id='cliente-fixture'",
      "UPDATE demo_establecimientos_titularidad SET titular_id='propietario-fixture'", "no-encontrada"],
    ["UPDATE demo_establecimientos SET estado_publicacion='publicado'",
      "UPDATE demo_establecimientos SET estado_publicacion='borrador'", "no-encontrada"],
    ["DELETE FROM demo_usuarios_roles WHERE usuario_id='propietario-fixture'",
      "INSERT INTO demo_usuarios_roles VALUES ('propietario-fixture', 'propietario')", "prohibida"],
  ];
  for (const [alterar, restaurar, estado] of casos) {
    const resultado = await editor.editar(credencial.credencial, () => dato.establecimientoId, async () => {
      // El cuerpo se solicita después del control preliminar, sin mantener abierta la transacción.
      observador.exec(alterar);
      return { estado: "recibida", contenido: { nombrePublico: "Edición obsoleta" } };
    });
    assert.deepEqual(resultado, { estado });
    assert.equal(observador.prepare("SELECT nombre_publico FROM demo_establecimientos").get()?.nombre_publico, dato.nombrePublico);
    observador.exec(restaurar);
  }
});
