import { createServer, type Server } from "node:http";
import { crearDocumentacionDemo } from "./documentacion-api-demo.js";
import type { PuertoRegistroSolicitudEvento } from "../aplicacion/registrar-solicitud-evento.js";
import { ControladorSolicitudEvento } from "./controlador-solicitud-evento.js";
import type { PuertoLecturaSolicitudEvento } from "../aplicacion/consultar-solicitud-evento.js";
import { ControladorConsultaSolicitudEvento, esDestinoConsultaSolicitudEvento } from "./controlador-consulta-solicitud-evento.js";

export const HOST_LOCAL_SEGURO = "127.0.0.1";

export class ServidorSolicitudesHttp {
  private readonly servidor: Server;
  private readonly controlador: ControladorSolicitudEvento;
  private puertoAsignado: number | null = null;

  constructor(puertoRegistro: PuertoRegistroSolicitudEvento, puertoLectura?: PuertoLecturaSolicitudEvento) {
    this.controlador = new ControladorSolicitudEvento(puertoRegistro);
    const consulta = puertoLectura ? new ControladorConsultaSolicitudEvento(puertoLectura) : undefined;
    const documentacion = crearDocumentacionDemo(!!puertoLectura);
    this.servidor = createServer((req, res) => {
      if (documentacion(req, res)) return;
      const controlador = consulta && req.method === "GET" && esDestinoConsultaSolicitudEvento(req.url ?? "")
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
