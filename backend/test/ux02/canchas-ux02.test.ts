// B1 UX02 · Canchas independientes y divisibles, declaración del propietario, operación compuesta (DH-UX02-01/02).

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { ErrorCf01 } from "../../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { fixtureUx02, ORIGEN_UX02 } from "./fixture-ux02.js";

const clave = (k: string) => ({ "Idempotency-Key": k });
const periodo = (inicio: string, fin: string) => ({ inicio, fin, zona: "America/Lima" });

test("B1: declaración del titular, operación compuesta, idempotencia, rollback, divisiones y acceso ajeno", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;

  // Estado inicial: una cancha independiente, sin declaración y sin cobertura.
  const inicial = await http("GET", rutas.configuracion(), tokens.prop);
  assert.equal(inicial.estado, 200);
  assert.equal(inicial.headers.get("cache-control"), "no-store");
  assert.deepEqual(inicial.cuerpo.canchas.map((c: any) => [c.recursoId, c.tipo, c.activo]), [["gras-ux02-1", "independiente", true]]);
  assert.deepEqual([inicial.cuerpo.cobertura, inicial.cuerpo.declaracion.estado, inicial.cuerpo.siguientePaso],
    ["indeterminada", "ausente", "declarar_compromisos"]);
  assert.equal(inicial.cuerpo.validacionTecnica, "vigente");

  // Acceso: sin sesión, origen distinto, rol cliente y titular ajeno; nada se registra.
  const acreditacionesAntes = f.contar("cf01_acreditaciones");
  assert.equal((await http("GET", rutas.configuracion())).estado, 401);
  assert.equal((await http("GET", rutas.configuracion(), tokens.cli1)).estado, 403);
  assert.equal((await http("GET", rutas.configuracion(), tokens.ajeno)).estado, 404);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.ajeno, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 },
    clave("ajena-1"))).estado, 404);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 },
    { ...clave("origen-1"), Origin: "https://ajeno.example.test" })).estado, 403);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 },
    { ...clave("cabecera-1"), "X-Propietario-Id": "prop-ux02" })).estado, 400);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 }))
    .estado, 400, "sin Idempotency-Key");
  assert.equal(f.contar("cf01_acreditaciones"), acreditacionesAntes);

  // (B) sin compromisos registrados → 409 declaracion_incompleta. Ventana fuera de 1–92 fechas → 400.
  const incompleta = await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "compromisos_registrados", revisionEspacial: 1 },
    clave("decl-b-1"));
  assert.deepEqual([incompleta.estado, incompleta.cuerpo.error], [409, "declaracion_incompleta"]);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop,
    { tipo: "sin_compromisos_pendientes", revisionEspacial: 1, hasta: "2027-03-08" }, clave("decl-larga"))).estado, 400);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop,
    { tipo: "sin_compromisos_pendientes", revisionEspacial: 9 }, clave("decl-rev-9"))).cuerpo.error, "revision_desactualizada");

  // (A) para la revisión vigente: cobertura acreditada y siguiente paso «listo».
  const declarada = await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 },
    clave("decl-a-1"));
  assert.equal(declarada.estado, 201);
  assert.deepEqual([declarada.cuerpo.origen, declarada.cuerpo.estado, declarada.cuerpo.ventana.inicio, declarada.cuerpo.ventana.fin],
    ["declaracion-propietario", "vigente", "2026-12-05T13:00:00", "2027-01-04T00:00:00"]);
  assert.equal("declarante" in declarada.cuerpo || "huella" in declarada.cuerpo || "contexto" in declarada.cuerpo, false);
  const tras = (await http("GET", rutas.configuracion(), tokens.prop)).cuerpo;
  assert.deepEqual([tras.cobertura, tras.declaracion.estado, tras.siguientePaso], ["acreditada", "vigente", "listo"]);

  // Nombre duplicado (sin distinguir mayúsculas): 409 sin ninguna fila parcial.
  const conteo = () => [f.contar("recursos"), f.contar("cf01_espacio"), f.contar("cf01_unidades"), f.contar("cf01_acreditaciones"),
    f.contar("cf01_ocupaciones"), f.contar("cf01_idempotencia")];
  const antes = conteo();
  const duplicado = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "c2", nombre: "cancha b1" }], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("dup-1"));
  assert.deepEqual([duplicado.estado, duplicado.cuerpo.error], [409, "nombre_duplicado"]);
  assert.deepEqual(conteo(), antes);

  // Rollback: un compromiso en el pasado falla tras crear canchas, revisión y declaración → nada persiste.
  const fallida = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "c2", nombre: "Cancha 2" }], activar: ["c2"],
    declaracion: { tipo: "compromisos_registrados", compromisos: [{ cancha: "c2",
      periodo: periodo("2026-12-04T18:00:00", "2026-12-04T20:00:00"), canal: "telefono" }] } }, clave("rollback-1"));
  assert.deepEqual([fallida.estado, fallida.cuerpo.error], [409, "vigencia_invalida"]);
  assert.deepEqual(conteo(), antes);

  // Operación compuesta: dos canchas independientes nuevas, activación y compromiso telefónico (B).
  const peticion = { revisionEsperada: 1, altas: [{ ref: "c2", nombre: "Cancha 2" }, { ref: "c3", nombre: "Cancha 3" }],
    activar: ["c2", "c3"], declaracion: { tipo: "compromisos_registrados", compromisos: [{ cancha: "c2",
      periodo: periodo("2026-12-06T18:00:00", "2026-12-06T20:00:00"), canal: "telefono", motivo: "Reserva telefónica" }] } };
  const creada = await http("POST", rutas.configuracion(), tokens.prop, peticion, clave("config-1"));
  assert.equal(creada.estado, 201, creada.texto);
  const { resultado, estado } = creada.cuerpo;
  assert.equal(resultado.revisionEspacial, 2);
  assert.equal(resultado.vigenteDesde, "2026-12-05T13:00:00");
  assert.equal(resultado.recursosCreados.length, 2);
  assert.equal(resultado.activados.length, 2);
  assert.deepEqual(resultado.noActivados, []);
  assert.equal(resultado.compromisosRegistrados.length, 1);
  const c2 = resultado.recursosCreados.find((r: any) => r.ref === "c2").recursoId as string;
  const c3 = resultado.recursosCreados.find((r: any) => r.ref === "c3").recursoId as string;
  assert.deepEqual(estado.canchas.map((c: any) => c.tipo), ["independiente", "independiente", "independiente"]);
  assert.deepEqual([estado.cobertura, estado.declaracion.tipo, estado.siguientePaso], ["acreditada", "compromisos_registrados", "listo"]);
  assert.ok(estado.canchas.every((c: any) => c.publicable && c.pendientes.length === 0));

  // Idempotencia: repetición equivalente → 200 con el mismo resultado; misma clave con otro cuerpo → 409.
  const repetida = await http("POST", rutas.configuracion(), tokens.prop, peticion, clave("config-1"));
  assert.equal(repetida.estado, 200);
  assert.deepEqual(repetida.cuerpo.resultado, resultado);
  const reutilizada = await http("POST", rutas.configuracion(), tokens.prop, { ...peticion, activar: ["c2"] }, clave("config-1"));
  assert.deepEqual([reutilizada.estado, reutilizada.cuerpo.error], [409, "clave_idempotencia_reutilizada"]);
  assert.equal(f.contar("recursos"), 3);

  // El compromiso externo bloquea su intervalo en la cancha nueva y no afecta a la cancha existente.
  const horariosC2 = (await http("GET", rutas.horarios(c2, "2026-12-06"))).cuerpo;
  const porHora = (h: any, hora: string) => h.bloques.find((b: any) => b.inicio.hora === hora);
  assert.deepEqual([porHora(horariosC2, "18:00").estado, porHora(horariosC2, "19:00").estado], ["bloqueado", "bloqueado"]);
  assert.deepEqual([porHora(horariosC2, "17:00").estado, porHora(horariosC2, "17:00").tarifaCentimos], ["libre", 8000]);
  assert.equal(porHora((await http("GET", rutas.horarios("gras-ux02-1", "2026-12-06"))).cuerpo, "18:00").estado, "libre");

  // División opcional de la Cancha 3 en A y B (establecimiento mixto: B1 y Cancha 2 siguen independientes).
  const dividida = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 2,
    altas: [{ ref: "a", nombre: "Cancha 3A" }, { ref: "b", nombre: "Cancha 3B" }], divisiones: [{ principal: c3, partes: ["a", "b"] }],
    activar: ["a", "b"], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("division-1"));
  assert.equal(dividida.estado, 201, dividida.texto);
  const a = dividida.cuerpo.resultado.recursosCreados.find((r: any) => r.ref === "a").recursoId as string;
  const b = dividida.cuerpo.resultado.recursosCreados.find((r: any) => r.ref === "b").recursoId as string;
  const papel = (id: string) => dividida.cuerpo.estado.canchas.find((c: any) => c.recursoId === id);
  assert.deepEqual([papel(c3).tipo, [...papel(c3).divisiones].sort()], ["divisible", [a, b].sort()]);
  assert.deepEqual([papel(a).tipo, papel(a).principalId, papel(b).principalId], ["division", c3, c3]);
  assert.deepEqual([papel("gras-ux02-1").tipo, papel(c2).tipo], ["independiente", "independiente"]);
  // La reorganización de una división existente se rechaza.
  const redividir = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 3,
    altas: [{ ref: "x", nombre: "Cancha X" }, { ref: "y", nombre: "Cancha Y" }], divisiones: [{ principal: c3, partes: ["x", "y"] }],
    declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("division-2"));
  assert.deepEqual([redividir.estado, redividir.cuerpo.error], [409, "division_invalida"]);

  // Invariantes con retenciones: la principal bloquea A y B; A bloquea la principal, pero no B.
  assert.equal((await f.retener(c3, "2026-12-06", 10)).estado, 201);
  const estadoEn = async (id: string, hora: string) =>
    porHora((await http("GET", rutas.horarios(id, "2026-12-06"))).cuerpo, hora);
  assert.deepEqual([(await estadoEn(a, "10:00")).motivo, (await estadoEn(b, "10:00")).motivo, (await estadoEn(c3, "10:00")).motivo],
    ["en_proceso", "en_proceso", "en_proceso"]);
  assert.equal((await f.retener(a, "2026-12-06", 11, f.tokens.cli2)).estado, 201);
  assert.deepEqual([(await estadoEn(c3, "11:00")).motivo, (await estadoEn(b, "11:00")).estado], ["en_proceso", "libre"]);
  assert.equal((await f.retener(b, "2026-12-06", 11, f.tokens.cliente(3))).estado, 201, "B sigue libre aunque A esté retenida");
  const principal = await f.retener(c3, "2026-12-06", 11, f.tokens.cliente(4));
  assert.deepEqual([principal.estado, principal.cobertura], [409, "No disponible"], "la principal no puede retenerse");
  // Cancha independiente: compatible con las demás en el mismo intervalo.
  assert.equal((await f.retener(c2, "2026-12-06", 10, f.tokens.cliente(5))).estado, 201);

  // Guarda espacial refinada: añadir una cancha independiente con retenciones en otras canchas es válido;
  // dividir una cancha con compromisos posteriores no lo es.
  const cuarta = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 3, altas: [{ ref: "c4", nombre: "Cancha 4" }],
    activar: ["c4"], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("cuarta-1"));
  assert.equal(cuarta.estado, 201, cuarta.texto);
  const conCompromiso = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 4,
    altas: [{ ref: "p", nombre: "Cancha 2A" }, { ref: "q", nombre: "Cancha 2B" }], divisiones: [{ principal: c2, partes: ["p", "q"] }],
    declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("division-c2"));
  assert.deepEqual([conCompromiso.estado, conCompromiso.cuerpo.error], [409, "ocupacion_incompatible"]);

  // Revocación: la cobertura se pierde y CF01 vuelve a exigir una declaración; revocar dos veces → 409.
  const vigente = (await http("GET", rutas.declaraciones(), tokens.prop)).cuerpo.vigente;
  assert.equal(vigente.revisionEspacial, 4);
  const revocada = await http("POST", rutas.revocacion(vigente.declaracionId), tokens.prop, { motivo: "Revisión de agenda" },
    clave("revocar-1"));
  assert.deepEqual([revocada.estado, revocada.cuerpo.estado, revocada.cuerpo.motivoRevocacion], [200, "revocada", "Revisión de agenda"]);
  const otraVez = await http("POST", rutas.revocacion(vigente.declaracionId), tokens.prop, { motivo: "Otra vez" }, clave("revocar-2"));
  assert.deepEqual([otraVez.estado, otraVez.cuerpo.error], [409, "declaracion_inactiva"]);
  assert.equal((await http("POST", rutas.revocacion("no-existe"), tokens.prop, { motivo: "x" }, clave("revocar-3"))).estado, 404);
  assert.deepEqual([(await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.siguientePaso], ["declarar_compromisos"]);
  assert.throws(() => f.gestionCf01.alta(tokens.prop, "est-ux02", "alta-sin-cobertura", { tipo: "compromiso_externo", canal: "whatsapp",
    recursoId: "gras-ux02-1", revisionEspacialEsperada: 4,
    periodo: { inicio: Date.UTC(2026, 11, 7, 20), fin: Date.UTC(2026, 11, 7, 21),
      civil: { inicio: "2026-12-07T15:00:00", fin: "2026-12-07T16:00:00", zona: "America/Lima" } } }),
  (e: unknown) => e instanceof ErrorCf01 && e.codigo === "compromisos_no_acreditados");

  // (C) queda registrada sin conceder cobertura; (A) la renueva.
  const revisionC = await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "requiere_revision", revisionEspacial: 4 },
    clave("decl-c-1"));
  assert.deepEqual([revisionC.estado, revisionC.cuerpo.estado], [201, "requiere_revision"]);
  assert.equal((await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.cobertura, "indeterminada");
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 4 },
    clave("decl-a-4"))).estado, 201);
  assert.equal((await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.cobertura, "acreditada");

  // D-07 (ADM01): la declaración del propietario ya no depende de la revisión del horario; un cambio de horario la
  // conserva vigente (no la extiende retroactivamente) y el titular puede renovarla igualmente.
  f.db.prepare(`INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
    SELECT 'hor-ux02-2', establecimiento_id, '2026-12-20', semana, actor, registrada_en, 'hor-ux02-1' FROM disponibilidad_horarios
    WHERE id = 'hor-ux02-1'`).run();
  f.db.prepare("UPDATE disponibilidad_selector SET revision = 'hor-ux02-2' WHERE establecimiento_id = 'est-ux02'").run();
  const cambiado = (await http("GET", rutas.configuracion(), tokens.prop)).cuerpo;
  assert.deepEqual([cambiado.declaracion.estado, cambiado.cobertura, cambiado.siguientePaso],
    ["vigente", "acreditada", "listo"]);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 4 },
    clave("decl-a-5"))).estado, 201);
  assert.equal((await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.cobertura, "acreditada");

  // Sin acreditaciones ficticias: CF01 solo contiene declaraciones del titular real y OBS01 sigue siendo la del operador.
  const registros = f.db.prepare("SELECT registro FROM cf01_acreditaciones").all().map(r => JSON.parse(String(r.registro)));
  assert.ok(registros.length > 0);
  assert.ok(registros.every(r => r.origen === "declaracion-propietario" && r.declarante === "prop-ux02"));
  assert.equal(f.contar("disponibilidad_acreditaciones"), 1);
  assert.deepEqual(f.db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("B1: sin `vigenciaDesde` la revisión se desplaza tras el compromiso que abarca el instante; explícita se rechaza", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 },
    clave("d-1"))).estado, 201);
  const alta = await http("POST", `/api/v1/propietario/establecimientos/est-ux02/ocupaciones`, tokens.prop, {
    tipo: "compromiso_externo", canal: "presencial", recursoId: "gras-ux02-1", revisionEspacialEsperada: 1,
    periodo: periodo("2026-12-05T14:00:00", "2026-12-05T16:00:00") }, clave("ocupacion-1"));
  assert.equal(alta.estado, 201, alta.texto);
  f.fijar(Date.UTC(2026, 11, 5, 19, 30)); // 14:30 Lima: el compromiso abarca el instante
  const explicita = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1, vigenciaDesde: "2026-12-05T15:00:00",
    altas: [{ ref: "c2", nombre: "Cancha 2" }], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("c-1"));
  assert.deepEqual([explicita.estado, explicita.cuerpo.error], [409, "ocupacion_incompatible"]);
  const automatica = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "c2", nombre: "Cancha 2" }], activar: ["c2"], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("c-2"));
  assert.equal(automatica.estado, 201, automatica.texto);
  assert.equal(automatica.cuerpo.resultado.vigenteDesde, "2026-12-05T16:00:00");
  // La revisión 2 queda programada desde las 16:00 con su propia declaración; la 1 conserva su periodo.
  const estado = (await http("GET", rutas.configuracion(), tokens.prop)).cuerpo;
  assert.deepEqual([estado.revisionEspacial, estado.vigenteDesde, estado.cobertura], [2, "2026-12-05T16:00:00", "acreditada"]);
  const historial = (await http("GET", rutas.declaraciones(), tokens.prop)).cuerpo.historial;
  assert.deepEqual(historial.map((d: any) => [d.revisionEspacial, d.estado]), [[2, "vigente"], [1, "vigente"]]);

  // OBS-UX02-BE-01: la configuración vigente y la programada se distinguen sin inferencias horarias en el cliente.
  const c2 = automatica.cuerpo.resultado.recursosCreados[0].recursoId as string;
  const cancha = (e: any, id: string) => e.canchas.find((c: any) => c.recursoId === id);
  assert.deepEqual([estado.estadoRevision, estado.revisionVigente], ["programada", { revisionEspacial: 1, vigenteDesde: "2026-12-04T13:00:00" }]);
  assert.deepEqual([cancha(estado, c2).tipo, cancha(estado, c2).papelVigente, cancha(estado, c2).publicable,
    cancha(estado, c2).pendientes], ["independiente", null, false, ["vigencia_programada"]]);
  assert.deepEqual([cancha(estado, "gras-ux02-1").papelVigente, cancha(estado, "gras-ux02-1").publicable], ["independiente", true]);
  // La disponibilidad no anticipa la revisión programada: antes de las 16:00 la cancha nueva no está asignada.
  const bloques = (await http("GET", rutas.horarios(c2, "2026-12-05"))).cuerpo.bloques;
  const en = (hora: string) => bloques.find((b: any) => b.inicio.hora === hora);
  assert.deepEqual([en("15:00").estado, en("15:00").tarifaCentimos], ["por_verificar", null]);
  assert.deepEqual([en("16:00").estado, en("16:00").tarifaCentimos], ["libre", 8000]);
  // Llegada la vigencia, la revisión 2 pasa a vigente.
  f.fijar(Date.UTC(2026, 11, 5, 21, 0, 0)); // 16:00 Lima
  const despues = (await http("GET", rutas.configuracion(), tokens.prop)).cuerpo;
  assert.deepEqual([despues.estadoRevision, despues.revisionVigente.revisionEspacial, cancha(despues, c2).papelVigente,
    cancha(despues, c2).publicable], ["vigente", 2, "independiente", true]);
});

test("B1: OBS01 sin inclusión de recursos nuevos no se falsifica; la validación técnica queda pendiente", async t => {
  const f = await fixtureUx02(t, { incluirNuevosRecursos: false });
  const { http, rutas, tokens } = f;
  const r = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1, altas: [{ ref: "c2", nombre: "Cancha 2" }],
    activar: ["c2"], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("obs-1"));
  assert.equal(r.estado, 201, r.texto);
  assert.deepEqual([r.cuerpo.estado.validacionTecnica, r.cuerpo.estado.cobertura, r.cuerpo.estado.siguientePaso],
    ["pendiente", "acreditada", "validacion_tecnica_pendiente"]);
  const nueva = r.cuerpo.resultado.recursosCreados[0].recursoId;
  const horarios = (await http("GET", rutas.horarios(nueva, "2026-12-06"))).cuerpo;
  assert.ok(horarios.bloques.length > 0 && horarios.bloques.every((b: any) => b.estado === "por_verificar" && b.tarifaCentimos === null));
  assert.equal(f.contar("disponibilidad_acreditaciones"), 1, "no se emite OBS01 nueva");
});

test("B1: contención SQLite → 503 sin efectos parciales; el reintento con la misma clave aplica una sola vez", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 },
    clave("d-1"))).estado, 201);
  const peticion = { revisionEsperada: 1, altas: [{ ref: "c2", nombre: "Cancha 2" }], activar: ["c2"],
    declaracion: { tipo: "sin_compromisos_pendientes" } };
  const otra = new DatabaseSync(f.ruta, { timeout: 0 });
  const antes = [f.contar("recursos"), f.contar("cf01_espacio"), f.contar("cf01_acreditaciones")];
  otra.exec("BEGIN IMMEDIATE");
  try {
    const ocupada = await http("POST", rutas.configuracion(), tokens.prop, peticion, clave("conc-1"));
    assert.deepEqual([ocupada.estado, ocupada.cuerpo.error], [503, "contencion_temporal"]);
  } finally {
    otra.exec("ROLLBACK");
    otra.close();
  }
  assert.deepEqual([f.contar("recursos"), f.contar("cf01_espacio"), f.contar("cf01_acreditaciones")], antes);
  const [primera, segunda] = await Promise.all([
    http("POST", rutas.configuracion(), tokens.prop, peticion, clave("conc-1")),
    http("POST", rutas.configuracion(), tokens.prop, peticion, clave("conc-1")),
  ]);
  assert.deepEqual([primera.estado, segunda.estado].sort(), [200, 201]);
  assert.equal(f.contar("recursos"), antes[0] + 1);
  assert.equal(f.contar("cf01_espacio"), antes[1] + 1);
});

test("B1: declaración vencida al terminar su ventana civil: cobertura indeterminada, escrituras CF01 409 y renovación", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;
  const alta = (clave: string) => f.gestionCf01.alta(tokens.prop, "est-ux02", clave, { tipo: "compromiso_externo", canal: "telefono",
    recursoId: "gras-ux02-1", revisionEspacialEsperada: 1,
    periodo: { inicio: Date.UTC(2026, 11, 8, 20), fin: Date.UTC(2026, 11, 8, 21),
      civil: { inicio: "2026-12-08T15:00:00", fin: "2026-12-08T16:00:00", zona: "America/Lima" } } });
  // Ventana explícita de dos fechas civiles (05 y 06): vence el 07-12 a las 00:00 de Lima.
  const corta = await http("POST", rutas.declaraciones(), tokens.prop,
    { tipo: "sin_compromisos_pendientes", revisionEspacial: 1, hasta: "2026-12-06" }, clave("corta"));
  assert.deepEqual([corta.estado, corta.cuerpo.ventana.fin], [201, "2026-12-07T00:00:00"]);
  f.fijar(Date.UTC(2026, 11, 7, 4, 59, 59)); // 23:59:59 del 06-12 en Lima: aún vigente
  assert.equal((await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.cobertura, "acreditada");
  f.fijar(Date.UTC(2026, 11, 7, 5, 0, 0)); // 00:00 del 07-12 en Lima: vencida (borde semiabierto)
  const vencida = (await http("GET", rutas.configuracion(), tokens.prop)).cuerpo;
  assert.deepEqual([vencida.declaracion.estado, vencida.cobertura, vencida.siguientePaso],
    ["vencida", "indeterminada", "declarar_compromisos"]);
  const registrosAntes = f.contar("cf01_ocupaciones");
  assert.throws(() => alta("alta-vencida"), (e: unknown) => e instanceof ErrorCf01 && e.codigo === "compromisos_no_acreditados");
  assert.equal(f.contar("cf01_ocupaciones"), registrosAntes);
  // La renovación desde la interfaz restituye la cobertura sin intervención del operador.
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop,
    { tipo: "sin_compromisos_pendientes", revisionEspacial: 1 }, clave("renovada"))).estado, 201);
  assert.equal((await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.cobertura, "acreditada");
  alta("alta-renovada");
  assert.equal(f.contar("cf01_ocupaciones"), registrosAntes + 1);
  assert.equal(f.contar("disponibilidad_acreditaciones"), 1, "OBS01 no cambia");
});

test("B1: activación según los requisitos comerciales: sin política la cancha nueva se crea inactiva y se informa", async t => {
  const f = await fixtureUx02(t, { sinPolitica: true });
  const { http, rutas, tokens } = f;
  assert.equal((await http("GET", rutas.configuracion(), tokens.prop)).cuerpo.siguientePaso, "registrar_politica_comercial");
  const r = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1, altas: [{ ref: "c2", nombre: "Cancha 2" }],
    activar: ["c2"], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("sin-politica"));
  assert.equal(r.estado, 201, r.texto);
  const creada = r.cuerpo.resultado.recursosCreados[0].recursoId as string;
  assert.deepEqual(r.cuerpo.resultado.activados, []);
  assert.deepEqual(r.cuerpo.resultado.noActivados.map((n: any) => [n.recursoId, n.pendientes.includes("politica_comercial")]),
    [[creada, true]]);
  const cancha = r.cuerpo.estado.canchas.find((c: any) => c.recursoId === creada);
  assert.deepEqual([cancha.activo, cancha.publicable, cancha.pendientes.includes("politica_comercial")], [false, false, true]);
  assert.equal(r.cuerpo.estado.siguientePaso, "registrar_politica_comercial");
  assert.equal(f.db.prepare("SELECT activo FROM recursos WHERE id = ?").get(creada)?.activo, 0);
});

test("B1: una Reserva confirmada en una división bloquea la principal, también tras vencer su retención; la otra división sigue libre", async t => {
  const f = await fixtureUx02(t);
  const { http, rutas, tokens } = f;
  const dividida = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "a", nombre: "Cancha B1-A" }, { ref: "b", nombre: "Cancha B1-B" }],
    divisiones: [{ principal: "gras-ux02-1", partes: ["a", "b"] }], activar: ["a", "b"],
    declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("division"));
  assert.equal(dividida.estado, 201, dividida.texto);
  const id = (ref: string) => dividida.cuerpo.resultado.recursosCreados.find((r: any) => r.ref === ref).recursoId as string;
  const [a, b] = [id("a"), id("b")];
  await f.reservar(a, "2026-12-06", 15);
  const estadoEn = async (recurso: string) =>
    (await http("GET", rutas.horarios(recurso, "2026-12-06"))).cuerpo.bloques.find((x: any) => x.inicio.hora === "15:00");
  const comprobar = async () => {
    assert.deepEqual([(await estadoEn(a)).estado, (await estadoEn("gras-ux02-1")).estado, (await estadoEn(b)).estado],
      ["reservado", "reservado", "libre"]);
    const principal = await f.retener("gras-ux02-1", "2026-12-06", 15, f.tokens.cliente(2));
    assert.deepEqual([principal.estado, principal.cobertura], [409, "No disponible"]);
  };
  await comprobar(); // retención de la Reserva aún activa: se atribuye a la Reserva
  f.avanzar(601_000); // vence la retención: la Reserva sigue siendo impedimento durable
  await comprobar();
  assert.equal((await f.retener(b, "2026-12-06", 15, f.tokens.cliente(3))).estado, 201, "la otra división sigue disponible");
});

test("OBS-UX02-BE-02: recorrido autónomo del titular, de establecimiento vacío a disponibilidad comercial, sin operador", async t => {
  // Única actuación del operador: OBS01 del establecimiento emitida al equiparlo, con inclusión de recursos nuevos.
  const f = await fixtureUx02(t, { vacio: true });
  const { http, rutas, tokens } = f;
  const p = "/api/v1/propietario/establecimientos/est-ux02";
  const acreditacionesIniciales = f.contar("disponibilidad_acreditaciones");
  const estado = async () => (await http("GET", rutas.configuracion(), tokens.prop)).cuerpo;
  const inicial = await estado();
  assert.deepEqual([inicial.canchas, inicial.revisionEspacial, inicial.validacionTecnica, inicial.siguientePaso],
    [[], null, "vigente", "registrar_horario"]);

  // 1. Primera cancha independiente con su declaración (A); no se activa aún: falta horario y política.
  const primera = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: null,
    altas: [{ ref: "c1", nombre: "Cancha 1" }], activar: ["c1"], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("r-1"));
  assert.equal(primera.estado, 201, "primera: " + primera.texto);
  const c1 = primera.cuerpo.resultado.recursosCreados[0].recursoId as string;
  assert.deepEqual(primera.cuerpo.resultado.noActivados, [{ recursoId: c1, pendientes: ["horario", "politica_comercial"] }]);
  // 2. Segunda cancha independiente. CF01 no admite compromisos sobre canchas inactivas (`modalidad_incompatible`):
  //    se registran tras activar (paso 6) o en la misma operación compuesta que activa la cancha.
  f.avanzar(1_000);
  const segunda = await http("POST", rutas.configuracion(), tokens.prop, { revisionEsperada: 1,
    altas: [{ ref: "c2", nombre: "Cancha 2" }], declaracion: { tipo: "sin_compromisos_pendientes" } }, clave("r-2"));
  assert.equal(segunda.estado, 201, "segunda: " + segunda.texto);
  const c2 = segunda.cuerpo.resultado.recursosCreados[0].recursoId as string;
  f.avanzar(1_000);
  assert.deepEqual((await estado()).canchas.map((c: any) => [c.tipo, c.papelVigente, c.activo]),
    [["independiente", "independiente", false], ["independiente", "independiente", false]]);
  // 3. Horario de atención y política comercial desde la interfaz del titular.
  const dias = Array.from({ length: 7 }, (_, i) => ({ diaSemana: i + 1,
    intervalos: [{ horaApertura: "08:00", horaCierre: "23:00", diaSiguiente: false }] }));
  const horario = await http("PUT", p + "/horarios-atencion", tokens.prop, { vigenteDesde: "2026-12-05", revisionEsperada: null, dias },
    clave("h-1"));
  assert.equal(horario.estado, 201, "horario: " + horario.texto);
  const politica = await http("PUT", "/api/v1/establecimientos/est-ux02/politica-comercial-gras", tokens.prop, {
    revisionEsperada: null, vigenteDesde: "2026-12-05T14:00:00", modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 },
    franjas: [{ tipo: "diurna", inicioHora: "08:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
      { tipo: "nocturna", inicioHora: "18:00", finHora: "23:00", cruceMedianoche: false, tarifaCentimos: 10000 }] }, clave("pol-1"));
  assert.equal(politica.estado, 201, "politica: " + politica.texto);
  // 4. D-07 (ADM01): registrar el horario no invalida la declaración vigente; renovarla sigue disponible.
  const tras = await estado();
  assert.deepEqual([tras.declaracion.estado, tras.siguientePaso], ["vigente", "activar_canchas"]);
  assert.equal((await http("POST", rutas.declaraciones(), tokens.prop, { tipo: "sin_compromisos_pendientes", revisionEspacial: 2 },
    clave("d-renovada"))).estado, 201);
  assert.equal((await estado()).siguientePaso, "activar_canchas");
  // 5. Activación por la ruta M03 del titular.
  for (const recurso of [c1, c2]) assert.equal((await http("POST", `${p}/recursos/${recurso}/activar`, tokens.prop, undefined,
    { ...clave("act-" + recurso.slice(0, 8)), Origin: ORIGEN_UX02 })).estado, 200);
  const listo = await estado();
  assert.deepEqual([listo.siguientePaso, listo.cobertura, listo.validacionTecnica, listo.canchas.every((c: any) => c.publicable)],
    ["listo", "acreditada", "vigente", true]);
  // 6. Compromiso externo telefónico en CF01 sobre la cancha 2, ya activa y con cobertura del titular.
  const compromiso = await http("POST", p + "/ocupaciones", tokens.prop, { tipo: "compromiso_externo", canal: "telefono",
    recursoId: c2, revisionEspacialEsperada: 2, motivo: "Reserva telefónica",
    periodo: periodo("2026-12-06T20:00:00", "2026-12-06T21:00:00") }, clave("ocu-1"));
  assert.equal(compromiso.estado, 201, "compromiso: " + compromiso.texto);
  // 7. Disponibilidad comercial: tarifas autoritativas y el compromiso externo bloquea solo su cancha.
  const h1 = (await http("GET", rutas.horarios(c1, "2026-12-06"))).cuerpo.bloques;
  const h2 = (await http("GET", rutas.horarios(c2, "2026-12-06"))).cuerpo.bloques;
  const en = (b: any[], hora: string) => b.find(x => x.inicio.hora === hora);
  assert.deepEqual([en(h1, "10:00").estado, en(h1, "10:00").tarifaCentimos, en(h1, "20:00").tarifaCentimos], ["libre", 8000, 10000]);
  assert.deepEqual([en(h2, "20:00").estado, en(h2, "19:00").estado], ["bloqueado", "libre"]);
  // 8. Dos clientes retienen a la vez canchas independientes.
  assert.equal((await f.retener(c1, "2026-12-06", 19, f.tokens.cliente(1))).estado, 201);
  assert.equal((await f.retener(c2, "2026-12-06", 19, f.tokens.cliente(2))).estado, 201);
  // Sin acreditaciones nuevas del operador ni ficticias: OBS01 sigue siendo la emitida al equipar el establecimiento.
  assert.equal(f.contar("disponibilidad_acreditaciones"), acreditacionesIniciales);
});
