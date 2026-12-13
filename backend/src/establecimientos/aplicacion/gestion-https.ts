import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { autorizarPropietario } from "./autorizacion-propietario.js";
import { consultarCatalogoEstablecimientos,
  type EntradaConsultaCatalogoEstablecimientos, type PuertoLecturaCatalogoEstablecimientos }
  from "./consultar-catalogo-establecimientos.js";
import { datosValidados, objetoConCampos, texto } from "./registrar-establecimiento-demo.js";
import { cambiosValidados } from "./editar-borrador-propietario-demo.js";
import type { EstablecimientoDetalleDto, RecursoInformativoDto } from "../dominio/establecimiento.js";
import { ESTADOS_PUBLICACION, type ContactoWhatsApp, type EstadoPublicacion,
  type FichaPropia, type FichaRevision, type SolicitudCorreccion, type CorreccionInterna, type SemanaAtencion } from "../dominio/gestion-https.js";
import { DISTRITOS_DEMO_VALIDOS } from "../dominio/establecimiento.js";

type Permiso = "alta" | "lectura-propia" | "edicion" | "revision" | "publicar" | "retirar" | "establecimientos:resolver-ubicacion";
export type EstadoError = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503;

/** ADM01: 409 específicos con cuerpo `{ error, mensaje, ... }`; sin cuerpo se responde el genérico de M02. */
export type ConflictoGestion = Readonly<{ error: string; mensaje: string } & Record<string, unknown>>;

export class ErrorGestion extends Error {
  constructor(readonly estado: EstadoError, readonly cuerpo?: ConflictoGestion) { super("Operación M02 denegada"); }
}

export type EstadoAdministrativo = Readonly<{ estado: "activo" | "suspendido"; motivo?: string; desde?: string }>;
export type ObservacionAdministrativa = Readonly<{ observacionId: string; texto: string; creadaEn: string;
  autor: { correo: string }; estado: "abierta" | "atendida" }>;
export type FiltroRevision = Readonly<{ q?: string; ubicacion?: string; distrito?: string; estado?: EstadoPublicacion;
  estadoAdministrativo?: "activo" | "suspendido"; observacionAbierta?: boolean }>;
export type OperacionesEnCursoFicha = Readonly<{ retencionesVigentes: number; pagosEnCurso: number }>;

/** ADM01: capacidades administrativas del almacén (v9). Opcionales para conservar los dobles históricos. */
export interface AlmacenAdministrativoEstablecimientos {
  administrativa(id: string, detalle: boolean): Record<string, unknown>;
  estadoAdministrativo(id: string): EstadoAdministrativo;
  cambiarEstadoAdministrativo(id: string, nuevo: "activo" | "suspendido", motivo: string, actor: string, fecha: number, eventoId: string): void;
  observaciones(id: string, limite: number): ObservacionAdministrativa[];
  agregarObservacion(id: string, texto: string, actor: string, fecha: number, eventoId: string): void;
  cerrarObservaciones(id: string, actor: string, fecha: number, nuevoId: () => string): void;
  registrarEdicionPublicada(id: string, anterior: Record<string, unknown>, nuevo: Record<string, unknown>, actor: string, fecha: number, eventoId: string): void;
  reservasConfirmadasFuturas(id: string, ahora: number): number;
}

const SUSPENDIDO: ConflictoGestion = { error: "establecimiento_suspendido",
  mensaje: "El establecimiento está suspendido administrativamente." };

export interface AlmacenEstablecimientos extends PuertoLecturaCatalogoEstablecimientos {
  atencion?(id: string): unknown;
  solicitar?(actual: FichaPropia, solicitud: SolicitudCorreccion, titular: string, fecha: number): void;
  correccion?(id: string, solicitud?: string): CorreccionInterna | undefined;
  decidir?(id: string, solicitud: CorreccionInterna, decision: "aprobada" | "rechazada", version: number,
    actor: string, motivo: string, fecha: number): void;
  escribir<T>(efecto: () => T): T;
  insertar(ficha: FichaPropia, titular: string, fecha: number): void;
  actualizar(anterior: FichaPropia, ficha: FichaPropia, actor: string, fecha: number): void;
  cambiarEstado(id: string, anterior: EstadoPublicacion, nuevo: EstadoPublicacion,
    actor: string, fecha: number, motivo?: string): void;
  propia(id: string, titular: string): FichaPropia | undefined;
  revision(id: string): FichaRevision | undefined;
  titular(id: string): string | undefined;
  publicacion(id: string): (EstablecimientoDetalleDto & { enlaceWhatsApp?: string }) | undefined;
  listarPropias(titular: string, limite: number, desplazamiento: number): FichaPropia[];
  listarRevision(limite: number, desplazamiento: number, filtro?: FiltroRevision): FichaRevision[];
}

function comprobarVersion(actual: { versionEdicion?: number }, version: unknown, obligatoria: boolean) {
  if (version === undefined && !obligatoria) return;
  if (version !== undefined && (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0)) {
    throw new ErrorGestion(400);
  }
  if (version === undefined || version !== actual.versionEdicion) {
    throw new ErrorGestion(409, { error: "revision_desactualizada", mensaje: "Revise la versión actual antes de guardar." });
  }
}

function validarContacto(valor: unknown): ContactoWhatsApp {
  if (!objetoConCampos(valor, ["numero", "autorizarPublicacion"]) || typeof valor.numero !== "string"
    || typeof valor.autorizarPublicacion !== "boolean") throw new ErrorGestion(400);
  const numero = valor.numero.trim().replace(/[ ()-]/g, "");
  if (!/^\+[1-9][0-9]{7,14}$/.test(numero)) throw new ErrorGestion(400);
  return { numero, autorizarPublicacion: valor.autorizarPublicacion };
}

export interface InventarioPublicoCancha {
  semanaVigente?(id: string, ahora: number): SemanaAtencion | null;
  interpretarSemana?(dias: unknown): SemanaAtencion | undefined;
  proyectarSemana?(dias: SemanaAtencion, ahora: number): readonly HorarioAtencionPublico[];
  bloqueaCorreccion?(id: string, ahora: number): boolean;
  leer<T>(consulta: () => T): T;
  listarGrasActivos(establecimientoId: string): readonly RecursoInformativoDto[];
  /**
   * ADM01-E (24.1): horario semanal vigente (M04) proyectado para la ficha pública. Sin este puerto, o sin horario
   * vigente, `horariosAtencion` queda vacío (no se inventan horarios).
   */
  horariosVigentes?(establecimientoId: string): readonly HorarioAtencionPublico[];
}

export type HorarioAtencionPublico = Readonly<{ dias: string; horaApertura: string; horaCierre: string; diaSiguiente?: boolean }>;

/**
 * ADM01-E (HU17/RF23): fotografías públicas que aporta la capacidad multimedia. Solo lectura de metadatos: si el
 * almacenamiento no responde, el catálogo, la ficha y las reservas siguen funcionando.
 */
export interface FotografiasPublicas {
  portadas(establecimientoIds: readonly string[]): ReadonlyMap<string, unknown>;
  delEstablecimiento(establecimientoId: string): readonly unknown[];
  delRecurso(establecimientoId: string, recursoId: string): readonly unknown[];
}

export class GestionEstablecimientos {
  constructor(private readonly identidad: PuertoIdentidad, private readonly datos: AlmacenEstablecimientos,
    private readonly idNuevo: () => string, private readonly ahora: () => number = Date.now,
    private readonly inventarioPublico?: InventarioPublicoCancha,
    private readonly comprometeOcupacion: (id: string, ahora: number) => boolean = () => false,
    private readonly operacionesEnCurso: (id: string, ahora: number) => OperacionesEnCursoFicha = () => ({ retencionesVigentes: 0, pagosEnCurso: 0 }),
    private readonly fotografias?: FotografiasPublicas) {}

  private get admin(): (AlmacenEstablecimientos & AlmacenAdministrativoEstablecimientos) | undefined {
    const d = this.datos as AlmacenEstablecimientos & Partial<AlmacenAdministrativoEstablecimientos>;
    return typeof d.administrativa === "function" ? d as AlmacenEstablecimientos & AlmacenAdministrativoEstablecimientos : undefined;
  }

  /** E3 (ADM01): la ficha propia añade estado administrativo y observaciones abiertas. */
  propiaConAdministracion(id: string, titular: string) {
    const ficha = this.propia(id, titular);
    const admin = this.admin;
    if (!admin) return ficha;
    const estado = admin.estadoAdministrativo(id);
    return { ...ficha, estadoAdministrativo: estado.estado, ...(estado.estado === "suspendido" && estado.motivo ? { motivoSuspension: estado.motivo } : {}),
      observaciones: admin.observaciones(id, 20).filter(o => o.estado === "abierta") };
  }

  /** E2 (ADM01): la ficha de revisión añade titular, estado administrativo y las últimas 20 observaciones. */
  revisionConAdministracion(id: string) {
    const ficha = this.revision(id);
    const conFotos = this.fotografias ? { fotografias: this.fotografias.delEstablecimiento(id) } : {};
    return this.admin ? { ...ficha, ...this.admin.administrativa(id, true), ...conFotos } : { ...ficha, ...conFotos };
  }

  /** N10 (ADM01, D-04): suspensión o reactivación administrativa reversible, con guarda financiera conjunta. */
  estadoAdministrativo(token: string | undefined, id: string, entrada: unknown) {
    if (!objetoConCampos(entrada, ["estadoEsperado", "estado", "motivo"]) || Object.keys(entrada).length !== 3) throw new ErrorGestion(400);
    const esperado = (["activo", "suspendido"] as const).find(e => e === entrada.estadoEsperado);
    const nuevo = (["activo", "suspendido"] as const).find(e => e === entrada.estado);
    const motivo = texto(entrada.motivo);
    if (!esperado || !nuevo || esperado === nuevo || !motivo || [...motivo].length > 500) throw new ErrorGestion(400);
    const admin = this.admin;
    if (!admin) throw new ErrorGestion(503);
    return this.datos.escribir(() => {
      const actor = this.autorizar(token, "revision");
      const ficha = this.revision(id);
      if (ficha.estadoPublicacion === "retirado") throw new ErrorGestion(409, { error: "establecimiento_retirado",
        mensaje: "El establecimiento está retirado." });
      const actual = admin.estadoAdministrativo(id).estado;
      if (actual !== esperado) throw new ErrorGestion(409, { error: "conflicto_estado", estadoActual: actual,
        mensaje: "El estado administrativo cambió. Vuelva a consultarlo." });
      const fecha = this.ahora();
      if (nuevo === "suspendido") {
        const curso = this.operacionesEnCurso(id, fecha);
        if (curso.retencionesVigentes > 0 || curso.pagosEnCurso > 0) throw new ErrorGestion(409, { error: "operaciones_en_curso",
          ...curso, mensaje: "El establecimiento tiene reservas o pagos en proceso. Inténtelo cuando terminen." });
      }
      admin.cambiarEstadoAdministrativo(id, nuevo, motivo, actor, fecha, this.idNuevo());
      return { establecimientoId: id, estadoAdministrativo: nuevo, reservasConfirmadasFuturas: admin.reservasConfirmadasFuturas(id, fecha) };
    });
  }

  /** N11 (ADM01): observación administrativa sobre un borrador. */
  observar(token: string | undefined, id: string, entrada: unknown) {
    if (!objetoConCampos(entrada, ["texto"]) || Object.keys(entrada).length !== 1) throw new ErrorGestion(400);
    const contenido = texto(entrada.texto);
    if (!contenido || [...contenido].length > 1000) throw new ErrorGestion(400);
    const admin = this.admin;
    if (!admin) throw new ErrorGestion(503);
    return this.datos.escribir(() => {
      const actor = this.autorizar(token, "revision");
      const ficha = this.revision(id);
      if (ficha.estadoPublicacion !== "borrador") throw new ErrorGestion(409, { error: "conflicto_estado",
        estadoActual: ficha.estadoPublicacion, mensaje: "Solo se observan establecimientos en borrador." });
      const observacionId = this.idNuevo();
      admin.agregarObservacion(id, contenido, actor, this.ahora(), observacionId);
      return admin.observaciones(id, 1000).find(o => o.observacionId === observacionId)!;
    });
  }

  autorizar(token: string | undefined, permiso: Permiso): string {
    if (permiso === "alta" || permiso === "lectura-propia" || permiso === "edicion") {
      // En el piloto cada rol efectivo concede solo la lista explícita de su rama.
      const resultado = autorizarPropietario(this.identidad, token, () => true);
      if (resultado.estado !== "permitida") {
        throw new ErrorGestion(resultado.estado === "sin-credencial" ? 401 : resultado.estado === "prohibida" ? 403 : 503);
      }
      return resultado.usuarioId;
    }
    const resultado = this.identidad.resolverPrincipal(token);
    if (resultado.estado === "credencial-invalida") throw new ErrorGestion(401);
    if (resultado.estado === "fallo-tecnico") throw new ErrorGestion(503);
    if (!resultado.principal.roles.includes("administrador")) throw new ErrorGestion(403);
    return resultado.principal.usuarioId;
  }

  propia(id: string, titular: string): FichaPropia {
    const ficha = this.datos.propia(id, titular);
    if (!ficha) throw new ErrorGestion(404);
    return ficha;
  }

  revision(id: string): FichaRevision {
    const ficha = this.datos.revision(id);
    if (!ficha) throw new ErrorGestion(404);
    return ficha;
  }

  detallePublicado(id: string) {
    const consultar = () => {
      const ficha = this.datos.publicacion(id);
      if (!ficha) throw new ErrorGestion(404);
      const recursos = ficha.categoria === "cancha" && this.inventarioPublico
        ? this.inventarioPublico.listarGrasActivos(id) : ficha.recursos;
      let horariosAtencion = ficha.horariosAtencion;
      const ahora = this.ahora();
      let dias: SemanaAtencion | null = null;
      const lector = this.inventarioPublico;
      try {
        dias = ficha.categoria === "cancha"
          ? lector?.semanaVigente?.(id, ahora) ?? null
          : lector?.interpretarSemana?.(this.datos.atencion?.(id)) ?? null;
        if (dias && lector?.proyectarSemana) horariosAtencion = lector.proyectarSemana(dias, ahora);
        else if (ficha.categoria === "cancha" && !lector?.semanaVigente) {
          horariosAtencion = lector?.horariosVigentes?.(id) ?? horariosAtencion;
        }
      } catch {
        // Sin evidencia, la ficha se conserva y la apertura se distingue del cierre explícito.
        dias = null;
      }
      const fotos = this.fotografias;
      return { estado: "encontrada", establecimiento: { ...ficha, horariosAtencion,
        atencionActual: { evaluadaEn: new Date(ahora).toISOString(), dias },
        recursos: fotos ? recursos.map(r => ({ ...r, fotografias: fotos.delRecurso(id, r.recursoId) })) : recursos,
        ...(fotos ? { fotografias: fotos.delEstablecimiento(id) } : {}) } };
    };
    return this.inventarioPublico ? this.inventarioPublico.leer(consultar) : consultar();
  }

  async catalogo(entrada: EntradaConsultaCatalogoEstablecimientos) {
    const r = await consultarCatalogoEstablecimientos(entrada, this.datos);
    if (r.estado !== "consultada") throw new ErrorGestion(r.estado === "parametros-invalidos" ? 400 : 503);
    if (!this.fotografias) return r.coleccion;
    // ADM01-E: portada (miniatura) por establecimiento; si falta, la web usa la ilustración de su categoría.
    let portadas: ReadonlyMap<string, unknown>;
    try {
      portadas = this.fotografias.portadas(r.coleccion.establecimientos.map(e => e.establecimientoId));
    } catch {
      portadas = new Map();
    }
    return { ...r.coleccion, establecimientos: r.coleccion.establecimientos.map(e => {
      const portada = portadas.get(e.establecimientoId);
      return portada ? { ...e, portada } : e;
    }) };
  }

  coleccion(actor: string, limite: number, desplazamiento: number, propia: boolean, filtro: FiltroRevision = {}) {
    const filas = propia ? this.datos.listarPropias(actor, limite + 1, desplazamiento)
      : this.datos.listarRevision(limite + 1, desplazamiento, filtro);
    const hayMas = filas.length > limite;
    const siguiente = desplazamiento + limite;
    const limiteNavegacionAlcanzado = hayMas && siguiente > 10000;
    return { establecimientos: filas.slice(0, limite), navegacion: {
      limite, desplazamiento, hayMas,
      siguienteDesplazamiento: hayMas && !limiteNavegacionAlcanzado ? siguiente : null, limiteNavegacionAlcanzado,
    } };
  }

  alta(token: string | undefined, entrada: unknown): FichaPropia {
    if (!objetoConCampos(entrada, ["nombrePublico","categoria","descripcionPublica","ubicacion","contactoWhatsApp","ubicacionConfirmada"])) {
      throw new ErrorGestion(400);
    }
    const { contactoWhatsApp, ubicacionConfirmada, ...campos } = entrada;
    const datos = datosValidados(campos);
    if (!datos || (datos.ubicacion.coordenadas ? ubicacionConfirmada !== true :
        ubicacionConfirmada !== undefined && ubicacionConfirmada !== false)) throw new ErrorGestion(400);
    const contacto = Object.hasOwn(entrada, "contactoWhatsApp") ? validarContacto(contactoWhatsApp) : undefined;
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "alta");
      if (!this.identidad.esPropietarioElegible(titular)) throw new ErrorGestion(403);
      const ficha: FichaPropia = { ...datos, establecimientoId: this.idNuevo(), estadoPublicacion: "borrador",
        ubicacionConfirmada: ubicacionConfirmada === true,
        ...(contacto ? { contactoWhatsApp: contacto } : {}) };
      this.datos.insertar(ficha, titular, this.ahora());
      return this.propia(ficha.establecimientoId, titular);
    });
  }

  editar(token: string | undefined, id: string, entrada: unknown): FichaPropia {
    if (!objetoConCampos(entrada, ["nombrePublico", "descripcionPublica", "ubicacion", "contactoWhatsApp",
      "ubicacionConfirmada", "versionEsperada", "atencionInformativa", "solicitarCorreccion"])) throw new ErrorGestion(400);
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "edicion");
      const actual = this.propia(id, titular);
      if (actual.estadoPublicacion === "retirado") throw new ErrorGestion(409);
      const suspendida = this.admin?.estadoAdministrativo(id).estado === "suspendido";
      const publicada = actual.estadoPublicacion === "publicado";
      const { versionEsperada, ...seccion } = entrada;
      const cantidad = Object.keys(seccion).length;
      if (!cantidad) throw new ErrorGestion(400);
      if ("solicitarCorreccion" in seccion || "atencionInformativa" in seccion) {
        if (cantidad !== 1 || versionEsperada === undefined) throw new ErrorGestion(400);
        comprobarVersion(actual, versionEsperada, true);
        if (suspendida) throw new ErrorGestion(409, SUSPENDIDO);
        if ("solicitarCorreccion" in seccion) return this.solicitarCorreccion(actual, titular, seccion.solicitarCorreccion);
        if (actual.categoria === "cancha") throw new ErrorGestion(409);
        if (!this.inventarioPublico?.interpretarSemana) throw new ErrorGestion(503);
        const dias = seccion.atencionInformativa === null ? null :
          this.inventarioPublico.interpretarSemana(seccion.atencionInformativa);
        if (dias === undefined) throw new ErrorGestion(400);
        if (JSON.stringify(actual.atencionInformativa) !== JSON.stringify(dias)) {
          this.datos.actualizar(actual, { ...actual, atencionInformativa: dias }, titular, this.ahora());
        }
        return this.propia(id, titular);
      }
      const { contactoWhatsApp, ubicacionConfirmada, ...campos } = seccion;
      const tocaContacto = Object.hasOwn(seccion, "contactoWhatsApp");
      if (publicada && tocaContacto && cantidad !== 1) throw new ErrorGestion(409);
      const cambios = Object.keys(campos).length ? cambiosValidados(campos) : {};
      if (!cambios) throw new ErrorGestion(400);
      const u = cambios.ubicacion;
      const espacial = u && (u.distrito !== undefined || u.direccionCivil !== undefined || u.coordenadas !== undefined);
      if (publicada && (espacial || ubicacionConfirmada !== undefined)) throw new ErrorGestion(409);
      if (espacial && (suspendida || this.comprometeOcupacion(id, this.ahora()))) throw new ErrorGestion(409);
      if (ubicacionConfirmada !== undefined && u?.coordenadas === undefined) throw new ErrorGestion(400);
      if (espacial && actual.ubicacion.coordenadas && u.coordenadas === undefined) throw new ErrorGestion(400);
      if (u?.coordenadas !== undefined) {
        if (versionEsperada === undefined || (u.coordenadas === null
          ? ubicacionConfirmada !== undefined && ubicacionConfirmada !== false
          : ubicacionConfirmada !== true)) throw new ErrorGestion(400);
      }
      comprobarVersion(actual, versionEsperada, publicada && tocaContacto && contactoWhatsApp !== null);
      const contacto = tocaContacto ? (contactoWhatsApp === null ? undefined : validarContacto(contactoWhatsApp))
        : actual.contactoWhatsApp;
      if (suspendida && tocaContacto && contacto &&
          (contacto.autorizarPublicacion || contacto.numero !== actual.contactoWhatsApp?.numero)) {
        throw new ErrorGestion(409, SUSPENDIDO);
      }
      const ficha: FichaPropia = {
        ...actual, nombrePublico: cambios.nombrePublico ?? actual.nombrePublico,
        descripcionPublica: cambios.descripcionPublica === null ? undefined : cambios.descripcionPublica ?? actual.descripcionPublica,
        ubicacion: u ? {
          distrito: u.distrito ?? actual.ubicacion.distrito, direccionCivil: u.direccionCivil ?? actual.ubicacion.direccionCivil,
          referencia: u.referencia === null ? undefined : u.referencia ?? actual.ubicacion.referencia,
          coordenadas: u.coordenadas === null ? undefined : u.coordenadas ?? actual.ubicacion.coordenadas,
        } : actual.ubicacion,
        ubicacionConfirmada: u?.coordenadas === undefined ? actual.ubicacionConfirmada : Boolean(u.coordenadas),
        contactoWhatsApp: contacto,
      };
      if (JSON.stringify(actual) === JSON.stringify(ficha)) return actual;
      this.datos.actualizar(actual, ficha, titular, this.ahora());
      if (publicada && this.admin && !tocaContacto) {
        const anterior: Record<string, unknown> = {};
        const nuevo: Record<string, unknown> = {};
        const comparar = (campo: string, a: unknown, b: unknown) => {
          if (a !== b) { anterior[campo] = a ?? null; nuevo[campo] = b ?? null; }
        };
        comparar("nombrePublico", actual.nombrePublico, ficha.nombrePublico);
        comparar("descripcionPublica", actual.descripcionPublica, ficha.descripcionPublica);
        comparar("referencia", actual.ubicacion.referencia, ficha.ubicacion.referencia);
        if (Object.keys(nuevo).length) this.admin.registrarEdicionPublicada(id, anterior, nuevo, titular, this.ahora(), this.idNuevo());
      }
      return this.propia(id, titular);
    });
  }

  private solicitarCorreccion(actual: FichaPropia, titular: string, valor: unknown): FichaPropia {
    if (actual.estadoPublicacion !== "publicado") throw new ErrorGestion(409);
    if (!objetoConCampos(valor, ["motivo", "ubicacion"]) ||
      !objetoConCampos(valor.ubicacion, ["direccionCivil", "distrito", "referencia", "coordenadas", "ubicacionConfirmada"])) {
      throw new ErrorGestion(400);
    }
    const motivo = texto(valor.motivo);
    const { ubicacionConfirmada, ...u } = valor.ubicacion;
    const datos = datosValidados({ nombrePublico: actual.nombrePublico, categoria: actual.categoria, ubicacion: u });
    if (!datos || !motivo || [...motivo].length > 500 || typeof ubicacionConfirmada !== "boolean" ||
        ubicacionConfirmada !== Boolean(datos.ubicacion.coordenadas)) throw new ErrorGestion(400);
    if (actual.correccionUbicacion?.estado === "pendiente") throw new ErrorGestion(409, {
      error: "correccion_pendiente", mensaje: "Hay una corrección pendiente de revisión.",
    });
    if (!this.datos.solicitar) throw new ErrorGestion(503);
    this.datos.solicitar(actual, { solicitudId: this.idNuevo(), motivo, estado: "pendiente",
      ubicacion: { ...datos.ubicacion, ubicacionConfirmada } }, titular, this.ahora());
    return this.propia(actual.establecimientoId, titular);
  }

  resolverCorreccion(token: string | undefined, id: string, solicitudId: string, entrada: unknown) {
    if (!objetoConCampos(entrada, ["estadoEsperado", "versionEsperada", "motivo", "decision"])) throw new ErrorGestion(400);
    const { estadoEsperado, versionEsperada, decision } = entrada;
    const motivo = texto(entrada.motivo);
    if (estadoEsperado !== "pendiente" || (decision !== "aprobada" && decision !== "rechazada") ||
        typeof versionEsperada !== "number" || !Number.isSafeInteger(versionEsperada) || versionEsperada < 0 ||
        !motivo || [...motivo].length > 500) throw new ErrorGestion(400);
    return this.datos.escribir(() => {
      const actor = this.autorizar(token, "establecimientos:resolver-ubicacion");
      const actual = this.revision(id);
      if (!this.admin || !this.datos.correccion || !this.datos.decidir || actual.versionEdicion === undefined) {
        throw new ErrorGestion(503);
      }
      const solicitud = this.datos.correccion(id, solicitudId);
      if (!solicitud) throw new ErrorGestion(404);
      if (solicitud.estado !== "pendiente") {
        if (solicitud.revisor === actor && solicitud.estado === decision && solicitud.motivoDecision === motivo &&
            solicitud.versionDecision === versionEsperada) return this.revisionConAdministracion(id);
        throw new ErrorGestion(409);
      }
      comprobarVersion(actual, versionEsperada, true);
      if (actual.estadoPublicacion !== "publicado") throw new ErrorGestion(409);
      if (this.admin.estadoAdministrativo(id).estado === "suspendido") throw new ErrorGestion(409, SUSPENDIDO);
      const ahora = this.ahora();
      if (decision === "aprobada") {
        if (solicitud.solicitante !== this.datos.titular(id) || !this.identidad.esPropietarioElegible(solicitud.solicitante)) {
          throw new ErrorGestion(409);
        }
        const operaciones = this.operacionesEnCurso(id, ahora);
        if (operaciones.retencionesVigentes !== 0 || operaciones.pagosEnCurso !== 0 ||
          this.admin.reservasConfirmadasFuturas(id, ahora) !== 0 || this.comprometeOcupacion(id, ahora) ||
          this.inventarioPublico?.bloqueaCorreccion?.(id, ahora) !== false) {
          throw new ErrorGestion(409, { error: "compromisos_vigentes",
            mensaje: "No se acredita una corrección libre de compromisos. Revise la agenda y las operaciones pendientes." });
        }
      }
      this.datos.decidir(id, solicitud, decision, versionEsperada, actor, motivo, ahora);
      return this.revisionConAdministracion(id);
    });
  }

  transicion(token: string | undefined, id: string, entrada: unknown) {
    if (!objetoConCampos(entrada, ["estadoEsperado","estadoPublicacion","motivo"])) throw new ErrorGestion(400);
    const esperado = ESTADOS_PUBLICACION.find(e => e === entrada.estadoEsperado);
    const nuevo = ESTADOS_PUBLICACION.find(e => e === entrada.estadoPublicacion);
    const motivo = texto(entrada.motivo);
    if (!esperado || !nuevo || (Object.hasOwn(entrada, "motivo") && (!motivo || [...motivo].length > 500))
      || (nuevo === "retirado" && !motivo)) throw new ErrorGestion(400);
    return this.datos.escribir(() => {
      const actor = this.autorizar(token, nuevo === "retirado" ? "retirar" : "publicar");
      const actual = this.revision(id);
      if (actual.estadoPublicacion !== esperado) throw new ErrorGestion(409);
      if (esperado === "borrador" && nuevo === "publicado") {
        if (this.admin?.estadoAdministrativo(id).estado === "suspendido") throw new ErrorGestion(409, SUSPENDIDO);
        const titular = this.datos.titular(id);
        if (!titular || !this.identidad.esPropietarioElegible(titular) || !texto(actual.nombrePublico)
          || !texto(actual.ubicacion.direccionCivil)) throw new ErrorGestion(409);
      } else if (esperado !== "publicado" || nuevo !== "retirado") {
        throw new ErrorGestion(409);
      }
      if (nuevo === "retirado" && this.comprometeOcupacion(id, this.ahora())) throw new ErrorGestion(409);
      this.datos.cambiarEstado(id, esperado, nuevo, actor, this.ahora(), motivo);
      if (nuevo === "publicado") this.admin?.cerrarObservaciones(id, actor, this.ahora(), this.idNuevo);
      return { establecimientoId: id, estadoPublicacion: nuevo };
    });
  }
}
