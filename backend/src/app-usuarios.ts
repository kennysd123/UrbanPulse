import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { userInfo } from "node:os";
import { AccesoUsuarios } from "./usuarios/aplicacion/acceso-usuarios.js";
import { LimitadorAcceso } from "./usuarios/aplicacion/limites-acceso.js";
import { validarDatosAcceso } from "./usuarios/dominio/datos-acceso.js";
import { RepositorioAccesoSql } from "./usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "./usuarios/infraestructura/secretos-acceso.js";
import { crearHttpUsuarios } from "./usuarios/presentacion/http-usuarios.js";
import { crearSwaggerUsuarios } from "./usuarios/presentacion/swagger-usuarios.js";

import { componerPagosHttps, entornoPagos, proveedorDemostracion } from "./piloto/infraestructura/composicion-pagos-https.js";
import { openapiPreferenciasMp } from "./pagos/presentacion/openapi-preferencias.js";
import { abrirBaseHttps, MIGRACIONES_HTTPS_V8 } from "./piloto/infraestructura/base-https.js";
import { AutoridadCf01 } from "./disponibilidad/infraestructura/autoridad-cf01.js";
import { GestionOcupacionCf01 } from "./disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { RepositorioOcupacionCf01 } from "./disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { RepositorioEspacioCf01 } from "./recursos/infraestructura/repositorio-espacio-cf01.js";
import { crearHttpCf01 } from "./disponibilidad/presentacion/http-cf01.js";
import { ConfiguracionCanchasCf01 } from "./disponibilidad/aplicacion/configuracion-canchas.js";
import { PreparacionCanchasSql } from "./disponibilidad/infraestructura/preparacion-canchas-sql.js";
import { crearHttpConfiguracionCanchas } from "./disponibilidad/presentacion/http-configuracion-canchas.js";
import { openapiUx02 } from "./disponibilidad/presentacion/openapi-ux02.js";
import { openapiCf01 } from "./disponibilidad/presentacion/openapi-cf01.js";
import { GestionEstablecimientos } from "./establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "./establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { crearHttpEstablecimientos } from "./establecimientos/presentacion/http-establecimientos-https.js";
import { openapiEstablecimientosHttps } from "./establecimientos/presentacion/openapi-establecimientos-https.js";
import { GestionRecursosHttps } from "./recursos/aplicacion/gestion-https.js";
import { RepositorioRecursosHttps } from "./recursos/infraestructura/repositorio-recursos-https.js";
import { crearHttpRecursos } from "./recursos/presentacion/http-recursos-https.js";
import { openapiRecursosHttps } from "./recursos/presentacion/openapi-recursos-https.js";

import { ConsultarAgendaGrasHttps } from "./disponibilidad/aplicacion/consultar-agenda-gras-https.js";
import { crearHttpAgendaGras } from "./disponibilidad/presentacion/http-agenda-gras-https.js";
import { openapiAgendaGrasHttps } from "./disponibilidad/presentacion/openapi-agenda-gras-https.js";

import { GestionHorarioM04 } from "./disponibilidad/aplicacion/gestion-horario-m04.js";
import { AutoridadPilotoM04 } from "./disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaComposicionPiloto, leerPoliticaPiloto } from "./disponibilidad/infraestructura/politica-operativa-piloto.js";
import { RepositorioHorariosM04 } from "./disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { crearHttpDisponibilidad } from "./disponibilidad/presentacion/http-disponibilidad-https.js";
import { openapiDisponibilidadHttps } from "./disponibilidad/presentacion/openapi-disponibilidad-https.js";
import { componerInicioComercialGras, crearGuardasCompromisosComerciales, crearLecturaAgendaComercial }
  from "./reservas/infraestructura/composicion-inicio-gras.js";
import { ConsultarAgendaOperativa } from "./disponibilidad/aplicacion/consultar-agenda-operativa.js";
import { crearHttpAgendaOperativa } from "./disponibilidad/presentacion/http-agenda-operativa.js";
import { cabecerasComunes, openapiPoliticaComercialGras } from "./establecimientos/presentacion/openapi-politica-comercial-gras.js";
import { openapiConfiguracionComercialGras } from "./recursos/presentacion/openapi-configuracion-comercial-gras.js";
import { openapiCondicionesGras } from "./disponibilidad/presentacion/openapi-condiciones-gras.js";
import {
  ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
  RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
  RUTAS_OPENAPI_OPERACIONES_GRAS,
} from "./reservas/presentacion/openapi-operaciones-gras.js";
import { openapiOperacionGrasB, openapiReservasGras } from "./reservas/presentacion/openapi-reservas-gras.js";

function requerido(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error("Configuración incompleta");
  return valor;
}

function entero(nombre: string, predeterminado: number, maximo: number): number {
  const bruto = process.env[nombre];
  if (bruto === undefined) return predeterminado;
  const valor = Number(bruto);
  if (!/^\d+$/.test(bruto) || !Number.isSafeInteger(valor) || valor < 1 || valor > maximo) {
    throw new Error("Configuración numérica inválida");
  }
  return valor;
}

function habilitado(nombre: string): boolean {
  const valor = process.env[nombre] ?? "0";
  if (valor !== "0" && valor !== "1") throw new Error("Configuración booleana inválida");
  return valor === "1";
}

async function aprovisionar(acceso: AccesoUsuarios): Promise<void> {
  const [, , operacion, rol, correo, ...extra] = process.argv;
  if (operacion !== "--aprovisionar" || (rol !== "propietario" && rol !== "administrador")
    || !correo || extra.length || process.stdin.isTTY) throw new Error("Operación inválida");
  // El actor proviene de la cuenta efectiva del sistema con acceso al archivo protegido.
  const operador = userInfo().username;
  const partes: Buffer[] = [];
  let bytes = 0;
  for await (const parte of process.stdin) {
    const buffer = Buffer.from(parte);
    bytes += buffer.length;
    if (bytes > 512) throw new Error("Entrada inválida");
    partes.push(buffer);
  }
  const datos = validarDatosAcceso({
    correo, contrasena: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.concat(partes)),
  });
  if (!datos || !await acceso.aprovisionar(datos, rol, operador)) throw new Error("Provisión denegada");
  console.info("Cuenta aprovisionada.");
}

async function iniciar(): Promise<void> {
  const vigenciaMs = entero("URBANPULSE_USUARIOS_SESION_MIN", 60, 1440) * 60_000;
  const rutaBase = requerido("URBANPULSE_USUARIOS_SQLITE");
  const modoPagos = entornoPagos(process.env.URBANPULSE_PAGOS_MODO);
  const db = abrirBaseHttps(rutaBase, MIGRACIONES_HTTPS_V8);
  const baseDemo = db.prepare("SELECT entorno FROM disponibilidad_instancia WHERE unica=1").get()?.entorno === "demostracion-m08";
  if (baseDemo !== (modoPagos === "demostracion")) {
    db.close();
    throw new Error("La base no corresponde al entorno de pagos");
  }
  const secretos = new SecretosUsuarios();
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos,
    randomUUID, Date.now, vigenciaMs);
  if (process.argv.length > 2) {
    try {
      await aprovisionar(acceso);
    } finally {
      db.close();
    }
    return;
  }

  try {
    const registro = habilitado("URBANPULSE_USUARIOS_REGISTRO");
    const { ["/operaciones-gras/{procesoId}"]: _retiradaGetA, ...rutasOperacionesGrasSoloPost } =
      RUTAS_OPENAPI_OPERACIONES_GRAS;
    const documentacion = habilitado("URBANPULSE_USUARIOS_DOCS")
      ? crearSwaggerUsuarios(
          registro,
          openapiEstablecimientosHttps(),
          openapiRecursosHttps(),
          openapiDisponibilidadHttps(),
          openapiAgendaGrasHttps(),
          openapiCf01(),
          openapiPoliticaComercialGras(),
          openapiConfiguracionComercialGras(),
          openapiCondicionesGras(),
          openapiUx02(),
          {
            basePath: "/api/v1",
            paths: rutasOperacionesGrasSoloPost,
            schemas: ESQUEMAS_OPENAPI_OPERACIONES_GRAS,
            responses: RESPUESTAS_OPENAPI_OPERACIONES_GRAS,
            headers: {
              IncrementoAGrasCacheControl: cabecerasComunes["Cache-Control"],
              IncrementoAGrasXContentTypeOptions: cabecerasComunes["X-Content-Type-Options"],
            },
          },
          openapiOperacionGrasB(),
          openapiReservasGras(),
          openapiPreferenciasMp().api,
          openapiPreferenciasMp().raiz,
        )
      : undefined;
    const origen = requerido("URBANPULSE_USUARIOS_ORIGEN");
    const puerto = entero("URBANPULSE_USUARIOS_PUERTO", 3443, 65_535);
    const limitador = new LimitadorAcceso({
      ventanaMs: entero("URBANPULSE_USUARIOS_VENTANA_SEG", 60, 3600) * 1000,
      porRed: entero("URBANPULSE_USUARIOS_LIMITE_RED", 20, 10_000),
      porCorreo: entero("URBANPULSE_USUARIOS_LIMITE_CORREO", 5, 1000),
      global: entero("URBANPULSE_USUARIOS_LIMITE_GLOBAL", 120, 10_000),
      simultaneas: entero("URBANPULSE_USUARIOS_DERIVACIONES", 2, 4),
    }, () => performance.now());
    const repoEstablecimientos = new RepositorioEstablecimientosHttps(db);
    const atenderUsuarios = crearHttpUsuarios(acceso, limitador, origen, registro, documentacion);
    const repoRecursos = new RepositorioRecursosHttps(db);
    const horarios = new RepositorioHorariosM04(db);
    const atenderAgendaGras = crearHttpAgendaGras(new ConsultarAgendaGrasHttps(
      id => repoEstablecimientos.publicacion(id), id => repoRecursos.grasActivoPorId(id), horarios));
    const politica = () => leerPoliticaPiloto(rutaBase);
    const autoridadM04 = new AutoridadPilotoM04(db, huellaComposicionPiloto(), politica);
    const autoridadCf01 = new AutoridadCf01(db, autoridadM04, politica);
    const espacio = new RepositorioEspacioCf01(db);
    const ocupaciones = new RepositorioOcupacionCf01(db);
    const compromisosComerciales = crearGuardasCompromisosComerciales(db);
    const gestionCf01 = new GestionOcupacionCf01(acceso, repoEstablecimientos, espacio,
      ocupaciones, (id, alcance, ahora) => autoridadCf01.autoriza(id, alcance, ahora), randomUUID,
      Date.now, () => true, compromisosComerciales);
    const atenderCf01 = crearHttpCf01(gestionCf01, origen);
    // UX02 R3 (OBS-VP-10): agenda operativa centralizada en un único corte (CF01 + Reservas y retenciones M05).
    const atenderAgendaOperativa = crearHttpAgendaOperativa(new ConsultarAgendaOperativa(gestionCf01, espacio, ocupaciones,
      id => repoRecursos.listar(id, 500, 0).map(r => ({ recursoId: r.recursoId, nombre: r.nombre, activo: r.activo })),
      crearLecturaAgendaComercial(db)));
    // DH-UX02-01/02: canchas independientes y divisibles con declaración del propietario, sobre CF01.
    const preparacionCanchas = new PreparacionCanchasSql(db, repoRecursos,
      (id, ahora) => autoridadM04.evaluarComercialGras(id, ahora).estado === "acreditado");
    const atenderConfiguracionCanchas = crearHttpConfiguracionCanchas(gestionCf01, new ConfiguracionCanchasCf01(
      gestionCf01, espacio, autoridadCf01, preparacionCanchas, preparacionCanchas, randomUUID), origen);
    const atenderDisponibilidad = crearHttpDisponibilidad(new GestionHorarioM04(acceso, repoEstablecimientos,
      repoRecursos, horarios, (id, ahora) => !ocupaciones.compromete(id, ahora)
        && !compromisosComerciales.compromete(id, ahora, ahora) && autoridadM04.autorizarEfecto(id, ahora),
      randomUUID), origen);
    const atenderRecursos = crearHttpRecursos(
      new GestionRecursosHttps(acceso, repoEstablecimientos, repoRecursos, randomUUID), origen);
    const atenderEstablecimientos = crearHttpEstablecimientos(
      new GestionEstablecimientos(acceso, repoEstablecimientos, randomUUID, Date.now, {
        leer: consulta => horarios.leer(consulta),
        listarGrasActivos: id => repoRecursos.listarGrasActivos(id),
      }, (id, ahora) => ocupaciones.compromete(id, ahora) || compromisosComerciales.compromete(id, ahora, ahora)), origen);
    const demostracion = modoPagos === "demostracion" ? proveedorDemostracion(rutaBase) : null;
    const inicioComercialGras = componerInicioComercialGras({
      db,
      acceso,
      secretos,
      origen,
      autoridadM04,
      proveedorPagos: demostracion?.proveedor,
      ambientePagos: demostracion?.ambiente,
    });
    const pagos = componerPagosHttps(db, inicioComercialGras, origen, repoEstablecimientos, modoPagos);
    const servidor = createServer({
      key: readFileSync(requerido("URBANPULSE_USUARIOS_TLS_CLAVE")),
      cert: readFileSync(requerido("URBANPULSE_USUARIOS_TLS_CERT")),
      minVersion: "TLSv1.2", headersTimeout: 10_000, requestTimeout: 15_000, connectionsCheckingInterval: 1000,
    }, async (req, res) => {
      if (!atenderAgendaGras(req, res) && !atenderAgendaOperativa(req, res) && !await atenderCf01(req, res) && !await atenderConfiguracionCanchas(req, res)
        && !await atenderDisponibilidad(req, res)
        && !await atenderRecursos(req, res) && !await atenderEstablecimientos(req, res)
        && !await inicioComercialGras.atenderPoliticaComercial(req, res)
        && !await inicioComercialGras.atenderConfiguracionComercial(req, res)
        && !inicioComercialGras.atenderCondicionesGras(req, res)
        && !inicioComercialGras.atenderHorariosTarifas(req, res)
        && !await pagos.atender(req, res)
        && !await inicioComercialGras.atenderOperacionGrasB(req, res)
        && !await inicioComercialGras.atenderOperacionesGras(req, res)
        && !await inicioComercialGras.atenderReservasGras(req, res)) {
        await atenderUsuarios(req, res);
      }
    });
    servidor.on("error", () => {
      console.error("No se pudo iniciar el perfil de Usuarios.");
      if (db.isOpen) db.close();
      process.exitCode = 1;
    });
    servidor.once("close", () => {
      demostracion?.cerrar();
      if (db.isOpen) db.close();
    });
    servidor.listen(puerto, "127.0.0.1", () => console.info(`Usuarios HTTPS en https://127.0.0.1:${puerto}`));
  } catch (error) {
    db.close();
    throw error;
  }
}

iniciar().catch(() => {
  console.error("No se pudo completar la operación de Usuarios.");
  process.exitCode = 1;
});
