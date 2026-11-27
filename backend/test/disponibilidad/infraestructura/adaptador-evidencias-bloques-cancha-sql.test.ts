import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { consultarDisponibilidadCancha } from "../../../src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.js";
import type {
  LecturaBloquesCancha,
  PuertoLecturaBloquesCancha,
} from "../../../src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.js";
import type { EntradaEvaluacionCancha } from "../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";
import { AdaptadorEvidenciasBloquesCanchaSql } from "../../../src/disponibilidad/infraestructura/adaptador-evidencias-bloques-cancha-sql.js";
import {
  DDL_BLOQUES_CONFIGURADOS_CANCHA,
  RepositorioBloquesConfiguradosCanchaSql,
} from "../../../src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";

const FECHA_ISO = "2028-02-29";
const FECHA = { anio: 2028, mes: 2, dia: 29 };

function crearEntrada(
  recursoId = "cancha-1",
  revisionSeleccionada = "r1",
): EntradaEvaluacionCancha {
  return {
    recursoId,
    fecha: FECHA,
    bloque: {
      bloqueId: "b1",
      revisionSeleccionada,
    },
    periodoSeleccionado: {
      inicio: { fecha: FECHA, hora: { hora: 9, minuto: 0 } },
      fin: { fecha: FECHA, hora: { hora: 10, minuto: 0 } },
      referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL },
    },
  };
}

function crearBase(t: TestContext, prepararConfiguracion = true): DatabaseSync {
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
      ('karaoke-1', 'est-1', 'Sala 1', 'karaoke_box', 1);
  `);
  if (prepararConfiguracion) {
    db.exec(DDL_BLOQUES_CONFIGURADOS_CANCHA);
  }
  return db;
}

test("cero revisiones en SQLite produce paquete sintético no acreditado y no-determinable", async (t) => {
  const db = crearBase(t);
  const adaptador = new AdaptadorEvidenciasBloquesCanchaSql(
    new RepositorioBloquesConfiguradosCanchaSql(db),
  );
  const entrada = crearEntrada();

  const obtenido = await adaptador.obtener(entrada);
  assert.equal(obtenido.tipo, "obtenida");
  assert.equal(obtenido.paquete.naturaleza, "sintetica");
  assert.equal(obtenido.paquete.coherencia.estado, "no-acreditada");
  assert.deepEqual(obtenido.paquete.recurso, {
    estado: "desconocida",
    causa: "sin-acreditacion",
  });
  assert.deepEqual(obtenido.paquete.configuracion, {
    estado: "desconocida",
    causa: "ausente",
  });
  assert.deepEqual(obtenido.paquete.espacial, {
    estado: "desconocida",
    causa: "no-inicializada",
  });
  assert.deepEqual(obtenido.paquete.ocupaciones, {
    estado: "desconocida",
    causa: "no-inicializada",
  });
  assert.equal(obtenido.paquete.baseSintetica.concesiones.length, 0);
  assert.equal(obtenido.paquete.baseSintetica.hechos.length, 0);
  assert.equal(obtenido.paquete.referencias.length, 0);

  const resultado = await consultarDisponibilidadCancha(entrada, adaptador);
  assert.equal(resultado.tipo, "no-determinable");
  assert.deepEqual(resultado.motivos, ["vision-no-coherente"]);
});

test("una revisión vacía y una revisión con bloques en SQLite devuelven no-determinable sin fabricar acreditaciones", async (t) => {
  const db = crearBase(t);
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(
    "cancha-1",
    FECHA_ISO,
    "r1",
  );

  const adaptador = new AdaptadorEvidenciasBloquesCanchaSql(
    new RepositorioBloquesConfiguradosCanchaSql(db),
  );
  const entrada = crearEntrada("cancha-1", "r1");

  const obtenidoVacio = await adaptador.obtener(entrada);
  assert.equal(obtenidoVacio.tipo, "obtenida");
  assert.deepEqual(obtenidoVacio.paquete.configuracion, {
    estado: "desconocida",
    causa: "sin-acreditacion",
  });
  assert.equal((await consultarDisponibilidadCancha(entrada, adaptador)).tipo, "no-determinable");

  db.prepare(
    "INSERT INTO demo_bloques_configurados_cancha VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run("cancha-1", FECHA_ISO, "r1", "b1", 540, FECHA_ISO, 600);

  const obtenidoConBloque = await adaptador.obtener(entrada);
  assert.equal(obtenidoConBloque.tipo, "obtenida");
  assert.deepEqual(obtenidoConBloque.paquete.configuracion, {
    estado: "desconocida",
    causa: "sin-acreditacion",
  });
  const resultado = await consultarDisponibilidadCancha(entrada, adaptador);
  assert.equal(resultado.tipo, "no-determinable");
  assert.deepEqual(resultado.motivos, ["vision-no-coherente"]);
});

test("múltiples revisiones se representan como contradictorias sin selección automática", async (t) => {
  const db = crearBase(t);
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(
    "cancha-1",
    FECHA_ISO,
    "r1",
  );
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(
    "cancha-1",
    FECHA_ISO,
    "r2",
  );

  const adaptador = new AdaptadorEvidenciasBloquesCanchaSql(
    new RepositorioBloquesConfiguradosCanchaSql(db),
  );
  const entrada = crearEntrada("cancha-1", "r1");

  const obtenido = await adaptador.obtener(entrada);
  assert.equal(obtenido.tipo, "obtenida");
  assert.deepEqual(obtenido.paquete.configuracion, {
    estado: "contradictoria",
    referencias: ["r1", "r2"],
  });
  assert.equal(obtenido.paquete.coherencia.estado, "no-acreditada");

  const resultado = await consultarDisponibilidadCancha(entrada, adaptador);
  assert.equal(resultado.tipo, "no-determinable");
});

test("distingue recurso inexistente de otra modalidad sin confundir ausencia con lectura no inicializada", async (t) => {
  const db = crearBase(t);
  const adaptador = new AdaptadorEvidenciasBloquesCanchaSql(
    new RepositorioBloquesConfiguradosCanchaSql(db),
  );

  const inexistente = await adaptador.obtener(crearEntrada("inexistente"));
  assert.equal(inexistente.tipo, "obtenida");
  assert.deepEqual(inexistente.paquete.recurso, {
    estado: "desconocida",
    causa: "ausente",
  });
  assert.deepEqual(inexistente.paquete.configuracion, {
    estado: "desconocida",
    causa: "ausente",
  });
  assert.equal(
    (await consultarDisponibilidadCancha(crearEntrada("inexistente"), adaptador)).tipo,
    "no-determinable",
  );

  const otraModalidad = await adaptador.obtener(crearEntrada("karaoke-1"));
  assert.equal(otraModalidad.tipo, "obtenida");
  assert.deepEqual(otraModalidad.paquete.recurso, {
    estado: "desconocida",
    causa: "sin-acreditacion",
  });
  assert.deepEqual(otraModalidad.paquete.configuracion, {
    estado: "desconocida",
    causa: "no-inicializada",
  });
  assert.equal(
    (await consultarDisponibilidadCancha(crearEntrada("karaoke-1"), adaptador)).tipo,
    "no-determinable",
  );
});

test("propaga fallos técnicos y rechaza datos inválidos sin convertirlos en evidencia válida", async (t) => {
  const dbSinEsquema = crearBase(t, false);
  const adaptadorSinEsquema = new AdaptadorEvidenciasBloquesCanchaSql(
    new RepositorioBloquesConfiguradosCanchaSql(dbSinEsquema),
  );
  const falloEsquema = await consultarDisponibilidadCancha(
    crearEntrada(),
    adaptadorSinEsquema,
  );
  assert.deepEqual(falloEsquema, {
    tipo: "fallo-tecnico",
    causa: "lectura-fallida",
  });

  const casosInvalidos: PuertoLecturaBloquesCancha[] = [
    {
      async leer(): Promise<LecturaBloquesCancha> {
        throw new Error("fallo de conexión");
      },
    },
    {
      async leer(): Promise<LecturaBloquesCancha> {
        return { tipo: "fallo-tecnico", causa: "datos-invalidos" };
      },
    },
    {
      async leer(): Promise<LecturaBloquesCancha> {
        return {
          tipo: "recurso-leido",
          recursoId: "otra-cancha",
          modalidad: "cancha",
          revisiones: [],
        };
      },
    },
    {
      async leer(): Promise<LecturaBloquesCancha> {
        return {
          tipo: "recurso-leido",
          recursoId: "cancha-1",
          modalidad: "cancha",
          revisiones: [
            { revision: "r1", fecha: FECHA, bloques: [] },
            { revision: "r1", fecha: FECHA, bloques: [] },
          ],
        };
      },
    },
  ];

  for (const [indice, puerto] of casosInvalidos.entries()) {
    const adaptador = new AdaptadorEvidenciasBloquesCanchaSql(puerto);
    const resultado = await consultarDisponibilidadCancha(crearEntrada(), adaptador);
    assert.deepEqual(resultado, {
      tipo: "fallo-tecnico",
      causa: indice === 0 ? "lectura-fallida" : "contrato-de-evidencia-invalido",
    });
  }
});

test("la consulta con el adaptador no realiza escrituras en SQLite ni invoca lectura ante entrada inválida", async (t) => {
  const db = crearBase(t);
  db.prepare("INSERT INTO demo_configuraciones_cancha VALUES (?, ?, ?)").run(
    "cancha-1",
    FECHA_ISO,
    "r1",
  );
  db.exec("PRAGMA query_only = ON;");

  const adaptador = new AdaptadorEvidenciasBloquesCanchaSql(
    new RepositorioBloquesConfiguradosCanchaSql(db),
  );
  const resultado = await consultarDisponibilidadCancha(crearEntrada(), adaptador);
  assert.equal(resultado.tipo, "no-determinable");

  const conteo = db
    .prepare("SELECT COUNT(*) AS total FROM demo_configuraciones_cancha")
    .get() as { total: number };
  assert.equal(conteo.total, 1);

  const entradaInvalida = await consultarDisponibilidadCancha(
    crearEntrada("   "),
    adaptador,
  );
  assert.deepEqual(entradaInvalida, {
    tipo: "entrada-invalida",
    causas: ["identificador"],
  });
});

test("rechaza cabeceras con fecha distinta o inválida y bloques inválidos o duplicados en revisión única", async () => {
  const bloqueValido = {
    bloqueId: "b1",
    inicio: { fecha: FECHA, hora: { hora: 9, minuto: 0 } },
    fin: { fecha: FECHA, hora: { hora: 10, minuto: 0 } },
  };

  const lecturasInvalidas: LecturaBloquesCancha[] = [
    {
      tipo: "recurso-leido",
      recursoId: "cancha-1",
      modalidad: "cancha",
      revisiones: [
        { revision: "r1", fecha: { anio: 2028, mes: 3, dia: 1 }, bloques: [] },
      ],
    },
    {
      tipo: "recurso-leido",
      recursoId: "cancha-1",
      modalidad: "cancha",
      revisiones: [
        { revision: "r1", fecha: { anio: 2025, mes: 2, dia: 29 }, bloques: [] },
      ],
    },
    {
      tipo: "recurso-leido",
      recursoId: "cancha-1",
      modalidad: "cancha",
      revisiones: [
        {
          revision: "r1",
          fecha: FECHA,
          bloques: [bloqueValido, bloqueValido],
        },
      ],
    },
    {
      tipo: "recurso-leido",
      recursoId: "cancha-1",
      modalidad: "cancha",
      revisiones: [
        {
          revision: "r1",
          fecha: FECHA,
          bloques: [
            {
              bloqueId: "b1",
              inicio: { fecha: FECHA, hora: { hora: 10, minuto: 0 } },
              fin: { fecha: FECHA, hora: { hora: 9, minuto: 0 } },
            },
          ],
        },
      ],
    },
    {
      tipo: "recurso-leido",
      recursoId: "cancha-1",
      modalidad: "cancha",
      revisiones: [
        {
          revision: "r1",
          fecha: FECHA,
          bloques: [
            {
              bloqueId: "b1",
              inicio: { fecha: { anio: 2028, mes: 3, dia: 1 }, hora: { hora: 9, minuto: 0 } },
              fin: { fecha: { anio: 2028, mes: 3, dia: 1 }, hora: { hora: 10, minuto: 0 } },
            },
          ],
        },
      ],
    },
  ];

  for (const lectura of lecturasInvalidas) {
    const adaptador = new AdaptadorEvidenciasBloquesCanchaSql({
      async leer() {
        return lectura;
      },
    });
    const resultado = await consultarDisponibilidadCancha(crearEntrada(), adaptador);
    assert.deepEqual(resultado, {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    });
  }
});

test("con múltiples revisiones no selecciona ninguna ni interpreta sus bloques aunque una tenga detalle corrupto", async () => {
  const adaptador = new AdaptadorEvidenciasBloquesCanchaSql({
    async leer() {
      return {
        tipo: "recurso-leido",
        recursoId: "cancha-1",
        modalidad: "cancha",
        revisiones: [
          { revision: "r1", fecha: FECHA, bloques: "no-es-arreglo" },
          { revision: "r2", fecha: FECHA, bloques: undefined },
        ],
      };
    },
  });

  const obtenido = await adaptador.obtener(crearEntrada());
  assert.equal(obtenido.tipo, "obtenida");
  assert.deepEqual(obtenido.paquete.configuracion, {
    estado: "contradictoria",
    referencias: ["r1", "r2"],
  });

  const resultado = await consultarDisponibilidadCancha(crearEntrada(), adaptador);
  assert.equal(resultado.tipo, "no-determinable");
});
