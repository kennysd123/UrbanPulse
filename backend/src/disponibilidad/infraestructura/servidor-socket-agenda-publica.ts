import { randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { Server as SocketIoServer, type Socket } from "socket.io";

const PATRON_RECURSO_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ORIGENES_POR_DEFECTO = [
  "http://127.0.0.1:5180",
  "http://localhost:5180",
  "http://127.0.0.1:5181",
  "http://localhost:5181",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];

export type CodigoAckAgenda =
  | "payload_invalido"
  | "recurso_no_suscribible"
  | "limite_suscripciones"
  | "error_validacion"
  | "frecuencia_excedida";

export type RespuestaAckAgenda =
  | { ok: true; recursoId: string }
  | { ok: false; codigo: CodigoAckAgenda };

export type OpcionesServidorSocketAgenda = Readonly<{
  maxSuscripcionesPorSocket?: number;
  maxConexiones?: number;
  maxSolicitudesPorVentana?: number;
  ventanaMs?: number;
  origenesPermitidos?: readonly string[];
  alEmitir?: (evento: { eventoId: string; recursoId: string; fechas: readonly string[] }) => void;
}>;

function salaRecurso(recursoId: string): string {
  return `recurso:${recursoId}`;
}

function extraerRecursoValido(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const claves = Object.keys(payload);
  if (claves.length !== 1 || claves[0] !== "recursoId") return undefined;
  const { recursoId } = payload as { recursoId: unknown };
  if (typeof recursoId !== "string" || !PATRON_RECURSO_ID.test(recursoId)) return undefined;
  return recursoId;
}

function responderAck(ack: unknown, respuesta: RespuestaAckAgenda): void {
  if (typeof ack === "function") {
    (ack as (res: RespuestaAckAgenda) => void)(respuesta);
  }
}

export function resolverOrigenesWsPermitidos(env = process.env["URBANPULSE_WS_ORIGENES"]): readonly string[] {
  if (!env || !env.trim()) return ORIGENES_POR_DEFECTO;
  return env.split(",").map(item => item.trim()).filter(Boolean);
}

export class ServidorSocketAgendaPublica {
  private readonly io: SocketIoServer;
  private readonly maxSuscripciones: number;
  private readonly maxConexiones: number;
  private readonly maxSolicitudesPorVentana: number;
  private readonly ventanaMs: number;
  private readonly origenesPermitidos: ReadonlySet<string>;
  private readonly alEmitir?: (evento: { eventoId: string; recursoId: string; fechas: readonly string[] }) => void;
  private conexionesActivas = 0;

  constructor(
    httpServer: HttpServer,
    private readonly db: DatabaseSync,
    opciones: OpcionesServidorSocketAgenda = {},
  ) {
    this.maxSuscripciones = opciones.maxSuscripcionesPorSocket ?? 10;
    this.maxConexiones = opciones.maxConexiones ?? 100;
    this.maxSolicitudesPorVentana = opciones.maxSolicitudesPorVentana ?? 30;
    this.ventanaMs = opciones.ventanaMs ?? 10_000;
    this.origenesPermitidos = new Set(opciones.origenesPermitidos ?? resolverOrigenesWsPermitidos());
    this.alEmitir = opciones.alEmitir;

    this.io = new SocketIoServer(httpServer, {
      path: "/socket.io",
      maxHttpBufferSize: 4096,
      cors: {
        origin: (origin, callback) => {
          if (!origin || this.origenesPermitidos.has(origin)) {
            callback(null, true);
            return;
          }
          callback(new Error("Origen no permitido"), false);
        },
        methods: ["GET", "POST"],
      },
      allowRequest: (req, callback) => {
        if (this.conexionesActivas >= this.maxConexiones) {
          callback("Limite de conexiones alcanzado", false);
          return;
        }
        const origin = req.headers.origin;
        if (origin && !this.origenesPermitidos.has(origin)) {
          callback("Origen no permitido", false);
          return;
        }
        callback(null, true);
      },
    });

    this.io.on("connection", (socket) => {
      this.registrarSocket(socket);
    });
  }

  private registrarSocket(socket: Socket): void {
    this.conexionesActivas += 1;
    const suscripciones = new Set<string>();
    const marcasTiempo: number[] = [];

    const dentroDeFrecuencia = (): boolean => {
      const ahora = Date.now();
      while (marcasTiempo.length > 0 && ahora - marcasTiempo[0] > this.ventanaMs) {
        marcasTiempo.shift();
      }
      if (marcasTiempo.length >= this.maxSolicitudesPorVentana) return false;
      marcasTiempo.push(ahora);
      return true;
    };

    socket.on("agenda.suscribir", async (payload: unknown, ack?: unknown) => {
      if (!dentroDeFrecuencia()) {
        responderAck(ack, { ok: false, codigo: "frecuencia_excedida" });
        return;
      }
      const recursoId = extraerRecursoValido(payload);
      if (!recursoId) {
        responderAck(ack, { ok: false, codigo: "payload_invalido" });
        return;
      }
      if (suscripciones.has(recursoId)) {
        responderAck(ack, { ok: true, recursoId });
        return;
      }
      if (suscripciones.size >= this.maxSuscripciones) {
        responderAck(ack, { ok: false, codigo: "limite_suscripciones" });
        return;
      }
      const elegible = this.verificarElegibilidadPublica(recursoId);
      if (elegible === "error") {
        responderAck(ack, { ok: false, codigo: "error_validacion" });
        return;
      }
      if (!elegible) {
        responderAck(ack, { ok: false, codigo: "recurso_no_suscribible" });
        return;
      }
      await socket.join(salaRecurso(recursoId));
      suscripciones.add(recursoId);
      responderAck(ack, { ok: true, recursoId });
    });

    socket.on("agenda.desuscribir", async (payload: unknown, ack?: unknown) => {
      if (!dentroDeFrecuencia()) {
        responderAck(ack, { ok: false, codigo: "frecuencia_excedida" });
        return;
      }
      const recursoId = extraerRecursoValido(payload);
      if (!recursoId) {
        responderAck(ack, { ok: false, codigo: "payload_invalido" });
        return;
      }
      await socket.leave(salaRecurso(recursoId));
      suscripciones.delete(recursoId);
      responderAck(ack, { ok: true, recursoId });
    });

    socket.on("disconnect", () => {
      this.conexionesActivas = Math.max(0, this.conexionesActivas - 1);
      suscripciones.clear();
      marcasTiempo.length = 0;
    });
  }

  private verificarElegibilidadPublica(recursoId: string): boolean | "error" {
    try {
      const fila = this.db.prepare(`
        SELECT 1 AS ok
        FROM demo_recursos_establecimiento r
        JOIN demo_establecimientos e ON e.establecimiento_id = r.establecimiento_id
        WHERE r.recurso_id = ?
          AND r.activo = 1
          AND r.modalidad = 'gras_sintetico'
          AND e.categoria = 'cancha'
          AND e.estado_publicacion = 'publicado'
      `).get(recursoId);
      return fila !== undefined;
    } catch {
      return "error";
    }
  }

  emitirAgendaCambiada(recursoId: string, fechas: readonly string[]): string {
    const eventoId = `evt-${randomUUID()}`;
    const fechasLimpias = [...new Set(fechas)].sort();
    const payload = { eventoId, recursoId, fechas: fechasLimpias };
    this.io.to(salaRecurso(recursoId)).emit("agenda.cambiada", payload);
    this.alEmitir?.(payload);
    return eventoId;
  }

  async cerrar(): Promise<void> {
    this.io.disconnectSockets(true);
    await new Promise<void>((resolve) => {
      this.io.close(() => resolve());
    });
  }
}
