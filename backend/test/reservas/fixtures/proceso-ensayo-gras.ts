import { once } from "node:events";
import { adquirirConjuntoEnsayo, type ResultadoEnsayo } from "../../../src/reservas/aplicacion/adquirir-conjunto-ensayo.js";
import type { PeticionEnsayo } from "../../../src/reservas/dominio/seleccion-gras-ensayo.js";
import { abrirArchivoEnsayo, unidadSQLiteEnsayo, type ArchivoEnsayo } from "./sqlite-ensayo-gras.js";

export type TrabajoProceso = {
  archivo: ArchivoEnsayo;
  peticion: PeticionEnsayo;
  controlarVentana?: boolean;
  presupuestoMs?: number;
  perderRespuesta?: boolean;
};
export type MensajeProceso =
  | { tipo: "listo" | "barrera" | "escritura" | "contencion"; pid: number }
  | { tipo: "resultado"; pid: number; duracionMs: number; intentos: number; bloqueos: number; errorTecnico?: string; resultado: ResultadoEnsayo }
  | { tipo: "error"; pid: number; errorTecnico: string };

function notificar(mensaje: MensajeProceso): void {
  if (!process.send) throw Error("Canal IPC ausente");
  process.send(mensaje);
}
function esperarMensaje(): Promise<unknown> {
  return once(process, "message").then(([mensaje]) => mensaje);
}

async function ejecutar() {
  const trabajo = await esperarMensaje() as TrabajoProceso;
  const db = abrirArchivoEnsayo(trabajo.archivo);
  try {
    const inicio = esperarMensaje();
    notificar({ tipo: "listo", pid: process.pid });
    if (await inicio !== "barrera") throw Error("Barrera inválida");
    const turno = esperarMensaje();
    notificar({ tipo: "barrera", pid: process.pid });
    if (await turno !== "intentar") throw Error("Turno inválido");

    let intentos = 0;
    let bloqueos = 0;
    let errorTecnico: string | undefined;
    let controlar = trabajo.controlarVentana;
    const antes = performance.now();
    const resultado = await adquirirConjuntoEnsayo(trabajo.peticion, unidadSQLiteEnsayo(db, {
      presupuestoMs: trabajo.presupuestoMs,
      alIntentar: () => { intentos++; },
      alOcuparse: () => {
        if (bloqueos++ === 0) notificar({ tipo: "contencion", pid: process.pid });
      },
      alFallar: error => { errorTecnico = error instanceof Error ? error.message : String(error); },
      conEscritura: async () => {
        if (!controlar) return;
        controlar = false;
        const liberar = esperarMensaje();
        notificar({ tipo: "escritura", pid: process.pid });
        if (await liberar !== "liberar") throw Error("Fin de ventana inválido");
      },
    }));
    if (trabajo.perderRespuesta && resultado.estado === "adquirida") {
      process.exitCode = 74;
      return;
    }
    notificar({ tipo: "resultado", pid: process.pid, duracionMs: performance.now() - antes, intentos, bloqueos, errorTecnico, resultado });
  } finally { db.close(); }
}

if (process.send) {
  try { await ejecutar(); }
  catch (error) {
    notificar({ tipo: "error", pid: process.pid, errorTecnico: error instanceof Error ? error.message : String(error) });
    process.exitCode = 1;
  } finally { process.disconnect?.(); }
}
