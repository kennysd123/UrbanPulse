import { crearDocumentacionDemo } from "./documentacion-api-demo.js";
import type { PuertoLecturaColeccionSolicitudesEvento } from "../aplicacion/consultar-coleccion-solicitudes-evento.js";
import { ControladorColeccionSolicitudesEvento, esDestinoColeccionDemo } from "./controlador-coleccion-solicitudes-evento.js";
import { createServer, type Server } from "node:http";
import type { PuertoRegistroSolicitudEvento } from "../aplicacion/registrar-solicitud-evento.js";
import { ControladorSolicitudEvento } from "./controlador-solicitud-evento.js";
import type { PuertoLecturaSolicitudEvento } from "../aplicacion/consultar-solicitud-evento.js";
import { ControladorConsultaSolicitudEvento, esDestinoConsultaSolicitudEvento } from "./controlador-consulta-solicitud-evento.js";

export const HOST_LOCAL_SEGURO = "127.0.0.1";

// Ciclo de vida y despacho duplicados intencionalmente para preservar F3/F4.
export class ServidorDemoSolicitudesHttp {
  private readonly servidor: Server;
  private readonly controlador: ControladorSolicitudEvento;
  private puertoAsignado: number | null = null;

  constructor(dependencias: Readonly<{ registro: PuertoRegistroSolicitudEvento; lecturaIndividual: PuertoLecturaSolicitudEvento; lecturaColeccion: PuertoLecturaColeccionSolicitudesEvento }>) {
    const { registro: puertoRegistro, lecturaIndividual: puertoLectura } = dependencias;
    const coleccion = new ControladorColeccionSolicitudesEvento(dependencias.lecturaColeccion);
    this.controlador = new ControladorSolicitudEvento(puertoRegistro);
    const consulta = puertoLectura ? new ControladorConsultaSolicitudEvento(puertoLectura) : undefined;
    const documentacion = crearDocumentacionDemo(true, true);
    this.servidor = createServer((req, res) => {
      if (documentacion(req, res)) return;
      const controlador = esDestinoColeccionDemo(req.url ?? "") ? coleccion : consulta && req.method === "GET" && esDestinoConsultaSolicitudEvento(req.url ?? "")
        ? consulta : this.controlador;
      controlador.manejarPeticion(req, res).catch(() => {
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

  detener(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.servidor.listening) {
        resolve();
        return;
      }
      this.servidor.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  obtenerPuerto(): number | null {
    return this.puertoAsignado;
  }
}
