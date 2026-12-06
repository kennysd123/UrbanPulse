import { createHmac } from "node:crypto";
import type { ReferenciaOpacaClienteM05 } from "../aplicacion/consultar-reservas-gras.js";

/**
 * DH-B09: referencia opaca del cliente para el propietario. HMAC-SHA256 con clave privada de la
 * composición, separada por establecimiento (no correlacionable entre establecimientos) y truncada.
 * La custodia y rotación de la clave quedan pendientes de la composición conjunta.
 */
export function crearReferenciaOpacaClienteHmac(clave: Uint8Array): ReferenciaOpacaClienteM05 {
  if (!(clave instanceof Uint8Array) || clave.byteLength < 32) {
    throw new Error("La clave de referencia opaca requiere al menos 32 bytes");
  }
  const copia = Buffer.from(clave);
  return {
    referencia(establecimientoId, clienteId) {
      const mac = createHmac("sha256", copia)
        .update("urbanpulse.m05.cliente-ref.v1\u0000", "utf8")
        .update(establecimientoId, "utf8")
        .update("\u0000", "utf8")
        .update(clienteId, "utf8")
        .digest("base64url");
      return `cli_${mac.slice(0, 22)}`;
    },
  };
}
