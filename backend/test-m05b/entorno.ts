/**
 * Entorno de pruebas modular M05-B: base SQLite v6 real (abrirBaseHttps + MIGRACIONES_HTTPS_V6),
 * tramo DDL M08 contractual (fixture) → tramo M05-B aplicados en una transacción local (sin tocar user_version),
 * semillas A insertadas directamente y dobles de prueba explícitos para puertos externos.
 * Nada de este archivo se monta en perfiles operativos.
 */
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V6 } from "../src/piloto/infraestructura/base-https.js";
import {
  crearAmbitoSqliteInicioGras,
  crearRepositorioInicioGrasSql,
  resolverDbDesdeScope,
} from "../src/reservas/infraestructura/repositorio-inicio-gras-sql.js";
import { RepositorioPoliticaComercialGrasSql } from "../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { aplicarTramoM05B } from "../src/reservas/infraestructura/migracion-reservas-gras.js";
import { crearRepositorioReservasGrasSql } from "../src/reservas/infraestructura/repositorio-reservas-gras-sql.js";
import { crearReferenciaOpacaClienteHmac } from "../src/reservas/infraestructura/referencia-opaca-cliente.js";
import { crearConfirmacionReservasGras } from "../src/reservas/aplicacion/confirmar-reserva-gras.js";
import { crearConsultasReservasGras } from "../src/reservas/aplicacion/consultar-reservas-gras.js";
import type { RepositorioReservasGras } from "../src/reservas/aplicacion/repositorio-reservas-gras.js";
import type { Actor, Corte, Instantanea, LecturaTitularM02, MsUtc } from "../src/reservas/aplicacion/puertos-inicio-gras.js";
import type {
  AutorizacionServicioConfirmacion,
  DisponibilidadExternaConfirmacion,
  IdentidadA3,
  PrincipalServicioConfirmacion,
  RevalidacionSesionM01,
  SituacionFinancieraM08,
} from "../src/reservas/aplicacion/puertos-confirmacion-gras.js";
import { AplicacionM08Fixture, DDL_M08_CONTINUIDAD_GRAS, ResumenM08Doble, SituacionM08Doble, sembrarAprobacionM08 } from "./fixture-m08-pruebas.js";

export const T0 = Date.UTC(2026, 11, 6, 14, 0, 0);
export const HORA = 3_600_000;
export const EST = "est-b-01";
export const REC1 = "gras-b-01";
export const REC2 = "gras-b-02";
export const PROP = "prop-b-01";
export const PROP2 = "prop-b-02";
export const CLI = "cli-b-01";
export const CLI2 = "cli-b-02";
export const U1 = "unidad-b-1";
export const U2 = "unidad-b-2";

export const sha = (texto: string) => createHash("sha256").update(texto, "utf8").digest("hex");

export function rutaTemporal(nombre: string): string {
  const raiz = process.env.M05B_TMP && process.env.M05B_TMP.length > 0 ? process.env.M05B_TMP : tmpdir();
  return join(mkdtempSync(join(raiz, "m05b-")), `${nombre}.sqlite`);
}

/** Abre (o reabre) la base v6 real y aplica fixture M08 + tramo M05-B si aún no existen. */
export function abrirBase(ruta: string): DatabaseSync {
  const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V6);
  const existe = db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'm05_b_reservas_gras'").get();
  if (!existe) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(DDL_M08_CONTINUIDAD_GRAS);
      aplicarTramoM05B(db);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return db;
}

export function sembrarBase(db: DatabaseSync): void {
  const cuenta = db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)");
  const rol = db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, ?)");
  for (const [id, r] of [[PROP, "propietario"], [PROP2, "propietario"], [CLI, "cliente"], [CLI2, "cliente"]] as const) {
    cuenta.run(id, `${id}@m05b.test`, T0);
    rol.run(id, r);
  }
  db.prepare(
    `INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
     VALUES (?, 'Cancha B', 'cancha', 'ayacucho', 'Jr. Prueba 200', -13.16, -74.22, 'publicado', NULL, 0)`,
  ).run(EST);
  db.prepare(
    `INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
     VALUES (?, ?, ?, 'alta-https', ?, ?)`,
  ).run(EST, PROP, EST, PROP, T0);
  const recurso = db.prepare(
    `INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo) VALUES (?, ?, ?, 'gras_sintetico', 1)`,
  );
  recurso.run(REC1, EST, "Cancha 1");
  recurso.run(REC2, EST, "Cancha 2");
  const unidad = db.prepare("INSERT INTO cf01_unidades (id, establecimiento_id) VALUES (?, ?)");
  unidad.run(U1, EST);
  unidad.run(U2, EST);
  db.prepare("INSERT INTO m08_a_receptores (receptor_id, propietario_id, emitido_en_ms) VALUES ('rcp-b-01', ?, ?)").run(PROP, T0);
}

export type OpcionesOperacion = Readonly<{
  procesoId: string;
  clienteId?: string;
  recursoId?: string;
  unidades?: readonly string[];
  inicioUsoMs?: MsUtc;
  finUsoMs?: MsUtc;
  adquiridaEnMs?: MsUtc;
  opcion?: "total" | "adelanto";
  revisionTitular: string;
}>;

export type OperacionSembrada = Readonly<{ identidad: IdentidadA3; huella: string; requerido: number; total: number }>;

/** Inserta directamente una operación A comprometida (retención 600 s + obligación + resultado). */
export function sembrarOperacion(db: DatabaseSync, o: OpcionesOperacion): OperacionSembrada {
  const clienteId = o.clienteId ?? CLI;
  const recursoId = o.recursoId ?? REC1;
  const unidades = o.unidades ?? [U1];
  const inicio = o.inicioUsoMs ?? T0 + 2 * HORA;
  const fin = o.finUsoMs ?? inicio + HORA;
  const adquirida = o.adquiridaEnMs ?? T0;
  const opcion = o.opcion ?? "total";
  const total = 8000;
  const adelanto = opcion === "adelanto" ? 3000 : null;
  const requerido = adelanto ?? total;
  const retencionId = `ret-${o.procesoId}`;
  const identidad: IdentidadA3 = {
    procesoId: o.procesoId,
    retencionId,
    obligacionId: `obl-${o.procesoId}`,
    operacionId: `op-${o.procesoId}`,
  };
  const condicionesVersion = sha(`cond-${o.procesoId}`);
  const instantanea: Instantanea = {
    procesoId: o.procesoId,
    clienteId,
    retencionId,
    establecimientoId: EST,
    recursoId,
    propietarioId: PROP,
    revisiones: { titular: o.revisionTitular, politica: 1, configuracion: null, espacio: "1", malla: "1" } as never,
    huellaComposicion: sha("composicion"),
    evidencias: [],
    bloques: [
      {
        clave: `g1.${recursoId}.2026-12-06.${new Date(inicio).getUTCHours()}`,
        inicioMs: inicio,
        finMs: fin,
        revisionMalla: 1,
        franja: "diurna",
        tarifaCentimos: total,
      },
    ],
    unidades,
    moneda: "PEN",
    totalCentimos: total,
    adelantoCentimos: adelanto,
    condicionesVersion,
    inicioUsoMs: inicio,
    finUsoMs: fin,
    adquiridaEnMs: adquirida,
    venceEnMs: adquirida + 600_000,
    modoPago: opcion,
    opcionEfectiva: opcion,
    requeridoCentimos: requerido,
  };
  const huella = sha(JSON.stringify(instantanea));
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT INTO m05_a_inicios_gras (proceso_id, cliente_id, establecimiento_id, recurso_id) VALUES (?, ?, ?, ?)").run(
      o.procesoId, clienteId, EST, recursoId,
    );
    db.prepare(
      `INSERT INTO m05_a_retenciones_gras (retencion_id, proceso_id, adquirida_en_ms, vence_en_ms, inicio_uso_ms, fin_uso_ms)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(retencionId, o.procesoId, adquirida, adquirida + 600_000, inicio, fin);
    for (const u of unidades) {
      db.prepare(
        "INSERT INTO m05_a_retencion_unidades (proceso_id, retencion_id, establecimiento_id, unidad_id) VALUES (?, ?, ?, ?)",
      ).run(o.procesoId, retencionId, EST, u);
    }
    db.prepare(
      `INSERT INTO m05_a_instantaneas_gras (proceso_id, retencion_id, condiciones_version, huella, instantanea_json)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(o.procesoId, retencionId, condicionesVersion, huella, JSON.stringify(instantanea));
    db.prepare(
      `INSERT INTO m08_a_obligaciones (obligacion_id, autoridad, proceso_id, retencion_id, condiciones_version, huella_instantanea,
         cliente_id, propietario_id, receptor_id, categoria, moneda, modo_pago, opcion, total_centimos, adelanto_centimos, requerido_centimos)
       VALUES (?, 'M05', ?, ?, ?, ?, ?, ?, 'rcp-b-01', 'gras', 'PEN', ?, ?, ?, ?, ?)`,
    ).run(identidad.obligacionId, o.procesoId, retencionId, condicionesVersion, huella, clienteId, PROP, opcion, opcion, total, adelanto, requerido);
    db.prepare("INSERT INTO m08_a_operaciones (operacion_id, obligacion_id, proceso_id, fijada_en_ms) VALUES (?, ?, ?, ?)").run(
      identidad.operacionId, identidad.obligacionId, o.procesoId, adquirida,
    );
    db.prepare(
      "INSERT INTO m05_a_resultados_inicio (proceso_id, retencion_id, operacion_id, obligacion_id) VALUES (?, ?, ?, ?)",
    ).run(o.procesoId, retencionId, identidad.operacionId, identidad.obligacionId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { identidad, huella, requerido, total };
}

/** Registra hechos M08 sintéticos (intento/referencia/evidencia) para que la FK física sea satisfacible. */
export function sembrarHechosM08(db: DatabaseSync, op: OperacionSembrada, intentoId = `int-${op.identidad.procesoId}`): void {
  sembrarAprobacionM08(db, op.identidad, intentoId, T0 + 60_000);
}

export function aprobado(op: OperacionSembrada, cambios: Partial<Record<string, unknown>> = {}): SituacionFinancieraM08 {
  return {
    tipo: "aprobado_verificado",
    identidad: op.identidad,
    intentoId: `int-${op.identidad.procesoId}`,
    importeCentimos: op.requerido,
    moneda: "PEN",
    receptorId: "rcp-b-01",
    huellaInstantanea: op.huella,
    verificadaEnMs: T0 + 60_000,
    ...cambios,
  } as SituacionFinancieraM08;
}

/** Doble de prueba de revalidación M01 por rol. */
export class RevalidacionDoble implements RevalidacionSesionM01 {
  readonly revocados = new Set<string>();
  revalidar(corte: Corte, _ahoraMs: MsUtc, actor: Actor, rolExigido: "cliente" | "propietario") {
    resolverDbDesdeScope(corte, false);
    if (this.revocados.has(actor.id)) return { ok: false as const, error: "SESION_REQUERIDA" as const };
    if (actor.rol !== rolExigido) return { ok: false as const, error: "ROL_NO_PERMITIDO" as const };
    return { ok: true as const, valor: actor };
  }
}

export class DisponibilidadDoble implements DisponibilidadExternaConfirmacion {
  horarioVigente = true;
  horario(corte: Corte) {
    resolverDbDesdeScope(corte, false);
    return this.horarioVigente;
  }

  valor: "acreditada" | "impedimento" | "no_acreditada" = "acreditada";
  evaluar(corte: Corte) {
    resolverDbDesdeScope(corte, false);
    return this.valor;
  }
}

export class ServicioDoble implements AutorizacionServicioConfirmacion {
  readonly autenticos = new WeakSet<object>();
  emitir(): PrincipalServicioConfirmacion {
    const p = Object.freeze({ servicio: "confirmacion-gras-t2" as const });
    this.autenticos.add(p);
    return p;
  }
  autoriza(corte: Corte, _ahora: MsUtc, principal: PrincipalServicioConfirmacion): boolean {
    resolverDbDesdeScope(corte, false);
    return this.autenticos.has(principal);
  }
}

export type Entorno = ReturnType<typeof crearEntorno>;

export function crearEntorno(db: DatabaseSync, opciones: Readonly<{ reloj?: { ahora: number }; repoReservas?: (r: RepositorioReservasGras) => RepositorioReservasGras; servicio?: boolean }> = {}) {
  const reloj = opciones.reloj ?? { ahora: T0 + 120_000 };
  const ambito = crearAmbitoSqliteInicioGras(db, () => reloj.ahora);
  const repoInicio = crearRepositorioInicioGrasSql(resolverDbDesdeScope);
  const repoBase = crearRepositorioReservasGrasSql(resolverDbDesdeScope);
  const repoReservas = opciones.repoReservas ? opciones.repoReservas(repoBase) : repoBase;
  const verificador = {
    exigirCorte: (c: unknown) => void resolverDbDesdeScope(c as Corte, false),
    exigirEscritura: (c: unknown) => void resolverDbDesdeScope(c as Corte, true),
  };
  const repoM02 = new RepositorioPoliticaComercialGrasSql(db, verificador as never);
  const m02: LecturaTitularM02 = { titular: (c, e) => repoM02.titular(c as never, e) };
  const situacion = new SituacionM08Doble();
  const aplicacion = new AplicacionM08Fixture(situacion, () => reloj.ahora);
  const disponibilidad = new DisponibilidadDoble();
  const autorizacion = new RevalidacionDoble();
  const resumen = new ResumenM08Doble();
  const servicio = new ServicioDoble();
  let n = 0;
  const m05 = crearConfirmacionReservasGras({
    ambito,
    repoInicio,
    repoReservas,
    m02,
    disponibilidad,
    situacionM08: situacion,
    aplicacionM08: aplicacion,
    autorizacion,
    ...(opciones.servicio ? { autorizacionServicio: servicio } : {}),
    generadorIds: { nuevaReservaId: () => `res-b-${String(++n).padStart(4, "0")}-${Math.random().toString(36).slice(2, 8)}` },
  });
  aplicacion.autoridad = m05.autoridadDestino;
  const consultas = crearConsultasReservasGras({
    ambito,
    repoInicio,
    repoReservas,
    m02,
    autorizacion,
    resumenM08: resumen,
    referenciaCliente: crearReferenciaOpacaClienteHmac(new Uint8Array(32).fill(7)),
  });
  const revisionTitular = ambito.enLectura((c) => m02.titular(c, EST)!.revisionTitular);
  return { db, reloj, ambito, repoInicio, repoReservas, m02, situacion, aplicacion, disponibilidad, autorizacion, resumen, servicio, m05, consultas, revisionTitular };
}

export const cliente = (id = CLI): Actor => ({ id, rol: "cliente" });
export const propietario = (id = PROP): Actor => ({ id, rol: "propietario" });

export function contar(db: DatabaseSync, tabla: string, where = "1=1", ...params: string[]): number {
  return Number((db.prepare(`SELECT count(*) AS n FROM ${tabla} WHERE ${where}`).get(...params) as { n: number }).n);
}
