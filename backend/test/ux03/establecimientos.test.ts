import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureAdm01, MANANA } from "../adm01/fixture-adm01.js";

const id = "est-ux02";
const propios = "/api/v1/propietario/establecimientos";
const propio = propios + "/" + id;
const admin = "/api/v1/admin/establecimientos/";
const publico = "/api/v1/establecimientos/";
const ubicacion = { distrito: "ayacucho", direccionCivil: "Jirón de prueba 123" };
const coordenadas = { latitud: -13.15, longitud: -74.22 };
const solicitarCorreccion = { ubicacion: { ...ubicacion, coordenadas, ubicacionConfirmada: true }, motivo: "Acceso principal" };

test("UX03 · consentimiento expreso, carrera, titularidad y revocación repetible", async t => {
  const { adm, tokens } = await fixtureAdm01(t);
  const numero = "+51900000001";
  const cambio = (versionEsperada: number, autorizarPublicacion: boolean) =>
    ({ versionEsperada, contactoWhatsApp: { numero, autorizarPublicacion } });
  const v = (await adm("GET", propio, tokens.prop)).cuerpo.versionEdicion;
  assert.equal((await adm("PATCH", propio, tokens.ajeno, cambio(v, true))).estado, 404);
  assert.equal((await adm("PATCH", propio, tokens.cli1, cambio(v, true))).estado, 403);
  assert.equal((await adm("PATCH", propio, tokens.prop, { versionEsperada: v, contactoWhatsApp: { numero } })).estado, 400);
  const privado = await adm("PATCH", propio, tokens.prop, cambio(v, false));
  assert.equal(privado.estado, 200);
  assert.equal((await adm("GET", publico + id)).texto.includes(numero.slice(1)), false);
  const activar = () => adm("PATCH", propio, tokens.prop, cambio(privado.cuerpo.versionEdicion, true));
  const resultados = await Promise.all([activar(), activar()]);
  assert.deepEqual(resultados.map(r => r.estado).sort(), [200, 409]);
  assert.equal((await adm("GET", publico + id)).cuerpo.establecimiento.enlaceWhatsApp, "https://wa.me/" + numero.slice(1));
  for (let i = 0; i < 2; i++) {
    assert.equal((await adm("PATCH", propio, tokens.prop, { contactoWhatsApp: null })).estado, 200);
    assert.equal((await adm("GET", publico + id)).texto.includes(numero.slice(1)), false);
  }
  assert.equal((await activar()).estado, 409);
});

test("UX03 · punto confirmado y semana informativa nocturna sin afectar a M04", async t => {
  const { adm, tokens } = await fixtureAdm01(t);
  const datos = { nombrePublico: "Prueba musical", categoria: "karaoke", ubicacion: { ...ubicacion, coordenadas } };
  assert.equal((await adm("POST", propios, tokens.prop, datos)).estado, 400);
  const alta = await adm("POST", propios, tokens.prop, { ...datos, ubicacionConfirmada: true });
  assert.equal(alta.estado, 201);
  const nuevo = alta.cuerpo.establecimientoId;
  const intervalo = { horaApertura: "18:00", horaCierre: "01:00", diaSiguiente: true };
  const dias = Array.from({ length: 7 }, (_, i) => ({ diaSemana: i + 1, intervalos: [intervalo] }));
  const editar = (atencionInformativa: unknown) => adm("PATCH", propios + "/" + nuevo, tokens.prop,
    { versionEsperada: alta.cuerpo.versionEdicion, atencionInformativa });
  assert.equal((await editar(dias.slice(1))).estado, 400);
  assert.equal((await editar(dias)).estado, 200);
  assert.equal((await adm("PATCH", admin + nuevo + "/estado-publicacion", tokens.admin,
    { estadoEsperado: "borrador", estadoPublicacion: "publicado" })).estado, 200);
  const ficha = (await adm("GET", publico + nuevo)).cuerpo.establecimiento;
  assert.deepEqual(ficha.ubicacion.coordenadas, coordenadas);
  assert.deepEqual(ficha.atencionActual.dias, dias);
  assert.ok(ficha.atencionActual.evaluadaEn);
});

for (const ocupado of [false, true]) test("UX03 · revisión administrativa con compromiso " + ocupado, async t => {
  const { adm, tokens, retener } = await fixtureAdm01(t);
  const antes = (await adm("GET", publico + id)).cuerpo.establecimiento.ubicacion;
  const v = (await adm("GET", propio, tokens.prop)).cuerpo.versionEdicion;
  const pedir = (versionEsperada: number) => adm("PATCH", propio, tokens.prop, { versionEsperada, solicitarCorreccion });
  const creada = await pedir(v);
  assert.equal(creada.estado, 200);
  const versionEsperada = creada.cuerpo.versionEdicion;
  assert.equal((await pedir(versionEsperada)).estado, 409);
  const ruta = admin + id + "/correcciones-ubicacion/" + creada.cuerpo.correccionUbicacion.solicitudId;
  const decidir = (token: string, decision = "aprobada") => adm("PATCH", ruta, token,
    { estadoEsperado: "pendiente", versionEsperada, decision, motivo: "Verificación de acceso" });
  assert.equal((await decidir(tokens.prop)).estado, 403);
  assert.deepEqual((await adm("GET", publico + id)).cuerpo.establecimiento.ubicacion, antes);
  if (ocupado) {
    assert.equal((await retener("gras-ux02-1", MANANA, 10)).estado, 201);
    assert.equal((await decidir(tokens.admin)).estado, 409);
    assert.equal((await decidir(tokens.admin, "rechazada")).estado, 200);
    assert.deepEqual((await adm("GET", publico + id)).cuerpo.establecimiento.ubicacion, antes);
  } else {
    const respuestas = await Promise.all([decidir(tokens.admin), decidir(tokens.admin2)]);
    assert.deepEqual(respuestas.map(r => r.estado).sort(), [200, 409]);
    assert.equal((await decidir(respuestas[0].estado === 200 ? tokens.admin : tokens.admin2)).estado, 200);
    const ficha = await adm("GET", publico + id);
    assert.deepEqual(ficha.cuerpo.establecimiento.ubicacion.coordenadas, coordenadas);
    assert.equal(ficha.texto.includes("Acceso principal"), false);
  }
});

test("UX03 · suspensión permite ocultar y revocar, retirada invalida la solicitud", async t => {
  const { adm, tokens } = await fixtureAdm01(t);
  const cambiar = async (entrada: object) => {
    const versionEsperada = (await adm("GET", propio, tokens.prop)).cuerpo.versionEdicion;
    return adm("PATCH", propio, tokens.prop, { versionEsperada, ...entrada });
  };
  const contacto = (autorizarPublicacion: boolean, numero = "+51900000001") =>
    cambiar({ contactoWhatsApp: { numero, autorizarPublicacion } });
  assert.equal((await contacto(true)).estado, 200);
  assert.equal((await cambiar({ solicitarCorreccion })).estado, 200);
  const estado = (estadoEsperado: string, estado: string) => adm("PATCH", admin + id + "/estado-administrativo",
    tokens.admin, { estadoEsperado, estado, motivo: "Revisión de prueba" });
  assert.equal((await estado("activo", "suspendido")).estado, 200);
  assert.equal((await adm("GET", publico + id)).estado, 404);
  assert.equal((await contacto(false, "+51900000002")).estado, 409);
  assert.equal((await contacto(false)).estado, 200);
  assert.equal((await contacto(true)).estado, 409);
  assert.equal((await cambiar({ contactoWhatsApp: null })).estado, 200);
  assert.equal((await estado("suspendido", "activo")).estado, 200);
  assert.equal((await adm("PATCH", admin + id + "/estado-publicacion", tokens.admin,
    { estadoEsperado: "publicado", estadoPublicacion: "retirado", motivo: "Cierre definitivo" })).estado, 200);
  assert.equal((await adm("GET", propio, tokens.prop)).cuerpo.correccionUbicacion.estado, "invalidada");
  assert.equal((await contacto(true)).estado, 409);
});
