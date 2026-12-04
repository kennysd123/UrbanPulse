import { fork } from "node:child_process";
import { EventEmitter, once } from "node:events";
import type { MensajeProceso, TrabajoProceso } from "./proceso-ensayo-gras.js";

export function procesoEnsayo(trabajo: TrabajoProceso) {
  const hijo = fork(new URL("./proceso-ensayo-gras.js", import.meta.url), [], { execArgv: [], timeout: 30_000 });
  const eventos = new EventEmitter();
  const trazas: MensajeProceso[] = [];
  const salida = once(hijo, "exit");
  hijo.on("message", m => {
    trazas.push(m as MensajeProceso);
    eventos.emit("cambio");
  });
  hijo.on("exit", () => eventos.emit("cambio"));
  hijo.on("error", error => {
    trazas.push({ tipo: "error", pid: hijo.pid ?? 0, errorTecnico: error.message });
    eventos.emit("cambio");
  });
  void salida.catch(() => undefined);
  hijo.send(trabajo);

  function esperar<T extends MensajeProceso["tipo"]>(tipo: T): Promise<MensajeProceso & { tipo: T }> {
    return new Promise((ok, fail) => {
      const reloj = setTimeout(() => terminar(() => fail(Error(`Timeout IPC ${tipo} pid ${hijo.pid}`))), 10_000);
      function terminar(resolver: () => void) {
        clearTimeout(reloj);
        eventos.off("cambio", revisar);
        resolver();
      }
      function revisar() {
        const mensaje = trazas.find(m => m.tipo === tipo) as (MensajeProceso & { tipo: T }) | undefined;
        const error = trazas.find(m => m.tipo === "error");
        if (mensaje) terminar(() => ok(mensaje));
        else if (error || hijo.exitCode !== null || hijo.signalCode !== null) {
          terminar(() => fail(Error(`Proceso terminó antes de ${tipo}: ${JSON.stringify(error ?? trazas)}`)));
        }
      }
      eventos.on("cambio", revisar);
      revisar();
    });
  }

  return {
    esperar, salida, trazas,
    enviar: (orden: string) => hijo.send(orden),
    async cerrar() {
      if (hijo.exitCode === null && hijo.signalCode === null) hijo.kill();
      await salida.catch(() => undefined);
    },
  };
}
