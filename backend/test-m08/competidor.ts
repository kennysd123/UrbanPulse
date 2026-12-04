import { parentPort, workerData } from "node:worker_threads";
import { CLIENTE, conectar, DESTINO, fixture, SERVICIO } from "./fixture.js";

const { ruta, barrera, comando, clave, id } = workerData as {
  ruta: string; barrera: SharedArrayBuffer; comando: "intento" | "aplicacion"; clave: string; id: string;
};
const puerta = new Int32Array(barrera);
const db = conectar(ruta);
try {
  const { pagos } = fixture(db);
  parentPort!.postMessage({ listo: true });
  Atomics.wait(puerta, 0, 0, 10_000);
  try {
    const resultado = comando === "intento"
      ? pagos.abrirIntento(CLIENTE, clave, id)
      : pagos.aplicar(SERVICIO, clave, id, DESTINO);
    parentPort!.postMessage({ resultado });
  } catch (error) {
    parentPort!.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
} finally {
  db.close();
}
