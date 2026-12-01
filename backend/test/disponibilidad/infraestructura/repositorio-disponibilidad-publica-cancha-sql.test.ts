import assert from "node:assert/strict";
import { test } from "node:test";
import { consultarDisponibilidadPublicaCancha } from "../../../src/disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.js";
import { RepositorioDisponibilidadPublicaCanchaSql } from "../../../src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.js";
import { abrirBaseDisponibilidadDemo, CANCHA_DEMO, FECHA_DEMO } from "./fixture-disponibilidad-publica.js";

for (const modo of ["WAL", "DELETE"] as const) {
  test(`usa una instantánea sin escrituras en modo ${modo}`, async t => {
    const { inicial, abrir } = abrirBaseDisponibilidadDemo(t);
    inicial.exec(`PRAGMA journal_mode = ${modo};`);
    const lectura = abrir();
    const escritor = abrir();
    const cambiarHorario = () => escritor.exec(`
      UPDATE demo_bloques_configurados_cancha SET inicio_minuto = 450
      WHERE bloque_id = 'interno-manana';
      UPDATE demo_bloques_configurados_cancha SET fin_minuto = 90
      WHERE bloque_id = 'interno-noche';
    `);
    let intentos = 0;
    const repo = new RepositorioDisponibilidadPublicaCanchaSql(lectura, () => {
      intentos++;
      if (modo === "WAL") cambiarHorario();
      else assert.throws(cambiarHorario, /database is locked/i);
    });
    const primera = await consultarDisponibilidadPublicaCancha(CANCHA_DEMO, FECHA_DEMO, repo);
    assert.equal(intentos, 1);
    assert.equal(primera.tipo, "consultada");
    if (primera.tipo !== "consultada") return;
    assert.equal(primera.dato.bloques[0].inicio.hora.minuto, 0);
    assert.equal(primera.dato.bloques[2].fin.hora.minuto, 0);
    assert.equal(lectura.isTransaction, false);
    assert.equal(lectura.prepare("SELECT total_changes() AS total").get()?.total, 0);

    if (modo === "DELETE") cambiarHorario();
    const segunda = await consultarDisponibilidadPublicaCancha(
      CANCHA_DEMO, FECHA_DEMO, new RepositorioDisponibilidadPublicaCanchaSql(lectura),
    );
    assert.equal(segunda.tipo, "consultada");
    if (segunda.tipo !== "consultada") return;
    assert.equal(segunda.dato.bloques[0].inicio.hora.minuto, 30);
    assert.equal(segunda.dato.bloques[2].fin.hora.minuto, 30);
  });
}

test("las concesiones retiradas o fuera de vigencia impiden acreditar la configuración", async t => {
  const { inicial } = abrirBaseDisponibilidadDemo(t);
  const repo = new RepositorioDisponibilidadPublicaCanchaSql(inicial);
  inicial.exec("UPDATE demo_testigos_identidad_sinteticos SET vigencia_estado = 'retirado'");
  const evaluada = await consultarDisponibilidadPublicaCancha(CANCHA_DEMO, FECHA_DEMO, repo);
  assert.equal(evaluada.tipo, "consultada");
  if (evaluada.tipo !== "consultada") return;
  assert.equal(evaluada.dato.estadoConfiguracion, "no-determinable");
  assert.deepEqual(evaluada.dato.bloques, []);
});
