// ADM01-E (HU17/RF23): galerías de fotografías de establecimientos y recursos. Almacenamiento aislado (memoria con
// fallos inyectables o directorio local temporal); nunca Cloudflare R2. Imágenes sintéticas generadas en la prueba.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { esAnimadaPorEstructura, formatoPorFirma, LIMITES_MULTIMEDIA } from "../../src/multimedia/dominio/fotografias.js";
import { AlmacenObjetosLocal } from "../../src/multimedia/infraestructura/almacen-objetos-local.js";
import { credencialesR2, leerConfiguracionMultimedia } from "../../src/multimedia/infraestructura/configuracion-multimedia.js";
import { horariosAtencionPublicos } from "../../src/disponibilidad/aplicacion/horario-publico.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V9, MIGRACIONES_HTTPS_VIGENTES, respaldarAntesDeMigrar }
  from "../../src/piloto/infraestructura/base-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { AlmacenMemoria, AHORA, fixtureMultimedia, imagenes } from "./fixture-multimedia.js";

const ESTADO = "est-pub";

test("ADM01-E migración v10: aditiva, respaldo previo, integridad y apertura repetida", t => {
  const dir = mkdtempSync(join(tmpdir(), "adm01-e-mig-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, "base.sqlite");
  abrirBaseHttps(ruta, MIGRACIONES_HTTPS_V9).close();
  const copia = respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_VIGENTES, AHORA);
  assert.match(copia ?? "", /respaldo-v9-/);
  const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES);
  assert.equal(MIGRACIONES_HTTPS_VIGENTES.length, 10);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 10);
  assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  const tablas = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name LIKE 'multimedia_%' ORDER BY name").all()
    .map(f => f.name);
  assert.deepEqual(tablas, ["multimedia_fotografias", "multimedia_limpiezas"]);
  db.close();
  // Apertura repetida: sin migración ni copia nuevas.
  assert.equal(respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_VIGENTES, AHORA + 1), undefined);
  abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES).close();
});

test("ADM01-E formatos: JPG, PNG y WebP válidos; optimización, miniatura, orientación y sin metadatos", async t => {
  const f = await fixtureMultimedia(t);
  const jpg = await f.subir(f.galeriaEst(ESTADO), await imagenes.jpg(), f.tokens.prop, "cancha.JPG", "image/jpeg");
  assert.equal(jpg.estado, 201, JSON.stringify(jpg.cuerpo));
  const foto = jpg.cuerpo.fotografia;
  assert.deepEqual([foto.ancho, foto.alto], [1920, 1280]);
  assert.deepEqual([foto.miniatura.ancho, foto.miniatura.alto], [480, 320]);
  assert.equal(foto.portada, true);
  assert.equal(foto.orden, 1);
  assert.ok(foto.bytes < 300_000 && foto.miniatura.bytes < foto.bytes);
  assert.equal(jpg.headers.get("location"), foto.urls.principal);

  const png = await f.subir(f.galeriaEst(ESTADO), await imagenes.png(), f.tokens.prop, "plano.png", "image/png");
  assert.equal(png.estado, 201);
  assert.deepEqual([png.cuerpo.fotografia.ancho, png.cuerpo.fotografia.alto], [800, 600], "sin ampliar imágenes pequeñas");
  assert.equal(png.cuerpo.fotografia.portada, false);
  const webp = await f.subir(f.galeriaEst(ESTADO), await imagenes.webp(), f.tokens.prop, "sala.webp", "image/webp");
  assert.equal(webp.estado, 201);

  const orientado = await f.subir(f.galeriaEst(ESTADO), await imagenes.jpgOrientadoConGps(), f.tokens.prop, "movil.jpeg");
  assert.equal(orientado.estado, 201);
  assert.deepEqual([orientado.cuerpo.fotografia.ancho, orientado.cuerpo.fotografia.alto], [400, 800], "orientación EXIF aplicada");
  const contenido = await f.http("GET", orientado.cuerpo.fotografia.urls.principal);
  assert.equal(contenido.estado, 200);
  assert.equal(contenido.headers.get("content-type"), "image/webp");
  const meta = await sharp(contenido.bytes).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined, "sin EXIF ni GPS");
  assert.equal(meta.xmp, undefined);
  assert.equal(meta.icc, undefined);
  assert.equal(contenido.bytes.includes(Buffer.from("PruebaUrbanPulse")), false);
});

test("ADM01-E validación: formato, extensión engañosa, MIME incorrecto, corrupto, tamaño, dimensiones y animación", async t => {
  const f = await fixtureMultimedia(t);
  const g = f.galeriaEst(ESTADO);
  const png = await imagenes.png();
  const casos: [string, Promise<Buffer> | Buffer, string, string, number, string][] = [
    ["svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "a.svg", "image/svg+xml", 415, "formato_no_admitido"],
    ["svg disfrazado", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "a.jpg", "image/jpeg", 415, "formato_no_admitido"],
    ["pdf", Buffer.from("%PDF-1.7\n1 0 obj<<>>endobj\n"), "doc.pdf", "application/pdf", 415, "formato_no_admitido"],
    ["ejecutable", Buffer.concat([Buffer.from("MZ"), Buffer.alloc(200)]), "app.exe", "application/octet-stream", 415, "formato_no_admitido"],
    ["gif", Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1"), "a.gif", "image/gif", 415, "formato_no_admitido"],
    ["extensión engañosa", png, "foto.jpg", "image/jpeg", 415, "formato_no_coincide"],
    ["MIME incorrecto", png, "foto.png", "image/webp", 415, "formato_no_coincide"],
    ["corrupto", (async () => (await imagenes.jpg()).subarray(0, 4000))(), "rota.jpg", "image/jpeg", 422, "imagen_corrupta"],
    ["animado", imagenes.webpAnimado(), "anim.webp", "image/webp", 422, "imagen_animada"],
    ["píxeles excesivos", imagenes.pngEnorme(), "enorme.png", "image/png", 422, "dimensiones_excesivas"],
    ["lado excesivo", imagenes.pngAlargado(), "larga.png", "image/png", 422, "dimensiones_excesivas"],
    ["diminuta", imagenes.diminuta(), "icono.png", "image/png", 422, "dimensiones_insuficientes"],
    ["vacío", Buffer.alloc(0), "vacio.jpg", "image/jpeg", 422, "archivo_vacio"],
  ];
  for (const [nombre, datos, archivo, tipo, estado, error] of casos) {
    const r = await f.subir(g, await datos, f.tokens.prop, archivo, tipo);
    assert.equal(r.estado, estado, `${nombre}: ${JSON.stringify(r.cuerpo)}`);
    assert.equal(r.cuerpo.error, error, nombre);
    assert.doesNotMatch(JSON.stringify(r.cuerpo), /bucket|r2|sqlite|sdk|clave/i, "mensajes sin términos internos");
  }
  const grande = Buffer.concat([await imagenes.jpg(), Buffer.alloc(LIMITES_MULTIMEDIA.bytesMaximos)]);
  const r = await f.subir(g, grande, f.tokens.prop, "grande.jpg", "image/jpeg");
  assert.equal(r.estado, 413);
  // Varias partes o un campo distinto: 400.
  const doble = f.formulario(png, "a.png", "image/png");
  doble.append("otro", "x");
  assert.equal((await f.http("POST", g, f.tokens.prop, doble)).estado, 400);
  // Ninguna carga rechazada dejó registros ni objetos.
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM multimedia_fotografias").get()?.n, 0);
  assert.equal((f.almacen as AlmacenMemoria).objetos.size, 0);
  // Detección estructural de APNG (acTL antes de IDAT).
  const apng = Buffer.concat([png.subarray(0, 33), Buffer.from([0, 0, 0, 8]), Buffer.from("acTL"), Buffer.alloc(12), png.subarray(33)]);
  assert.equal(formatoPorFirma(apng), "png");
  assert.equal(esAnimadaPorEstructura(apng, "png"), true);
  assert.equal(esAnimadaPorEstructura(png, "png"), false);
});

test("ADM01-E cuotas, cargas concurrentes, portada única, orden, reemplazo y eliminación", async t => {
  const f = await fixtureMultimedia(t);
  const g = f.galeriaRec(ESTADO, "rec-1");
  const base = await imagenes.webp();
  // Ocho cargas simultáneas sobre una galería de recurso (máximo 5): exactamente 5 quedan registradas.
  const resultados = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    f.subir(g, base, f.tokens.prop, `c${i}.webp`, "image/webp")));
  const estados = resultados.map(r => r.estado).sort();
  assert.equal(estados.filter(e => e === 201).length, 5, JSON.stringify(estados));
  assert.ok(resultados.filter(r => r.estado !== 201).every(r => r.estado === 409 && r.cuerpo.error === "cupo_fotografias_agotado"
    && r.cuerpo.maximo === 5));
  let galeria = (await f.http("GET", g, f.tokens.prop)).cuerpo;
  assert.equal(galeria.fotografias.length, 5);
  assert.deepEqual(galeria.fotografias.map((x: { orden: number }) => x.orden), [1, 2, 3, 4, 5]);
  assert.equal(galeria.fotografias.filter((x: { portada: boolean }) => x.portada).length, 1);
  assert.equal(galeria.limites.maximoFotografias, 5);
  // La galería del establecimiento es independiente (máximo 10) y la de otro recurso no se mezcla.
  assert.equal((await f.http("GET", f.galeriaEst(ESTADO), f.tokens.prop)).cuerpo.fotografias.length, 0);
  assert.equal((await f.http("GET", f.galeriaRec(ESTADO, "rec-2"), f.tokens.prop)).cuerpo.fotografias.length, 0);

  // Organizar: orden completo y portada.
  const ids: string[] = galeria.fotografias.map((x: { fotografiaId: string }) => x.fotografiaId);
  const invertido = [...ids].reverse();
  const org = await f.http("PATCH", g, f.tokens.prop, { orden: invertido, portadaId: ids[2] });
  assert.equal(org.estado, 200, JSON.stringify(org.cuerpo));
  assert.deepEqual(org.cuerpo.fotografias.map((x: { fotografiaId: string }) => x.fotografiaId), invertido);
  assert.deepEqual(org.cuerpo.fotografias.filter((x: { portada: boolean }) => x.portada).map((x: { fotografiaId: string }) => x.fotografiaId), [ids[2]]);
  assert.equal((await f.http("PATCH", g, f.tokens.prop, { orden: ids.slice(1) })).cuerpo.error, "galeria_cambiada");
  assert.equal((await f.http("PATCH", g, f.tokens.prop, { portadaId: "inexistente" })).estado, 409);
  assert.equal((await f.http("PATCH", g, f.tokens.prop, {})).estado, 400);
  assert.equal((await f.http("PATCH", g, f.tokens.prop, { orden: ids, extra: 1 })).estado, 400);

  // Eliminar la portada: pasa a serlo la primera del orden restante (regla determinista) y se renumera.
  const eliminada = await f.http("DELETE", `${g}/${ids[2]}`, f.tokens.prop);
  assert.equal(eliminada.estado, 200);
  galeria = eliminada.cuerpo;
  assert.deepEqual(galeria.fotografias.map((x: { orden: number }) => x.orden), [1, 2, 3, 4]);
  assert.equal(galeria.fotografias[0].portada, true);
  assert.equal((await f.http("GET", `/api/v1/establecimientos/${ESTADO}/recursos/rec-1/fotografias/${ids[2]}/principal`)).estado, 404);
  assert.equal((await f.http("DELETE", `${g}/${ids[2]}`, f.tokens.prop)).cuerpo.error, "fotografia_no_disponible");

  // Reemplazo: conserva orden y portada; la anterior deja de entregarse.
  const portada = galeria.fotografias[0];
  const nueva = await f.http("POST", `${g}/${portada.fotografiaId}/reemplazo`, f.tokens.prop,
    f.formulario(await imagenes.png(1200, 900), "nueva.png", "image/png"));
  assert.equal(nueva.estado, 201, JSON.stringify(nueva.cuerpo));
  assert.equal(nueva.cuerpo.fotografia.orden, 1);
  assert.equal(nueva.cuerpo.fotografia.portada, true);
  galeria = (await f.http("GET", g, f.tokens.prop)).cuerpo;
  assert.equal(galeria.fotografias.length, 4);
  assert.equal(galeria.fotografias.some((x: { fotografiaId: string }) => x.fotografiaId === portada.fotografiaId), false);
  // Con la galería llena, el reemplazo sigue siendo posible (no ocupa cupo adicional).
  await f.subir(g, base, f.tokens.prop, "quinta.webp", "image/webp");
  const lleno = (await f.http("GET", g, f.tokens.prop)).cuerpo.fotografias;
  assert.equal(lleno.length, 5);
  assert.equal((await f.http("POST", `${g}/${lleno[4].fotografiaId}/reemplazo`, f.tokens.prop,
    f.formulario(base, "r.webp", "image/webp"))).estado, 201);
  // Restricciones físicas: una portada y orden único por galería.
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM multimedia_fotografias WHERE galeria='est-pub/rec-1' AND portada=1").get()?.n, 1);
  assert.equal(f.db.prepare("PRAGMA foreign_key_check").all().length, 0);
  // Limpieza de lo eliminado y reemplazado: solo claves registradas.
  const memoria = f.almacen as AlmacenMemoria;
  const antes = memoria.objetos.size;
  const r = await f.multimedia.conciliacion.ejecutar();
  assert.equal(r.limpiadas, 6, "eliminada + dos reemplazadas, dos objetos cada una");
  assert.equal(memoria.objetos.size, antes - 6);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM multimedia_limpiezas WHERE resuelta_en IS NULL").get()?.n, 0);
  assert.equal(memoria.objetos.size, 10, "cinco disponibles × principal y miniatura");
  assert.ok(memoria.operaciones.filter(o => o.startsWith("eliminar")).every(o => o.includes("/recursos/rec-1/")));
});

test("ADM01-E autorización: titularidad, acceso cruzado, anónimos, administrador, borradores, suspensión y retiro", async t => {
  const f = await fixtureMultimedia(t);
  const borrador = await f.subir(f.galeriaEst("est-bor"), await imagenes.webp(), f.tokens.prop, "b.webp", "image/webp");
  assert.equal(borrador.estado, 201);
  const urlBorrador = borrador.cuerpo.fotografia.urls.miniatura;
  // Acceso cruzado y anónimo: sin gestión ni contenido privado.
  assert.equal((await f.subir(f.galeriaEst("est-bor"), await imagenes.webp(), f.tokens.ajeno, "x.webp", "image/webp")).estado, 404);
  assert.equal((await f.http("POST", f.galeriaEst("est-bor"), undefined, f.formulario(await imagenes.webp(), "x.webp", "image/webp"))).estado, 401);
  assert.equal((await f.subir(f.galeriaEst("est-bor"), await imagenes.webp(), f.tokens.cliente, "x.webp", "image/webp")).estado, 403);
  assert.equal((await f.subir(f.galeriaEst("est-bor"), await imagenes.webp(), f.tokens.admin, "x.webp", "image/webp")).estado, 403,
    "el administrador no modifica fotografías del propietario");
  assert.equal((await f.http("GET", f.galeriaEst("est-bor"), f.tokens.ajeno)).estado, 404);
  assert.equal((await f.http("DELETE", `${f.galeriaEst("est-bor")}/${borrador.cuerpo.fotografia.fotografiaId}`, f.tokens.ajeno)).estado, 404);
  assert.equal((await f.http("GET", urlBorrador)).estado, 404, "borrador sin exposición pública");
  assert.equal((await f.http("GET", urlBorrador, f.tokens.cliente)).estado, 404);
  assert.equal((await f.http("GET", urlBorrador, f.tokens.ajeno)).estado, 404);
  assert.equal((await f.http("GET", urlBorrador, f.tokens.prop)).estado, 200, "titular");
  const admin = await f.http("GET", urlBorrador, f.tokens.admin);
  assert.equal(admin.estado, 200, "revisión administrativa");
  assert.equal(admin.headers.get("cache-control"), "private, no-cache");
  // Origen distinto en escrituras y cabeceras de identidad: rechazados.
  assert.equal((await f.subir(f.galeriaEst("est-bor"), await imagenes.webp(), f.tokens.prop, "x.webp", "image/webp",
    { Origin: "https://evil.example" })).estado, 403);
  assert.equal((await f.http("GET", f.galeriaEst("est-bor"), f.tokens.prop, undefined, { "x-cliente-id": "cli-e" })).estado, 400);
  // Recurso de otro establecimiento: inexistente para esa ruta.
  assert.equal((await f.http("GET", f.galeriaRec("est-pub", "rec-ajeno"), f.tokens.prop)).estado, 404);

  // Publicado: contenido público; recurso inactivo, no.
  const pub = await f.subir(f.galeriaEst(ESTADO), await imagenes.webp(), f.tokens.prop, "p.webp", "image/webp");
  const rec2 = await f.subir(f.galeriaRec(ESTADO, "rec-2"), await imagenes.webp(), f.tokens.prop, "r.webp", "image/webp");
  assert.equal((await f.http("GET", pub.cuerpo.fotografia.urls.miniatura)).estado, 200);
  assert.equal((await f.http("GET", rec2.cuerpo.fotografia.urls.miniatura)).estado, 404, "recurso inactivo: no público");
  assert.equal((await f.http("GET", rec2.cuerpo.fotografia.urls.miniatura, f.tokens.prop)).estado, 200);
  // ETag estable y revalidación (304) tras volver a autorizar.
  const primera = await f.http("GET", pub.cuerpo.fotografia.urls.miniatura);
  const etiqueta = primera.headers.get("etag")!;
  assert.equal((await f.http("GET", pub.cuerpo.fotografia.urls.miniatura, undefined, undefined, { "If-None-Match": etiqueta })).estado, 304);

  // Suspensión administrativa: deja de ser público al instante; el titular conserva su gestión privada.
  const repoEst = new RepositorioEstablecimientosHttps(f.db);
  repoEst.escribir(() => repoEst.cambiarEstadoAdministrativo(ESTADO, "suspendido", "prueba", "admin-e", AHORA, randomUUID()));
  assert.equal((await f.http("GET", pub.cuerpo.fotografia.urls.miniatura, undefined, undefined, { "If-None-Match": etiqueta })).estado, 404);
  assert.equal((await f.http("GET", pub.cuerpo.fotografia.urls.miniatura, f.tokens.prop)).estado, 200);
  assert.equal((await f.subir(f.galeriaEst(ESTADO), await imagenes.webp(), f.tokens.prop, "s.webp", "image/webp")).estado, 201);
  assert.equal((await f.http("GET", "/api/v1/establecimientos/" + ESTADO)).estado, 404, "la carga no restaura la visibilidad");
  repoEst.escribir(() => repoEst.cambiarEstadoAdministrativo(ESTADO, "activo", "prueba", "admin-e", AHORA, randomUUID()));
  assert.equal((await f.http("GET", pub.cuerpo.fotografia.urls.miniatura)).estado, 200, "reactivado: vuelve a ser público");

  // Retirado: solo consulta; sin modificaciones multimedia.
  assert.equal((await f.subir(f.galeriaEst("est-ret"), await imagenes.webp(), f.tokens.prop, "x.webp", "image/webp")).cuerpo.error,
    "establecimiento_retirado");
  assert.equal((await f.http("GET", f.galeriaEst("est-ret"), f.tokens.prop)).estado, 200);
  assert.equal((await f.http("PATCH", f.galeriaEst("est-ret"), f.tokens.prop, { portadaId: "x1" })).cuerpo.error, "establecimiento_retirado");
});

test("ADM01-E catálogo, ficha pública (fotografías y horarios) y detalle administrativo", async t => {
  const f = await fixtureMultimedia(t);
  const sinFotos = await f.http("GET", "/api/v1/establecimientos");
  assert.equal(sinFotos.estado, 200);
  assert.ok(sinFotos.cuerpo.establecimientos.every((e: Record<string, unknown>) => !("portada" in e)), "sin fotografías: sin portada");
  const a = await f.subir(f.galeriaEst(ESTADO), await imagenes.jpg(), f.tokens.prop, "a.jpg");
  const b = await f.subir(f.galeriaEst(ESTADO), await imagenes.webp(), f.tokens.prop, "b.webp", "image/webp");
  await f.subir(f.galeriaRec(ESTADO, "rec-1"), await imagenes.png(), f.tokens.prop, "r.png", "image/png");
  await f.http("PATCH", f.galeriaEst(ESTADO), f.tokens.prop, { portadaId: b.cuerpo.fotografia.fotografiaId });
  const catalogo = (await f.http("GET", "/api/v1/establecimientos")).cuerpo.establecimientos;
  const conFoto = catalogo.find((e: { establecimientoId: string }) => e.establecimientoId === ESTADO);
  assert.equal(conFoto.portada.fotografiaId, b.cuerpo.fotografia.fotografiaId);
  assert.match(conFoto.portada.urls.miniatura, /\/miniatura$/);
  assert.equal(catalogo.find((e: { establecimientoId: string }) => e.establecimientoId === "est-ajeno").portada, undefined,
    "no se presentan fotos de otro establecimiento");
  const ficha = (await f.http("GET", "/api/v1/establecimientos/" + ESTADO)).cuerpo.establecimiento;
  assert.deepEqual(ficha.fotografias.map((x: { fotografiaId: string }) => x.fotografiaId),
    [a.cuerpo.fotografia.fotografiaId, b.cuerpo.fotografia.fotografiaId]);
  assert.equal(ficha.recursos.find((r: { recursoId: string }) => r.recursoId === "rec-1").fotografias.length, 1);
  // 24.1: la ficha publica el horario vigente (antes siempre vacío), agrupado por días.
  assert.deepEqual(ficha.horariosAtencion, [
    { dias: "Lunes a viernes", horaApertura: "08:00", horaCierre: "23:00" },
    { dias: "Sábado y domingo", horaApertura: "07:00", horaCierre: "01:00", diaSiguiente: true },
  ]);
  const ajena = (await f.http("GET", "/api/v1/establecimientos/est-ajeno")).cuerpo.establecimiento;
  assert.deepEqual(ajena.horariosAtencion, [], "sin horario vigente no se inventan horarios");
  assert.deepEqual(ajena.fotografias, []);
  // Revisión administrativa: el administrador ve las fotografías de un borrador.
  await f.subir(f.galeriaEst("est-bor"), await imagenes.webp(), f.tokens.prop, "b.webp", "image/webp");
  const revision = await f.http("GET", "/api/v1/admin/establecimientos/est-bor", f.tokens.admin);
  assert.equal(revision.estado, 200);
  assert.equal(revision.cuerpo.fotografias.length, 1);
  // La caída del almacenamiento no impide consultar catálogo ni ficha (solo metadatos).
  (f.almacen as AlmacenMemoria).caido = true;
  assert.equal((await f.http("GET", "/api/v1/establecimientos")).estado, 200);
  assert.equal((await f.http("GET", "/api/v1/establecimientos/" + ESTADO)).estado, 200);
  assert.equal((await f.http("GET", ficha.fotografias[0].urls.miniatura)).estado, 503);
});

test("ADM01-E consistencia: fallos de carga, resultado incierto, idempotencia, eliminación sin almacenamiento y vencimiento", async t => {
  const f = await fixtureMultimedia(t);
  const memoria = f.almacen as AlmacenMemoria;
  const g = f.galeriaEst(ESTADO);
  const imagen = await imagenes.webp();
  // Principal guardada y miniatura fallida: nada visible, obligación de limpieza de ambas claves.
  memoria.fallos.push({ cuando: (op, clave) => op === "guardar" && clave.endsWith("miniatura.webp"), tipo: "no-disponible" });
  const fallida = await f.subir(g, imagen, f.tokens.prop, "a.webp", "image/webp");
  assert.equal(fallida.estado, 503);
  assert.equal(fallida.cuerpo.error, "multimedia_no_disponible");
  assert.equal((await f.http("GET", g, f.tokens.prop)).cuerpo.fotografias.length, 0);
  assert.equal(memoria.objetos.size, 1, "principal huérfana hasta la conciliación");
  // Tiempo agotado tras aplicar: incierto; no se reenvía la mutación.
  memoria.fallos.push({ cuando: op => op === "guardar", tipo: "incierto", aplicar: true });
  const incierta = await f.subir(g, imagen, f.tokens.prop, "b.webp", "image/webp");
  assert.equal(incierta.cuerpo.error, "carga_no_confirmada");
  assert.equal(memoria.operaciones.filter(o => o.startsWith("guardar")).length, 3, "sin reintento automático");
  const limpieza = await f.multimedia.conciliacion.ejecutar();
  assert.equal(limpieza.limpiadas, 4);
  assert.equal(memoria.objetos.size, 0, "sin huérfanos tras conciliar");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM multimedia_fotografias WHERE estado='fallida'").get()?.n, 2);

  // Idempotencia: misma clave y archivo → misma fotografía sin otra carga; otro archivo → 409.
  const clave = { "Idempotency-Key": randomUUID() };
  const primera = await f.subir(g, imagen, f.tokens.prop, "c.webp", "image/webp", clave);
  assert.equal(primera.estado, 201);
  const guardados = memoria.operaciones.filter(o => o.startsWith("guardar")).length;
  const repetida = await f.subir(g, imagen, f.tokens.prop, "c.webp", "image/webp", clave);
  assert.equal(repetida.estado, 200);
  assert.equal(repetida.headers.get("idempotent-replay"), "true");
  assert.equal(repetida.cuerpo.fotografia.fotografiaId, primera.cuerpo.fotografia.fotografiaId);
  assert.equal(memoria.operaciones.filter(o => o.startsWith("guardar")).length, guardados);
  assert.equal((await f.subir(g, await imagenes.png(), f.tokens.prop, "d.png", "image/png", clave)).cuerpo.error,
    "clave_idempotencia_reutilizada");
  assert.equal((await f.http("GET", g, f.tokens.prop)).cuerpo.fotografias.length, 1, "sin duplicados");

  // Reemplazo fallido: la anterior sigue vigente.
  const anterior = primera.cuerpo.fotografia;
  memoria.fallos.push({ cuando: op => op === "guardar", tipo: "no-disponible" });
  assert.equal((await f.http("POST", `${g}/${anterior.fotografiaId}/reemplazo`, f.tokens.prop,
    f.formulario(imagen, "e.webp", "image/webp"))).estado, 503);
  assert.equal((await f.http("GET", anterior.urls.principal)).estado, 200, "la vigente no se retira antes de tiempo");

  // Eliminación confirmada con el almacenamiento caído: deja de entregarse; la limpieza queda pendiente y sobrevive.
  memoria.caido = true;
  assert.equal((await f.http("DELETE", `${g}/${anterior.fotografiaId}`, f.tokens.prop)).estado, 200);
  const conciliada = await f.multimedia.conciliacion.ejecutar();
  assert.equal(conciliada.aplazadas, 4, "eliminación y reemplazo fallido, dos objetos cada uno");
  const pendiente = f.db.prepare("SELECT intentos, proximo_intento, ultimo_error FROM multimedia_limpiezas WHERE resuelta_en IS NULL AND motivo='eliminacion' LIMIT 1").get();
  assert.equal(pendiente?.intentos, 1);
  assert.ok(Number(pendiente?.proximo_intento) > AHORA);
  memoria.caido = false;
  assert.equal((await f.multimedia.conciliacion.ejecutar()).limpiadas, 0, "espera creciente antes del siguiente intento");
  f.avanzar(5 * 60_000);
  assert.equal((await f.multimedia.conciliacion.ejecutar()).limpiadas, 4);

  // Carga interrumpida (proceso caído tras registrar la pendiente): vence y se limpia.
  f.db.prepare(`INSERT INTO multimedia_fotografias (id, galeria, establecimiento_id, recurso_id, estado, proveedor, clave_principal,
    clave_miniatura, tipo_contenido, ancho, alto, bytes, ancho_miniatura, alto_miniatura, bytes_miniatura, formato_origen, bytes_origen,
    huella_origen, orden, portada, creada_por, creada_en) VALUES ('huerfana', 'est-pub/', 'est-pub', NULL, 'pendiente', 'memoria',
    'urbanpulse-tests/adm01-e/x/principal.webp', 'urbanpulse-tests/adm01-e/x/miniatura.webp', 'image/webp', 10, 10, 10, 10, 10, 10,
    'jpeg', 10, ?, NULL, 0, 'prop-e', ?)`).run("0".repeat(64), AHORA);
  memoria.objetos.set("urbanpulse-tests/adm01-e/x/principal.webp", Buffer.from("x"));
  memoria.objetos.set("ajeno/no-registrado.webp", Buffer.from("x"));
  assert.equal((await f.multimedia.conciliacion.ejecutar()).vencidas, 0, "aún dentro del plazo");
  f.avanzar(LIMITES_MULTIMEDIA.vencimientoPendienteMs + 1);
  const vencida = await f.multimedia.conciliacion.ejecutar();
  assert.equal(vencida.vencidas, 1);
  assert.equal(memoria.objetos.has("urbanpulse-tests/adm01-e/x/principal.webp"), false);
  assert.equal(memoria.objetos.has("ajeno/no-registrado.webp"), true, "nunca se borran objetos no registrados");
});

test("ADM01-E persistencia: almacenamiento local y metadatos sobreviven al reinicio", async t => {
  const dir = mkdtempSync(join(tmpdir(), "adm01-e-local-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const almacen = new AlmacenObjetosLocal(join(dir, "multimedia"));
  const f = await fixtureMultimedia(t, { almacen, dir });
  const subida = await f.subir(f.galeriaEst(ESTADO), await imagenes.jpg(), f.tokens.prop, "a.jpg");
  assert.equal(subida.estado, 201);
  const antes = await f.http("GET", subida.cuerpo.fotografia.urls.principal);
  await f.cerrar();
  // Reinicio: nueva composición sobre la misma base y el mismo directorio.
  const g = await fixtureMultimedia(t, { almacen: new AlmacenObjetosLocal(join(dir, "multimedia")), dir, ruta: f.ruta });
  const despues = await g.http("GET", subida.cuerpo.fotografia.urls.principal);
  assert.equal(despues.estado, 200);
  assert.ok(despues.bytes.equals(antes.bytes));
  assert.equal((await g.http("GET", g.galeriaEst(ESTADO), g.tokens.prop)).cuerpo.fotografias.length, 1);
  await g.cerrar();
  assert.throws(() => new AlmacenObjetosLocal("relativo/dir"));
  await assert.rejects(almacen.guardar("../fuera.webp", Buffer.from("x")));
});

test("ADM01-E configuración: deshabilitado por defecto, local absoluto y R2 validado sin revelar valores", () => {
  assert.equal(leerConfiguracionMultimedia({}, "desarrollo").proveedor, "deshabilitado");
  assert.throws(() => leerConfiguracionMultimedia({ URBANPULSE_MEDIA_PROVIDER: "local", URBANPULSE_MEDIA_LOCAL_DIR: "rel" }, "desarrollo"));
  assert.throws(() => leerConfiguracionMultimedia({ URBANPULSE_MEDIA_PROVIDER: "cloudinary" }, "desarrollo"));
  assert.throws(() => leerConfiguracionMultimedia({ URBANPULSE_MEDIA_PREFIJO: "../x" }, "desarrollo"));
  const cuenta = "0123456789abcdef0123456789abcdef";
  const valido = { R2_ACCOUNT_ID: cuenta, R2_ENDPOINT: `https://${cuenta}.r2.cloudflarestorage.com`, R2_BUCKET_NAME: "urbanpulse-media-dev",
    R2_REGION: "auto", R2_ACCESS_KEY_ID: "clave-sintetica-de-prueba", R2_SECRET_ACCESS_KEY: "secreto-sintetico-de-prueba" };
  assert.equal(credencialesR2(valido).bucket, "urbanpulse-media-dev");
  for (const [campo, valor] of [["R2_ENDPOINT", "https://otro.example.com"], ["R2_ENDPOINT", `http://${cuenta}.r2.cloudflarestorage.com`],
    ["R2_ENDPOINT", `https://${cuenta}.r2.cloudflarestorage.com/urbanpulse-media-dev`], ["R2_REGION", "us-east-1"],
    ["R2_SECRET_ACCESS_KEY", ""], ["R2_ACCOUNT_ID", "xyz"]]) {
    assert.throws(() => credencialesR2({ ...valido, [campo]: valor }), (e: Error) => {
      assert.doesNotMatch(e.message, /secreto-sintetico|clave-sintetica|0123456789abcdef/);
      return true;
    }, campo);
  }
});

test("ADM01-E horario público: vigencia, agrupación y días cerrados", () => {
  const dia = (diaSemana: number, intervalos: { horaApertura: string; horaCierre: string; diaSiguiente: boolean }[]) => ({ diaSemana, intervalos });
  const h = (desde: string, dias: ReturnType<typeof dia>[]) => ({ id: "h" + desde, desde, dias });
  const abierto = [{ horaApertura: "09:00", horaCierre: "18:00", diaSiguiente: false }];
  const historia = [h("2026-12-01", [1, 2, 3, 4, 5, 6, 7].map(d => dia(d, d === 3 ? [] : abierto))),
    h("2027-01-10", [1, 2, 3, 4, 5, 6, 7].map(d => dia(d, abierto)))];
  assert.deepEqual(horariosAtencionPublicos(historia, AHORA), [
    { dias: "Lunes y martes", horaApertura: "09:00", horaCierre: "18:00" },
    { dias: "Jueves a domingo", horaApertura: "09:00", horaCierre: "18:00" },
  ], "el miércoles cerrado se omite; el horario programado a futuro aún no se muestra");
  assert.deepEqual(horariosAtencionPublicos([], AHORA), []);
});
