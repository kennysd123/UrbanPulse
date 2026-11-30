import { performance } from "node:perf_hooks";
import { DatabaseSync } from "node:sqlite";
import { crearClaveBusquedaCatalogo } from "../dist/src/establecimientos/aplicacion/consultar-catalogo-establecimientos.js";
import { RepositorioCatalogoEstablecimientosSql } from "../dist/src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../dist/src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import { SembradorDatosSinteticos } from "../dist/src/establecimientos/infraestructura/sembrador-datos-sinteticos.js";
import { RepositorioRecursosPublicosSql } from "../dist/src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";

const [path, seedText = "20261201"] = process.argv.slice(2);
const seed = Number(seedText);
const additional = 10000;
const repetitions = 30;
const categories = ["cancha", "karaoke", "salon", "recreo"];
const districts = ["ayacucho", "san_juan_bautista", "carmen_alto", "jesus_nazareno", "quinua", "andres_avelino_caceres"];

if (!path || !/^\d+$/.test(seedText) || !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) {
  throw new Error("Uso: node backend/performance/sqlite-eq01.mjs <ruta absoluta nueva> [semilla uint32 positiva]");
}

function populate(db) {
  let state = seed;
  function next() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  }
  const insert = db.prepare(
    "INSERT INTO demo_establecimientos (establecimiento_id,nombre_publico,categoria,descripcion_publica,distrito,direccion_civil,referencia_ubicacion,estado_publicacion,servicios_json,creado_en) VALUES (?,?,?,?,?,?,?,?,?,?)",
  );
  const resource = db.prepare(
    "INSERT INTO demo_recursos_establecimiento (recurso_id,establecimiento_id,nombre_recurso,modalidad,activo,creado_en) VALUES (?,?,?,?,?,?)",
  );
  const created = "2026-11-29T00:00:00Z";
  db.exec("PRAGMA foreign_keys = ON; BEGIN IMMEDIATE");
  try {
    for (let index = 1; index <= additional; index++) {
      const id = "eq01-" + String(index).padStart(5, "0");
      const category = categories[Math.floor(next() * categories.length)];
      const district = districts[Math.floor(next() * districts.length)];
      const status = next();
      const place = next() < 0.35 ? "parque sintético" : "plaza sintética";
      const service = next() < 0.5 ? "Estacionamiento" : "WiFi";
      const publication = status < 0.8 ? "publicado" : status < 0.9 ? "borrador" : "retirado";
      insert.run(id, "Complejo sintético " + index, category, "Instalación de laboratorio",
        district, "Jirón Sintético " + index, place, publication, JSON.stringify([service]), created);
      for (let unit = 1; unit <= 3; unit++) {
        resource.run(id + "-" + unit, id, "Ambiente " + unit, category, unit === 3 ? 0 : 1, created);
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function observeSql(db, calls, functions) {
  return new Proxy(db, {
    get(target, key) {
      if (key === "function") return (...args) => {
        functions.set(args[0], args);
        return target.function(...args);
      };
      if (key === "prepare") return (sql) => {
        const statement = target.prepare(sql);
        return {
          get(...params) {
            calls.push({ sql: sql.trim(), params, method: "get" });
            return statement.get(...params);
          },
          all(...params) {
            calls.push({ sql: sql.trim(), params, method: "all" });
            return statement.all(...params);
          },
        };
      };
      const member = target[key];
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
}

async function capture(db, options, fichaId) {
  const calls = [];
  const functions = new Map();
  const connection = observeSql(db, calls, functions);
  const resources = new RepositorioRecursosPublicosSql(connection);
  if (options === null) {
    await new RepositorioFichaEstablecimientoSql(connection).leerFichaPublica(fichaId);
    await resources.obtenerRecursosPublicosPorEstablecimiento(fichaId);
  } else {
    await new RepositorioCatalogoEstablecimientosSql(connection, resources)
      .leerPagina({ limite: 20, desplazamiento: 0, ...options });
  }
  return { calls, functions };
}

function measure(file, call, functions) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    for (const args of functions.values()) db.function(...args);
    let start = performance.now();
    const statement = db.prepare(call.sql);
    const output = statement[call.method](...call.params);
    const firstMs = performance.now() - start;
    const warmMs = [];
    for (let i = 0; i < repetitions; i++) {
      start = performance.now();
      statement[call.method](...call.params);
      warmMs.push(performance.now() - start);
    }
    const sorted = [...warmMs].sort((a, b) => a - b);
    return {
      ...call, resultRows: Array.isArray(output) ? output.length : Number(output !== undefined),
      firstMs, warmMs, p50Ms: sorted[Math.ceil(0.5 * repetitions) - 1],
      p95Ms: sorted[Math.ceil(0.95 * repetitions) - 1],
      plan: db.prepare("EXPLAIN QUERY PLAN " + call.sql).all(...call.params),
    };
  } finally {
    db.close();
  }
}

const baseline = new SembradorDatosSinteticos().sembrarRutaNueva(path);
const db = new DatabaseSync(baseline.ruta);
try {
  populate(db);
  const fichaIds = db.prepare(
    "SELECT establecimiento_id FROM demo_establecimientos WHERE estado_publicacion = 'publicado' AND establecimiento_id LIKE 'eq01-%' ORDER BY establecimiento_id LIMIT 32",
  ).all().map((row) => row.establecimiento_id);
  const cases = [
    ["catalogo-base", {}],
    ["categoria", { categoria: "cancha" }],
    ["distrito", { distrito: "ayacucho" }],
    ["categoria-distrito", { categoria: "cancha", distrito: "ayacucho" }],
    ["texto", { q: crearClaveBusquedaCatalogo("complejo") }],
    ["servicio", { servicio: crearClaveBusquedaCatalogo("estacionamiento") }],
    ["ubicacion", { ubicacion: crearClaveBusquedaCatalogo("parque sintético") }],
    ["filtros-k6", { categoria: "cancha", ubicacion: crearClaveBusquedaCatalogo("parque sintético") }],
    ["pagina-profunda", { desplazamiento: 5000 }],
    ["ficha", null],
  ];
  const measurements = {};
  for (const [name, options] of cases) {
    const { calls, functions } = await capture(db, options, fichaIds[0]);
    measurements[name] = calls.map((call) => measure(baseline.ruta, call, functions));
  }
  console.log(JSON.stringify({
    seed, additional, repetitions, demo: baseline, fichaIds, node: process.version,
    sqlite: db.prepare("SELECT sqlite_version() AS version").get().version,
    journalMode: db.prepare("PRAGMA journal_mode").get().journal_mode,
    pageCount: db.prepare("PRAGMA page_count").get().page_count,
    pageSize: db.prepare("PRAGMA page_size").get().page_size,
    establishments: db.prepare("SELECT count(*) AS total FROM demo_establecimientos").get().total,
    resources: db.prepare("SELECT count(*) AS total FROM demo_recursos_establecimiento").get().total,
    distribution: db.prepare("SELECT estado_publicacion, categoria, distrito, count(*) AS total FROM demo_establecimientos GROUP BY 1,2,3 ORDER BY 1,2,3").all(),
    textDistribution: db.prepare("SELECT referencia_ubicacion, servicios_json, count(*) AS total FROM demo_establecimientos GROUP BY 1,2 ORDER BY 1,2").all(),
    indexes: db.prepare("SELECT name, tbl_name, sql FROM sqlite_schema WHERE type = 'index' ORDER BY name").all(),
    measurements,
  }, null, 2));
} finally {
  db.close();
}
