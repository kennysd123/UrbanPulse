import { vigente, hoyLima, interpretarSemana } from "../../src/disponibilidad/dominio/horarios-https.js";
import { horariosAtencionPublicos } from "../../src/disponibilidad/aplicacion/horario-publico.js";
// Fixture ADM01: reutiliza la composición UX02 (reloj fijo, M04/CF01/CF02/M05/M08 doble aislado, OBS01 de operador)
// sobre la base vigente y monta, como en app.ts, los adaptadores ADM01: administración de cuentas (M01),
// administración de establecimientos (M02), cambio de horario compatible (D-06) y reorganización de canchas (D-08).
// No usa red externa, proveedores reales ni la base personal del responsable.

import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { TestContext } from "node:test";
import { ConfiguracionCanchasCf01 } from "../../src/disponibilidad/aplicacion/configuracion-canchas.js";
import { GestionHorarioM04, permisosM04 } from "../../src/disponibilidad/aplicacion/gestion-horario-m04.js";
import { crearMaterializacionSalidas } from "../../src/disponibilidad/infraestructura/materializacion-salidas-canchas.js";
import { PreparacionCanchasSql } from "../../src/disponibilidad/infraestructura/preparacion-canchas-sql.js";
import { RepositorioHorariosM04 } from "../../src/disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { RepositorioOcupacionCf01 } from "../../src/disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { crearHttpConfiguracionCanchas } from "../../src/disponibilidad/presentacion/http-configuracion-canchas.js";
import { crearHttpDisponibilidad } from "../../src/disponibilidad/presentacion/http-disponibilidad-https.js";
import { GestionEstablecimientos } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { crearHttpEstablecimientos } from "../../src/establecimientos/presentacion/http-establecimientos-https.js";
import { MIGRACIONES_HTTPS_VIGENTES } from "../../src/piloto/infraestructura/base-https.js";
import { RepositorioEspacioCf01 } from "../../src/recursos/infraestructura/repositorio-espacio-cf01.js";
import { RepositorioRecursosHttps } from "../../src/recursos/infraestructura/repositorio-recursos-https.js";
import { crearGuardasCompromisosComerciales } from "../../src/reservas/infraestructura/composicion-inicio-gras.js";
import { crearGuardaOperacionesEnCurso } from "../../src/reservas/infraestructura/guarda-operaciones-en-curso.js";
import { crearLecturaCompromisosOperativos } from "../../src/reservas/infraestructura/lectura-compromisos-operativos.js";
import { AdministracionUsuarios } from "../../src/usuarios/aplicacion/administracion-usuarios.js";
import { RepositorioAdministracionUsuariosSql } from "../../src/usuarios/infraestructura/repositorio-administracion-usuarios-sql.js";
import { crearHttpAdministracionUsuarios } from "../../src/usuarios/presentacion/http-administracion-usuarios.js";
import { COOKIE_SESION } from "../../src/usuarios/presentacion/http-usuarios.js";
import { fixtureUx02, ORIGEN_UX02, type Respuesta } from "../ux02/fixture-ux02.js";

export const MANANA = "2026-12-06";

export async function fixtureAdm01(t: TestContext, opciones: { vacio?: boolean } = {}) {
  const f = await fixtureUx02(t, { migraciones: MIGRACIONES_HTTPS_VIGENTES, vacio: opciones.vacio });
  const { db } = f;
  const ahora = () => f.ahora();
  const cuenta = (id: string, correo: string, roles: readonly string[]) => {
    db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)").run(id, correo, ahora());
    for (const rol of roles) db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, ?)").run(id, rol);
  };
  cuenta("admin-adm01", "administrador@adm01.test", ["administrador"]);
  cuenta("admin2-adm01", "administrador2@adm01.test", ["administrador"]);
  cuenta("sol-adm01", "solicitante@adm01.test", ["cliente"]);
  cuenta("sol2-adm01", "solicitante2@adm01.test", ["cliente"]);
  cuenta("multi-adm01", "multirol@adm01.test", ["cliente", "propietario"]);
  const tokens = { ...f.tokens, admin: f.sesion("admin-adm01"), admin2: f.sesion("admin2-adm01"),
    sol: f.sesion("sol-adm01"), sol2: f.sesion("sol2-adm01"), multi: f.sesion("multi-adm01") };

  // Composición ADM01 (como app.ts) sobre el mismo corte, con el reloj fijo del fixture.
  const guarda = crearGuardaOperacionesEnCurso(db);
  const repoEst = new RepositorioEstablecimientosHttps(db);
  const repoRec = new RepositorioRecursosHttps(db);
  const espacio = new RepositorioEspacioCf01(db);
  const ocupaciones = new RepositorioOcupacionCf01(db);
  const comerciales = crearGuardasCompromisosComerciales(db);
  const compromisos = crearLecturaCompromisosOperativos(db);
  const materializar = crearMaterializacionSalidas(db);
  const atenderUsuarios = crearHttpAdministracionUsuarios(new AdministracionUsuarios({
    almacen: new RepositorioAdministracionUsuariosSql(db), huella: token => f.acceso.huellaSesion(token),
    operacionesCliente: (id, a) => guarda.porCliente(id, a), acreditacionTecnica: a => f.autoridadM04.estadoInstancia(a),
    nuevoId: randomUUID, ahora,
  }), ORIGEN_UX02);
  const horarios = new RepositorioHorariosM04(db);
  const atenderEstablecimientos = crearHttpEstablecimientos(new GestionEstablecimientos(f.acceso, repoEst, randomUUID, ahora,
    {
      leer: consulta => horarios.leer(consulta),
      listarGrasActivos: id => repoRec.listarGrasActivos(id),
      // ADM01-E (24.1): la ficha pública proyecta el horario semanal vigente de M04 (antes siempre vacío).
      semanaVigente: (id, ahora) => vigente(horarios.historia(id), hoyLima(ahora))?.dias ?? null,
      interpretarSemana,
      proyectarSemana: (dias, ahora) => horariosAtencionPublicos([{ id: "informativo", desde: hoyLima(ahora), dias }], ahora),
      bloqueaCorreccion: (id, ahora) => espacio.revisiones(id).some(revision => revision.desde > ahora)
        || compromisos.listar(id, ahora, ahora, { incluirBloqueos: true }).length > 0,
      horariosVigentes: id => horariosAtencionPublicos(horarios.historia(id), ahora()),
    }, (id, a) => ocupaciones.compromete(id, a) || comerciales.compromete(id, a, a),
    (id, a) => guarda.porEstablecimiento(id, a)), ORIGEN_UX02);
  const atenderHorarios = crearHttpDisponibilidad(new GestionHorarioM04(f.acceso, repoEst, repoRec, new RepositorioHorariosM04(db),
    (id, a) => f.autoridadM04.autorizarEfecto(id, a), randomUUID, (_actor, p) => permisosM04.includes(p), ahora,
    (id, desde, a) => compromisos.listar(id, desde, a, { incluirMantenimiento: true })), ORIGEN_UX02);
  const preparacion = new PreparacionCanchasSql(db, repoRec,
    (id, a) => f.autoridadM04.evaluarComercialGras(id, a).estado === "acreditado");
  const configuracion = new ConfiguracionCanchasCf01(f.gestionCf01, espacio, f.autoridadCf01, preparacion, preparacion, randomUUID,
    (id, recursos, desde, a) => compromisos.listar(id, desde, a, { recursos, incluirBloqueos: true }),
    (id, a) => { materializar(id, a ?? ahora()); });
  const atenderConfiguracion = crearHttpConfiguracionCanchas(f.gestionCf01, configuracion, ORIGEN_UX02);

  const servidor = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      if (!await atenderUsuarios(req, res) && !await atenderConfiguracion(req, res) && !await atenderHorarios(req, res)
        && !await atenderEstablecimientos(req, res)) {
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
  t.after(async () => { await new Promise<void>(r => { servidor.close(() => r()); servidor.closeAllConnections(); }); });

  async function adm(metodo: string, ruta: string, token?: string, cuerpo?: unknown,
    cabeceras: Record<string, string> = {}): Promise<Respuesta> {
    const headers: Record<string, string> = { ...(token ? { Cookie: `${COOKIE_SESION}=${token}` } : {}), ...cabeceras };
    if (cuerpo !== undefined) {
      headers["Content-Type"] ??= "application/json";
      if (!("Origin" in headers) && !("sin-origen" in headers)) headers.Origin = ORIGEN_UX02;
    }
    delete headers["sin-origen"];
    const r = await fetch(base + ruta, { method: metodo, headers, ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}) });
    const texto = await r.text();
    let json: unknown = null;
    try { json = texto ? JSON.parse(texto) : null; } catch { json = null; }
    return { estado: r.status, cuerpo: json, texto, headers: r.headers };
  }

  const roles = (id: string) => db.prepare("SELECT rol FROM usuarios_rol WHERE cuenta_id=? ORDER BY rol").all(id).map(r => String(r.rol));
  return { ...f, tokens, adm, roles, materializar, guarda, configuracionAdm01: configuracion };
}
