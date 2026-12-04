import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { autorizarPropietario } from "./autorizacion-propietario.js";
import { consultarCatalogoEstablecimientos,
  type EntradaConsultaCatalogoEstablecimientos, type PuertoLecturaCatalogoEstablecimientos }
  from "./consultar-catalogo-establecimientos.js";
import { datosValidados, objetoConCampos, texto } from "./registrar-establecimiento-demo.js";
import { cambiosValidados } from "./editar-borrador-propietario-demo.js";
import type { EstablecimientoDetalleDto, RecursoInformativoDto } from "../dominio/establecimiento.js";
import { ESTADOS_PUBLICACION, type ContactoWhatsApp, type EstadoPublicacion,
  type FichaPropia, type FichaRevision } from "../dominio/gestion-https.js";

type Permiso = "alta" | "lectura-propia" | "edicion" | "revision" | "publicar" | "retirar";
export type EstadoError = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503;

export class ErrorGestion extends Error {
  constructor(readonly estado: EstadoError) { super("Operación M02 denegada"); }
}

export interface AlmacenEstablecimientos extends PuertoLecturaCatalogoEstablecimientos {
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
  listarRevision(limite: number, desplazamiento: number): FichaRevision[];
}

function validarContacto(valor: unknown): ContactoWhatsApp {
  if (!objetoConCampos(valor, ["numero", "autorizarPublicacion"]) || typeof valor.numero !== "string"
    || typeof valor.autorizarPublicacion !== "boolean") throw new ErrorGestion(400);
  const numero = valor.numero.trim().replace(/[ ()-]/g, "");
  if (!/^\+[1-9][0-9]{7,14}$/.test(numero)) throw new ErrorGestion(400);
  return { numero, autorizarPublicacion: valor.autorizarPublicacion };
}

export interface InventarioPublicoCancha {
  leer<T>(consulta: () => T): T;
  listarGrasActivos(establecimientoId: string): readonly RecursoInformativoDto[];
}

export class GestionEstablecimientos {
  constructor(private readonly identidad: PuertoIdentidad, private readonly datos: AlmacenEstablecimientos,
    private readonly idNuevo: () => string, private readonly ahora: () => number = Date.now,
    private readonly inventarioPublico?: InventarioPublicoCancha,
    private readonly comprometeOcupacion: (id: string, ahora: number) => boolean = () => false) {}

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
      return { estado: "encontrada", establecimiento: { ...ficha, recursos } };
    };
    return this.inventarioPublico ? this.inventarioPublico.leer(consultar) : consultar();
  }

  async catalogo(entrada: EntradaConsultaCatalogoEstablecimientos) {
    const r = await consultarCatalogoEstablecimientos(entrada, this.datos);
    if (r.estado !== "consultada") throw new ErrorGestion(r.estado === "parametros-invalidos" ? 400 : 503);
    return r.coleccion;
  }

  coleccion(actor: string, limite: number, desplazamiento: number, propia: boolean) {
    const filas = propia ? this.datos.listarPropias(actor, limite + 1, desplazamiento)
      : this.datos.listarRevision(limite + 1, desplazamiento);
    const hayMas = filas.length > limite;
    const siguiente = desplazamiento + limite;
    const limiteNavegacionAlcanzado = hayMas && siguiente > 10000;
    return { establecimientos: filas.slice(0, limite), navegacion: {
      limite, desplazamiento, hayMas,
      siguienteDesplazamiento: hayMas && !limiteNavegacionAlcanzado ? siguiente : null, limiteNavegacionAlcanzado,
    } };
  }

  alta(token: string | undefined, entrada: unknown): FichaPropia {
    if (!objetoConCampos(entrada, ["nombrePublico","categoria","descripcionPublica","ubicacion","contactoWhatsApp"])) {
      throw new ErrorGestion(400);
    }
    const { contactoWhatsApp, ...campos } = entrada;
    const datos = datosValidados(campos);
    if (!datos) throw new ErrorGestion(400);
    const contacto = Object.hasOwn(entrada, "contactoWhatsApp") ? validarContacto(contactoWhatsApp) : undefined;
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "alta");
      if (!this.identidad.esPropietarioElegible(titular)) throw new ErrorGestion(403);
      const ficha: FichaPropia = { ...datos, establecimientoId: this.idNuevo(), estadoPublicacion: "borrador",
        ...(contacto ? { contactoWhatsApp: contacto } : {}) };
      this.datos.insertar(ficha, titular, this.ahora());
      return ficha;
    });
  }

  editar(token: string | undefined, id: string, entrada: unknown): FichaPropia {
    if (!objetoConCampos(entrada, ["nombrePublico", "descripcionPublica", "ubicacion", "contactoWhatsApp"])
      || !Object.keys(entrada).length) throw new ErrorGestion(400);
    return this.datos.escribir(() => {
      const titular = this.autorizar(token, "edicion");
      const actual = this.propia(id, titular);
      if (actual.estadoPublicacion === "retirado") throw new ErrorGestion(409);
      const { contactoWhatsApp, ...campos } = entrada;
      const tocaContacto = Object.hasOwn(entrada, "contactoWhatsApp");
      const soloRevocar = tocaContacto && contactoWhatsApp === null && !Object.keys(campos).length;
      if (actual.estadoPublicacion === "publicado" && !soloRevocar) throw new ErrorGestion(409);
      const cambios = Object.keys(campos).length ? cambiosValidados(campos) : {};
      if (!cambios) throw new ErrorGestion(400);
      const contacto = tocaContacto ? (contactoWhatsApp === null ? undefined : validarContacto(contactoWhatsApp))
        : actual.contactoWhatsApp;
      const u = cambios.ubicacion;
      if (u && this.comprometeOcupacion(id, this.ahora())) throw new ErrorGestion(409);
      const ficha: FichaPropia = {
        ...actual, nombrePublico: cambios.nombrePublico ?? actual.nombrePublico,
        descripcionPublica: cambios.descripcionPublica === null ? undefined : cambios.descripcionPublica ?? actual.descripcionPublica,
        ubicacion: u ? {
          distrito: u.distrito ?? actual.ubicacion.distrito, direccionCivil: u.direccionCivil ?? actual.ubicacion.direccionCivil,
          referencia: u.referencia === null ? undefined : u.referencia ?? actual.ubicacion.referencia,
          coordenadas: u.coordenadas === null ? undefined : u.coordenadas ?? actual.ubicacion.coordenadas,
        } : actual.ubicacion,
        contactoWhatsApp: contacto,
      };
      if (!soloRevocar || actual.contactoWhatsApp) this.datos.actualizar(actual, ficha, titular, this.ahora());
      return ficha;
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
        const titular = this.datos.titular(id);
        if (!titular || !this.identidad.esPropietarioElegible(titular) || !texto(actual.nombrePublico)
          || !texto(actual.ubicacion.direccionCivil)) throw new ErrorGestion(409);
      } else if (esperado !== "publicado" || nuevo !== "retirado") {
        throw new ErrorGestion(409);
      }
      if (nuevo === "retirado" && this.comprometeOcupacion(id, this.ahora())) throw new ErrorGestion(409);
      this.datos.cambiarEstado(id, esperado, nuevo, actor, this.ahora(), motivo);
      return { establecimientoId: id, estadoPublicacion: nuevo };
    });
  }
}
