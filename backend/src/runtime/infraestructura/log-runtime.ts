const niveles = Object.freeze({
  runtime_listening: "info",
  startup_failed: "error",
  shutdown_started: "info",
  shutdown_completed: "info",
  shutdown_failed: "error",
  readiness_lost: "warn",
  readiness_restored: "info",
  request_failed: "error",
} as const);

export type EventoRuntime = keyof typeof niveles;

export function logRuntime(evento: EventoRuntime): void {
  if (typeof evento !== "string" || !Object.hasOwn(niveles, evento)) return;

  const nivel = niveles[evento];
  const linea = JSON.stringify({ fecha: new Date().toISOString(), nivel, evento });
  const salida = nivel === "info" ? process.stdout : process.stderr;
  salida.write(linea + "\n");
}
