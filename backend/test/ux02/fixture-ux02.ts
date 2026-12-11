// Fixture UX02: base SQLite v8 aislada, composición real (M04, CF01, CF02, M05, M08 doble aislado, OBS01 de operador)
// y servidor HTTP local con los adaptadores UX02. No usa red externa ni proveedores reales.

import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { ConfiguracionCanchasCf01 } from "../../src/disponibilidad/aplicacion/configuracion-canchas.js";
import { GestionHorarioM04, permisosM04 } from "../../src/disponibilidad/aplicacion/gestion-horario-m04.js";
import { GestionOcupacionCf01 } from "../../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { AutoridadCf01 } from "../../src/disponibilidad/infraestructura/autoridad-cf01.js";
import { AutoridadPilotoM04 } from "../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaJson } from "../../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import type { PoliticaPiloto } from "../../src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { PreparacionCanchasSql } from "../../src/disponibilidad/infraestructura/preparacion-canchas-sql.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { RepositorioOcupacionCf01 } from "../../src/disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { crearHttpCf01 } from "../../src/disponibilidad/presentacion/http-cf01.js";
import { crearHttpConfiguracionCanchas } from "../../src/disponibilidad/presentacion/http-configuracion-canchas.js";
import { crearHttpDisponibilidad } from "../../src/disponibilidad/presentacion/http-disponibilidad-https.js";
import { revisionTitularDe } from "../../src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import type { ProveedorPagos } from "../../src/pagos/aplicacion/puertos.js";
import type { Evidencia } from "../../src/pagos/dominio/pago.js";
import { RepositorioContinuidadGrasSql } from "../../src/pagos/infraestructura/repositorio-continuidad-gras-sql.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V8 } from "../../src/piloto/infraestructura/base-https.js";
import { RepositorioEspacioCf01 } from "../../src/recursos/infraestructura/repositorio-espacio-cf01.js";
import { GestionRecursosHttps } from "../../src/recursos/aplicacion/gestion-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { crearHttpRecursos } from "../../src/recursos/presentacion/http-recursos-https.js";
import { componerInicioComercialGras, crearGuardasCompromisosComerciales, crearLecturaAgendaComercial }
  from "../../src/reservas/infraestructura/composicion-inicio-gras.js";
import { ConsultarAgendaOperativa } from "../../src/disponibilidad/aplicacion/consultar-agenda-operativa.js";
import { crearHttpAgendaOperativa } from "../../src/disponibilidad/presentacion/http-agenda-operativa.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { COOKIE_SESION } from "../../src/usuarios/presentacion/http-usuarios.js";

export const AHORA_UX02 = Date.UTC(2026, 11, 5, 18, 0, 0); // 2026-12-05 13:00 Lima
export const ORIGEN_UX02 = "https://127.0.0.1:5543";
const DIA = 86_400_000;
const POLITICA_OPERADOR: PoliticaPiloto = {
  entorno: "piloto-ux02", revisionOperativa: "rev-op-ux02", operadores: [{ principal: "op-ux02", referencia: "ref-op-ux02" }],
};

export type Respuesta = { estado: number; cuerpo: any; texto: string; headers: Headers };

function sembrar(db: DatabaseSync, ahora: number, sinPolitica: boolean, vacio: boolean) {
  const cuenta = (id: string, correo: string, rol: string) => {
    db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)").run(id, correo, ahora);
    db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, ?)").run(id, rol);
  };
  cuenta("prop-ux02", "prop@ux02.test", "propietario");
  cuenta("prop-ajeno-ux02", "ajeno@ux02.test", "propietario");
  for (const n of [1, 2, 3, 4, 5, 6]) cuenta(`cli-ux02-${n}`, `cli${n}@ux02.test`, "cliente");
  const establecimiento = (id: string, titular: string) => {
    db.prepare(`INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
      VALUES (?, ?, 'cancha', 'ayacucho', 'Jr. UX02 100', -13.16, -74.22, 'publicado', NULL, 0)`).run(id, "Complejo " + id);
    db.prepare(`INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
      VALUES (?, ?, ?, 'alta-https', ?, ?)`).run(id, titular, id, titular, ahora);
  };
  establecimiento("est-ux02", "prop-ux02");
  establecimiento("est-ajeno-ux02", "prop-ajeno-ux02");
  // Establecimiento recién publicado: sin canchas, horario, revisión espacial ni política (recorrido del titular).
  if (vacio) return;
  db.prepare(`INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo)
    VALUES ('gras-ux02-1', 'est-ux02', 'Cancha B1', 'gras_sintetico', 1)`).run();
  const semana = JSON.stringify([1, 2, 3, 4, 5, 6, 7].map(diaSemana => ({ diaSemana,
    intervalos: [{ horaApertura: "08:00", horaCierre: "23:00", diaSiguiente: false }] })));
  db.prepare(`INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
    VALUES ('hor-ux02-1', 'est-ux02', '2026-12-01', ?, 'prop-ux02', ?, NULL)`).run(semana, ahora);
  db.prepare("INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES ('est-ux02', 'hor-ux02-1')").run();
  db.prepare("INSERT INTO cf01_unidades (id, establecimiento_id) VALUES ('unidad-ux02-1', 'est-ux02')").run();
  const asignaciones = JSON.stringify([{ recursoId: "gras-ux02-1", unidades: ["unidad-ux02-1"] }]);
  db.prepare(`INSERT INTO cf01_espacio (establecimiento_id, revision, desde, asignaciones, huella_propuesta, actor, registrada_en)
    VALUES ('est-ux02', 1, ?, ?, ?, 'prop-ux02', ?)`).run(ahora - DIA, asignaciones, huellaJson(asignaciones), ahora);
  if (sinPolitica) return;
  const revisionTitular = revisionTitularDe({ establecimiento_id: "est-ux02", titular_id: "prop-ux02", referencia: "est-ux02",
    origen: "alta-https", actor: "prop-ux02", fecha: ahora });
  db.prepare(`INSERT INTO m02_a_politicas_gras (establecimiento_id, revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms)
    VALUES ('est-ux02', 1, ?, NULL, ?, 'prop-ux02', ?)`).run(ahora - DIA, JSON.stringify({
    v: 1, revisionTitular, modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 },
    franjas: [
      { tipo: "diurna", inicioHora: "08:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
      { tipo: "nocturna", inicioHora: "18:00", finHora: "23:00", cruceMedianoche: false, tarifaCentimos: 10000 },
    ] }), ahora);
}

export async function fixtureUx02(t: TestContext,
  opciones: { incluirNuevosRecursos?: boolean; sinPolitica?: boolean; vacio?: boolean;
    /** ADM01: la suite ADM01 reutiliza el fixture sobre la base vigente (v9); UX02 conserva v8. */
    migraciones?: readonly string[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ux02-"));
  const ruta = join(dir, "ux02.sqlite");
  const db = abrirBaseHttps(ruta, opciones.migraciones ?? MIGRACIONES_HTTPS_V8);
  let ahora = AHORA_UX02;
  const reloj = () => ahora;
  sembrar(db, ahora, opciones.sinPolitica ?? false, opciones.vacio ?? false);

  const secretos = new SecretosUsuarios();
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, reloj, 3_600_000);
  const sesion = (cuentaId: string) => {
    const token = secretos.emitirToken();
    db.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en, revocada_en) VALUES (?, ?, ?, ?, NULL)")
      .run(secretos.huellaToken(token)!, cuentaId, ahora, ahora + 30 * DIA);
    return token;
  };
  // M05 admite una retención activa por cliente: cada retención simultánea usa un cliente distinto.
  const clientes = Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`cli-ux02-${n}`, sesion(`cli-ux02-${n}`)]));
  const tokens = { prop: sesion("prop-ux02"), ajeno: sesion("prop-ajeno-ux02"), cli1: clientes["cli-ux02-1"],
    cli2: clientes["cli-ux02-2"], cliente: (n: number) => clientes[`cli-ux02-${n}`] };

  const autoridadM04 = new AutoridadPilotoM04(db, "composicion-ux02", () => POLITICA_OPERADOR, reloj);
  const instancia = String(db.prepare("SELECT instancia FROM disponibilidad_instancia WHERE unica = 1").get()?.instancia);
  const obs01 = autoridadM04.emitir("op-ux02", {
    instancia, entorno: POLITICA_OPERADOR.entorno, establecimientoId: "est-ux02",
    incluirNuevosRecursos: opciones.incluirNuevosRecursos ?? true, venceEn: ahora + 60 * DIA,
    alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "todas-las-unidades", aislamiento: "piloto-sqlite-ux02",
    evidenciaImportaciones: "sin-importacion", inventarioFuentes: "cf01,m04,m05,m08",
    fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta", evidencia: "estado-cubierta-ux02" }],
  });

  let evento = 0;
  const proveedor: ProveedorPagos = {
    async iniciar(ref) {
      evento += 1;
      const evidencia: Evidencia = { proveedor: "doble-aislado", entorno: "piloto", eventoId: `evt-ux02-${evento}`,
        pagoId: `pago-${ref.intentoId}`, correlacion: ref.correlacion, estado: "aprobado_verificado",
        operacionId: ref.operacionId, receptorId: ref.receptorId, importeCentimos: ref.importeCentimos, moneda: ref.moneda };
      return { tipo: "acreditado", evidencia };
    },
    async consultar(ref) { return this.iniciar(ref, "consulta"); },
    async verificarNotificacion() { return { tipo: "incierto" }; },
  };
  const comp = componerInicioComercialGras({ db, acceso, secretos, origen: ORIGEN_UX02, reloj, autoridadM04,
    claveReferenciaOpaca: randomBytes(32), proveedorPagos: proveedor, ambientePagos: { proveedor: "doble-aislado", entorno: "piloto" } });

  const repoEst = new RepositorioEstablecimientosHttps(db);
  const repoRec = new RepositorioRecursosHttps(db);
  const espacio = new RepositorioEspacioCf01(db);
  const ocupaciones = new RepositorioOcupacionCf01(db);
  const autoridadCf01 = new AutoridadCf01(db, autoridadM04, () => POLITICA_OPERADOR, reloj);
  const gestionCf01 = new GestionOcupacionCf01(acceso, repoEst, espacio, ocupaciones,
    (id, alcance, a) => autoridadCf01.autoriza(id, alcance, a), randomUUID, reloj, () => true, crearGuardasCompromisosComerciales(db));
  const preparacion = new PreparacionCanchasSql(db, repoRec, (id, a) => autoridadM04.evaluarComercialGras(id, a).estado === "acreditado");
  const configuracion = new ConfiguracionCanchasCf01(gestionCf01, espacio, autoridadCf01, preparacion, preparacion, randomUUID);
  const atenderConfiguracion = crearHttpConfiguracionCanchas(gestionCf01, configuracion, ORIGEN_UX02);
  const atenderCf01 = crearHttpCf01(gestionCf01, ORIGEN_UX02);
  // UX02 R3: agenda operativa centralizada, compuesta como en app.ts (composición oficial).
  const atenderAgenda = crearHttpAgendaOperativa(new ConsultarAgendaOperativa(gestionCf01, espacio, ocupaciones,
    id => repoRec.listar(id, 500, 0).map(r => ({ recursoId: r.recursoId, nombre: r.nombre, activo: r.activo })),
    crearLecturaAgendaComercial(db)));
  // Rutas del titular que completan el recorrido (como en app.ts): horario M04, recursos M03 y política M02.
  const guardas = crearGuardasCompromisosComerciales(db);
  const atenderHorarios = crearHttpDisponibilidad(new GestionHorarioM04(acceso, repoEst, repoRec, new RepositorioHorariosM04(db),
    (id, a) => !ocupaciones.compromete(id, a) && !guardas.compromete(id, a, a) && autoridadM04.autorizarEfecto(id, a), randomUUID,
    (_actor, p) => permisosM04.includes(p), reloj), ORIGEN_UX02);
  const atenderRecursos = crearHttpRecursos(new GestionRecursosHttps(acceso, repoEst, repoRec, randomUUID), ORIGEN_UX02);

  const servidor = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      if (!atenderAgenda(req, res) && !await atenderConfiguracion(req, res) && !await atenderCf01(req, res)
        && !await atenderHorarios(req, res) && !await atenderRecursos(req, res)
        && !await comp.atenderPoliticaComercial(req, res) && !await comp.atenderConfiguracionComercial(req, res)
        && !comp.atenderHorariosTarifas(req, res) && !comp.atenderCondicionesGras(req, res)
        && !await comp.atenderOperacionGrasB(req, res) && !await comp.atenderOperacionesGras(req, res)
        && !await comp.atenderReservasGras(req, res)) {
        res.statusCode = 404;
        res.end("{}");
      }
    })().catch(error => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end(String(error));
      }
    });
  });
  await new Promise<void>(r => servidor.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  t.after(async () => {
    await new Promise<void>(r => { servidor.close(() => r()); servidor.closeAllConnections(); });
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  async function http(metodo: string, rutaHttp: string, token?: string, cuerpo?: unknown,
    cabeceras: Record<string, string> = {}): Promise<Respuesta> {
    const headers: Record<string, string> = { ...(token ? { Cookie: `${COOKIE_SESION}=${token}` } : {}), ...cabeceras };
    if (cuerpo !== undefined) {
      headers["Content-Type"] ??= "application/json";
      if (!("Origin" in headers) && !("sin-origen" in headers)) headers.Origin = ORIGEN_UX02;
    }
    delete headers["sin-origen"];
    const r = await fetch(base + rutaHttp, { method: metodo, headers, ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}) });
    const texto = await r.text();
    let json: unknown = null;
    try { json = texto ? JSON.parse(texto) : null; } catch { json = null; }
    return { estado: r.status, cuerpo: json, texto, headers: r.headers };
  }

  const rutas = {
    configuracion: (id = "est-ux02") => `/api/v1/propietario/establecimientos/${id}/configuracion-canchas`,
    declaraciones: (id = "est-ux02") => `/api/v1/propietario/establecimientos/${id}/declaraciones-compromisos`,
    revocacion: (declaracionId: string, id = "est-ux02") =>
      `/api/v1/propietario/establecimientos/${id}/declaraciones-compromisos/${declaracionId}/revocacion`,
    horarios: (recursoId: string, fecha: string) => `/api/v1/canchas/${recursoId}/horarios-tarifas?fecha=${fecha}`,
    agenda: (desde: string, hasta: string, id = "est-ux02") =>
      `/api/v1/propietario/establecimientos/${id}/agenda-operativa?desde=${desde}&hasta=${hasta}`,
    ocupaciones: (id = "est-ux02") => `/api/v1/propietario/establecimientos/${id}/ocupaciones`,
    reservasPropietario: (consulta = "") => `/api/v1/establecimientos/est-ux02/reservas-gras${consulta ? "?" + consulta : ""}`,
  };

  /** Retiene un bloque `g1.<recurso>.<fecha>.<HH>` con la opción total; devuelve el estado HTTP y la operación. */
  async function retener(recursoId: string, fecha: string, hora: number, token = tokens.cli1, clave = randomUUID()) {
    const bloque = `g1.${recursoId}.${fecha}.${String(hora).padStart(2, "0")}`;
    const condiciones = await http("GET", `/api/v1/recursos/${recursoId}/condiciones-gras?fecha=${fecha}&clavesDeBloque=${bloque}&opcion=total`);
    if (condiciones.cuerpo?.cobertura !== "Libre") return { estado: 409, cobertura: condiciones.cuerpo?.cobertura, operacion: null };
    const inicio = await http("POST", "/api/v1/operaciones-gras", token, { establecimientoId: "est-ux02", recursoId,
      clavesDeBloque: [bloque], opcion: "total", condicionesVersion: condiciones.cuerpo.condicionesVersion },
    { "Idempotency-Key": clave.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) });
    return { estado: inicio.estado, cobertura: "Libre", operacion: inicio.cuerpo as { procesoId: string; estado: string } };
  }

  /** Aprueba y aplica el pago requerido en el doble aislado y confirma la reserva (E1). */
  async function reservar(recursoId: string, fecha: string, hora: number, cliente = "cli-ux02-1") {
    const token = clientes[cliente];
    const retenida = await retener(recursoId, fecha, hora, token);
    assert.equal(retenida.estado, 201, `retención ${recursoId} ${fecha} ${hora}`);
    const procesoId = retenida.operacion!.procesoId;
    const c = comp.coordinador;
    const repoCont = new RepositorioContinuidadGrasSql(db, (s, w) => c.resolverDb(s, w));
    const intentoId = randomUUID();
    c.enEscritura((scope, a) => {
      const w = repoCont.escribir(scope as never);
      const ctx = w.contexto({ autoridad: "M05", procesoId })!;
      const intento = { intentoId, correlacion: `corr-${intentoId}`, estado: "preparado" as const, secuencia: 1,
        proveedor: "doble-aislado", entorno: "piloto" };
      w.preparar(ctx, intento, cliente, `despacho-${intentoId}`, a);
      w.observar(intento, { proveedor: "doble-aislado", entorno: "piloto", eventoId: `evt-${intentoId}`, pagoId: `pago-${intentoId}`,
        correlacion: intento.correlacion, estado: "aprobado_verificado", operacionId: ctx.operacionId, receptorId: ctx.receptorId,
        importeCentimos: ctx.requeridoCentimos, moneda: "PEN" }, true, a, cliente);
    });
    const confirmacion = await http("POST", `/api/v1/operaciones-gras/${procesoId}/confirmacion`, token);
    assert.equal(confirmacion.estado, 201, "confirmación");
    return confirmacion.cuerpo as { reservaId: string };
  }

  const contar = (tabla: string) => Number(db.prepare(`SELECT count(*) AS n FROM ${tabla}`).get()?.n);

  return {
    db, ruta, tokens, comp, acceso, sesion, autoridadM04, autoridadCf01, gestionCf01, configuracion, obs01, http, rutas, retener, reservar, contar,
    avanzar: (ms: number) => { ahora += ms; },
    fijar: (ms: number) => { ahora = ms; },
    ahora: () => ahora,
  };
}
