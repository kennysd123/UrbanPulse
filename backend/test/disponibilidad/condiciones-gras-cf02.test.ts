// A1 · Tarea 1.2 (CF02): cobertura y condiciones de la selección de gras, versión reproducible por el
// canon v2 común (doble contrastado con los 12 vectores), precisión PEN, lectura sin efectos y contratos
// de las cinco rutas A1. Dobles: malla/CF01, OBS01 y lector M05 (A4/A2), reloj fijo y titular P1 → P2.
// La suite aislada no acredita la composición real (A4).

import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { abrirBaseHttps, enEscritura } from "../../src/piloto/infraestructura/base-https.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { GestionRecursosHttps } from "../../src/recursos/aplicacion/gestion-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { RepositorioEspacioCf01 } from "../../src/recursos/infraestructura/repositorio-espacio-cf01.js";
import {
  GestionPoliticaComercialGras, type Corte, type Escritura, type FichaComercial, type Titularidad, type VerificadorCortes,
} from "../../src/establecimientos/aplicacion/politica-comercial-gras.js";
import {
  AmbitoComercialSqlite, RepositorioPoliticaComercialGrasSql,
} from "../../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { MIGRACION_POLITICA_COMERCIAL_GRAS } from "../../src/establecimientos/infraestructura/migracion-politica-comercial-gras.js";
import {
  civilLimaAMs, partesLima, revisionAplicable, type Adelanto, type PoliticaGras, type RevisionPolitica,
} from "../../src/establecimientos/dominio/politica-comercial-gras.js";
import { crearHttpPoliticaComercialGras } from "../../src/establecimientos/presentacion/http-politica-comercial-gras.js";
import { openapiPoliticaComercialGras } from "../../src/establecimientos/presentacion/openapi-politica-comercial-gras.js";
import { GestionConfiguracionComercialGras, type RecursoComercial } from "../../src/recursos/aplicacion/configuracion-comercial-gras.js";
import type { RevisionConfiguracion, RevisionEspacial } from "../../src/recursos/dominio/configuracion-comercial-gras.js";
import { RepositorioConfiguracionComercialGrasSql } from "../../src/recursos/infraestructura/repositorio-configuracion-comercial-gras-sql.js";
import { MIGRACION_CONFIGURACION_COMERCIAL_GRAS } from "../../src/recursos/infraestructura/migracion-configuracion-comercial-gras.js";
import { crearHttpConfiguracionComercialGras } from "../../src/recursos/presentacion/http-configuracion-comercial-gras.js";
import { openapiConfiguracionComercialGras } from "../../src/recursos/presentacion/openapi-configuracion-comercial-gras.js";
import {
  calcularAdelanto, coberturaCompleta, condicionesIdenticas, historialCoherente, incompatible, leerClave, ordenarSeleccion,
  resolverOpcion, retencionActiva, revisionReconstruida, tarifar, tarifarPorBloque, validarClaves, MAX_BLOQUES_SELECCION,
} from "../../src/disponibilidad/dominio/resolver-condiciones-gras.js";
import {
  CondicionesGrasCF02, ConsultaPublicaCondicionesGras,
  type AmbitoObs01, type Condiciones, type CorteMalla, type Evidencia, type LecturaMallaCF01, type LecturaRetencionesM05,
  type Oferta, type Resultado,
} from "../../src/disponibilidad/aplicacion/condiciones-gras-cf02.js";
import { crearHttpCondicionesGras } from "../../src/disponibilidad/presentacion/http-condiciones-gras.js";
import { openapiCondicionesGras } from "../../src/disponibilidad/presentacion/openapi-condiciones-gras.js";

// ---------------------------------------------------------------------------------------------
// Doble del canon v2: transcripción literal de la referencia común (canon-v2-referencia.md,
// SHA-256 84998a913fd2b955104875a2571b0bf0b0959b13b06eb8b0b60f09ff1521e414). No es un serializador de producto.

const VERSION = 2;
const PREFIJO = "urbanpulse.gras.";
const cmp = (a: any, b: any) => a < b ? -1 : a > b ? 1 : 0;
const ordenados = (items: any[], por: (x: any) => any) => [...items].sort((a, b) => cmp(por(a), por(b)));
const bloquesCanon = (items: any[]) => [...items].sort((a, b) => cmp(a.inicioMs, b.inicioMs) || cmp(a.clave, b.clave));
const ambitoCanon = (items: any[]) => ordenados(items, e => e.productor).map(e => [e.productor, e.revision, e.huella, e.estado, e.desdeMs, e.hastaMs]);
const precio = (a: any) => a === null ? null : [a.tipo, a.valor];
const revisionesCanon = (r: any) => [r.titular, r.politica, r.configuracion, r.espacio, r.malla];
const seleccionCanon = (s: any) => bloquesCanon(s.bloques).map(b => [b.clave, b.inicioMs, b.finMs, b.revisionMalla, b.franja, b.tarifaCentimos]);
function encode(proposito: string, ...campos: unknown[]) {
  const canonico = JSON.stringify([proposito, VERSION, ...campos]);
  return { texto: canonico, bytes: Buffer.from(canonico, "utf8"), sha256: createHash("sha256").update(canonico, "utf8").digest("hex") };
}
const canon: Record<string, (e: any) => ReturnType<typeof encode>> = {
  canonHttp: ({ establecimientoId, recursoId, clavesDeBloque, condicionesVersion, opcion }) =>
    encode(PREFIJO + "inicio.http", establecimientoId, recursoId, [...clavesDeBloque].sort(cmp), condicionesVersion, opcion ?? null),
  canonCondiciones: c => encode(PREFIJO + "cf02.condiciones", c.establecimientoId, c.recursoId, c.propietarioId,
    revisionesCanon(c.revisiones), c.huellaComposicion, ambitoCanon(c.evidencias), [...c.unidades].sort(cmp),
    seleccionCanon(c), "PEN", c.modalidad, precio(c.adelanto), c.totalCentimos, c.adelantoCentimos),
  canonInstantanea: s => encode(PREFIJO + "inicio.instantanea", "M05", s.procesoId, s.clienteId,
    s.establecimientoId, s.recursoId, s.retencionId, s.propietarioId, revisionesCanon(s.revisiones),
    s.condicionesVersion, s.huellaComposicion, ambitoCanon(s.evidencias), seleccionCanon(s), [...s.unidades].sort(cmp),
    s.inicioUsoMs, s.finUsoMs, s.adquiridaEnMs, s.venceEnMs, "PEN", s.modoPago, s.opcionEfectiva,
    s.totalCentimos, s.adelantoCentimos, s.requeridoCentimos),
  canonClaveInterna: ({ perfil, procesoId }) => encode(PREFIJO + "m08.clave-interna", perfil, "M05", procesoId, "fijar_obligacion_inicio"),
  canonFijacion: ({ perfil, actorId, procesoId, claveInterna, huellaInstantanea }) => encode(PREFIJO + "m08.fijacion", perfil, actorId,
    "cliente", "fijar_obligacion_inicio", "M05", procesoId, claveInterna, huellaInstantanea),
};
const canonDoble = { canonCondiciones: (o: Oferta) => canon.canonCondiciones(o) };

const RUTA_VECTORES = [
  resolve(import.meta.dirname, "../../../test/fixtures/canon-v2-vectores.json"),
  resolve(process.cwd(), "test/fixtures/canon-v2-vectores.json"),
  resolve(process.cwd(), "backend/test/fixtures/canon-v2-vectores.json"),
].find(existsSync) ?? resolve(import.meta.dirname, "../../../test/fixtures/canon-v2-vectores.json");
const BYTES_VECTORES = 30417;
const SHA_VECTORES = "a9c25430ced55a8884cc1e7567d8929c5da3796d01ef5ce70e8cef7d6101f3f5";
const VERSION_CRUCE = "a159a5fc931a2082a677811c9ab44a9161e3fb9f461081fb0ea91d90be35e69c";
const VERSION_HERENCIA = "3ac2b166dd95d9c9a8bc4690da332032e029346d6c387309564d3d9d9c6d1426";
const HTTP_TOTAL_SIN_OPCION = "b5e9df80c75d66329d06bc83c63e28caffc6d34983d75dbc655e318c0944e831";

function vectores(): { id: string; funcion: string; entrada: any; textoCanonico: string; bytesHex: string; sha256: string }[] {
  assert.ok(existsSync(RUTA_VECTORES), `fixture obligatorio canon-v2-vectores.json ausente en ${RUTA_VECTORES}`);
  const bytes = readFileSync(RUTA_VECTORES);
  assert.equal(bytes.length, BYTES_VECTORES, "vectores canon v2 tamaño inesperado");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), SHA_VECTORES, "vectores canon v2 alterados");
  const documento = JSON.parse(bytes.toString("utf8"));
  assert.equal(documento.version, 2);
  return documento.vectors;
}

// ---------------------------------------------------------------------------------------------
// Dobles comunes.

const AHORA = Date.parse("2026-12-05T12:00:00Z");
const H = 3_600_000;
const MAX = Number.MAX_SAFE_INTEGER;
const hex = (c: string) => c.repeat(64);
const ev = (productor: string, desdeMs = 0, hastaMs = MAX, estado: Evidencia["estado"] = "cubierto"): Evidencia =>
  ({ productor, revision: productor + "-r1", huella: hex("c"), estado, desdeMs, hastaMs });

class CortesPrueba implements VerificadorCortes {
  private readonly lecturas = new WeakSet<object>();
  private readonly escrituras = new WeakSet<object>();
  abrir(escritura = false): Escritura {
    const c = Object.freeze({}) as Escritura;
    this.lecturas.add(c);
    if (escritura) this.escrituras.add(c);
    return c;
  }
  revocar(c: Corte) { this.lecturas.delete(c); this.escrituras.delete(c); }
  exigirCorte(c: Corte) { if (!this.lecturas.has(c)) throw new Error("Corte no vigente"); }
  exigirEscritura(s: Escritura) { if (!this.escrituras.has(s)) throw new Error("Escritura no vigente"); }
}

const diurna = { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 } as const;
const nocturna18 = { tipo: "nocturna", inicioHora: "18:00", finHora: "00:00", cruceMedianoche: true, tarifaCentimos: 9000 } as const;
const nocturna00 = { tipo: "nocturna", inicioHora: "00:00", finHora: "06:00", cruceMedianoche: false, tarifaCentimos: 11000 } as const;
const pb3000 = { tipo: "porcentaje_pb", valor: 3000 } as const;
const CLAVE_23 = "g1.gras-01.2026-12-05.23";
const CLAVE_00 = "g1.gras-01.2026-12-06.00";

function revisionM02(revision: number, desdeMs: number, politica: PoliticaGras): RevisionPolitica {
  return { revision, desdeMs, politica, actorId: "prop-01", registradaEnMs: 1, revisionTitular: hex("9") };
}

type Escenario = {
  titular: Titularidad | null; ficha: FichaComercial | null; politicas: RevisionPolitica[];
  configuraciones: RevisionConfiguracion[]; recurso: RecursoComercial | null; espacio: RevisionEspacial[];
  malla: (claves: readonly string[]) => CorteMalla;
  ocupaciones: { evidencia: Evidencia[]; impedimento: boolean };
  m05: ReturnType<LecturaRetencionesM05["leer"]>;
  obs01: ReturnType<AmbitoObs01["evaluar"]>;
  requeridos?: string[];
  reloj?: number;
};

/** Escenario de los vectores condiciones-*: est-01/gras-01, titular prop-01 (t-7), política rev 4, espacio rev 3. */
function escenarioVector(politica: PoliticaGras = { modalidadPago: "eleccion", adelanto: pb3000, franjas: [diurna, nocturna18, nocturna00] }): Escenario {
  const revisionMalla: Record<string, number> = { [CLAVE_23]: 6, [CLAVE_00]: 7 };
  return {
    titular: { propietarioId: "prop-01", revisionTitular: "t-7" },
    ficha: { categoria: "cancha", estadoPublicacion: "publicado" },
    politicas: [1, 2, 3].map(r => revisionM02(r, r * 1000, { modalidadPago: "total", adelanto: null, franjas: [diurna] }))
      .concat(revisionM02(4, civilLimaAMs("2026-12-05", 8)!, politica)),
    configuraciones: [],
    recurso: { recursoId: "gras-01", establecimientoId: "est-01", modalidad: "gras_sintetico", activo: true },
    espacio: [{ revision: 3, desde: 0, asignaciones: [{ recursoId: "gras-01", unidades: ["unidad-b", "unidad-a"] }] }],
    malla: claves => ({ estado: "acreditada", malla: hex("1"), huellaComposicion: hex("2"), evidencia: [],
      bloques: claves.filter(c => c in revisionMalla).map(c => {
        const k = leerClave(c)!;
        return { clave: c, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: revisionMalla[c] };
      }) }),
    ocupaciones: { impedimento: false, evidencia: [{ productor: "cf01", revision: "oc-2", huella: hex("4"), estado: "excluido",
      desdeMs: 1796529600000, hastaMs: 1796536800000 }] },
    m05: { retenciones: [], evidencia: [{ productor: "m05", revision: "ret-9", huella: hex("3"), estado: "cubierto",
      desdeMs: 1796529600000, hastaMs: 1796536800000 }] },
    obs01: { estado: "acreditado", evidencia: [] },
    requeridos: ["cf01", "m05"],
  };
}

function cf02(e: Escenario, cortes = new CortesPrueba(), llamadas: string[] = []) {
  const vigente = (c: Corte) => cortes.exigirCorte(c);
  const fuente = new CondicionesGrasCF02({
    verificador: cortes,
    m02: {
      titular: (c) => (vigente(c), llamadas.push("m02.titular"), e.titular),
      establecimiento: (c) => (vigente(c), e.ficha),
      politicas: (c) => (vigente(c), e.politicas),
    },
    m03: {
      recurso: (c) => (vigente(c), e.recurso),
      configuraciones: (c) => (vigente(c), e.configuraciones),
      espacio: (c) => (vigente(c), e.espacio),
    },
    malla: {
      bloques: (c, q) => (vigente(c), llamadas.push("malla.bloques"), e.malla(q.claves)),
      ocupaciones: (c, q) => (vigente(c), llamadas.push(`cf01.ocupaciones:${q.unidades.join(",")}`), e.ocupaciones),
    },
    retenciones: { leer: (c, q) => (vigente(c), llamadas.push(`m05.leer:${q.establecimientoId}:${q.unidades.join(",")}:${q.inicioMs}-${q.finMs}@${q.ahoraMs}`), e.m05) },
    obs01: { evaluar: (c) => (vigente(c), llamadas.push("obs01"), e.obs01) },
    canon: canonDoble,
    reloj: () => e.reloj ?? AHORA,
    ...(e.requeridos ? { productoresRequeridos: e.requeridos } : {}),
  });
  return { fuente, cortes, llamadas,
    consultar: (claves: string[], opcion?: "total" | "adelanto", fecha = "2026-12-05") =>
      fuente.consultar(cortes.abrir(), { recursoId: "gras-01", fecha, clavesDeBloque: claves, ...(opcion ? { opcion } : {}) }) };
}

function libre(r: Resultado<Condiciones>) {
  assert.equal(r.ok, true, JSON.stringify(r));
  if (!r.ok || r.valor.cobertura !== "Libre") assert.fail("se esperaba Libre: " + JSON.stringify(r));
  return r.valor;
}
const cobertura = (r: Resultado<Condiciones>) => r.ok ? r.valor.cobertura : r.error;

// ---------------------------------------------------------------------------------------------

test("Canon v2: el doble reproduce los 12 vectores compartidos (texto, bytes y SHA-256)", () => {
  const lista = vectores();
  assert.equal(lista.length, 12);
  assert.deepEqual([...new Set(lista.map(v => v.funcion))].sort(),
    ["canonClaveInterna", "canonCondiciones", "canonFijacion", "canonHttp", "canonInstantanea"]);
  for (const v of lista) {
    const r = canon[v.funcion](v.entrada);
    assert.equal(r.texto, v.textoCanonico, v.id);
    assert.equal(r.bytes.toString("hex"), v.bytesHex, v.id);
    assert.equal(r.sha256, v.sha256, v.id);
  }
});

test("CF02 reproduce de extremo a extremo los vectores condiciones-* y la versión del inicio HTTP", t => {
  const eleccion = cf02(escenarioVector());
  const sinOpcion = libre(eleccion.consultar([CLAVE_00, CLAVE_23]));
  assert.equal(sinOpcion.condicionesVersion, VERSION_CRUCE);
  assert.equal(sinOpcion.opcionEfectiva, null);
  assert.equal(sinOpcion.requeridoCentimos, null);
  const lista = vectores();
  assert.deepEqual(sinOpcion.oferta, lista.find(v => v.id === "condiciones-arreglos-reordenados")!.entrada);
  assert.deepEqual(sinOpcion.oferta.bloques.map(b => [b.clave, b.revisionMalla, b.franja, b.tarifaCentimos]),
    [[CLAVE_23, 6, "nocturna", 9000], [CLAVE_00, 7, "nocturna", 11000]]);
  // La versión no depende de la opción; el importe requerido sí.
  const adelanto = libre(eleccion.consultar([CLAVE_23, CLAVE_00], "adelanto"));
  const total = libre(eleccion.consultar([CLAVE_23, CLAVE_00], "total"));
  assert.deepEqual([adelanto.condicionesVersion, adelanto.requeridoCentimos, adelanto.oferta.adelantoCentimos], [VERSION_CRUCE, 6000, 6000]);
  assert.deepEqual([total.condicionesVersion, total.requeridoCentimos], [VERSION_CRUCE, 20000]);

  const herencia = cf02(escenarioVector({ modalidadPago: "total", adelanto: null, franjas: [diurna, nocturna18, nocturna00] }));
  const t1 = libre(herencia.consultar([CLAVE_00, CLAVE_23]));
  assert.deepEqual([t1.condicionesVersion, t1.opcionEfectiva, t1.requeridoCentimos, t1.oferta.adelantoCentimos, t1.oferta.revisiones.configuracion],
    [VERSION_HERENCIA, "total", 20000, null, null]);
  assert.deepEqual(herencia.consultar([CLAVE_00, CLAVE_23], "adelanto"), { ok: false, error: "ENTRADA_INVALIDA" });
  const inicio = { establecimientoId: t1.oferta.establecimientoId, recursoId: t1.oferta.recursoId,
    clavesDeBloque: [CLAVE_00, CLAVE_23], condicionesVersion: t1.condicionesVersion };
  assert.equal(canon.canonHttp(inicio).sha256, HTTP_TOTAL_SIN_OPCION);
});

test("Selección: claves M04, duplicados, ajenas, fuera de malla, huecos, más de cinco bloques y medianoche", () => {
  assert.deepEqual(leerClave(CLAVE_00), { clave: CLAVE_00, recursoId: "gras-01", fecha: "2026-12-06", hora: 0, inicioEsperadoMs: 1796533200000 });
  for (const mala of ["g1.gras-01.2026-12-05.24", "g2.gras-01.2026-12-05.10", "g1.gras 01.2026-12-05.10", "g1.gras-01.2026-02-30.10", 7]) {
    assert.equal(leerClave(mala), undefined, String(mala));
  }
  assert.equal(validarClaves("gras-01", [CLAVE_23, CLAVE_23]), "SELECCION_INCOMPATIBLE");
  assert.equal(validarClaves("gras-01", ["g1.gras-02.2026-12-05.23"]), "SELECCION_INCOMPATIBLE");
  assert.equal(validarClaves("gras-01", []), "ENTRADA_INVALIDA");
  assert.equal(validarClaves("gras-01", "g1"), "ENTRADA_INVALIDA");
  // eslint-disable-next-line no-sparse-arrays
  assert.equal(validarClaves("gras-01", [CLAVE_23, , CLAVE_00]), "ENTRADA_INVALIDA");
  assert.equal(MAX_BLOQUES_SELECCION, 24);
  assert.equal(validarClaves("gras-01", Array.from({ length: MAX_BLOQUES_SELECCION + 1 }, () => CLAVE_23)), "SELECCION_INCOMPATIBLE");

  const claves = (horas: number[], fecha = "2026-12-05") => horas.map(h => `g1.gras-01.${fecha}.${String(h).padStart(2, "0")}`);
  const malla = (lista: string[]) => lista.map(c => { const k = leerClave(c)!; return { clave: c, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: 1 }; });
  const largas = [...claves([18, 19, 20, 21, 22, 23]), ...claves([0, 1], "2026-12-06")];
  const ordenada = ordenarSeleccion(validarClaves("gras-01", [...largas].reverse()) as any, malla(largas));
  assert.ok(Array.isArray(ordenada));
  assert.deepEqual(ordenada.map(b => b.clave), largas);
  const conHueco = claves([10, 12]);
  assert.equal(ordenarSeleccion(validarClaves("gras-01", conHueco) as any, malla(conHueco)), "SELECCION_INCOMPATIBLE");
  assert.equal(ordenarSeleccion(validarClaves("gras-01", claves([10, 11])) as any, malla(claves([10]))), "SELECCION_INCOMPATIBLE");
  const corrida = malla(claves([10])).map(b => ({ ...b, inicioMs: b.inicioMs + 60_000, finMs: b.finMs + 60_000 }));
  assert.equal(ordenarSeleccion(validarClaves("gras-01", claves([10])) as any, corrida), "SELECCION_INCOMPATIBLE");
  const media = malla(claves([10])).map(b => ({ ...b, finMs: b.inicioMs + 1_800_000 }));
  assert.equal(ordenarSeleccion(validarClaves("gras-01", claves([10])) as any, media), "SELECCION_INCOMPATIBLE");
  assert.equal(ordenarSeleccion(validarClaves("gras-01", claves([10])) as any, [...malla(claves([10])), ...malla(claves([10]))]), "SELECCION_INCOMPATIBLE");
});

test("Precisión PEN: suma entera, límite seguro, adelanto fijo/porcentual con un redondeo mitad hacia arriba", () => {
  assert.equal(calcularAdelanto(20000, "eleccion", pb3000), 6000);
  assert.equal(calcularAdelanto(333, "eleccion", { tipo: "porcentaje_pb", valor: 5000 }), 167);
  assert.equal(calcularAdelanto(3, "adelanto", { tipo: "porcentaje_pb", valor: 5000 }), 2);
  assert.equal(calcularAdelanto(1, "adelanto", { tipo: "porcentaje_pb", valor: 1 }), "adelanto_invalido");
  assert.equal(calcularAdelanto(19999, "adelanto", { tipo: "porcentaje_pb", valor: 1 }), 2);
  assert.equal(calcularAdelanto(MAX, "eleccion", { tipo: "porcentaje_pb", valor: 10000 }), MAX);
  assert.equal(calcularAdelanto(MAX, "eleccion", { tipo: "porcentaje_pb", valor: 9999 }),
    Number((BigInt(MAX) * 9999n * 2n + 10000n) / 20000n));
  assert.equal(calcularAdelanto(10, "adelanto", { tipo: "fijo", valor: 10 }), 10);
  assert.equal(calcularAdelanto(10, "adelanto", { tipo: "fijo", valor: 11 }), "adelanto_invalido");
  assert.equal(calcularAdelanto(10, "total", null), null);
  assert.equal(calcularAdelanto(10, "total", pb3000), "adelanto_invalido");
  assert.equal(calcularAdelanto(10, "adelanto", null), "adelanto_invalido");
  assert.deepEqual([resolverOpcion("eleccion", undefined), resolverOpcion("eleccion", "adelanto"), resolverOpcion("total", undefined),
    resolverOpcion("adelanto", undefined), resolverOpcion("adelanto", "total")], [null, "adelanto", "total", "adelanto", "ENTRADA_INVALIDA"]);

  const bloque = (clave: string) => { const k = leerClave(clave)!; return { clave, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: 1 }; };
  const limite = { modalidadPago: "total" as const, adelanto: null, franjas: [{ ...nocturna18, tarifaCentimos: MAX }, { ...nocturna00, tarifaCentimos: 1 }] };
  assert.deepEqual(tarifar([bloque(CLAVE_23)], limite), { totalCentimos: MAX, bloques: [{ ...bloque(CLAVE_23), franja: "nocturna", tarifaCentimos: MAX }] });
  assert.equal(tarifar([bloque(CLAVE_23), bloque(CLAVE_00)], limite), "importe_fuera_de_rango");
  assert.equal(tarifar([bloque("g1.gras-01.2026-12-05.12")], { ...limite, franjas: [nocturna18] }), "franja_no_cubre");
  const desborde = cf02({ ...escenarioVector({ ...limite }) });
  assert.equal(cobertura(desborde.consultar([CLAVE_23, CLAVE_00])), "Por verificar");
});

test("Cobertura: completa → Libre; incompleta, vencida, revocada o duplicada → Por verificar; impedimento → No disponible", () => {
  const base = escenarioVector();
  const claves = [CLAVE_23, CLAVE_00];
  assert.equal(cobertura(cf02(base).consultar(claves)), "Libre");
  const casos: [string, Partial<Escenario>, string][] = [
    ["M05 sin evidencia aunque la lista esté vacía", { m05: { retenciones: [], evidencia: [] } }, "Por verificar"],
    ["CF01 sin evidencia", { ocupaciones: { impedimento: false, evidencia: [] } }, "Por verificar"],
    ["ventana M05 vencida antes del fin", { m05: { retenciones: [], evidencia: [ev("m05", 1796529600000, 1796533200000)] } }, "Por verificar"],
    ["productor duplicado contradictorio", { m05: { retenciones: [], evidencia: [ev("m05"), ev("m05")] } }, "Por verificar"],
    ["huella inválida", { m05: { retenciones: [], evidencia: [{ ...ev("m05"), huella: "x" }] } }, "Por verificar"],
    ["OBS01 revocado", { obs01: { estado: "revocado" } }, "Por verificar"],
    ["OBS01 vencido", { obs01: { estado: "vencido" } }, "Por verificar"],
    ["OBS01 no acreditado", { obs01: { estado: "no_acreditado" } }, "Por verificar"],
    ["malla no acreditada", { malla: () => ({ estado: "no_acreditada" }) }, "Por verificar"],
    ["titular ausente", { titular: null }, "Por verificar"],
    ["política ausente", { politicas: [] }, "Por verificar"],
    ["sin composición espacial", { espacio: [] }, "Por verificar"],
    ["impedimento CF01 aun con OBS01 revocado", { ocupaciones: { impedimento: true, evidencia: [] }, obs01: { estado: "revocado" } }, "No disponible"],
    ["retención M05 activa sobre la misma unidad", { m05: { evidencia: [], retenciones: [
      { retencionId: "r", unidades: ["unidad-a"], inicioMs: 1796533200000, finMs: 1796536800000, venceMs: AHORA + 1 }] } }, "No disponible"],
    ["retención expirada a igualdad con venceEn", { m05: { evidencia: base.m05.evidencia, retenciones: [
      { retencionId: "r", unidades: ["unidad-a"], inicioMs: 1796529600000, finMs: 1796536800000, venceMs: AHORA }] } }, "Libre"],
    ["retención adyacente (fin = inicio)", { m05: { evidencia: base.m05.evidencia, retenciones: [
      { retencionId: "r", unidades: ["unidad-a"], inicioMs: 1796526000000, finMs: 1796529600000, venceMs: AHORA + 600_000 }] } }, "Libre"],
    ["retención de otra unidad", { m05: { evidencia: base.m05.evidencia, retenciones: [
      { retencionId: "r", unidades: ["unidad-z"], inicioMs: 1796529600000, finMs: 1796536800000, venceMs: AHORA + 600_000 }] } }, "Libre"],
    ["exclusión acreditada de CF01 y M05", { m05: { retenciones: [], evidencia: [ev("m05", 0, MAX, "excluido")] } }, "Libre"],
    ["recurso inactivo", { recurso: { ...base.recurso!, activo: false } }, "NO_ENCONTRADO"],
    ["establecimiento no publicado", { ficha: { categoria: "cancha", estadoPublicacion: "borrador" } }, "NO_ENCONTRADO"],
    ["unidades cambian a mitad de la selección", { espacio: [...base.espacio, { revision: 4, desde: 1796533200000, asignaciones: [] }] }, "SELECCION_INCOMPATIBLE"],
    ["bloque cerrado en la malla", { malla: claves2 => ({ ...(base.malla(claves2) as any), bloques: (base.malla(claves2) as any).bloques.slice(0, 1) }) }, "SELECCION_INCOMPATIBLE"],
    ["revisión M02 de contenido idéntico dentro de la selección (D4)", { politicas: [...base.politicas, revisionM02(5, 1796533200000, base.politicas[3].politica)] }, "Libre"],
    ["revisión M02 que cambia la modalidad dentro de la selección (D4)", { politicas: [...base.politicas,
      revisionM02(5, 1796533200000, { ...base.politicas[3].politica, modalidadPago: "total", adelanto: null })] }, "SELECCION_INCOMPATIBLE"],
    ["override M03 que ya incumple M02", { configuraciones: [{ revision: 1, desdeMs: 0, actorId: "p", registradaEnMs: 0,
      especificos: { modalidadPago: "eleccion", adelanto: null, franjas: null } }],
      politicas: [revisionM02(4, 0, { modalidadPago: "total", adelanto: null, franjas: [nocturna18, nocturna00] })] }, "Por verificar"],
    ["franja que no cubre el bloque", { politicas: [revisionM02(4, 0, { modalidadPago: "total", adelanto: null, franjas: [nocturna18] })] }, "Por verificar"],
  ];
  for (const [nombre, cambio, esperado] of casos) {
    assert.equal(cobertura(cf02({ ...base, ...cambio }).consultar(claves)), esperado, nombre);
  }
  assert.equal(cobertura(cf02(base).consultar(claves, undefined, "2026-12-06")), "SELECCION_INCOMPATIBLE");
  assert.equal(coberturaCompleta([ev("a")], ["a", "b"], 0, 1), false);
  assert.equal(incompatible({ unidades: ["u"], inicioMs: 0, finMs: 10 }, { unidades: ["u"], inicioMs: 10, finMs: 20 }), false);
  assert.deepEqual([retencionActiva(AHORA, AHORA), retencionActiva(AHORA + 1, AHORA)], [false, true]);
});

test("Lectura por puertos sin efectos, reevaluación bajo escritura y versión sensible a titular y política", () => {
  const base = escenarioVector();
  const llamadas: string[] = [];
  const caso = cf02(base, new CortesPrueba(), llamadas);
  const primera = libre(caso.consultar([CLAVE_23, CLAVE_00]));
  assert.deepEqual(llamadas, ["malla.bloques", "cf01.ocupaciones:unidad-a,unidad-b",
    `m05.leer:est-01:unidad-a,unidad-b:1796529600000-1796536800000@${AHORA}`, "obs01", "m02.titular"]);
  assert.equal(libre(caso.consultar([CLAVE_23, CLAVE_00])).condicionesVersion, primera.condicionesVersion, "reproducible");

  const escritura = caso.cortes.abrir(true);
  const reevaluada = libre(caso.fuente.reevaluar(escritura, { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: [CLAVE_00, CLAVE_23] }, "adelanto"));
  assert.equal(reevaluada.condicionesVersion, primera.condicionesVersion);
  assert.equal(reevaluada.requeridoCentimos, 6000);
  assert.deepEqual(caso.fuente.reevaluar(escritura, { establecimientoId: "otro", recursoId: "gras-01", clavesDeBloque: [CLAVE_23] }),
    { ok: false, error: "NO_ENCONTRADO" });
  assert.throws(() => caso.fuente.reevaluar(caso.cortes.abrir(false), { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: [CLAVE_23] }), /Escritura no vigente/);
  const revocado = caso.cortes.abrir(true);
  caso.cortes.revocar(revocado);
  assert.throws(() => caso.fuente.consultar(revocado, { recursoId: "gras-01", fecha: "2026-12-05", clavesDeBloque: [CLAVE_23] }), /Corte no vigente/);
  assert.throws(() => caso.fuente.consultar(Object.freeze({}) as Corte, { recursoId: "gras-01", fecha: "2026-12-05", clavesDeBloque: [CLAVE_23] }), /Corte no vigente/);

  const otroTitular = libre(cf02({ ...base, titular: { propietarioId: "prop-02", revisionTitular: "t-8" } }).consultar([CLAVE_23, CLAVE_00]));
  assert.notEqual(otroTitular.condicionesVersion, primera.condicionesVersion);
  assert.equal(otroTitular.oferta.propietarioId, "prop-02");
  const otraPolitica = libre(cf02({ ...base, politicas: [...base.politicas.slice(0, 3),
    { ...base.politicas[3], revision: 5, politica: { ...base.politicas[3].politica, adelanto: { tipo: "fijo", valor: 5000 } } }] })
    .consultar([CLAVE_23, CLAVE_00]));
  assert.notEqual(otraPolitica.condicionesVersion, primera.condicionesVersion);
  const otraMalla = libre(cf02({ ...base, malla: c => ({ ...(base.malla(c) as any), malla: hex("5") }) }).consultar([CLAVE_23, CLAVE_00]));
  assert.notEqual(otraMalla.condicionesVersion, primera.condicionesVersion);
});

// ---------------------------------------------------------------------------------------------
// Integración modular SQLite (M02/M03 reales) + dobles de malla/CF01, OBS01 y M05, por HTTP.

test("DF-A02 en CF02: pasado, horizonte civil America/Lima y selecciones parcialmente inadmisibles", () => {
  // Reloj base 2026-12-05T12:00Z = 07:00 Lima. Malla, evidencias y política cubren cualquier hora.
  const generico = (reloj?: number): Escenario => ({
    ...escenarioVector(), reloj,
    politicas: [revisionM02(1, 0, { modalidadPago: "eleccion", adelanto: pb3000, franjas: [diurna, nocturna18, nocturna00] })],
    malla: claves => ({ estado: "acreditada", malla: hex("1"), huellaComposicion: hex("2"), evidencia: [],
      bloques: claves.map(c => { const k = leerClave(c)!; return { clave: c, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: 1 }; }) }),
    ocupaciones: { impedimento: false, evidencia: [ev("cf01")] },
    m05: { retenciones: [], evidencia: [ev("m05")] },
  });
  const g = (fecha: string, horas: number[]) => horas.map(h => `g1.gras-01.${fecha}.${String(h).padStart(2, "0")}`);
  // Paridad exacta consultar/reevaluar en cada caso (mismo reloj del ámbito autorizado).
  const consulta = (lista: string[], reloj?: number) => {
    const caso = cf02(generico(reloj));
    const consultado = cobertura(caso.consultar(lista, undefined, leerClave(lista[0])!.fecha));
    const reevaluado = cobertura(caso.fuente.reevaluar(caso.cortes.abrir(true),
      { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: lista }));
    assert.equal(reevaluado, consultado, "paridad consultar/reevaluar " + lista.join(","));
    return consultado;
  };
  assert.equal(consulta(g("2026-12-05", [6])), "SELECCION_INCOMPATIBLE", "pasado");
  assert.equal(consulta(g("2026-12-05", [7])), "SELECCION_INCOMPATIBLE", "inicio == ahora es pasado (como M05)");
  assert.equal(consulta(g("2026-12-05", [8])), "Libre", "primer bloque futuro de hoy");
  assert.equal(consulta(g("2026-12-05", [6, 7, 8])), "SELECCION_INCOMPATIBLE", "parcialmente pasada");
  assert.equal(consulta(g("2027-01-03", [10])), "Libre", "fecha 30 del horizonte");
  assert.equal(consulta(g("2027-01-04", [10])), "SELECCION_INCOMPATIBLE", "fecha 31");
  assert.equal(consulta([...g("2027-01-03", [23]), ...g("2027-01-04", [0])]), "SELECCION_INCOMPATIBLE", "parcialmente fuera");
  // Límite civil: a las 23:59:59 Lima (UTC ya es el día siguiente) el horizonte aún termina el 2027-01-03.
  const ultimoSegundo = Date.parse("2026-12-06T04:59:59Z");
  const medianocheLima = Date.parse("2026-12-06T05:00:00Z");
  assert.equal(consulta(g("2027-01-03", [10]), ultimoSegundo), "Libre");
  assert.equal(consulta(g("2027-01-04", [10]), ultimoSegundo), "SELECCION_INCOMPATIBLE");
  assert.equal(consulta(g("2027-01-04", [10]), medianocheLima), "Libre", "el horizonte avanza a medianoche Lima");
  assert.equal(consulta(g("2026-12-05", [23]), medianocheLima), "SELECCION_INCOMPATIBLE", "ayer civil");
  // También en reevaluar (ruta de M05), sin sustituir la revalidación de M05 dentro de su escritura.
  const caso = cf02(generico());
  assert.deepEqual(caso.fuente.reevaluar(caso.cortes.abrir(true),
    { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: g("2026-12-05", [6]) }),
  { ok: false, error: "SELECCION_INCOMPATIBLE" });
  assert.equal(cobertura(caso.fuente.reevaluar(caso.cortes.abrir(true),
    { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: g("2026-12-05", [8]) })), "Libre");
});

const ORIGEN = "https://127.0.0.1:5191";

function mallaGenerica(ambito: AmbitoComercialSqlite, estado: { impedimento: boolean }): LecturaMallaCF01 {
  return {
    bloques: (c, q) => {
      ambito.exigirCorte(c);
      return { estado: "acreditada", malla: hex("a"), huellaComposicion: hex("b"), evidencia: [ev("m04")],
        bloques: q.claves.map(clave => { const k = leerClave(clave)!; return { clave, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: 1 }; }) };
    },
    ocupaciones: c => (ambito.exigirCorte(c), { evidencia: [ev("cf01")], impedimento: estado.impedimento }),
  };
}

async function integracion(t: TestContext, opciones: { idRecurso?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-a1-cf02-"));
  const db = abrirBaseHttps(join(dir, "piloto.sqlite"));
  db.exec(MIGRACION_POLITICA_COMERCIAL_GRAS + MIGRACION_CONFIGURACION_COMERCIAL_GRAS);
  t.after(() => { if (db.isOpen) db.close(); rmSync(dir, { recursive: true, force: true }); });
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, () => AHORA, 3_600_000);
  const sesion = async (nombre: string, rol: "propietario" | "cliente") => {
    const datos = { correo: `${nombre}@example.test`, contrasena: randomBytes(24).toString("base64url") };
    if (rol === "cliente") await acceso.registrar(datos);
    else await acceso.aprovisionar(datos, rol, "operador-a1");
    const s = (await acceso.iniciar(datos))!;
    return { token: s.token, id: s.principal.usuarioId };
  };
  const p1 = await sesion("p1", "propietario");
  const p2 = await sesion("p2", "propietario");
  const cliente = await sesion("cliente", "cliente");
  const repoEst = new RepositorioEstablecimientosHttps(db);
  const est = new GestionEstablecimientos(acceso, repoEst, randomUUID, () => AHORA).alta(p1.token, {
    nombrePublico: "Cancha CF02", categoria: "cancha", ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. CF02 1" },
  }).establecimientoId;
  const recursos = new GestionRecursosHttps(acceso, repoEst, new RepositorioRecursosHttps(db),
    opciones.idRecurso ? () => opciones.idRecurso! : randomUUID);
  const rec = recursos.alta(p1.token, est, { nombre: "Gras CF02" }).recurso.recursoId;
  recursos.activar(p1.token, est, rec);
  db.prepare("UPDATE establecimientos SET estado='publicado' WHERE id=?").run(est);
  enEscritura(db, () => new RepositorioEspacioCf01(db).guardar(est, { revision: 1, desde: 0,
    asignaciones: [{ recursoId: rec, unidades: ["u-2", "u-1"] }] }, ["u-1", "u-2"], p1.id, AHORA, "cf02"));

  const ambito = new AmbitoComercialSqlite(db);
  const repoM02 = new RepositorioPoliticaComercialGrasSql(db, ambito);
  const repoM03 = new RepositorioConfiguracionComercialGrasSql(db, ambito);
  const estadoMalla = { impedimento: false };
  const lecturasM05: unknown[] = [];
  const obs01: { estado: ReturnType<AmbitoObs01["evaluar"]> } = { estado: { estado: "acreditado", evidencia: [] } };
  const fuente = new CondicionesGrasCF02({
    verificador: ambito, m02: repoM02, m03: repoM03, malla: mallaGenerica(ambito, estadoMalla),
    retenciones: { leer: (c, q) => (ambito.exigirCorte(c), lecturasM05.push(q), { evidencia: [ev("m05")], retenciones: [] }) },
    obs01: { evaluar: c => (ambito.exigirCorte(c), obs01.estado) }, canon: canonDoble, reloj: () => AHORA,
  });
  const manejadores = [
    crearHttpPoliticaComercialGras(new GestionPoliticaComercialGras(acceso, ambito, repoM02, () => AHORA), ORIGEN),
    crearHttpConfiguracionComercialGras(new GestionConfiguracionComercialGras(acceso, ambito, repoM03, repoM02, () => AHORA), ORIGEN),
    crearHttpCondicionesGras(new ConsultaPublicaCondicionesGras(fuente, ambito)),
  ];
  const srv = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    for (const m of manejadores) if (await m(req, res)) return;
    res.statusCode = 418;
    res.end();
  });
  await new Promise<void>(r => srv.listen(0, "127.0.0.1", r));
  t.after(() => new Promise<void>(r => { srv.closeAllConnections(); srv.close(() => r()); }));
  const { port } = srv.address() as AddressInfo;
  const http = (metodo: string, ruta: string, token?: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) =>
    new Promise<{ estado: number; cuerpo: any; cabeceras: IncomingMessage["headers"] }>((ok, ko) => {
      const datos = cuerpo === undefined ? undefined : JSON.stringify(cuerpo);
      const req = request({ agent: false, host: "127.0.0.1", port, method: metodo, path: ruta, headers: {
        ...(token ? { cookie: `__Host-urbanpulse_sesion=${token}` } : {}),
        ...(datos ? { "content-type": "application/json", "content-length": Buffer.byteLength(datos), origin: ORIGEN } : {}),
        ...cabeceras,
      } }, res => {
        const partes: Buffer[] = [];
        res.on("data", p => partes.push(p));
        res.on("end", () => ok({ estado: res.statusCode ?? 0, cabeceras: res.headers,
          cuerpo: partes.length ? JSON.parse(Buffer.concat(partes).toString("utf8")) : undefined }));
      });
      req.on("error", ko);
      req.end(datos);
    });
  const claves = (fecha: string, horas: number[]) => horas.map(h => `g1.${rec}.${fecha}.${String(h).padStart(2, "0")}`);
  const condiciones = (fecha: string, lista: string[], opcion?: string) =>
    `/api/v1/recursos/${rec}/condiciones-gras?fecha=${fecha}${lista.map(c => "&clavesDeBloque=" + encodeURIComponent(c)).join("")}${opcion ? "&opcion=" + opcion : ""}`;
  return { db, p1, p2, cliente, est, rec, http, claves, condiciones, estadoMalla, obs01, lecturasM05, ambito, repoM02, repoM03, fuente };
}

const politicaPut = (extra: Record<string, unknown> = {}) => ({ revisionEsperada: null, vigenteDesde: "2026-12-05T08:00:00",
  modalidadPago: "eleccion", adelanto: pb3000,
  franjas: [{ ...diurna }, { tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos: 12000 }], ...extra });

test("Integración SQLite: Libre, multibloque nocturno a medianoche, consulta sin escrituras y cambio de titular", async t => {
  const f = await integracion(t);
  const rutaPol = `/api/v1/establecimientos/${f.est}/politica-comercial-gras`;
  const rutaCfg = `/api/v1/recursos/${f.rec}/configuracion-comercial-gras`;
  const sinPolitica = await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", [10])));
  assert.deepEqual([sinPolitica.estado, sinPolitica.cuerpo], [200, { recursoId: f.rec, cobertura: "Por verificar", moneda: "PEN" }]);
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, politicaPut())).estado, 201);

  const largas = [...f.claves("2026-12-05", [20, 21, 22, 23]), ...f.claves("2026-12-06", [0, 1, 2])];
  const total = await f.http("GET", f.condiciones("2026-12-05", [...largas].reverse()));
  assert.equal(total.estado, 200);
  assert.equal(total.cuerpo.cobertura, "Libre");
  assert.deepEqual(total.cuerpo.desglose.map((d: any) => d.claveDeBloque), largas);
  assert.equal(total.cuerpo.totalCentimos, 7 * 12000);
  assert.equal(total.cuerpo.requeridoCentimos, undefined);
  assert.deepEqual(f.lecturasM05.at(-1), { establecimientoId: f.est, unidades: ["u-1", "u-2"],
    inicioMs: civilLimaAMs("2026-12-05", 20), finMs: civilLimaAMs("2026-12-06", 3), ahoraMs: AHORA });
  const adelanto = await f.http("GET", f.condiciones("2026-12-05", largas, "adelanto"));
  assert.equal(adelanto.cuerpo.requeridoCentimos, Number((84000n * 3000n * 2n + 10000n) / 20000n));
  assert.equal(adelanto.cuerpo.condicionesVersion, total.cuerpo.condicionesVersion);
  const mixta = await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", [17, 18])));
  assert.deepEqual(mixta.cuerpo.desglose.map((d: any) => [d.franja, d.tarifaCentimos]), [["diurna", 8000], ["nocturna", 12000]]);

  // Consulta sin efectos: ninguna fila ni cambio de la conexión durante GET repetidos.
  const cambios = () => Number(f.db.prepare("SELECT total_changes() AS n").get()?.n);
  const huella = () => JSON.stringify(["m02_a_politicas_gras", "m03_a_configuraciones_gras", "cf01_espacio", "establecimientos", "recursos"]
    .map(tabla => f.db.prepare(`SELECT * FROM ${tabla} ORDER BY rowid`).all()));
  const antes = [cambios(), huella()];
  for (let i = 0; i < 5; i++) await f.http("GET", f.condiciones("2026-12-05", largas, i % 2 ? "total" : undefined));
  await f.http("GET", f.condiciones("2026-12-05", ["g1.otro.2026-12-05.10"]));
  assert.deepEqual([cambios(), huella()], antes);
  assert.equal(f.db.isTransaction, false);

  // Cambio de titular P1 → P2: la versión cambia y el propietario de la oferta es P2.
  f.db.prepare("UPDATE establecimientos_titularidad SET titular_id=?, referencia='transferencia', fecha=? WHERE establecimiento_id=?")
    .run(f.p2.id, AHORA + 1, f.est);
  const transferida = await f.http("GET", f.condiciones("2026-12-05", largas));
  assert.notEqual(transferida.cuerpo.condicionesVersion, total.cuerpo.condicionesVersion);
  const oferta = f.ambito.escribir(s => f.fuente.reevaluar(s, { establecimientoId: f.est, recursoId: f.rec, clavesDeBloque: largas }));
  assert.ok(oferta.ok && oferta.valor.cobertura === "Libre");
  assert.equal(oferta.ok && oferta.valor.cobertura === "Libre" && oferta.valor.oferta.propietarioId, f.p2.id);
  assert.equal(oferta.ok && oferta.valor.cobertura === "Libre" && oferta.valor.condicionesVersion, transferida.cuerpo.condicionesVersion);

  // Restricción M02 endurecida después de un override M03: deja de haber oferta utilizable.
  assert.equal((await f.http("PUT", rutaCfg, f.p2.token, { revisionEsperada: null, vigenteDesde: "2026-12-05T09:00:00",
    modalidadPago: "adelanto", adelanto: null, franjas: null })).estado, 201);
  assert.equal((await f.http("PUT", rutaPol, f.p2.token, politicaPut({ revisionEsperada: 1, vigenteDesde: "2026-12-07T00:00:00",
    modalidadPago: "total", adelanto: null }))).estado, 200);
  assert.equal((await f.http("GET", f.condiciones("2026-12-06", f.claves("2026-12-06", [10])))).cuerpo.cobertura, "Libre");
  assert.equal((await f.http("GET", f.condiciones("2026-12-07", f.claves("2026-12-07", [10])))).cuerpo.cobertura, "Por verificar");
  // D4: el bloque del 07 tiene política efectiva inválida (override M03 frente a M02 total) → Por verificar.
  const frontera = await f.http("GET", f.condiciones("2026-12-06", f.claves("2026-12-06", [23]).concat(f.claves("2026-12-07", [0]))));
  assert.deepEqual([frontera.estado, frontera.cuerpo.cobertura], [200, "Por verificar"]);
  f.estadoMalla.impedimento = true;
  assert.equal((await f.http("GET", f.condiciones("2026-12-06", f.claves("2026-12-06", [10])))).cuerpo.cobertura, "No disponible");
  f.estadoMalla.impedimento = false;
  f.obs01.estado = { estado: "revocado" };
  assert.equal((await f.http("GET", f.condiciones("2026-12-06", f.claves("2026-12-06", [10])))).cuerpo.cobertura, "Por verificar");
});

test("HTTP CF02: parámetros cerrados, 400/404/405 y errores sin detalle privado", async t => {
  const f = await integracion(t);
  await f.http("PUT", `/api/v1/establecimientos/${f.est}/politica-comercial-gras`, f.p1.token, politicaPut());
  const una = f.claves("2026-12-05", [10]);
  const base = f.condiciones("2026-12-05", una);
  for (const ruta of [
    `/api/v1/recursos/${f.rec}/condiciones-gras`, `${base}&fecha=2026-12-05`, `${base}&opcion=credito`, `${base}&opcion=total&opcion=total`,
    `${base}&otro=1`, `/api/v1/recursos/${f.rec}/condiciones-gras?fecha=2026-12-05`, `${base}&clavesDeBloque=%E0%A4%A`,
    f.condiciones("2026-12-5", una), f.condiciones("2026-12-05", ["g1.x"]),
  ]) {
    const r = await f.http("GET", ruta);
    assert.deepEqual([r.estado, r.cuerpo.error], [400, "ENTRADA_INVALIDA"], ruta);
  }
  const duplicada = await f.http("GET", f.condiciones("2026-12-05", [...una, ...una]));
  assert.deepEqual([duplicada.estado, duplicada.cuerpo.error], [400, "SELECCION_INCOMPATIBLE"]);
  const ajena = await f.http("GET", f.condiciones("2026-12-05", ["g1.otro-recurso.2026-12-05.10"]));
  assert.deepEqual([ajena.estado, ajena.cuerpo.error], [400, "SELECCION_INCOMPATIBLE"]);
  const fecha = await f.http("GET", f.condiciones("2026-12-06", una));
  assert.deepEqual([fecha.estado, fecha.cuerpo.error], [400, "SELECCION_INCOMPATIBLE"]);
  const inexistente = await f.http("GET", "/api/v1/recursos/no-existe/condiciones-gras?fecha=2026-12-05&clavesDeBloque=g1.no-existe.2026-12-05.10");
  assert.deepEqual([inexistente.estado, inexistente.cuerpo.error], [404, "NO_ENCONTRADO"]);
  assert.equal((await f.http("POST", base)).estado, 405);
  assert.equal((await f.http("HEAD", base)).estado, 405);
  f.db.prepare("UPDATE recursos SET activo=0 WHERE id=?").run(f.rec);
  assert.equal((await f.http("GET", base)).estado, 404);
});

// ---------------------------------------------------------------------------------------------
// Contratos de las cinco rutas A1 frente a los fragmentos OpenAPI (validador mínimo del subconjunto usado).

type Esquema = Record<string, any>;
function validar(schema: Esquema, valor: unknown, schemas: Record<string, Esquema>, ruta = "$"): string[] {
  if (schema.$ref) {
    const nombre = String(schema.$ref).replace("#/components/schemas/", "");
    assert.ok(schemas[nombre], "ref sin resolver " + schema.$ref);
    return validar(schemas[nombre], valor, schemas, ruta);
  }
  if (schema.anyOf) return schema.anyOf.some((s: Esquema) => !validar(s, valor, schemas, ruta).length) ? [] : [`${ruta}: anyOf`];
  if (schema.oneOf) {
    const n = schema.oneOf.filter((s: Esquema) => !validar(s, valor, schemas, ruta).length).length;
    return n === 1 ? [] : [`${ruta}: oneOf=${n}`];
  }
  const tipo = valor === null ? "null" : Array.isArray(valor) ? "array" : typeof valor === "number" && Number.isInteger(valor) ? "integer" : typeof valor;
  if (schema.type && ![schema.type].flat().includes(tipo) && !(tipo === "integer" && [schema.type].flat().includes("number"))) {
    return [`${ruta}: tipo ${tipo}`];
  }
  const errores: string[] = [];
  if (schema.enum && !schema.enum.includes(valor)) errores.push(`${ruta}: enum`);
  if (typeof valor === "string") {
    if (schema.minLength !== undefined && valor.length < schema.minLength) errores.push(`${ruta}: minLength`);
    if (schema.pattern && !new RegExp(schema.pattern).test(valor)) errores.push(`${ruta}: pattern`);
  }
  if (typeof valor === "number") {
    if (schema.minimum !== undefined && valor < schema.minimum) errores.push(`${ruta}: minimum`);
    if (schema.maximum !== undefined && valor > schema.maximum) errores.push(`${ruta}: maximum`);
  }
  if (Array.isArray(valor)) {
    if (schema.minItems !== undefined && valor.length < schema.minItems) errores.push(`${ruta}: minItems`);
    if (schema.uniqueItems && new Set(valor.map(v => JSON.stringify(v))).size !== valor.length) errores.push(`${ruta}: uniqueItems`);
    if (schema.items) valor.forEach((v, i) => errores.push(...validar(schema.items, v, schemas, `${ruta}[${i}]`)));
  }
  if (tipo === "object") {
    const objeto = valor as Record<string, unknown>;
    for (const r of schema.required ?? []) if (!Object.hasOwn(objeto, r)) errores.push(`${ruta}.${r}: requerido`);
    for (const [k, v] of Object.entries(objeto)) {
      if (schema.properties?.[k]) errores.push(...validar(schema.properties[k], v, schemas, `${ruta}.${k}`));
      else if (schema.additionalProperties === false) errores.push(`${ruta}.${k}: no permitido`);
    }
  }
  return errores;
}

test("Contratos OpenAPI de las cinco rutas: claves únicas, refs, operaciones, códigos y respuestas reales", async t => {
  const fragmentos = [openapiPoliticaComercialGras(), openapiConfiguracionComercialGras(), openapiCondicionesGras()];
  const schemas: Record<string, Esquema> = {};
  const paths: Record<string, any> = {};
  for (const fragmento of fragmentos) {
    for (const [k, v] of Object.entries(fragmento.schemas)) { assert.equal(schemas[k], undefined, "componente duplicado " + k); schemas[k] = v; }
    for (const [k, v] of Object.entries(fragmento.paths)) { assert.equal(paths[k], undefined, "ruta duplicada " + k); paths[k] = v; }
  }
  assert.ok(Object.keys(schemas).every(k => k.startsWith("IncrementoAGras")));
  const refs = JSON.stringify({ paths, schemas }).match(/#\/components\/schemas\/[A-Za-z]+/g) ?? [];
  for (const ref of refs) assert.ok(schemas[ref.split("/").pop()!], "ref sin resolver " + ref);

  const esperado: Record<string, Record<string, [string, string[], boolean]>> = {
    "/api/v1/establecimientos/{establecimientoId}/politica-comercial-gras": {
      get: ["leerPoliticaComercialGras", ["200", "400", "401", "403", "404", "405", "503"], true],
      put: ["guardarPoliticaComercialGras", ["200", "201", "400", "401", "403", "404", "405", "409", "413", "415", "503"], true],
    },
    "/api/v1/recursos/{recursoId}/configuracion-comercial-gras": {
      get: ["leerConfiguracionComercialGras", ["200", "400", "401", "403", "404", "405", "503"], true],
      put: ["guardarConfiguracionComercialGras", ["200", "201", "400", "401", "403", "404", "405", "409", "413", "415", "503"], true],
    },
    "/api/v1/recursos/{recursoId}/condiciones-gras": { get: ["leerCondicionesGras", ["200", "400", "404", "405", "503"], false] },
  };
  assert.deepEqual(Object.keys(paths).sort(), Object.keys(esperado).sort());
  for (const [ruta, metodos] of Object.entries(esperado)) {
    assert.deepEqual(Object.keys(paths[ruta]).sort(), Object.keys(metodos).sort(), ruta);
    for (const [metodo, [operationId, codigos, sesion]] of Object.entries(metodos)) {
      const op = paths[ruta][metodo];
      assert.equal(op.operationId, operationId);
      assert.deepEqual(Object.keys(op.responses).sort(), [...codigos].sort(), operationId);
      assert.deepEqual(op.security, sesion ? [{ sesion: [] }] : [], operationId);
      for (const [codigo, r] of Object.entries<any>(op.responses)) {
        // R4: cabeceras comunes en todas las respuestas, WWW-Authenticate en 401 y Allow en 405.
        assert.deepEqual(Object.keys(r.headers ?? {}).filter(h => h === "Cache-Control" || h === "X-Content-Type-Options").sort(),
          ["Cache-Control", "X-Content-Type-Options"], `${operationId} ${codigo} cabeceras`);
        if (codigo === "401") assert.deepEqual(r.headers["WWW-Authenticate"].schema.enum, ['Session realm="UrbanPulse"']);
        if (codigo === "405") assert.ok(r.headers.Allow, `${operationId} 405 Allow`);
        const media = r.content["application/json"];
        const ejemplos = media.example ? [media.example] : Object.values<any>(media.examples ?? {}).map(e => e.value);
        if (Number(codigo) >= 400) assert.ok(ejemplos.length > 0, `${operationId} ${codigo} sin ejemplo`);
        for (const ej of ejemplos) assert.deepEqual(validar(media.schema, ej, schemas), [], `${operationId} ${codigo} ejemplo`);
      }
      if (metodo === "put") assert.match(op.requestBody.description, /16 384 bytes/);
    }
  }
  const clavesParametro = paths["/api/v1/recursos/{recursoId}/condiciones-gras"].get.parameters.find((x: any) => x.name === "clavesDeBloque");
  assert.deepEqual([clavesParametro.schema.minItems, clavesParametro.schema.maxItems, clavesParametro.schema.uniqueItems], [1, 24, true]);
  const codigosEjemplo = (ruta: string, metodo: string, codigo: number) => {
    const media = paths[ruta][metodo].responses[String(codigo)].content["application/json"];
    return media.example ? [media.example.error] : Object.values<any>(media.examples).map(e => e.value.error);
  };
  const esquemaRespuesta = (ruta: string, metodo: string, codigo: number) =>
    paths[ruta][metodo].responses[String(codigo)].content["application/json"].schema;
  const esquemaCuerpo = (ruta: string) => paths[ruta].put.requestBody.content["application/json"].schema;

  const f = await integracion(t);
  const rPol = "/api/v1/establecimientos/{establecimientoId}/politica-comercial-gras";
  const rCfg = "/api/v1/recursos/{recursoId}/configuracion-comercial-gras";
  const rCon = "/api/v1/recursos/{recursoId}/condiciones-gras";
  const pol = `/api/v1/establecimientos/${f.est}/politica-comercial-gras`;
  const cfg = `/api/v1/recursos/${f.rec}/configuracion-comercial-gras`;
  const cumple = (r: { estado: number; cuerpo: any; cabeceras: IncomingMessage["headers"] }, ruta: string, metodo: string) => {
    assert.ok(paths[ruta][metodo].responses[String(r.estado)], `${metodo} ${ruta} ${r.estado} no documentado`);
    assert.deepEqual(validar(esquemaRespuesta(ruta, metodo, r.estado), r.cuerpo, schemas), [], `${metodo} ${ruta} ${r.estado}`);
    assert.deepEqual([r.cabeceras["cache-control"], r.cabeceras["x-content-type-options"]], ["no-store", "nosniff"], `${metodo} ${ruta} ${r.estado}`);
    if (r.estado === 401) assert.equal(r.cabeceras["www-authenticate"], 'Session realm="UrbanPulse"');
    if (r.estado === 405) assert.ok(r.cabeceras.allow);
    if (r.estado >= 400 && r.estado !== 409) {
      assert.ok(codigosEjemplo(ruta, metodo, r.estado).includes(r.cuerpo.error), `${metodo} ${ruta} ${r.estado} código ${r.cuerpo.error}`);
    }
  };
  const cfgPut = { revisionEsperada: null, vigenteDesde: "2026-12-05T09:00:00", modalidadPago: null, adelanto: { tipo: "fijo", valor: 2000 }, franjas: null };
  assert.deepEqual(validar(esquemaCuerpo(rPol), politicaPut(), schemas), []);
  assert.deepEqual(validar(esquemaCuerpo(rCfg), cfgPut, schemas), []);
  assert.notDeepEqual(validar(esquemaCuerpo(rPol), { ...politicaPut(), extra: 1 }, schemas), []);

  cumple(await f.http("GET", pol), rPol, "get");
  cumple(await f.http("GET", pol, f.cliente.token), rPol, "get");
  cumple(await f.http("GET", pol, f.p1.token), rPol, "get");
  cumple(await f.http("PUT", pol, f.p1.token, { ...politicaPut(), extra: 1 }), rPol, "put");
  cumple(await f.http("PUT", pol, f.p1.token, politicaPut()), rPol, "put");
  cumple(await f.http("PUT", pol, f.p1.token, politicaPut({ revisionEsperada: 1, vigenteDesde: "2026-12-06T08:00:00" })), rPol, "put");
  cumple(await f.http("PUT", pol, f.p1.token, politicaPut({ revisionEsperada: 1, vigenteDesde: "2026-12-07T08:00:00" })), rPol, "put");
  cumple(await f.http("GET", pol, f.p1.token), rPol, "get");
  cumple(await f.http("GET", pol, f.p2.token), rPol, "get");
  cumple(await f.http("GET", cfg, f.p1.token), rCfg, "get");
  cumple(await f.http("PUT", cfg, f.p1.token, cfgPut), rCfg, "put");
  cumple(await f.http("PUT", cfg, f.p1.token, { ...cfgPut, revisionEsperada: 1, vigenteDesde: "2026-12-06T09:00:00", adelanto: null,
    modalidadPago: "total", franjas: [diurna] }), rCfg, "put");
  cumple(await f.http("PUT", cfg, f.p1.token, { ...cfgPut, modalidadPago: "total" }), rCfg, "put");
  cumple(await f.http("GET", cfg, f.p1.token), rCfg, "get");
  cumple(await f.http("GET", cfg), rCfg, "get");
  const libreSin = await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", [10, 11])));
  assert.equal(libreSin.cuerpo.cobertura, "Libre");
  assert.equal(Object.hasOwn(libreSin.cuerpo, "requeridoCentimos"), false);
  cumple(libreSin, rCon, "get");
  const libreCon = await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", [10, 11]), "adelanto"));
  assert.equal(typeof libreCon.cuerpo.requeridoCentimos, "number");
  cumple(libreCon, rCon, "get");
  f.estadoMalla.impedimento = true;
  cumple(await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", [10]))), rCon, "get");
  f.estadoMalla.impedimento = false;
  f.obs01.estado = { estado: "vencido" };
  const porVerificar = await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", [10])));
  assert.deepEqual(porVerificar.cuerpo, { recursoId: f.rec, cobertura: "Por verificar", moneda: "PEN" });
  cumple(porVerificar, rCon, "get");
  cumple(await f.http("GET", f.condiciones("2026-12-05", ["g1.otro.2026-12-05.10"])), rCon, "get");
  cumple(await f.http("GET", "/api/v1/recursos/no-existe/condiciones-gras?fecha=2026-12-05&clavesDeBloque=g1.no-existe.2026-12-05.10"), rCon, "get");
  // R4: 400 (O13, id fuera de patrón y query), 405, 413 y 415 documentados con cuerpos y cabeceras reales.
  const largo = "x".repeat(65);
  cumple(await f.http("GET", `/api/v1/establecimientos/${largo}/politica-comercial-gras`, f.p1.token), rPol, "get");
  cumple(await f.http("GET", `${pol}?x=1`, f.p1.token), rPol, "get");
  cumple(await f.http("GET", `/api/v1/recursos/${largo}/configuracion-comercial-gras`, f.p1.token), rCfg, "get");
  for (const [ruta, plantilla] of [[pol, rPol], [cfg, rCfg]] as const) {
    cumple(await f.http("DELETE", ruta, f.p1.token), plantilla, "get");
    cumple(await f.http("PUT", ruta, f.p1.token, cfgPut, { "content-type": "text/plain" }), plantilla, "put");
    cumple(await f.http("PUT", ruta, f.p1.token, { ...cfgPut, relleno: "x".repeat(16_384) }), plantilla, "put");
  }
  cumple(await f.http("POST", f.condiciones("2026-12-05", f.claves("2026-12-05", [10]))), rCon, "get");
  const exceso = await f.http("GET", f.condiciones("2026-12-05", f.claves("2026-12-05", Array.from({ length: 25 }, (_, i) => i % 24))));
  assert.deepEqual([exceso.estado, exceso.cuerpo.error], [400, "ENTRADA_INVALIDA"]);
  cumple(exceso, rCon, "get");
});

// ---------------------------------------------------------------------------------------------
// R4 · D2 (cota 1..24) y D4 mínima (revisiones por bloque). Las pruebas «canon doble» usan dobles de
// puertos y el doble del canon v2 contrastado con los 12 vectores; las «M02/M03 SQLite reales» usan los
// repositorios y casos de uso reales de A1 con el mismo doble del canon. El CanonGrasV2 real es de A4.

const T = (fecha: string, hora: number) => civilLimaAMs(fecha, hora)!;
const todoElDia = (tarifaCentimos: number) => [
  { tipo: "diurna" as const, inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos },
  { tipo: "nocturna" as const, inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos },
];
const pol = (modalidadPago: PoliticaGras["modalidadPago"], adelanto: Adelanto | null, tarifa: number): PoliticaGras =>
  ({ modalidadPago, adelanto, franjas: todoElDia(tarifa) });
const cfg = (revision: number, desdeMs: number, especificos: RevisionConfiguracion["especificos"]): RevisionConfiguracion =>
  ({ revision, desdeMs, actorId: "prop-01", registradaEnMs: 1, especificos });
const gk = (fecha: string, horas: number[]) => horas.map(h => `g1.gras-01.${fecha}.${String(h).padStart(2, "0")}`);
/** Selección de 4 bloques que cruza medianoche: 05 22:00 → 06 02:00 Lima. */
const SEL = [...gk("2026-12-05", [22, 23]), ...gk("2026-12-06", [0, 1])];

function escenarioD4(politicas: RevisionPolitica[], configuraciones: RevisionConfiguracion[] = []): Escenario {
  return {
    ...escenarioVector(), politicas, configuraciones,
    malla: claves => ({ estado: "acreditada", malla: hex("1"), huellaComposicion: hex("2"), evidencia: [],
      bloques: claves.map(c => { const k = leerClave(c)!; return { clave: c, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: 1 }; }) }),
    ocupaciones: { impedimento: false, evidencia: [ev("cf01")] },
    m05: { retenciones: [], evidencia: [ev("m05")] },
  };
}
/** consultar y reevaluar con paridad exacta sobre el mismo escenario. */
function evaluarD4(e: Escenario, claves: string[] = SEL, opcion?: "total" | "adelanto"): Resultado<Condiciones> {
  const caso = cf02(e);
  const consultado = caso.consultar(claves, opcion, leerClave(claves[0])!.fecha);
  const reevaluado = caso.fuente.reevaluar(caso.cortes.abrir(true), { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: claves }, opcion);
  assert.deepEqual(reevaluado, consultado, "paridad consultar/reevaluar");
  return consultado;
}
const tarifas = (v: { oferta: Oferta }) => v.oferta.bloques.map(b => b.tarifaCentimos);

test("D2 · cota 1..24 bloques consecutivos (canon doble): dominio, medianoche, 25, discontinuos, duplicados e id de 64", () => {
  const id64 = "r".repeat(64);
  const desde = (n: number, id = "gras-01", inicio = T("2026-12-05", 20)) =>
    Array.from({ length: n }, (_, i) => { const p = partesLima(inicio + i * H); return `g1.${id}.${p.fecha}.${String(p.hora).padStart(2, "0")}`; });
  for (const n of [1, 6, 23, 24]) assert.equal((validarClaves(id64, desde(n, id64)) as unknown[]).length, n, `id64 × ${n}`);
  assert.equal(validarClaves(id64, desde(25, id64)), "SELECCION_INCOMPATIBLE");
  const e = escenarioD4([revisionM02(1, 0, pol("eleccion", pb3000, 1000))]);
  for (const n of [1, 6, 23, 24]) {
    const v = libre(evaluarD4(e, desde(n)));
    assert.deepEqual([v.oferta.bloques.length, v.oferta.totalCentimos], [n, n * 1000], `${n} bloques`);
  }
  assert.equal(leerClave(desde(24).at(-1))!.fecha, "2026-12-06", "24 bloques cruzan medianoche");
  assert.equal(cobertura(evaluarD4(e, desde(25))), "SELECCION_INCOMPATIBLE", "25 bloques");
  assert.equal(cobertura(evaluarD4(e, gk("2026-12-05", [20, 22]))), "SELECCION_INCOMPATIBLE", "discontinuos");
  assert.equal(cobertura(evaluarD4(e, [...gk("2026-12-05", [20]), ...gk("2026-12-05", [20])])), "SELECCION_INCOMPATIBLE", "duplicados");
  const vacia = cf02(e);
  assert.equal(cobertura(vacia.consultar([], undefined, "2026-12-05")), "ENTRADA_INVALIDA", "mínimo 1");
  assert.equal(cobertura(vacia.fuente.reevaluar(vacia.cortes.abrir(true), { establecimientoId: "est-01", recursoId: "gras-01", clavesDeBloque: [] })),
    "ENTRADA_INVALIDA", "mínimo 1 en reevaluar");
});

test("D2 · HTTP: 1, 6, 23 y 24 claves con recursoId de 64 caracteres y cookie caben en 16 384 B; 25 → 400 ENTRADA_INVALIDA", async t => {
  const id64 = "R".repeat(64);
  const f = await integracion(t, { idRecurso: id64 });
  assert.equal(f.rec, id64);
  assert.equal((await f.http("PUT", `/api/v1/establecimientos/${f.est}/politica-comercial-gras`, f.p1.token, politicaPut())).estado, 201);
  const serie = (n: number) => Array.from({ length: n }, (_, i) => { const p = partesLima(T("2026-12-05", 20) + i * H); return `g1.${id64}.${p.fecha}.${String(p.hora).padStart(2, "0")}`; });
  for (const n of [1, 6, 23, 24]) {
    const ruta = f.condiciones("2026-12-05", serie(n));
    const r = await f.http("GET", ruta, f.p1.token);
    assert.deepEqual([r.estado, r.cuerpo.cobertura, r.cuerpo.desglose?.length], [200, "Libre", n], `${n} claves`);
    if (n === 24) {
      assert.ok(Buffer.byteLength(ruta) < 4096, `URL de 24 claves = ${Buffer.byteLength(ruta)} B`);
      t.diagnostic(`URL con 24 claves e id de 64: ${Buffer.byteLength(ruta)} bytes (maxHeaderSize Node 16 384)`);
    }
  }
  const exceso = await f.http("GET", f.condiciones("2026-12-05", serie(25)), f.p1.token);
  assert.deepEqual([exceso.estado, exceso.cuerpo.error], [400, "ENTRADA_INVALIDA"]);
  const hueco = await f.http("GET", f.condiciones("2026-12-05", [serie(3)[0], serie(3)[2]]));
  assert.deepEqual([hueco.estado, hueco.cuerpo.error], [400, "SELECCION_INCOMPATIBLE"]);
  const repetida = await f.http("GET", f.condiciones("2026-12-05", [serie(1)[0], serie(1)[0]]));
  assert.deepEqual([repetida.estado, repetida.cuerpo.error], [400, "SELECCION_INCOMPATIBLE"]);
});

test("D4 · G1 reconstrucción determinista rb = max{r ≤ rÚlt : desde_r ≤ inicio_b} (canon doble)", () => {
  const historia = [revisionM02(1, 0, pol("eleccion", pb3000, 1000)), revisionM02(2, T("2026-12-05", 23), pol("eleccion", pb3000, 2000)),
    revisionM02(3, T("2026-12-06", 1), pol("eleccion", pb3000, 3000))];
  const v = libre(evaluarD4(escenarioD4(historia)));
  assert.deepEqual(tarifas(v), [1000, 2000, 2000, 3000]);
  assert.deepEqual([v.oferta.revisiones.politica, v.oferta.revisiones.configuracion], [3, null]);
  const porTarifa = new Map(historia.map(r => [r.politica.franjas[0].tarifaCentimos, r.revision]));
  assert.deepEqual(v.oferta.bloques.map(b => revisionReconstruida(historia, v.oferta.revisiones.politica, b.inicioMs)),
    v.oferta.bloques.map(b => porTarifa.get(b.tarifaCentimos)));
  // Anexión con desde posterior al inicio del último bloque: rÚlt, desglose, versión y reconstrucción intactos.
  const ampliada = [...historia, revisionM02(4, T("2026-12-06", 2), pol("eleccion", pb3000, 4000))];
  const w = libre(evaluarD4(escenarioD4(ampliada)));
  assert.deepEqual([w.condicionesVersion, w.oferta.revisiones.politica, tarifas(w)], [v.condicionesVersion, 3, tarifas(v)]);
  assert.deepEqual(w.oferta.bloques.map(b => revisionReconstruida(ampliada, 3, b.inicioMs)), [1, 2, 2, 3]);
  // M03: herencia (null) antes de su primera revisión; configuracion = la aplicable al último bloque.
  const m03 = [cfg(1, T("2026-12-06", 0), { modalidadPago: null, adelanto: null, franjas: todoElDia(5000) })];
  const x = libre(evaluarD4(escenarioD4(historia, m03)));
  assert.deepEqual([tarifas(x), x.oferta.revisiones.configuracion], [[1000, 2000, 5000, 5000], 1]);
  assert.deepEqual(x.oferta.bloques.map(b => revisionReconstruida(m03, x.oferta.revisiones.configuracion, b.inicioMs)), [null, null, 1, 1]);
  assert.equal(revisionReconstruida(m03, null, T("2026-12-06", 1)), null);
});

test("D4 · G2 vigencias sin ambigüedad: historial incoherente → Por verificar; borde semiabierto en desde (canon doble)", () => {
  const p = pol("eleccion", pb3000, 1000);
  const q = pol("eleccion", pb3000, 2000);
  const incoherentes: [string, RevisionPolitica[], RevisionConfiguracion[]][] = [
    ["M02 desde repetido", [revisionM02(1, 0, p), revisionM02(2, 0, q)], []],
    ["M02 desde decreciente", [revisionM02(1, T("2026-12-06", 0), p), revisionM02(2, 0, q)], []],
    ["M02 revisión repetida", [revisionM02(1, 0, p), revisionM02(1, T("2026-12-06", 0), q)], []],
    ["M02 orden no creciente", [revisionM02(2, T("2026-12-06", 0), q), revisionM02(1, 0, p)], []],
    ["M02 revisión no positiva", [revisionM02(0, 0, p)], []],
    ["M03 desde repetido", [revisionM02(1, 0, p)], [cfg(1, 0, { modalidadPago: null, adelanto: null, franjas: null }),
      cfg(2, 0, { modalidadPago: null, adelanto: null, franjas: null })]],
  ];
  for (const [nombre, politicas, configuraciones] of incoherentes) {
    assert.equal(cobertura(evaluarD4(escenarioD4(politicas, configuraciones))), "Por verificar", nombre);
  }
  assert.deepEqual([historialCoherente([]), historialCoherente([{ revision: 1, desdeMs: 0 }, { revision: 3, desdeMs: 1 }])], [true, true]);
  // [inicio, fin): desde == inicio del bloque aplica a ese bloque; desde == fin del bloque anterior no lo alcanza.
  const h = [revisionM02(1, 0, p), revisionM02(2, T("2026-12-06", 0), q)];
  assert.deepEqual(tarifas(libre(evaluarD4(escenarioD4(h)))), [1000, 1000, 2000, 2000]);
  const solo23 = libre(evaluarD4(escenarioD4(h), gk("2026-12-05", [23])));
  assert.deepEqual([tarifas(solo23), solo23.oferta.revisiones.politica], [[1000], 1]);
});

test("D4 · G3 inmutabilidad solo anexión (I1) sostiene la reconstrucción (M02/M03 SQLite reales)", async t => {
  const f = await integracion(t);
  const rutaPol = `/api/v1/establecimientos/${f.est}/politica-comercial-gras`;
  const rutaCfg = `/api/v1/recursos/${f.rec}/configuracion-comercial-gras`;
  const noche = (tarifaCentimos: number) => ({ tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos });
  const put = (revisionEsperada: number | null, vigenteDesde: string, tarifaNoche: number, extra: Record<string, unknown> = {}) =>
    ({ revisionEsperada, vigenteDesde, modalidadPago: "eleccion", adelanto: pb3000, franjas: [{ ...diurna }, noche(tarifaNoche)], ...extra });
  const filas = () => JSON.stringify([f.db.prepare("SELECT * FROM m02_a_politicas_gras ORDER BY revision").all(),
    f.db.prepare("SELECT * FROM m03_a_configuraciones_gras ORDER BY revision").all()]);
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(null, "2026-12-05T08:00:00", 12000))).estado, 201);
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(1, "2026-12-06T00:00:00", 15000))).estado, 200);
  const sel = [...f.claves("2026-12-05", [22, 23]), ...f.claves("2026-12-06", [0, 1])];
  const oferta = () => {
    const r = f.ambito.escribir(s => f.fuente.reevaluar(s, { establecimientoId: f.est, recursoId: f.rec, clavesDeBloque: sel }));
    assert.ok(r.ok && r.valor.cobertura === "Libre", JSON.stringify(r));
    return r.valor as Extract<Condiciones, { cobertura: "Libre" }>;
  };
  const o1 = oferta();
  assert.deepEqual([tarifas(o1), o1.oferta.revisiones.politica, o1.oferta.totalCentimos], [[12000, 12000, 15000, 15000], 2, 54000]);
  const historial = f.ambito.leer(c => f.repoM02.politicas(c, f.est));
  assert.ok(historialCoherente(historial));
  assert.deepEqual(o1.oferta.bloques.map(b => revisionReconstruida(historial, 2, b.inicioMs)), [1, 1, 2, 2]);
  const antes = filas();
  for (const [cuerpo, codigo] of [
    [put(2, "2026-12-05T06:00:00", 1), "vigencia_invalida"],        // retroactiva (desde < ahora)
    [put(2, "2026-12-06T00:00:00", 1), "vigencia_invalida"],        // no posterior al último desde
    [put(1, "2026-12-07T00:00:00", 1), "revision_desactualizada"],  // revisión esperada obsoleta
  ] as const) {
    const r = await f.http("PUT", rutaPol, f.p1.token, cuerpo);
    assert.deepEqual([r.estado, r.cuerpo.error], [409, codigo]);
  }
  const m03Retro = await f.http("PUT", rutaCfg, f.p1.token, { revisionEsperada: null, vigenteDesde: "2026-12-05T05:00:00",
    modalidadPago: null, adelanto: null, franjas: null });
  assert.deepEqual([m03Retro.estado, m03Retro.cuerpo.error], [409, "vigencia_invalida"]);
  assert.equal(filas(), antes, "rechazos sin edición ni borrado");
  assert.equal(oferta().condicionesVersion, o1.condicionesVersion, "versión intacta tras rechazos");
});

test("D4 · G4 tarifa individual sin prorrateo, suma BigInt exacta y adelanto único sobre el total (canon doble)", () => {
  const pb5000 = { tipo: "porcentaje_pb", valor: 5000 } as const;
  const sel2 = [...gk("2026-12-05", [23]), ...gk("2026-12-06", [0])];
  const v = libre(evaluarD4(escenarioD4([revisionM02(1, 0, pol("eleccion", pb5000, 8001)),
    revisionM02(2, T("2026-12-06", 0), pol("eleccion", pb5000, 9001))]), sel2, "adelanto"));
  assert.deepEqual([tarifas(v), v.oferta.totalCentimos, v.oferta.adelantoCentimos, v.requeridoCentimos], [[8001, 9001], 17002, 8501, 8501]);
  assert.equal(Number(calcularAdelanto(8001, "adelanto", pb5000)) + Number(calcularAdelanto(9001, "adelanto", pb5000)), 8502,
    "sumar adelantos por bloque redondearía dos veces");
  const limite = libre(evaluarD4(escenarioD4([revisionM02(1, 0, pol("total", null, MAX - 1)),
    revisionM02(2, T("2026-12-06", 0), pol("total", null, 1))]), sel2));
  assert.deepEqual([tarifas(limite), limite.oferta.totalCentimos], [[MAX - 1, 1], MAX]);
  assert.equal(cobertura(evaluarD4(escenarioD4([revisionM02(1, 0, pol("total", null, MAX - 1)),
    revisionM02(2, T("2026-12-06", 0), pol("total", null, 2))]), sel2)), "Por verificar", "desborde del total");
  const b = (c: string) => { const k = leerClave(c)!; return { clave: c, inicioMs: k.inicioEsperadoMs, finMs: k.inicioEsperadoMs + H, revisionMalla: 1 }; };
  assert.equal(tarifarPorBloque([], []), "franja_no_cubre");
  assert.equal(tarifarPorBloque([b(sel2[0])], []), "franja_no_cubre");
  assert.equal(tarifarPorBloque([b(gk("2026-12-05", [12])[0])], [{ ...pol("total", null, 1), franjas: [todoElDia(1)[1]] }]), "franja_no_cubre");
});

test("D4 · G5 compatible = idéntico: modalidad y par de adelanto comunes, si no SELECCION_INCOMPATIBLE (canon doble)", () => {
  const base = pol("eleccion", pb3000, 1000);
  const r1 = revisionM02(1, 0, base);
  const desde = T("2026-12-06", 0);
  const nulos = { modalidadPago: null, adelanto: null, franjas: null };
  const casos: [string, RevisionPolitica[], RevisionConfiguracion[], string][] = [
    ["modalidad distinta", [r1, revisionM02(2, desde, pol("total", null, 1000))], [], "SELECCION_INCOMPATIBLE"],
    ["tipo de adelanto distinto", [r1, revisionM02(2, desde, pol("eleccion", { tipo: "fijo", valor: 3000 }, 1000))], [], "SELECCION_INCOMPATIBLE"],
    ["valor de adelanto distinto", [r1, revisionM02(2, desde, pol("eleccion", { tipo: "porcentaje_pb", valor: 3001 }, 1000))], [], "SELECCION_INCOMPATIBLE"],
    ["total sin adelanto en ambas, tarifas distintas", [revisionM02(1, 0, pol("total", null, 1000)), revisionM02(2, desde, pol("total", null, 2000))], [], "Libre"],
    ["M03 cambia la modalidad efectiva a mitad", [r1], [cfg(1, desde, { ...nulos, modalidadPago: "total" })], "SELECCION_INCOMPATIBLE"],
    ["M03 cambia el par de adelanto efectivo a mitad", [r1], [cfg(1, desde, { ...nulos, adelanto: { tipo: "fijo", valor: 500 } })], "SELECCION_INCOMPATIBLE"],
    ["M02 y M03 cambian con condiciones efectivas idénticas", [r1, revisionM02(2, desde, pol("eleccion", { tipo: "porcentaje_pb", valor: 5000 }, 2000))],
      [cfg(1, desde, { ...nulos, adelanto: pb3000 })], "Libre"],
    ["bloque con política efectiva inválida prevalece", [r1, revisionM02(2, desde, pol("total", null, 1000))],
      [cfg(1, desde, { ...nulos, modalidadPago: "adelanto" })], "Por verificar"],
  ];
  for (const [nombre, politicas, configuraciones, esperado] of casos) {
    assert.equal(cobertura(evaluarD4(escenarioD4(politicas, configuraciones))), esperado, nombre);
  }
  const compensada = libre(evaluarD4(escenarioD4(casos[6][1], casos[6][2])));
  assert.deepEqual([compensada.oferta.modalidad, compensada.oferta.adelanto, tarifas(compensada)], ["eleccion", pb3000, [1000, 1000, 2000, 2000]]);
  assert.deepEqual([compensada.oferta.revisiones.politica, compensada.oferta.revisiones.configuracion], [2, 1]);
  assert.deepEqual([condicionesIdenticas(base, { ...base, franjas: todoElDia(7) }), condicionesIdenticas(pol("total", null, 1), pol("total", null, 2)),
    condicionesIdenticas(base, pol("eleccion", { tipo: "porcentaje_pb", valor: 3000 }, 9))], [true, true, true]);
});

test("D4 · G6 revisiones distintas con contenido idéntico: Libre, mismo desglose y versión sensible a rÚlt (canon doble)", () => {
  const p = pol("eleccion", pb3000, 1000);
  const una = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p)]), SEL, "adelanto"));
  const dos = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p), revisionM02(2, T("2026-12-06", 0), p)]), SEL, "adelanto"));
  assert.deepEqual(dos.oferta.bloques, una.oferta.bloques);
  assert.deepEqual([dos.oferta.totalCentimos, dos.oferta.adelantoCentimos, dos.requeridoCentimos], [una.oferta.totalCentimos, una.oferta.adelantoCentimos, una.requeridoCentimos]);
  assert.deepEqual([una.oferta.revisiones.politica, dos.oferta.revisiones.politica], [1, 2]);
  assert.notEqual(dos.condicionesVersion, una.condicionesVersion);
  const m03 = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p)], [cfg(1, T("2026-12-06", 0), { modalidadPago: null, adelanto: null, franjas: null })]), SEL, "adelanto"));
  assert.deepEqual([m03.oferta.bloques, m03.oferta.revisiones.configuracion], [una.oferta.bloques, 1]);
  assert.notEqual(m03.condicionesVersion, una.condicionesVersion);
});

test("D4 · G7 cambios intermedios: desde ≤ inicio del último bloque cambia rÚlt y versión; posterior no (canon doble)", () => {
  const p = pol("eleccion", pb3000, 1000);
  const base = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p)])));
  const inicios = base.oferta.bloques.map(b => b.inicioMs);
  const ultimo = inicios.at(-1)!;
  for (const desde of [inicios[0] - H, ...inicios]) {
    const v = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p), revisionM02(2, desde, p)])));
    assert.equal(v.oferta.revisiones.politica, 2, `desde ${desde}`);
    assert.notEqual(v.condicionesVersion, base.condicionesVersion, `desde ${desde} ≤ inicio del último`);
  }
  for (const desde of [ultimo + 1, ultimo + H, ultimo + 5 * H]) {
    const v = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p), revisionM02(2, desde, p)])));
    assert.deepEqual([v.oferta.revisiones.politica, v.condicionesVersion], [1, base.condicionesVersion], `desde ${desde} > inicio del último`);
  }
  const intermedioM03 = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p)], [cfg(1, inicios[1], { modalidadPago: null, adelanto: null, franjas: null })])));
  assert.notEqual(intermedioM03.condicionesVersion, base.condicionesVersion);
  const posteriorM03 = libre(evaluarD4(escenarioD4([revisionM02(1, 0, p)], [cfg(1, ultimo + H, { modalidadPago: null, adelanto: null, franjas: null })])));
  assert.equal(posteriorM03.condicionesVersion, base.condicionesVersion);
});

test("D4 · G8 sin equivalencias canónicas indebidas entre prefijos de historiales solo de anexión (canon doble)", () => {
  const posiciones = [T("2026-12-05", 21), T("2026-12-05", 22), T("2026-12-05", 23), T("2026-12-06", 0), T("2026-12-06", 1), T("2026-12-06", 2), T("2026-12-06", 3)];
  const contenidos = [pol("eleccion", pb3000, 1000), pol("eleccion", pb3000, 2000)];
  const bitacoras: number[][] = [];
  for (let a = 0; a < posiciones.length; a++) {
    bitacoras.push([a]);
    for (let b = a + 1; b < posiciones.length; b++) {
      bitacoras.push([a, b]);
      for (let c = b + 1; c < posiciones.length; c++) bitacoras.push([a, b, c]);
    }
  }
  type Estado = { version: string; asignacion: string; contenido: string };
  const todos: Estado[] = [];
  let comparaciones = 0;
  for (const [i, bitacora] of bitacoras.entries()) {
    // Contenidos alternos (idénticos o distintos) según la bitácora; r1 desde 0 siempre presente.
    const historial = [revisionM02(1, 0, contenidos[0]),
      ...bitacora.map((pos, k) => revisionM02(k + 2, posiciones[pos], contenidos[(i + k) % 2]))];
    const estados: Estado[] = [];
    for (let n = 1; n <= historial.length; n++) {
      const prefijo = historial.slice(0, n);
      const v = libre(evaluarD4(escenarioD4(prefijo)));
      const asignacion = JSON.stringify(v.oferta.bloques.map(b => revisionAplicable(prefijo, b.inicioMs)!.revision));
      assert.equal(asignacion, JSON.stringify(v.oferta.bloques.map(b => revisionReconstruida(prefijo, v.oferta.revisiones.politica, b.inicioMs))));
      estados.push({ version: v.condicionesVersion, asignacion,
        contenido: JSON.stringify([v.oferta.bloques, v.oferta.modalidad, v.oferta.adelanto, v.oferta.revisiones]) });
    }
    // Dentro de una bitácora: misma versión ⇔ misma asignación por bloque.
    for (const x of estados) for (const y of estados) {
      comparaciones++;
      assert.equal(x.version === y.version, x.asignacion === y.asignacion, `bitácora ${bitacora}`);
    }
    todos.push(...estados);
  }
  // Entre bitácoras: una versión igual exige el mismo contenido canónico (desglose, modalidad, adelanto y rÚlt).
  const porVersion = new Map<string, string>();
  for (const e of todos) {
    const previo = porVersion.get(e.version);
    if (previo !== undefined) assert.equal(previo, e.contenido);
    else porVersion.set(e.version, e.contenido);
  }
  assert.ok(comparaciones > 500 && porVersion.size > 10, `${comparaciones} comparaciones, ${porVersion.size} versiones`);
});

test("D4 · integración multirrevisión M02/M03 SQLite reales por HTTP: tarifas, adelanto, intermedios, incompatibles y M03 (canon doble)", async t => {
  const f = await integracion(t);
  const rutaPol = `/api/v1/establecimientos/${f.est}/politica-comercial-gras`;
  const rutaCfg = `/api/v1/recursos/${f.rec}/configuracion-comercial-gras`;
  const noche = (tarifaCentimos: number) => ({ tipo: "nocturna", inicioHora: "18:00", finHora: "06:00", cruceMedianoche: true, tarifaCentimos });
  const put = (revisionEsperada: number | null, vigenteDesde: string, tarifaNoche: number, extra: Record<string, unknown> = {}) =>
    ({ revisionEsperada, vigenteDesde, modalidadPago: "eleccion", adelanto: pb3000, franjas: [{ ...diurna }, noche(tarifaNoche)], ...extra });
  const sel = [...f.claves("2026-12-05", [22, 23]), ...f.claves("2026-12-06", [0, 1])];
  const revisiones = (claves: string[]) => {
    const r = f.ambito.escribir(s => f.fuente.reevaluar(s, { establecimientoId: f.est, recursoId: f.rec, clavesDeBloque: claves }));
    assert.ok(r.ok && r.valor.cobertura === "Libre", JSON.stringify(r));
    return (r.valor as Extract<Condiciones, { cobertura: "Libre" }>).oferta.revisiones;
  };
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(null, "2026-12-05T08:00:00", 12000))).estado, 201);
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(1, "2026-12-06T00:00:00", 15000))).estado, 200);
  const r2 = await f.http("GET", f.condiciones("2026-12-05", sel, "adelanto"));
  assert.deepEqual([r2.estado, r2.cuerpo.cobertura, r2.cuerpo.desglose.map((d: any) => d.tarifaCentimos), r2.cuerpo.totalCentimos, r2.cuerpo.requeridoCentimos],
    [200, "Libre", [12000, 12000, 15000, 15000], 54000, 16200]);
  assert.deepEqual([revisiones(sel).politica, revisiones(sel).configuracion], [2, null]);
  // Revisión intermedia de contenido idéntico con desde = inicio del último bloque: rÚlt 3 y versión nueva.
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(2, "2026-12-06T01:00:00", 15000))).estado, 200);
  const r3 = await f.http("GET", f.condiciones("2026-12-05", sel, "adelanto"));
  assert.deepEqual(r3.cuerpo.desglose, r2.cuerpo.desglose);
  assert.notEqual(r3.cuerpo.condicionesVersion, r2.cuerpo.condicionesVersion);
  assert.equal(revisiones(sel).politica, 3);
  // Anexión con desde = fin del último bloque: sin efecto sobre la selección.
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(3, "2026-12-06T02:00:00", 99999))).estado, 200);
  assert.equal((await f.http("GET", f.condiciones("2026-12-05", sel, "adelanto"))).cuerpo.condicionesVersion, r3.cuerpo.condicionesVersion);
  // Modalidad distinta en el bloque siguiente → SELECCION_INCOMPATIBLE.
  assert.equal((await f.http("PUT", rutaPol, f.p1.token, put(4, "2026-12-07T00:00:00", 15000, { modalidadPago: "total", adelanto: null }))).estado, 200);
  const cruce = await f.http("GET", f.condiciones("2026-12-06", [...f.claves("2026-12-06", [23]), ...f.claves("2026-12-07", [0])]));
  assert.deepEqual([cruce.estado, cruce.cuerpo.error], [400, "SELECCION_INCOMPATIBLE"]);
  // M03 por bloque: override de franjas desde 2026-12-08 10:00; el bloque de las 09:00 hereda M02.
  assert.equal((await f.http("PUT", rutaCfg, f.p1.token, { revisionEsperada: null, vigenteDesde: "2026-12-08T10:00:00",
    modalidadPago: null, adelanto: null, franjas: [{ ...diurna, tarifaCentimos: 7000 }, noche(15000)] })).estado, 201);
  const m03 = await f.http("GET", f.condiciones("2026-12-08", f.claves("2026-12-08", [9, 10])));
  assert.deepEqual([m03.cuerpo.cobertura, m03.cuerpo.desglose.map((d: any) => d.tarifaCentimos), m03.cuerpo.totalCentimos, m03.cuerpo.modalidadPago],
    ["Libre", [8000, 7000], 15000, "total"]);
  assert.deepEqual([revisiones(f.claves("2026-12-08", [9, 10])).politica, revisiones(f.claves("2026-12-08", [9, 10])).configuracion], [5, 1]);
});
