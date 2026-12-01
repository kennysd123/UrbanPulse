import { crearDocumentacionDemo } from "./documentacion-api-demo.js";
import {
  esDestinoConfiguracionTemporal, type ControladorConfiguracionTemporalDemo,
} from "../../recursos/presentacion/controlador-configuracion-temporal-demo.js";
import { esDestinoRevisionBloques, type ControladorRevisionBloquesPiloto } from "../../recursos/presentacion/controlador-revision-bloques-piloto.js";
import {
  esDestinoRecursosPropios, type ControladorRecursosPropiosDemo,
} from "../../recursos/presentacion/controlador-recursos-propios-demo.js";
import {
  esDestinoSolicitudesContextuales, type ControladorSolicitudesContextualesDemo,
} from "./controlador-solicitudes-contextuales-demo.js";
import {
  esDestinoAgendaCancha, esDestinoDisponibilidadCancha,
  type ControladorDisponibilidadPublicaCancha,
} from "../../disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import type { PuertoLecturaColeccionSolicitudesEvento } from "../aplicacion/consultar-coleccion-solicitudes-evento.js";
import {
  ControladorColeccionSolicitudesEvento,
  esDestinoColeccionDemo,
} from "./controlador-coleccion-solicitudes-evento.js";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { PuertoRegistroSolicitudEvento } from "../aplicacion/registrar-solicitud-evento.js";
import { ControladorSolicitudEvento } from "./controlador-solicitud-evento.js";
import type { PuertoLecturaSolicitudEvento } from "../aplicacion/consultar-solicitud-evento.js";
import {
  ControladorConsultaSolicitudEvento,
  esDestinoConsultaSolicitudEvento,
} from "./controlador-consulta-solicitud-evento.js";
import {
  ControladorCatalogoEstablecimientos,
  esDestinoCatalogoDemo,
} from "../../establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import {
  ControladorFichaEstablecimiento,
  esDestinoFichaDemo,
} from "../../establecimientos/presentacion/controlador-ficha-establecimiento.js";
import {
  type ControladorRegistroEstablecimientoDemo,
  esDestinoRegistroEstablecimiento,
  esDestinoListadoBorradores,
  esDestinoFichaBorrador,
} from "../../establecimientos/presentacion/controlador-registro-establecimiento-demo.js";

export const HOST_LOCAL_SEGURO = "127.0.0.1";

export type DependenciasServidorDemo = Readonly<{
  registro: PuertoRegistroSolicitudEvento;
  lecturaIndividual?: PuertoLecturaSolicitudEvento;
  lecturaColeccion?: PuertoLecturaColeccionSolicitudesEvento;
  catalogoEstablecimientos?: ControladorCatalogoEstablecimientos;
  fichaEstablecimiento?: ControladorFichaEstablecimiento;
  registroEstablecimiento?: ControladorRegistroEstablecimientoDemo;
  conEstablecimientos?: boolean;
  disponibilidadCancha?: ControladorDisponibilidadPublicaCancha;
  agendaCancha?: ControladorDisponibilidadPublicaCancha;
  solicitudesContextuales?: ControladorSolicitudesContextualesDemo;
  recursosPropios?: ControladorRecursosPropiosDemo;
  configuracionTemporal?: ControladorConfiguracionTemporalDemo;
  revisionBloques?: ControladorRevisionBloquesPiloto;
  alDetener?: () => Promise<void>;
}>;

// Ciclo de vida y despacho unificados para demostración local.
export class ServidorDemoSolicitudesHttp {
  private readonly servidor: Server;
  private readonly controlador: ControladorSolicitudEvento;
  private readonly alDetener?: () => Promise<void>;
  private puertoAsignado: number | null = null;

  constructor(dependencias: DependenciasServidorDemo) {
    const { registro: puertoRegistro, lecturaIndividual: puertoLectura } = dependencias;
    const coleccion = dependencias.lecturaColeccion
      ? new ControladorColeccionSolicitudesEvento(dependencias.lecturaColeccion)
      : undefined;
    this.controlador = new ControladorSolicitudEvento(puertoRegistro);
    const consulta = puertoLectura
      ? new ControladorConsultaSolicitudEvento(puertoLectura)
      : undefined;
    const catalogo = dependencias.catalogoEstablecimientos;
    const ficha = dependencias.fichaEstablecimiento;
    const registroEstablecimiento = dependencias.registroEstablecimiento;
    const conEstablecimientos = Boolean(dependencias.conEstablecimientos);
    const disponibilidadCancha = dependencias.disponibilidadCancha;
    const solicitudesContextuales = dependencias.solicitudesContextuales;
    const recursosPropios = dependencias.recursosPropios;
    const configuracionTemporal = dependencias.configuracionTemporal;
    const agendaCancha = dependencias.agendaCancha;
    const revisionBloques = dependencias.revisionBloques;
    this.alDetener = dependencias.alDetener;

    const documentacion = crearDocumentacionDemo(
      Boolean(puertoLectura),
      Boolean(dependencias.lecturaColeccion),
      conEstablecimientos,
      Boolean(registroEstablecimiento),
      registroEstablecimiento?.conListado,
      registroEstablecimiento?.conEdicion,
      Boolean(disponibilidadCancha),
      Boolean(solicitudesContextuales),
      Boolean(recursosPropios),
      Boolean(configuracionTemporal),
      Boolean(agendaCancha),
      Boolean(revisionBloques),
    );

    this.servidor = createServer((req, res) => {
      if (documentacion(req, res)) return;
      const url = req.url ?? "";

      let controladorActivo: {
        manejarPeticion(req: IncomingMessage, res: ServerResponse): Promise<void>;
      };

      if (revisionBloques && esDestinoRevisionBloques(url)) {
        controladorActivo = revisionBloques;
      } else if (configuracionTemporal && esDestinoConfiguracionTemporal(url)) {
        controladorActivo = configuracionTemporal;
      } else if (recursosPropios && esDestinoRecursosPropios(url)) {
        controladorActivo = recursosPropios;
      } else if (solicitudesContextuales && esDestinoSolicitudesContextuales(url)) {
        controladorActivo = solicitudesContextuales;
      } else if (agendaCancha && esDestinoAgendaCancha(url)) {
        controladorActivo = agendaCancha;
      } else if (disponibilidadCancha && esDestinoDisponibilidadCancha(url)) {
        controladorActivo = disponibilidadCancha;
      } else if (registroEstablecimiento && (esDestinoRegistroEstablecimiento(url)
        || (registroEstablecimiento.conListado
          && (esDestinoFichaBorrador(url) || (req.method === "GET" && esDestinoListadoBorradores(url)))))) {
        controladorActivo = registroEstablecimiento;
      } else if (catalogo && esDestinoCatalogoDemo(url)) {
        controladorActivo = catalogo;
      } else if (ficha && esDestinoFichaDemo(url)) {
        controladorActivo = ficha;
      } else if (coleccion && esDestinoColeccionDemo(url)) {
        controladorActivo = coleccion;
      } else if (consulta && req.method === "GET" && esDestinoConsultaSolicitudEvento(url)) {
        controladorActivo = consulta;
      } else {
        controladorActivo = this.controlador;
      }

      controladorActivo.manejarPeticion(req, res).catch(() => {
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify({
              error: "error_fatal",
              mensaje: "Fallo no recuperable en el despachador HTTP.",
            }),
          );
        }
      });
    });
  }

  iniciar(puertoDeseado: number = 0): Promise<{ puerto: number; host: string; url: string }> {
    return new Promise((resolve, reject) => {
      this.servidor.once("error", reject);
      this.servidor.listen(puertoDeseado, HOST_LOCAL_SEGURO, () => {
        const address = this.servidor.address();
        if (typeof address === "object" && address !== null) {
          this.puertoAsignado = address.port;
          resolve({
            puerto: address.port,
            host: HOST_LOCAL_SEGURO,
            url: `http://${HOST_LOCAL_SEGURO}:${address.port}`,
          });
        } else {
          reject(new Error("No se pudo obtener la dirección del servidor HTTP."));
        }
      });
    });
  }

  async detener(): Promise<void> {
    if (this.alDetener) {
      await this.alDetener();
    }
    if (!this.servidor.listening) {
      return;
    }
    this.servidor.closeIdleConnections?.();
    await new Promise<void>((resolve, reject) => {
      this.servidor.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  obtenerServidorHttp(): Server {
    return this.servidor;
  }

  obtenerPuerto(): number | null {
    return this.puertoAsignado;
  }
}
