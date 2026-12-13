import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureAdm01, MANANA } from "../adm01/fixture-adm01.js";
import { ConsultarAgendaGrasHttps } from "../../src/disponibilidad/aplicacion/consultar-agenda-gras-https.js";
import { generarBloques, interpretarSemana } from "../../src/disponibilidad/dominio/horarios-https.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";

const establecimientoId = "est-ux02", recursoId = "gras-ux02-1";
const base = "/api/v1/propietario/establecimientos/" + establecimientoId;
const general = base + "/horarios-atencion";
const ruta = general + "?recursoId=" + recursoId;
const semana = (horaApertura = "10:00", horaCierre = "18:00", diaSiguiente = false) =>
  Array.from({ length: 7 }, (_, i) => ({ diaSemana: i + 1, intervalos: horaApertura
    ? [{ horaApertura, horaCierre, diaSiguiente }] : [] }));
const entrada = { recursoId, revisionEsperada: null, revisionGeneralEsperada: "hor-ux02-1",
  vigenteDesde: MANANA, dias: semana() };

test("UX03 · límite HTTP exige titular, par, origen, contrato cerrado y revisiones vigentes", async t => {
  const { adm, tokens, contar } = await fixtureAdm01(t);
  assert.equal((await adm("GET", ruta)).estado, 401);
  assert.equal((await adm("GET", ruta, tokens.ajeno)).estado, 404);
  assert.equal((await adm("GET", ruta, tokens.cli1)).estado, 403);
  assert.equal((await adm("PUT", ruta, tokens.prop, entrada, { "sin-origen": "1" })).estado, 403);
  assert.equal((await adm("PUT", ruta, tokens.ajeno, entrada)).estado, 404);
  assert.equal((await adm("PUT", ruta, tokens.prop, { ...entrada, recursoId: "otro" })).estado, 400);
  assert.equal((await adm("PUT", general, tokens.prop, entrada)).estado, 400);
  assert.equal((await adm("PUT", ruta + "&recursoId=otro", tokens.prop, entrada)).estado, 400);
  assert.equal((await adm("PUT", ruta, tokens.prop, { ...entrada, dias: [] })).estado, 400);
  assert.equal((await adm("PUT", ruta, tokens.prop, { ...entrada, revisionGeneralEsperada: "obsoleta" })).estado, 409);
  assert.equal((await adm("PUT", ruta, tokens.prop, { ...entrada, vigenteDesde: "2026-12-01" })).estado, 409);
  assert.equal(contar("disponibilidad_limites_recurso"), 0);
  const [a, b] = await Promise.all([adm("PUT", ruta, tokens.prop, entrada), adm("PUT", ruta, tokens.prop, entrada)]);
  assert.deepEqual([a.estado, b.estado].sort(), [201, 409], a.texto + b.texto);
  assert.equal(contar("disponibilidad_limites_recurso"), 1);
});

test("UX03 · límites, herencia y cierre explícito se distinguen sin recortar la semana pedida", async t => {
  const { adm, tokens, http, rutas, db, contar } = await fixtureAdm01(t);
  const antes = await adm("GET", ruta, tokens.prop);
  assert.equal(antes.estado, 200, antes.texto);
  assert.equal(antes.cuerpo.revisionHorario, null);
  assert.equal(antes.cuerpo.estadoVigenciaUltima, "sin_programacion");
  const amplia = { ...entrada, dias: semana("06:00", "12:00") };
  const alta = await adm("PUT", ruta, tokens.prop, amplia);
  assert.equal(alta.estado, 201, alta.texto);
  assert.equal(alta.headers.get("location"), ruta);
  assert.deepEqual(alta.cuerpo.dias, amplia.dias);
  assert.equal(alta.cuerpo.diasVigentes, null);
  assert.equal(alta.cuerpo.estadoVigenciaUltima, "pendiente");
  assert.deepEqual((await adm("GET", ruta, tokens.prop)).cuerpo.dias, amplia.dias);
  const revisionEsperada = alta.cuerpo.revisionHorario;
  assert.equal((await adm("PUT", ruta, tokens.prop, { ...amplia, revisionEsperada })).cuerpo.cambioAplicado, false);
  assert.equal(contar("disponibilidad_limites_recurso"), 1);
  const agenda = async () => (await http("GET", rutas.horarios(recursoId, MANANA))).cuerpo;
  assert.equal((await agenda()).bloques.length, 4);
  const cierre = await adm("PUT", ruta, tokens.prop, { ...entrada, revisionEsperada, dias: semana("") });
  assert.equal(cierre.estado, 200);
  assert.equal((await agenda()).estadoConfiguracion, "cerrada");
  const hereda = await adm("PUT", ruta, tokens.prop, { ...entrada, revisionEsperada: cierre.cuerpo.revisionHorario, dias: null });
  assert.equal(hereda.estado, 200);
  assert.equal((await agenda()).bloques.length, 15);
  assert.equal(contar("disponibilidad_limites_recurso"), 3);
  assert.throws(() => db.exec("DELETE FROM disponibilidad_limites_recurso"));
  assert.throws(() => db.exec("UPDATE disponibilidad_limites_recurso SET semana=NULL"));
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("UX03 · la misma intersección rige vista previa, agenda, CF02, retención, pago y confirmación", async t => {
  const f = await fixtureAdm01(t);
  const alta = await f.adm("PUT", ruta, f.tokens.prop, entrada);
  assert.equal(alta.estado, 201, alta.texto);
  const privada = await f.adm("GET", base + "/recursos/" + recursoId + "/bloques?fecha=" + MANANA, f.tokens.prop);
  const publica = await f.http("GET", f.rutas.horarios(recursoId, MANANA));
  const agenda = new ConsultarAgendaGrasHttps(() => ({ categoria: "cancha" }), () => ({ recursoId, establecimientoId }),
    new RepositorioHorariosM04(f.db), f.ahora).consultar(recursoId, MANANA);
  const claves = (bloques: { bloqueId: string }[]) => bloques.map(b => b.bloqueId);
  assert.equal(privada.cuerpo.bloques.length, 8);
  assert.deepEqual(claves(privada.cuerpo.bloques), claves(publica.cuerpo.bloques));
  assert.deepEqual(claves(privada.cuerpo.bloques), claves(agenda.bloques));
  assert.equal((await f.retener(recursoId, MANANA, 9)).estado, 409);
  assert.ok((await f.reservar(recursoId, MANANA, 10)).reservaId);
  assert.equal((await f.retener(recursoId, MANANA, 11, f.tokens.cli2)).estado, 201);
  const conflicto = await f.adm("PUT", ruta, f.tokens.prop, { ...entrada, revisionEsperada: alta.cuerpo.revisionHorario,
    dias: semana("12:00", "18:00") });
  assert.equal(conflicto.estado, 409, conflicto.texto);
  assert.equal(conflicto.cuerpo.error, "horario_incompatible");
  assert.equal(conflicto.cuerpo.vigenciaSugerida, "2026-12-07");
  assert.deepEqual(conflicto.cuerpo.conflictos.map((c: {tipo:string}) => c.tipo), ["reserva", "retencion"]);
  assert.equal(f.contar("disponibilidad_limites_recurso"), 1);
  const reprogramada = await f.adm("PUT", ruta, f.tokens.prop, { ...entrada, revisionEsperada: alta.cuerpo.revisionHorario,
    dias: semana("12:00", "18:00"), vigenteDesde: conflicto.cuerpo.vigenciaSugerida });
  assert.equal(reprogramada.estado, 200, reprogramada.texto);
  assert.equal(f.contar("disponibilidad_limites_recurso"), 2);
});

test("UX03 · D-07 una declaración no acredita la ampliación posterior de la cancha", async t => {
  const f = await fixtureAdm01(t);
  const alta = await f.adm("PUT", ruta, f.tokens.prop, entrada);
  assert.equal(alta.estado, 201, alta.texto);
  const declarar = (clave: string) => f.http("POST", f.rutas.declaraciones(), f.tokens.prop,
    { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 }, { "Idempotency-Key": clave });
  const declarada = await declarar("decl-ux03-1");
  assert.equal(declarada.estado, 201, declarada.texto);
  const cubre = (h: number) => {
    const inicio = Date.parse(MANANA + "T" + String(h).padStart(2, "0") + ":00:00-05:00");
    return f.autoridadCf01.cubrePeriodo(establecimientoId, inicio, inicio + 3600000, f.ahora(), recursoId);
  };
  assert.equal(cubre(10), true);
  assert.equal(cubre(9), false);
  const ampliada = await f.adm("PUT", ruta, f.tokens.prop, { ...entrada, revisionEsperada: alta.cuerpo.revisionHorario, dias: null });
  assert.equal(ampliada.estado, 200, ampliada.texto);
  assert.equal(cubre(10), true);
  assert.equal(cubre(9), false);
  assert.equal((await declarar("decl-ux03-2")).estado, 201);
  assert.equal(cubre(9), true);
});

test("UX03 · arrastre domingo a lunes, herencia y solapamiento individual", () => {
  const historia = [{ id: "g", desde: MANANA, dias: semana("19:00", "03:00", true) }];
  const limite = [{ id: "l", desde: MANANA, dias: semana("21:00", "01:00", true) }];
  const horas = generarBloques(historia, "2026-12-07", recursoId, limite).bloques.map(b => b.inicio.hora);
  assert.deepEqual(horas, ["00:00", "21:00", "22:00", "23:00"]);
  const solapa = semana("21:00", "01:00", true);
  solapa[0].intervalos.push({ horaApertura: "00:00", horaCierre: "03:00", diaSiguiente: false });
  assert.equal(interpretarSemana(solapa), undefined);
});
