import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consultarDisponibilidadPublicaCancha, type PuertoLecturaPublicaCancha,
} from "../../../src/disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.js";
import type { PaqueteEvidencias } from "../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js";
import type { EntradaPeriodo, ExtremoCompleto } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";
import { crearPaqueteBase } from "../dominio/evaluar-disponibilidad-cancha.test.js";

test("valida identificador y fecha gregoriana antes de leer", async () => {
  const puerto: PuertoLecturaPublicaCancha = { async leer() { throw new Error("No debe leer"); } };
  for (const id of ["", "a".repeat(65), "barra/oculta", "cancha\n"]) {
    assert.equal((await consultarDisponibilidadPublicaCancha(id, "2028-02-29", puerto)).tipo, "identificador-invalido");
  }
  for (const fecha of ["2025-02-29", "2028-2-29", "0000-02-29", "2028-02-29\n"]) {
    assert.equal((await consultarDisponibilidadPublicaCancha("C1", fecha, puerto)).tipo, "parametros-invalidos");
  }
});

test("D2 acreditada por el puerto permite el dictamen informativo y omite datos internos", async () => {
  const { entrada, paquete } = crearPaqueteBase();
  const recibido: PaqueteEvidencias<EntradaPeriodo> = JSON.parse(JSON.stringify(paquete, (_, valor) =>
    valor?.estado === "valido" && valor.periodo
      ? { inicio: valor.periodo.inicio, fin: valor.periodo.fin, referencia: entrada.periodoSeleccionado.referencia }
      : valor));
  const inicio = entrada.periodoSeleccionado.inicio as ExtremoCompleto;
  const fin = entrada.periodoSeleccionado.fin as ExtremoCompleto;
  let lecturas = 0;
  let paquetes = 0;
  const puerto: PuertoLecturaPublicaCancha = {
    async leer(recursoId, fecha) {
      lecturas++;
      assert.equal(recursoId, entrada.recursoId);
      assert.deepEqual(fecha, entrada.fecha);
      return {
        tipo: "cancha-publicada", establecimientoId: "est-publico",
        configuracion: { tipo: "configuracion-registrada", revision: entrada.bloque.revisionSeleccionada, bloques: [
          { bloqueId: entrada.bloque.bloqueId, inicio, fin, referencia: REFERENCIA_FUNCIONAL },
        ] },
        evidencias: { async obtener() { paquetes++; return { tipo: "obtenida", paquete: recibido }; } },
      };
    },
  };
  const resultado = await consultarDisponibilidadPublicaCancha(entrada.recursoId, "2026-11-18", puerto);
  assert.equal(lecturas, 1);
  assert.equal(paquetes, 1);
  assert.equal(resultado.tipo, "consultada");
  if (resultado.tipo !== "consultada") return;
  assert.deepEqual(resultado.dato.bloques, [{ inicio, fin, resultado: "compatible-segun-evidencia" }]);
  assert.equal(resultado.dato.resumen.compatiblesSegunEvidencia, 1);
  assert.equal(resultado.dato.garantiaReserva, false);
  assert.equal(resultado.dato.retencionCreada, false);
});
