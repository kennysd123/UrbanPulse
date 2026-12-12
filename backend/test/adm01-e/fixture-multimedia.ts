// Fixture ADM01-E: base aislada v10, cuentas y entidades sintéticas, y la composición de M02 + multimedia como en
// app.ts, con un almacenamiento aislado (memoria con fallos inyectables o directorio local temporal).
// Nunca contacta Cloudflare R2 ni usa credenciales externas.

import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import sharp from "sharp";
import { horariosAtencionPublicos } from "../../src/disponibilidad/aplicacion/horario-publico.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { crearHttpEstablecimientos } from "../../src/establecimientos/presentacion/http-establecimientos-https.js";
import { ErrorAlmacen, type AlmacenObjetos } from "../../src/multimedia/aplicacion/puertos.js";
import { AlmacenObjetosLocal } from "../../src/multimedia/infraestructura/almacen-objetos-local.js";
import { componerMultimedia } from "../../src/multimedia/infraestructura/composicion-multimedia.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_VIGENTES } from "../../src/piloto/infraestructura/base-https.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { COOKIE_SESION } from "../../src/usuarios/presentacion/http-usuarios.js";

export const ORIGEN = "https://127.0.0.1:5588";
export const AHORA = Date.UTC(2026, 11, 12, 17, 0, 0); // 2026-12-12 12:00 Lima

/** Almacenamiento en memoria con fallos inyectables (pruebas): registra cada operación. */
export class AlmacenMemoria implements AlmacenObjetos {
  readonly proveedor = "memoria" as const;
  readonly objetos = new Map<string, Buffer>();
  readonly operaciones: string[] = [];
  /** Falla la próxima operación que cumpla el predicado (una sola vez por entrada). */
  fallos: { cuando: (op: string, clave: string) => boolean; tipo: ErrorAlmacen["tipo"]; aplicar?: boolean }[] = [];
  caido = false;

  private fallo(op: string, clave: string, efecto: () => void) {
    this.operaciones.push(`${op} ${clave}`);
    if (this.caido) throw new ErrorAlmacen("no-disponible", "caído");
    const i = this.fallos.findIndex(f => f.cuando(op, clave));
    if (i >= 0) {
      const [f] = this.fallos.splice(i, 1);
      if (f.aplicar) efecto();
      throw new ErrorAlmacen(f.tipo, "inyectado");
    }
    efecto();
  }

  async guardar(clave: string, datos: Buffer) { this.fallo("guardar", clave, () => this.objetos.set(clave, Buffer.from(datos))); }
  async leer(clave: string) {
    let datos: Buffer | undefined;
    this.fallo("leer", clave, () => { datos = this.objetos.get(clave); });
    return datos;
  }
  async eliminar(clave: string) { this.fallo("eliminar", clave, () => { this.objetos.delete(clave); }); }
}

export type Respuesta = { estado: number; cuerpo: any; headers: Headers; bytes: Buffer };

export async function fixtureMultimedia(t: TestContext,
  opciones: { almacen?: AlmacenObjetos; dir?: string; ruta?: string; limpiezaInmediata?: boolean } = {}) {
  const dir = opciones.dir ?? mkdtempSync(join(tmpdir(), "adm01-e-"));
  const ruta = opciones.ruta ?? join(dir, "adm01-e.sqlite");
  const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES);
  let ahora = AHORA;
  const reloj = () => ahora;
  if (!opciones.ruta) sembrar(db, ahora);

  const secretos = new SecretosUsuarios();
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, reloj, 3_600_000);
  const sesion = (cuentaId: string) => {
    const token = secretos.emitirToken();
    db.prepare("INSERT INTO usuarios_sesion (huella, cuenta_id, emitida_en, vence_en, revocada_en) VALUES (?, ?, ?, ?, NULL)")
      .run(secretos.huellaToken(token)!, cuentaId, ahora, ahora + 30 * 86_400_000);
    return token;
  };
  const tokens = { prop: sesion("prop-e"), ajeno: sesion("ajeno-e"), cliente: sesion("cli-e"), admin: sesion("admin-e") };

  const almacen = opciones.almacen ?? new AlmacenMemoria();
  const repoEst = new RepositorioEstablecimientosHttps(db);
  const repoRec = new RepositorioRecursosHttps(db);
  const horarios = new RepositorioHorariosM04(db);
  const multimedia = componerMultimedia(db, {
    configuracion: { proveedor: "deshabilitado", prefijo: "urbanpulse-tests/adm01-e" }, identidad: acceso, origen: ORIGEN, almacen,
    ahora: reloj, conciliacionPeriodica: false, limpiezaInmediata: opciones.limpiezaInmediata ?? false,
    entidades: {
      establecimientoPropio: (id, titular) => repoEst.propia(id, titular),
      establecimientoExiste: id => repoEst.revision(id) !== undefined,
      establecimientoVisible: id => repoEst.publicacion(id) !== undefined,
      recurso: (id, recursoId) => { const r = repoRec.buscar(id, recursoId); return r && { activo: r.activo }; },
    },
  });
  const atenderEst = crearHttpEstablecimientos(new GestionEstablecimientos(acceso, repoEst, randomUUID, reloj, {
    leer: c => horarios.leer(c), listarGrasActivos: id => repoRec.listarGrasActivos(id),
    horariosVigentes: id => horariosAtencionPublicos(horarios.historia(id), reloj()),
  }, undefined, undefined, {
    portadas: ids => multimedia.gestion.portadas(ids),
    delEstablecimiento: id => multimedia.gestion.publicas({ entidad: "establecimiento", establecimientoId: id }),
    delRecurso: (id, recursoId) => multimedia.gestion.publicas({ entidad: "recurso", establecimientoId: id, recursoId }),
  }), ORIGEN);

  const servidor = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      if (!await multimedia.atender(req, res) && !await atenderEst(req, res)) { res.statusCode = 404; res.end("{}"); }
    })().catch(error => { if (!res.headersSent) { res.statusCode = 500; res.end(String(error)); } });
  });
  await new Promise<void>(r => servidor.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  let cerrado = false;
  const cerrar = async () => {
    if (cerrado) return;
    cerrado = true;
    multimedia.cerrar();
    await new Promise<void>(r => { servidor.close(() => r()); servidor.closeAllConnections(); });
    db.close();
  };
  t.after(async () => {
    await cerrar();
    if (!opciones.dir) rmSync(dir, { recursive: true, force: true });
  });

  async function http(metodo: string, rutaHttp: string, token?: string, cuerpo?: unknown,
    cabeceras: Record<string, string> = {}): Promise<Respuesta> {
    const headers: Record<string, string> = { ...(token ? { Cookie: `${COOKIE_SESION}=${token}` } : {}), ...cabeceras };
    if (metodo !== "GET" && !("Origin" in headers)) headers.Origin = ORIGEN;
    let body: FormData | string | undefined;
    if (cuerpo instanceof FormData) body = cuerpo;
    else if (cuerpo !== undefined) { headers["Content-Type"] ??= "application/json"; body = JSON.stringify(cuerpo); }
    const r = await fetch(base + rutaHttp, { method: metodo, headers, body });
    const bytes = Buffer.from(await r.arrayBuffer());
    let json: unknown = null;
    if ((r.headers.get("content-type") ?? "").includes("json")) json = JSON.parse(bytes.toString("utf8"));
    return { estado: r.status, cuerpo: json, headers: r.headers, bytes };
  }

  const formulario = (datos: Buffer, nombre = "foto.jpg", tipo = "image/jpeg") => {
    const f = new FormData();
    f.append("archivo", new File([new Uint8Array(datos)], nombre, { type: tipo }));
    return f;
  };
  const galeriaEst = (id: string) => `/api/v1/propietario/establecimientos/${id}/fotografias`;
  const galeriaRec = (id: string, recurso: string) => `/api/v1/propietario/establecimientos/${id}/recursos/${recurso}/fotografias`;
  const subir = (rutaGaleria: string, datos: Buffer, token = tokens.prop, nombre = "foto.jpg", tipo = "image/jpeg",
    cabeceras: Record<string, string> = {}) => http("POST", rutaGaleria, token, formulario(datos, nombre, tipo), cabeceras);

  return {
    db, dir, ruta, almacen, multimedia, tokens, http, subir, formulario, galeriaEst, galeriaRec, cerrar,
    avanzar(ms: number) { ahora += ms; },
  };
}

function sembrar(db: DatabaseSync, ahora: number) {
  const cuenta = (id: string, correo: string, roles: string[]) => {
    db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)").run(id, correo, ahora);
    for (const rol of roles) db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, ?)").run(id, rol);
  };
  cuenta("prop-e", "propietario@adm01-e.test", ["propietario"]);
  cuenta("ajeno-e", "ajeno@adm01-e.test", ["propietario"]);
  cuenta("cli-e", "cliente@adm01-e.test", ["cliente"]);
  cuenta("admin-e", "administrador@adm01-e.test", ["administrador"]);
  const establecimiento = (id: string, titular: string, estado: string, categoria = "cancha") => {
    db.prepare(`INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
      VALUES (?, ?, ?, 'ayacucho', 'Jr. Multimedia 100', -13.16, -74.22, ?, NULL, 0)`).run(id, "Complejo " + id, categoria, estado);
    db.prepare(`INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
      VALUES (?, ?, ?, 'alta-https', ?, ?)`).run(id, titular, id, titular, ahora);
  };
  establecimiento("est-pub", "prop-e", "publicado");
  establecimiento("est-bor", "prop-e", "borrador");
  establecimiento("est-ret", "prop-e", "retirado");
  establecimiento("est-ajeno", "ajeno-e", "publicado");
  const recurso = (id: string, est: string, activo: number) => db.prepare(`INSERT INTO recursos (id, establecimiento_id, nombre,
    modalidad, activo) VALUES (?, ?, ?, 'gras_sintetico', ?)`).run(id, est, "Cancha " + id, activo);
  recurso("rec-1", "est-pub", 1);
  recurso("rec-2", "est-pub", 0);
  recurso("rec-b", "est-bor", 0);
  recurso("rec-ajeno", "est-ajeno", 1);
  const semana = JSON.stringify([1, 2, 3, 4, 5, 6, 7].map(diaSemana => ({ diaSemana,
    intervalos: diaSemana <= 5 ? [{ horaApertura: "08:00", horaCierre: "23:00", diaSiguiente: false }]
      : [{ horaApertura: "07:00", horaCierre: "01:00", diaSiguiente: true }] })));
  db.prepare(`INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
    VALUES ('hor-e-1', 'est-pub', '2026-12-01', ?, 'prop-e', ?, NULL)`).run(semana, ahora);
  db.prepare("INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES ('est-pub', 'hor-e-1')").run();
}

// ── Imágenes sintéticas (generadas en la prueba; ninguna fotografía real) ──────────────────────────────────────

const lienzo = (ancho: number, alto: number, color = "#7c3aed", canales: 3 | 4 = 3) =>
  sharp({ create: { width: ancho, height: alto, channels: canales, background: color } });

export const imagenes = {
  jpg: (ancho = 2400, alto = 1600) => lienzo(ancho, alto).jpeg({ quality: 90 }).toBuffer(),
  png: (ancho = 800, alto = 600) => lienzo(ancho, alto, "#22c55e80", 4).png().toBuffer(),
  webp: (ancho = 640, alto = 480) => lienzo(ancho, alto, "#f59e0b").webp().toBuffer(),
  /** JPEG con orientación EXIF 6 (rotación 90°), fabricante y puntero GPS. */
  jpgOrientadoConGps: () => lienzo(800, 400, "#0000ff").jpeg().withMetadata({ orientation: 6 })
    .withExif({ IFD0: { Make: "PruebaUrbanPulse" }, IFD3: { GPSLatitudeRef: "S" } }).toBuffer(),
  webpAnimado: async () => sharp([await lienzo(64, 48, "#ff0000").png().toBuffer(), await lienzo(64, 48, "#00ff00").png().toBuffer()],
    { join: { animated: true } }).webp().toBuffer(),
  /** PNG de 8000 × 6000 (48 MP): supera los 40 MP admitidos aunque el archivo pese poco. */
  pngEnorme: () => lienzo(8000, 6000, "#ffffff").png({ compressionLevel: 9 }).toBuffer(),
  pngAlargado: () => lienzo(10_500, 40, "#ffffff").png().toBuffer(),
  diminuta: () => lienzo(16, 16).png().toBuffer(),
};
