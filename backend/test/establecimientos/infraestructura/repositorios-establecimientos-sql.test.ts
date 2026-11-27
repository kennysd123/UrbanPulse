import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioCatalogoEstablecimientosSql } from "../../../src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { RepositorioRecursosPublicosSql } from "../../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";

describe("Repositorios e Integridad SQLite — Infraestructura", () => {
  let db: DatabaseSync;
  let repoRecursos: RepositorioRecursosPublicosSql;
  let repoFicha: RepositorioFichaEstablecimientoSql;
  let repoCatalogo: RepositorioCatalogoEstablecimientosSql;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec(DDL_ESTABLECIMIENTOS);

    repoRecursos = new RepositorioRecursosPublicosSql(db);
    repoFicha = new RepositorioFichaEstablecimientoSql(db);
    repoCatalogo = new RepositorioCatalogoEstablecimientosSql(db, repoRecursos);
  });

  it("garantiza equivalencia exacta entre el archivo SQL declarativo y la constante DDL_ESTABLECIMIENTOS", () => {
    const rutaSql = existsSync(resolve("src/establecimientos/infraestructura/esquema-establecimientos.sql"))
      ? resolve("src/establecimientos/infraestructura/esquema-establecimientos.sql")
      : resolve("backend/src/establecimientos/infraestructura/esquema-establecimientos.sql");
    const contenidoSql = readFileSync(rutaSql, "utf-8").replace(/\r\n/g, "\n").trim();
    const contenidoTs = DDL_ESTABLECIMIENTOS.replace(/\r\n/g, "\n").trim();
    assert.equal(contenidoTs, contenidoSql, "El archivo .sql y la constante TypeScript deben ser idénticos");
  });

  describe("Restricciones CHECK en demo_recursos_establecimiento", () => {
    beforeEach(() => {
      db.prepare(`
        INSERT INTO demo_establecimientos (
          establecimiento_id, nombre_publico, categoria, distrito, direccion_civil
        ) VALUES ('est-01', 'Establecimiento Test', 'cancha', 'ayacucho', 'Dir 123')
      `).run();
    });

    it("permite tarifa completamente ausente (los 4 campos NULL)", () => {
      assert.doesNotThrow(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-01', 'est-01', 'Recurso 1', 'gras', NULL, NULL, NULL, NULL)
        `).run();
      });
    });

    it("permite tarifa completamente presente y válida", () => {
      assert.doesNotThrow(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-02', 'est-01', 'Recurso 2', 'gras', 4000, 'PEN', 'por_hora', 'Hora juego')
        `).run();
      });
    });

    it("rechaza tarifa parcialmente definida (monto presente sin moneda/criterio)", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-03', 'est-01', 'Recurso 3', 'gras', 4000, NULL, NULL, NULL)
        `).run();
      }, /CHECK constraint failed/i);
    });

    it("rechaza tarifa con monto negativo o número flotante", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-04', 'est-01', 'Recurso 4', 'gras', -10, 'PEN', 'por_hora', 'Concepto')
        `).run();
      }, /CHECK constraint failed/i);

      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-05', 'est-01', 'Recurso 5', 'gras', 40.5, 'PEN', 'por_hora', 'Concepto')
        `).run();
      }, /CHECK constraint failed/i);
    });

    it("rechaza tarifa con moneda no admitida o criterio inválido", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-06', 'est-01', 'Recurso 6', 'gras', 4000, 'USD', 'por_hora', 'Concepto')
        `).run();
      }, /CHECK constraint failed/i);

      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad,
            tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
          ) VALUES ('rec-07', 'est-01', 'Recurso 7', 'gras', 4000, 'PEN', 'por_dia', 'Concepto')
        `).run();
      }, /CHECK constraint failed/i);
    });

    it("rechaza capacidad_referencial menor o igual a cero o flotante", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad, capacidad_referencial
          ) VALUES ('rec-08', 'est-01', 'Recurso 8', 'gras', 0)
        `).run();
      }, /CHECK constraint failed/i);
    });

    it("rechaza recurso con establecimiento_id huérfano por clave foránea", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_recursos_establecimiento (
            recurso_id, establecimiento_id, nombre_recurso, modalidad
          ) VALUES ('rec-09', 'est-inexistente', 'Recurso 9', 'gras')
        `).run();
      }, /FOREIGN KEY constraint failed/i);
    });
  });

  describe("Restricciones CHECK en demo_establecimientos", () => {
    it("asigna estado_publicacion 'borrador' por defecto", () => {
      db.prepare(`
        INSERT INTO demo_establecimientos (
          establecimiento_id, nombre_publico, categoria, distrito, direccion_civil
        ) VALUES ('est-borr', 'Nombre', 'cancha', 'ayacucho', 'Dir 123')
      `).run();

      const fila = db.prepare("SELECT estado_publicacion FROM demo_establecimientos WHERE establecimiento_id = 'est-borr'").get() as { estado_publicacion: string };
      assert.equal(fila.estado_publicacion, "borrador");
    });

    it("rechaza estado_publicacion no contemplado", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_establecimientos (
            establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion
          ) VALUES ('est-inv', 'Nombre', 'cancha', 'ayacucho', 'Dir 123', 'activo')
        `).run();
      }, /CHECK constraint failed/i);
    });

    it("rechaza paridad inválida de coordenadas (latitud sin longitud o viceversa)", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_establecimientos (
            establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, latitud, longitud
          ) VALUES ('est-coord1', 'Nombre', 'cancha', 'ayacucho', 'Dir 123', -13.15, NULL)
        `).run();
      }, /CHECK constraint failed/i);

      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_establecimientos (
            establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, latitud, longitud
          ) VALUES ('est-coord2', 'Nombre', 'cancha', 'ayacucho', 'Dir 123', NULL, -74.22)
        `).run();
      }, /CHECK constraint failed/i);
    });

    it("rechaza coordenadas fuera del rango geográfico válido", () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO demo_establecimientos (
            establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, latitud, longitud
          ) VALUES ('est-coord3', 'Nombre', 'cancha', 'ayacucho', 'Dir 123', 95.0, -74.22)
        `).run();
      }, /CHECK constraint failed/i);
    });
  });

  describe("Manejo de corrupción JSON y exclusión de inactivos", () => {
    it("lanza error controlado si una columna JSON no es array o tiene estructura corrupta", async () => {
      db.prepare(`
        INSERT INTO demo_establecimientos (
          establecimiento_id, nombre_publico, categoria, distrito, direccion_civil,
          estado_publicacion, servicios_json
        ) VALUES ('est-corrupto', 'Nombre', 'cancha', 'ayacucho', 'Dir 123', 'publicado', '{"objeto": 1}')
      `).run();

      await assert.rejects(async () => {
        await repoFicha.leerFichaPublica("est-corrupto");
      }, /Estructura JSON inválida/i);

      await assert.rejects(async () => {
        await repoCatalogo.leerPagina({ limite: 10, desplazamiento: 0 });
      }, /Estructura JSON inválida/i);
    });

    it("excluye recursos inactivos en la ficha y en el catálogo", async () => {
      db.prepare(`
        INSERT INTO demo_establecimientos (
          establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion
        ) VALUES ('est-activos', 'Local Deportivo', 'cancha', 'ayacucho', 'Dir 123', 'publicado')
      `).run();

      db.prepare(`
        INSERT INTO demo_recursos_establecimiento (
          recurso_id, establecimiento_id, nombre_recurso, modalidad, activo,
          tarifa_monto_centimos, tarifa_moneda, tarifa_criterio, tarifa_concepto
        ) VALUES ('rec-act', 'est-activos', 'Cancha Activa', 'gras', 1, 4000, 'PEN', 'por_hora', 'Concepto 1'),
                 ('rec-inact', 'est-activos', 'Cancha Inactiva', 'gras', 0, 2000, 'PEN', 'por_hora', 'Concepto 2')
      `).run();

      const ficha = await repoFicha.leerFichaPublica("est-activos");
      assert.ok(ficha);
      const recursos = await repoRecursos.obtenerRecursosPublicosPorEstablecimiento("est-activos");
      assert.equal(recursos.length, 1);
      assert.equal(recursos[0].recursoId, "rec-act");

      const pagina = await repoCatalogo.leerPagina({ limite: 10, desplazamiento: 0 });
      assert.equal(pagina.establecimientos.length, 1);
      // tarifaDesde debe ser 4000 del activo, NO 2000 del inactivo
      assert.equal(pagina.establecimientos[0].tarifaDesde?.montoCentimos, 4000);
    });

    it("selecciona deterministamente tarifaDesde priorizando por modalidad", async () => {
      db.prepare(`
        INSERT INTO demo_establecimientos (
          establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion,
          tarifas_json
        ) VALUES ('est-salon', 'Salón Gamma', 'salon', 'carmen_alto', 'Dir 123', 'publicado',
          '[{"concepto":"Alquiler completo evento","montoCentimos":80000,"moneda":"PEN","criterio":"por_evento"},{"concepto":"Entrada persona","montoCentimos":2000,"moneda":"PEN","criterio":"por_persona"}]')
      `).run();

      const pagina = await repoCatalogo.leerPagina({ limite: 10, desplazamiento: 0 });
      assert.equal(pagina.establecimientos.length, 1);
      // Para 'salon', se prioriza 'por_evento' antes que 'por_persona', evitando comparar 2000 vs 80000 engañosamente
      assert.equal(pagina.establecimientos[0].tarifaDesde?.criterio, "por_evento");
      assert.equal(pagina.establecimientos[0].tarifaDesde?.montoCentimos, 80000);
    });
  });

  describe("Coordinación transaccional", () => {
    it("ejecuta lecturas compuestas bajo BEGIN DEFERRED y COMMIT", async () => {
      const resultado = await repoFicha.ejecutarEnTransaccionLectura(async () => {
        return 42;
      });
      assert.equal(resultado, 42);
    });

    it("hace ROLLBACK y propaga el error ante excepción en la transacción de lectura", async () => {
      await assert.rejects(async () => {
        await repoFicha.ejecutarEnTransaccionLectura(async () => {
          throw new Error("Fallo forzado en lectura");
        });
      }, /Fallo forzado en lectura/);
    });

    it("encola y ejecuta en FIFO dos peticiones independientes concurrentes usando barreras controladas", async () => {
      const eventos: string[] = [];
      let resolverBarreraA!: () => void;
      const barreraA = new Promise<void>((resolve) => {
        resolverBarreraA = resolve;
      });

      let aIniciada = false;
      let bIniciada = false;

      // 1. Iniciar Operación A (mantiene la transacción abierta mediante barrera controlada)
      const promesaA = repoFicha.ejecutarEnTransaccionLectura(async () => {
        aIniciada = true;
        eventos.push("A:inicio");
        await barreraA;
        eventos.push("A:fin");
        return "A_OK";
      });

      // Esperar a que A esté efectivamente dentro de su transacción
      while (!aIniciada) {
        await new Promise((r) => setImmediate(r));
      }

      // 2. Invocar Operación B desde contexto independiente mientras A continúa activa
      const promesaB = repoFicha.ejecutarEnTransaccionLectura(async () => {
        bIniciada = true;
        eventos.push("B:inicio");
        eventos.push("B:fin");
        return "B_OK";
      });

      // Dar ciclos al bucle de eventos para comprobar que B NO inicia mientras A esté abierta
      await new Promise((r) => setImmediate(r));
      assert.equal(bIniciada, false, "La operación B debe permanecer encolada en FIFO sin iniciar");

      // 3. Liberar la barrera de A
      resolverBarreraA();

      const [resA, resB] = await Promise.all([promesaA, promesaB]);
      assert.equal(resA, "A_OK");
      assert.equal(resB, "B_OK");
      assert.equal(bIniciada, true);

      // Verificación estricta del orden cronológico
      assert.deepEqual(eventos, ["A:inicio", "A:fin", "B:inicio", "B:fin"]);
    });

    it("rechaza reentrancia auténtica desde el callback de A sin deadlock", async () => {
      let errorReentrancia: unknown;

      const resultadoA = await repoFicha.ejecutarEnTransaccionLectura(async () => {
        try {
          // Intento de transacción anidada dentro del mismo contexto asíncrono
          await repoFicha.ejecutarEnTransaccionLectura(async () => {
            return "anidado";
          });
        } catch (err) {
          errorReentrancia = err;
        }
        return "A_COMPLETADO";
      });

      assert.equal(resultadoA, "A_COMPLETADO");
      assert.ok(errorReentrancia instanceof Error);
      assert.match(
        (errorReentrancia as Error).message,
        /No se admiten transacciones anidadas o reentrantes sobre la misma conexión/i,
      );
    });

    it("permite el éxito de B cuando A falla con rollback previo", async () => {
      let bIniciada = false;

      const promesaA = repoFicha.ejecutarEnTransaccionLectura(async () => {
        throw new Error("Fallo en A");
      });

      const promesaB = repoFicha.ejecutarEnTransaccionLectura(async () => {
        bIniciada = true;
        return "B_EXITOSO";
      });

      await assert.rejects(promesaA, /Fallo en A/);
      const resB = await promesaB;

      assert.equal(bIniciada, true);
      assert.equal(resB, "B_EXITOSO");
    });

    it("recupera la cola y permite operaciones exitosas si BEGIN falla", async () => {
      // Simular fallo de BEGIN forzando un error en db.exec
      const dbOriginalExec = db.exec.bind(db);
      let forzarFalloBegin = true;

      db.exec = (sql: string) => {
        if (forzarFalloBegin && typeof sql === "string" && sql.includes("BEGIN DEFERRED TRANSACTION")) {
          forzarFalloBegin = false;
          throw new Error("Fallo simulado en SQLite BEGIN");
        }
        return dbOriginalExec(sql);
      };

      try {
        // La primera operación falla en BEGIN
        await assert.rejects(async () => {
          await repoFicha.ejecutarEnTransaccionLectura(async () => {
            return "no_alcanzado";
          });
        }, /Fallo simulado en SQLite BEGIN/);

        // La cola debe estar restaurada y permitir que la siguiente operación proceda con éxito
        const res = await repoFicha.ejecutarEnTransaccionLectura(async () => {
          return "recuperado_con_exito";
        });
        assert.equal(res, "recuperado_con_exito");
      } finally {
        db.exec = dbOriginalExec;
      }
    });
  });
});


describe("G7-F7 — búsqueda SQLite", () => {
  function preparar() {
    const db = new DatabaseSync(":memory:");
    db.exec(DDL_ESTABLECIMIENTOS);
    const insertar = db.prepare(`INSERT INTO demo_establecimientos
      (establecimiento_id,nombre_publico,descripcion_publica,categoria,distrito,direccion_civil,estado_publicacion)
      VALUES (?,?,?,?,?,'Dirección',?)`);
    const lotes: string[][] = [];
    const recursos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => { assert.fail("N+1"); },
      obtenerRecursosPublicosPorEstablecimientos: async (ids: readonly string[]) => {
        lotes.push([...ids]); return new Map();
      },
    };
    const repo = new RepositorioCatalogoEstablecimientosSql(db, recursos);
    return { db, insertar, lotes, recursos, repo };
  }
  for (const [q, esperado] of [
    ["salón", ["A"]], ["peña", ["A"]], ["pena", []], ["salon", []],
    ["interior", ["A"]], ["100%_", ["B"]], ["%", ["B"]], ["_", ["B"]],
    ["'", ["B"]], ["\\", ["B"]], ["😀", ["B"]],
    ["sin descripción", ["C"]], ["' OR 1=1 --", []],
    ["estacionamiento", []], ["no existe", []],
  ] as const) {
    it(`subcadena literal ${q}`, async () => {
      const {db, insertar, repo} = preparar();
      try {
        insertar.run("A", "SALO\u0301N PEÑA", "Patio interior", "salon", "ayacucho", "publicado");
        insertar.run("B", "Oferta 100%_ ' \\ 😀", null, "cancha", "ayacucho", "publicado");
        insertar.run("C", "Sin descripción", null, "cancha", "ayacucho", "publicado");
        insertar.run("D", "SALÓN PEÑA", null, "salon", "ayacucho", "borrador");
        insertar.run("E", "SALÓN PEÑA", null, "salon", "ayacucho", "retirado");
        db.exec(`UPDATE demo_establecimientos SET servicios_json='["estacionamiento"]'`);
        const p = await repo.leerPagina({ limite: 20, desplazamiento: 0, q: q.normalize("NFC").toLowerCase() });
        assert.deepEqual(p.establecimientos.map(e => e.establecimientoId), esperado);
      } finally { db.close(); }
    });
  }
  it("filtra antes de OFFSET/LIMIT, orden BINARY, AND y lote final", async () => {
    const {db, insertar, repo, lotes} = preparar();
    try {
      for (let i=0;i<15;i++) insertar.run(`0${i}`, "Otro", null, "salon", "ayacucho", "publicado");
      for (const id of ["b", "a", "B", "A"]) insertar.run(id, "SALÓN", null, "salon", "ayacucho", "publicado");
      insertar.run("C", "SALÓN", null, "cancha", "ayacucho", "publicado");
      insertar.run("D", "SALÓN", null, "salon", "quinua", "publicado");
      const p = await repo.leerPagina({ limite: 2, desplazamiento: 1, q: "salón", categoria: "salon", distrito: "ayacucho" });
      assert.deepEqual(p.establecimientos.map(e => e.establecimientoId), ["B", "a"]);
      assert.equal(p.hayMas, true);
      assert.deepEqual(lotes, [["B", "a"]]);
      const fin = await repo.leerPagina({ limite: 2, desplazamiento: 2, q: "salón", categoria: "salon", distrito: "ayacucho" });
      assert.equal(fin.hayMas, false);
      assert.deepEqual(fin.establecimientos.map(e => e.establecimientoId), ["a", "b"]);
    } finally { db.close(); }
  });
  it("registro único compartido, independiente por conexión y tipos controlados", async () => {
    for (let i=0;i<2;i++) {
      const {db, repo, recursos} = preparar();
      try {
        let registros = 0;
        const registrar = db.function.bind(db);
        db.function = ((...args: Parameters<DatabaseSync["function"]>) => {
          registros++; return (registrar as Function)(...args);
        }) as DatabaseSync["function"];
        const otro = new RepositorioCatalogoEstablecimientosSql(db, recursos);
        await repo.leerPagina({ limite: 2, desplazamiento: 0 });
        assert.equal(registros, 0);
        await repo.leerPagina({ limite: 2, desplazamiento: 0, q: "a" });
        await otro.leerPagina({ limite: 2, desplazamiento: 0, q: "b" });
        assert.equal(registros, 1);
        assert.throws(() => db.prepare("SELECT urbanpulse_catalogo_contiene(1,NULL,'a')").get());
        assert.equal(db.prepare("SELECT urbanpulse_catalogo_contiene('Á',NULL,'á') AS resultado").get()?.resultado, 1);
      } finally { db.close(); }
    }
  });
  it("registro fallido no marca conexión y permite reintentar", async () => {
    const {db, repo} = preparar();
    try {
      const original = db.function;
      db.function = () => { throw new Error("registro fallido"); };
      await assert.rejects(repo.leerPagina({limite: 2, desplazamiento: 0, q: "a"}));
      db.function = original;
      assert.equal((await repo.leerPagina({limite: 2, desplazamiento: 0, q: "a"})).hayMas, false);
    } finally { db.close(); }
  });
});

describe("Ubicación en SQLite (U01–U06, U09–U11)", () => {
  function prepararUbicaciones() {
    const db = new DatabaseSync(":memory:");
    db.exec(DDL_ESTABLECIMIENTOS);
    const insertar = db.prepare(`
      INSERT INTO demo_establecimientos (
        establecimiento_id, direccion_civil, referencia_ubicacion, estado_publicacion,
        nombre_publico, categoria, distrito, servicios_json
      ) VALUES (?,?,?,?,?,?,?,?)
    `);
    const insertarPublico = (id: string, direccion: string, referencia: string | null,
      { estado = "publicado", nombre = "Cancha demo", categoria = "cancha",
        distrito = "ayacucho", servicios = ["Estacionamiento"] } = {}) => {
      insertar.run(id, direccion, referencia, estado, nombre, categoria, distrito, JSON.stringify(servicios));
    };
    const repo = new RepositorioCatalogoEstablecimientosSql(db, new RepositorioRecursosPublicosSql(db));
    return { db, insertarPublico, repo };
  }

  it("busca por campo, conserva null y excluye borradores y retirados sin duplicar", async (t) => {
    const { db, insertarPublico, repo } = prepararUbicaciones();
    t.after(() => db.close());
    insertarPublico("A", "JIRO\u0301N Mayor", null);
    insertarPublico("B", "Otra vía", "Frente al Jirón");
    insertarPublico("C", "Jirón", "Jirón");
    insertarPublico("D", "Jirón", "Jirón", { estado: "borrador" });
    insertarPublico("E", "Otra vía", "Jirón", { estado: "retirado" });
    insertarPublico("F", "jiron sin tilde", null);
    insertarPublico("G", "Otra vía", null);
    const pagina = await repo.leerPagina({ limite: 20, desplazamiento: 0, ubicacion: "jirón" });
    assert.deepEqual(pagina.establecimientos.map(e => e.establecimientoId), ["A", "B", "C"]);
    assert.equal(Object.hasOwn(pagina.establecimientos[0].ubicacion, "referencia"), false);
    assert.equal(pagina.establecimientos[1].ubicacion.referencia, "Frente al Jirón");
    const sinTilde = await repo.leerPagina({ limite: 20, desplazamiento: 0, ubicacion: "jiron" });
    assert.deepEqual(sinTilde.establecimientos.map(e => e.establecimientoId), ["F"]);
  });

  it("distingue comodines, porcentajes, signos y consultas sin coincidencias", async (t) => {
    const { db, insertarPublico, repo } = prepararUbicaciones();
    t.after(() => db.close());
    insertarPublico("A", "A %_ '", "Frente a %25");
    insertarPublico("B", "A+B & C", null);
    insertarPublico("C", "A B", null);
    for (const [ubicacion, esperados] of [
      ["%", ["A"]], ["_", ["A"]], ["%25", ["A"]], ["'", ["A"]],
      ["+", ["B"]], ["&", ["B"]], ["a b", ["C"]], ["ausente", []],
    ] as const) {
      const pagina = await repo.leerPagina({ limite: 20, desplazamiento: 0, ubicacion });
      assert.deepEqual(pagina.establecimientos.map(e => e.establecimientoId), esperados, ubicacion);
      assert.equal(pagina.hayMas, false);
    }
  });

  it("aplica cada filtro mediante AND antes de limitar y desplazar", async (t) => {
    const { db, insertarPublico, repo } = prepararUbicaciones();
    t.after(() => db.close());
    insertarPublico("a", "Otra vía", null);
    insertarPublico("B", "Jirón", null);
    insertarPublico("C", "Jirón", null, { distrito: "quinua" });
    insertarPublico("D", "Jirón", null, { categoria: "salon" });
    insertarPublico("E", "Jirón", null, { nombre: "Sin el texto" });
    insertarPublico("F", "Jirón", null, { servicios: [] });
    insertarPublico("G", "Otra vía", "Frente al Jirón");
    const filtros = { ubicacion: "jirón", q: "demo", servicio: "estacionamiento",
      categoria: "cancha", distrito: "ayacucho" } as const;
    for (const [desplazamiento, ids, hayMas] of [[0, ["B"], true], [1, ["G"], false], [2, [], false]] as const) {
      const pagina = await repo.leerPagina({ ...filtros, limite: 1, desplazamiento });
      assert.deepEqual(pagina.establecimientos.map(e => e.establecimientoId), ids);
      assert.equal(pagina.hayMas, hayMas);
    }
  });
});


describe("G7-F8 — servicios públicos SQLite", () => {
  function preparar() {
    const db = new DatabaseSync(":memory:");
    db.exec(DDL_ESTABLECIMIENTOS);
    const insertar = db.prepare(`INSERT INTO demo_establecimientos
      (establecimiento_id,nombre_publico,categoria,distrito,direccion_civil,estado_publicacion,servicios_json)
      VALUES (?,?,'cancha','ayacucho','Dirección',?,?)`);
    const lotes: string[][] = [];
    const recursos = {
      obtenerRecursosPublicosPorEstablecimiento: async () => { assert.fail("N+1"); },
      obtenerRecursosPublicosPorEstablecimientos: async (ids: readonly string[]) => {
        lotes.push([...ids]); return new Map();
      },
    };
    return { db, insertar, lotes, recursos, repo: new RepositorioCatalogoEstablecimientosSql(db, recursos) };
  }
  for (const [lista, clave, coincide] of [
    [[], "piscina", false], [[""], "piscina", false],
    [["Piscina", "Otro"], "piscina", true], [["Otro", "Piscina"], "piscina", true],
    [["Piscina", "Piscina privada"], "piscina", true],
    [["pis", "cina"], "piscina", false], [["Sin piscina"], "piscina", true],
    [["Wi-Fi"], "wifi", false], [["Salo\u0301n PEÑA 😀"], "salón", true],
    [["Peña"], "pena", false], [["Salón"], "salon", false],
    [["😀"], "😀", true], [["Oferta %_+ ' \\"], "%_+ ' \\", true],
    [["Estacionamiento privado"], "estacionamiento", true],
  ] as const) {
    it(`coincidencia ${JSON.stringify(lista)} / ${clave}`, async () => {
      const { db, insertar, repo } = preparar();
      try {
        insertar.run("a", "Nombre", "publicado", JSON.stringify(lista));
        const pagina = await repo.leerPagina({limite: 20, desplazamiento: 0, servicio: clave});
        assert.equal(pagina.establecimientos.length, coincide ? 1 : 0);
        if (coincide) assert.deepEqual(pagina.establecimientos[0].servicios, lista);
      } finally { db.close(); }
    });
  }
  for (const json of ["{", "{}", "null", '"Piscina"', '["Piscina",7]', '[null]', '[["Piscina"]]']) {
    it(`rechaza JSON completo ${json}`, async () => {
      const {db, repo} = preparar();
      try {
        await repo.leerPagina({limite: 1, desplazamiento: 0, servicio: "piscina"});
        assert.throws(() => db.prepare("SELECT urbanpulse_catalogo_servicio_contiene(?, 'piscina')").get(json));
        assert.throws(() => db.prepare("SELECT urbanpulse_catalogo_servicio_contiene(1, 'piscina')").get());
        assert.throws(() => db.prepare("SELECT urbanpulse_catalogo_servicio_contiene('[]', NULL)").get());
      } finally { db.close(); }
    });
  }
  it("AND, publicación, filtro previo a paginación y lote final", async () => {
    const {db, insertar, repo, lotes} = preparar();
    try {
      for (let i=0;i<15;i++) insertar.run(`0${i}`, "Cancha", "publicado", '["Otro"]');
      for (const id of ["b", "a", "B", "A"]) insertar.run(id, "Cancha", "publicado", '["Piscina","Piscina privada"]');
      insertar.run("C", "Cancha", "borrador", '["Piscina"]');
      insertar.run("D", "Cancha", "retirado", '["Piscina"]');
      insertar.run("E", "Otro", "publicado", '["Piscina"]');
      insertar.run("F", "Cancha", "publicado", '["Piscina"]');
      insertar.run("G", "Cancha", "publicado", '["Piscina"]');
      db.exec("UPDATE demo_establecimientos SET distrito='quinua' WHERE establecimiento_id='F'; UPDATE demo_establecimientos SET categoria='salon' WHERE establecimiento_id='G'");
      const filtros = {q: "cancha", servicio: "piscina", categoria: "cancha" as const, distrito: "ayacucho" as const};
      const pagina = await repo.leerPagina({limite: 2, desplazamiento: 1, ...filtros});
      assert.deepEqual(pagina.establecimientos.map(e=>e.establecimientoId), ["B","a"]);
      assert.equal(pagina.hayMas, true); assert.deepEqual(lotes, [["B","a"]]);
      const fin = await repo.leerPagina({limite: 2, desplazamiento: 2, ...filtros});
      assert.equal(fin.hayMas, false);
      assert.deepEqual(fin.establecimientos.map(e=>e.establecimientoId), ["a","b"]);
      assert.equal((await repo.leerPagina({limite: 2, desplazamiento: 10000, ...filtros})).establecimientos.length, 0);
      assert.equal((await repo.leerPagina({limite: 50, desplazamiento: 0, q: "piscina"})).establecimientos.length, 0);
    } finally { db.close(); }
  });
  for (const primero of ["q", "servicio"] as const) {
    it(`registro compartido por conexión, primero ${primero}`, async () => {
      for (let i=0;i<2;i++) {
        const {db, repo, recursos} = preparar();
        try {
          const nombres: string[] = [];
          const original = db.function.bind(db);
          db.function = ((...args: Parameters<DatabaseSync["function"]>) => {
            nombres.push(args[0]); return (original as Function)(...args);
          }) as DatabaseSync["function"];
          const otro = new RepositorioCatalogoEstablecimientosSql(db, recursos);
          await repo.leerPagina({limite: 1, desplazamiento: 0});
          assert.deepEqual(nombres, []);
          await repo.leerPagina({limite: 1, desplazamiento: 0, [primero]: "a"});
          await otro.leerPagina({limite: 1, desplazamiento: 0, q: "a", servicio: "a"});
          await repo.leerPagina({limite: 1, desplazamiento: 0, q: "b", servicio: "b"});
          assert.equal(nombres.length, 2); assert.equal(new Set(nombres).size, 2);
        } finally { db.close(); }
      }
    });
  }
  it("registro fallido permite reintento", async () => {
    const {db, repo} = preparar();
    try {
      const original = db.function;
      db.function = () => { throw new Error("registro fallido"); };
      await assert.rejects(repo.leerPagina({limite: 1, desplazamiento: 0, servicio: "a"}));
      db.function = original;
      assert.equal((await repo.leerPagina({limite: 1, desplazamiento: 0, servicio: "a"})).hayMas, false);
    } finally { db.close(); }
  });
});
