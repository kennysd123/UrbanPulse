/**
 * Composición oficial de la aplicación backend de UrbanPulse (monolito modular, ADR-001/ADR-002).
 *
 * Solo ensambla los módulos: cada uno conserva su presentación, aplicación, dominio e infraestructura. No contiene
 * reglas de negocio. El proceso lo arranca `main.ts`, que es el único punto de entrada ejecutable.
 *
 * Capacidades montadas sobre una sola base SQLite v9 y un único documento OpenAPI/Swagger:
 * identidad, sesión y autorización (M01); establecimientos (M02); recursos y configuración espacial (M03);
 * horarios, disponibilidad y agenda pública (M04); ocupación operativa, mantenimiento y compromisos externos (CF01);
 * configuración de canchas independientes y divisibles (UX02); agenda operativa centralizada (UX02 R3);
 * política y configuración comercial, condiciones y horarios-tarifas (M02/M03/CF02); operaciones, retenciones,
 * confirmación y consultas de Reservas del cliente y del propietario (M05); checkout financiero M08; galerías de
 * fotografías de establecimientos y recursos (ADM01-E, capacidad técnica de M02/M03 sobre la misma base, ahora v11).
 */
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { ConfiguracionBackend, ConfiguracionBase } from "./configuracion.js";
import { AccesoUsuarios } from "./usuarios/aplicacion/acceso-usuarios.js";
import { LimitadorAcceso } from "./usuarios/aplicacion/limites-acceso.js";
import { RepositorioAccesoSql } from "./usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "./usuarios/infraestructura/secretos-acceso.js";
import { crearHttpUsuarios } from "./usuarios/presentacion/http-usuarios.js";
import { crearSwaggerUsuarios } from "./usuarios/presentacion/swagger-usuarios.js";
import { AdministracionUsuarios } from "./usuarios/aplicacion/administracion-usuarios.js";
import { RepositorioAdministracionUsuariosSql } from "./usuarios/infraestructura/repositorio-administracion-usuarios-sql.js";
import { crearHttpAdministracionUsuarios } from "./usuarios/presentacion/http-administracion-usuarios.js";
import { crearGuardaOperacionesEnCurso } from "./reservas/infraestructura/guarda-operaciones-en-curso.js";
import { crearLecturaCompromisosOperativos } from "./reservas/infraestructura/lectura-compromisos-operativos.js";
import { crearMaterializacionSalidas } from "./disponibilidad/infraestructura/materializacion-salidas-canchas.js";
import { AMPLIACIONES_ADM01, EXTENSION_ADM01, openapiAdm01 } from "./usuarios/presentacion/openapi-adm01.js";

import { componerPagosHttps, proveedorDemostracion } from "./piloto/infraestructura/composicion-pagos-https.js";
import { openapiPreferenciasMp } from "./pagos/presentacion/openapi-preferencias.js";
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
import { openapiEstablecimientosUx03 } from "./establecimientos/presentacion/openapi-establecimientos-https.js";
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
import { openapiDisponibilidadUx03 } from "./disponibilidad/presentacion/openapi-disponibilidad-https.js";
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
import { componerMultimedia } from "./multimedia/infraestructura/composicion-multimedia.js";
import type { ConfiguracionMultimedia } from "./multimedia/infraestructura/configuracion-multimedia.js";
import { AMPLIACIONES_ADM01_E, EXTENSION_ADM01_E, openapiMultimedia } from "./multimedia/presentacion/openapi-multimedia.js";
import { vigente, hoyLima, interpretarSemana } from "./disponibilidad/dominio/horarios-https.js";
import { horariosAtencionPublicos } from "./disponibilidad/aplicacion/horario-publico.js";

/** Componente de identidad (M01) compartido por el servidor y por el aprovisionamiento de cuentas. */
export function componerAcceso(db: DatabaseSync, config: Pick<ConfiguracionBase, "vigenciaSesionMs">) {
  const secretos = new SecretosUsuarios();
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), secretos, randomUUID, Date.now, config.vigenciaSesionMs);
  return { acceso, secretos };
}

/** Comprueba que la base abierta corresponde al entorno de pagos (la base de demostración no se mezcla con otras). */
export function verificarBaseDelEntorno(db: DatabaseSync, config: Pick<ConfiguracionBase, "modoPagos">): void {
  const fila = db.prepare("SELECT entorno FROM disponibilidad_instancia WHERE unica=1").get();
  const baseDemo = fila?.entorno === "demostracion-m08";
  if (baseDemo !== (config.modoPagos === "demostracion")) {
    throw new Error(baseDemo
      ? "La base es de demostración y el entorno configurado no lo es."
      : "El entorno de demostración requiere una base de demostración (preparada por el lanzador oficial).");
  }
}

/** Documento OpenAPI único: la misma lista de contratos que monta el enrutador de `componerAplicacion`. */
export function crearDocumentacionOficial(registroClientes: boolean) {
  const { ["/operaciones-gras/{procesoId}"]: _retiradaGetA, ...rutasOperacionesGrasSoloPost } = RUTAS_OPENAPI_OPERACIONES_GRAS;
  return crearSwaggerUsuarios(
    registroClientes,
    openapiEstablecimientosUx03(),
    openapiRecursosHttps(),
    openapiDisponibilidadUx03(),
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
    // ADM01: once operaciones nuevas y ampliaciones descritas de las operaciones existentes (huellas históricas intactas).
    { ...openapiAdm01(), ampliaciones: { clave: EXTENSION_ADM01, operaciones: AMPLIACIONES_ADM01 } },
    // ADM01-E: doce operaciones de galerías y ampliaciones descritas de catálogo, ficha pública y detalle administrativo.
    { ...openapiMultimedia(), ampliaciones: { clave: EXTENSION_ADM01_E, operaciones: AMPLIACIONES_ADM01_E } },
  );
}

export type AplicacionUrbanPulse = Readonly<{
  /** Atiende una petición HTTP: cada módulo prueba su ruta y, si nadie la reconoce, responde Identidad (404). */
  atender(req: IncomingMessage, res: ServerResponse): Promise<void>;
  /** Igual que `atender`, e informa qué módulo atendió la petición (pruebas de montaje y paridad contractual). */
  enrutar(req: IncomingMessage, res: ServerResponse): Promise<ModuloHttp>;
  /** Libera los recursos propios de la composición (proveedor de demostración). No cierra la base. */
  cerrar(): void;
}>;

export type OpcionesAplicacion = Pick<ConfiguracionBackend,
  "modoPagos" | "rutaBase" | "vigenciaSesionMs" | "origen" | "documentacion" | "registroClientes" | "limites">
  & Readonly<{ multimedia?: ConfiguracionMultimedia }>;

export function componerAplicacion(db: DatabaseSync, config: OpcionesAplicacion): AplicacionUrbanPulse {
  const { rutaBase, origen, registroClientes: registro } = config;
  const { acceso, secretos } = componerAcceso(db, config);
  const documentacion = config.documentacion ? crearDocumentacionOficial(registro) : undefined;
  const limitador = new LimitadorAcceso(config.limites, () => performance.now());
  const repoEstablecimientos = new RepositorioEstablecimientosHttps(db);
  const atenderUsuarios = crearHttpUsuarios(acceso, limitador, origen, registro, documentacion);
  const repoRecursos = new RepositorioRecursosHttps(db);
  const horarios = new RepositorioHorariosM04(db);
  const atenderAgendaGras = crearHttpAgendaGras(new ConsultarAgendaGrasHttps(
    id => repoEstablecimientos.publicacion(id), id => repoRecursos.grasActivoPorId(id), horarios));
  const politica = () => leerPoliticaPiloto(rutaBase);
  const autoridadM04 = new AutoridadPilotoM04(db, huellaComposicionPiloto(), politica);
  const autoridadCf01 = new AutoridadCf01(db, autoridadM04, politica);
  // D-05/D-07 (ADM01): la acreditación de instancia exige la declaración vigente del propietario para cada periodo.
  autoridadM04.vincularDeclaraciones((id, desde, hasta, ahora, recursoId) => autoridadCf01.cubrePeriodo(id, desde, hasta, ahora, recursoId));
  // ADM01 (HU15/HU16, RF21/RF22): solicitudes del rol propietario y administración mínima de cuentas.
  const operacionesEnCurso = crearGuardaOperacionesEnCurso(db);
  const atenderAdministracionUsuarios = crearHttpAdministracionUsuarios(new AdministracionUsuarios({
    almacen: new RepositorioAdministracionUsuariosSql(db),
    huella: token => acceso.huellaSesion(token),
    operacionesCliente: (id, ahora) => operacionesEnCurso.porCliente(id, ahora),
    acreditacionTecnica: ahora => autoridadM04.estadoInstancia(ahora),
    nuevoId: randomUUID,
    ahora: Date.now,
  }), origen);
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
  // D-08 (ADM01): reorganización de canchas con protección de compromisos posteriores y materialización de salidas.
  const compromisosCanchas = crearLecturaCompromisosOperativos(db);
  const materializarSalidas = crearMaterializacionSalidas(db);
  const atenderConfiguracionCanchas = crearHttpConfiguracionCanchas(gestionCf01, new ConfiguracionCanchasCf01(
    gestionCf01, espacio, autoridadCf01, preparacionCanchas, preparacionCanchas, randomUUID,
    (id, recursos, desde, ahora) => compromisosCanchas.listar(id, desde, ahora, { recursos, incluirBloqueos: true }),
    (id, ahora) => { materializarSalidas(id, ahora ?? Date.now()); }), origen);
  // La materialización no depende de sesiones: al componer (arranque) y cada minuto, sin retener el proceso.
  try { materializarSalidas(undefined, Date.now()); } catch { /* se reintenta en el siguiente ciclo */ }
  const cicloMaterializacion = setInterval(() => {
    try { materializarSalidas(undefined, Date.now()); } catch { /* contención: siguiente ciclo */ }
  }, 60_000);
  cicloMaterializacion.unref();
  // D-06 (ADM01): el cambio de horario se admite si todos los compromisos afectados siguen dentro del horario nuevo;
  // la acreditación técnica (OBS01 o instancia) sigue siendo condición del efecto.
  const compromisosOperativos = crearLecturaCompromisosOperativos(db);
  const atenderDisponibilidad = crearHttpDisponibilidad(new GestionHorarioM04(acceso, repoEstablecimientos,
    repoRecursos, horarios, (id, ahora) => autoridadM04.autorizarEfecto(id, ahora),
    randomUUID, undefined, Date.now, (id, desde, ahora) => compromisosOperativos.listar(id, desde, ahora, { incluirMantenimiento: true })), origen);
  const atenderRecursos = crearHttpRecursos(
    new GestionRecursosHttps(acceso, repoEstablecimientos, repoRecursos, randomUUID), origen);
  // ADM01-E (HU17/RF23): galerías de M02/M03. Titularidad, publicación y estado los aportan M02 y M03.
  const multimedia = componerMultimedia(db, {
    configuracion: config.multimedia ?? { proveedor: "deshabilitado", prefijo: "urbanpulse/desarrollo" },
    identidad: acceso, origen,
    entidades: {
      establecimientoPropio: (id, titular) => repoEstablecimientos.propia(id, titular),
      establecimientoExiste: id => repoEstablecimientos.revision(id) !== undefined,
      establecimientoVisible: id => repoEstablecimientos.publicacion(id) !== undefined,
      recurso: (id, recursoId) => {
        const recurso = repoRecursos.buscar(id, recursoId);
        return recurso && { activo: recurso.activo };
      },
    },
  });
  const fotografiasPublicas = {
    portadas: (ids: readonly string[]) => multimedia.gestion.portadas(ids),
    delEstablecimiento: (id: string) => multimedia.gestion.publicas({ entidad: "establecimiento", establecimientoId: id }),
    delRecurso: (id: string, recursoId: string) => multimedia.gestion.publicas({ entidad: "recurso", establecimientoId: id, recursoId }),
  };
  const atenderEstablecimientos = crearHttpEstablecimientos(
    new GestionEstablecimientos(acceso, repoEstablecimientos, randomUUID, Date.now, {
      leer: consulta => horarios.leer(consulta),
      listarGrasActivos: id => repoRecursos.listarGrasActivos(id),
      // ADM01-E (24.1): la ficha pública proyecta el horario semanal vigente de M04 (antes siempre vacío).
      semanaVigente: (id, ahora) => vigente(horarios.historia(id), hoyLima(ahora))?.dias ?? null,
      interpretarSemana,
      proyectarSemana: (dias, ahora) => horariosAtencionPublicos([{ id: "informativo", desde: hoyLima(ahora), dias }], ahora),
      bloqueaCorreccion: (id, ahora) => espacio.revisiones(id).some(revision => revision.desde > ahora)
        || compromisosOperativos.listar(id, ahora, ahora, { incluirBloqueos: true }).length > 0,
      horariosVigentes: id => horariosAtencionPublicos(horarios.historia(id), Date.now()),
    }, (id, ahora) => ocupaciones.compromete(id, ahora) || compromisosComerciales.compromete(id, ahora, ahora),
    (id, ahora) => operacionesEnCurso.porEstablecimiento(id, ahora), fotografiasPublicas), origen);
  // El proveedor de demostración solo se compone en el entorno de demostración; pagos reales cerrados.
  const demostracion = config.modoPagos === "demostracion" ? proveedorDemostracion(rutaBase) : null;
  const inicioComercialGras = componerInicioComercialGras({
    db,
    acceso,
    secretos,
    origen,
    autoridadM04,
    proveedorPagos: demostracion?.proveedor,
    ambientePagos: demostracion?.ambiente,
  });
  const pagos = componerPagosHttps(db, inicioComercialGras, origen, repoEstablecimientos, config.modoPagos);

  // Orden de consulta del enrutador: el primer módulo que reconoce la ruta la atiende; si ninguno, Identidad (404).
  const modulos: ReadonlyArray<readonly [ModuloHttp, Atencion]> = [
    ["multimedia", multimedia.atender],
    ["administracion-usuarios", atenderAdministracionUsuarios],
    ["agenda-publica-gras", atenderAgendaGras],
    ["agenda-operativa", atenderAgendaOperativa],
    ["ocupacion-cf01", atenderCf01],
    ["configuracion-canchas", atenderConfiguracionCanchas],
    ["disponibilidad", atenderDisponibilidad],
    ["recursos", atenderRecursos],
    ["establecimientos", atenderEstablecimientos],
    ["politica-comercial", inicioComercialGras.atenderPoliticaComercial],
    ["configuracion-comercial", inicioComercialGras.atenderConfiguracionComercial],
    ["condiciones-gras", inicioComercialGras.atenderCondicionesGras],
    ["horarios-tarifas", inicioComercialGras.atenderHorariosTarifas],
    ["pagos", pagos.atender],
    ["operacion-gras-b", inicioComercialGras.atenderOperacionGrasB],
    ["operaciones-gras", inicioComercialGras.atenderOperacionesGras],
    ["reservas-gras", inicioComercialGras.atenderReservasGras],
  ];
  const enrutar = async (req: IncomingMessage, res: ServerResponse): Promise<ModuloHttp> => {
    for (const [nombre, atender] of modulos) {
      if (await atender(req, res)) return nombre;
    }
    await atenderUsuarios(req, res);
    return "identidad";
  };

  return {
    async atender(req, res) {
      await enrutar(req, res);
    },
    enrutar,
    cerrar() {
      clearInterval(cicloMaterializacion);
      multimedia.cerrar();
      demostracion?.cerrar();
    },
  };
}

type Atencion = (req: IncomingMessage, res: ServerResponse) => boolean | Promise<boolean>;

/** Módulo HTTP que atendió una petición (`identidad` incluye sesión, registro, `/docs`, `/openapi.json` y el 404). */
export type ModuloHttp =
  | "administracion-usuarios" | "agenda-publica-gras" | "agenda-operativa" | "ocupacion-cf01" | "configuracion-canchas" | "disponibilidad"
  | "recursos" | "establecimientos" | "politica-comercial" | "configuracion-comercial" | "condiciones-gras"
  | "horarios-tarifas" | "pagos" | "operacion-gras-b" | "operaciones-gras" | "reservas-gras" | "multimedia" | "identidad";
