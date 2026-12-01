import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

export type RealtimeStatus =
  | "disabled"
  | "connecting"
  | "active"
  | "reconnecting"
  | "degraded";

export interface AgendaInvalidationEvent {
  eventoId: string;
  recursoId: string;
  fechas: string[];
  receivedAtMs: number;
}

type AckResponse =
  | { ok: true; recursoId: string }
  | { ok: false; codigo?: string };

const MAX_SEEN_EVENT_IDS = 50;
const ACK_TIMEOUT_MS = 4000;
const UNSUBSCRIBE_TIMEOUT_MS = 1500;
const MAX_RECONNECT_ATTEMPTS = 4;
const MAX_ACK_RETRIES = 2;
const ACK_RETRY_DELAY_MS = 5000;

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isRealtimeFeatureEnabled(): boolean {
  const raw = import.meta.env.VITE_AGENDA_TIEMPO_REAL;
  if (raw === undefined || raw === "") return true;
  return raw !== "0" && raw !== "false";
}

function isValidAck(value: unknown): value is AckResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.ok === "boolean";
}

function isValidChangedPayload(
  value: unknown,
): value is { eventoId: string; recursoId: string; fechas: string[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.eventoId !== "string" || candidate.eventoId.trim().length === 0) {
    return false;
  }
  if (typeof candidate.recursoId !== "string" || candidate.recursoId.trim().length === 0) {
    return false;
  }
  if (!Array.isArray(candidate.fechas) || candidate.fechas.length === 0) {
    return false;
  }
  return candidate.fechas.every(
    (entry): entry is string => typeof entry === "string" && isIsoDate(entry),
  );
}

export function useAgendaRealtime({
  resourceId,
  date,
  enabled,
  onSubscribed,
  onInvalidate,
}: {
  resourceId: string;
  date: string;
  enabled: boolean;
  onSubscribed: () => void;
  onInvalidate: (event: AgendaInvalidationEvent) => void;
}): { status: RealtimeStatus } {
  const featureEnabled = enabled && isRealtimeFeatureEnabled() && Boolean(resourceId);
  const [status, setStatus] = useState<RealtimeStatus>(
    featureEnabled ? "connecting" : "disabled",
  );

  const resourceRef = useRef(resourceId);
  const dateRef = useRef(date);
  const onSubscribedRef = useRef(onSubscribed);
  const onInvalidateRef = useRef(onInvalidate);
  resourceRef.current = resourceId;
  dateRef.current = date;
  onSubscribedRef.current = onSubscribed;
  onInvalidateRef.current = onInvalidate;

  const seenSetRef = useRef<Set<string>>(new Set());
  const seenQueueRef = useRef<string[]>([]);

  useEffect(() => {
    if (!featureEnabled) {
      setStatus("disabled");
      return;
    }

    let disposed = false;
    let generation = 0;
    let subscribedResource: string | null = null;
    let ackTimer: number | undefined;
    let retryTimer: number | undefined;
    let ackRetries = 0;
    let hasConnectedOnce = false;

    const clearTimers = () => {
      if (ackTimer !== undefined) {
        window.clearTimeout(ackTimer);
        ackTimer = undefined;
      }
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
        retryTimer = undefined;
      }
    };

    const rememberEventId = (eventoId: string): boolean => {
      if (seenSetRef.current.has(eventoId)) return false;
      seenSetRef.current.add(eventoId);
      seenQueueRef.current.push(eventoId);
      if (seenQueueRef.current.length > MAX_SEEN_EVENT_IDS) {
        const evicted = seenQueueRef.current.shift();
        if (evicted !== undefined) {
          seenSetRef.current.delete(evicted);
        }
      }
      return true;
    };

    setStatus("connecting");

    const socket: Socket = io({
      path: "/socket.io",
      transports: ["polling", "websocket"],
      reconnection: true,
      reconnectionAttempts: MAX_RECONNECT_ATTEMPTS,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 6000,
      randomizationFactor: 0.3,
      timeout: 5000,
    });

    const subscribeCurrent = (isReconnect: boolean) => {
      if (disposed || !socket.connected) return;
      clearTimers();
      const targetResource = resourceRef.current;
      const opGen = ++generation;
      setStatus(isReconnect ? "reconnecting" : "connecting");

      ackTimer = window.setTimeout(() => {
        if (disposed || opGen !== generation) return;
        setStatus("degraded");
        if (ackRetries < MAX_ACK_RETRIES && socket.connected) {
          ackRetries += 1;
          retryTimer = window.setTimeout(() => {
            if (!disposed && opGen === generation && socket.connected) {
              subscribeCurrent(true);
            }
          }, ACK_RETRY_DELAY_MS);
        }
      }, ACK_TIMEOUT_MS);

      socket.emit("agenda.suscribir", { recursoId: targetResource }, (ack: unknown) => {
        if (ackTimer !== undefined) {
          window.clearTimeout(ackTimer);
          ackTimer = undefined;
        }
        if (disposed || opGen !== generation || targetResource !== resourceRef.current) {
          return;
        }
        if (!isValidAck(ack) || !ack.ok || ack.recursoId !== targetResource) {
          const code = isValidAck(ack) && !ack.ok ? ack.codigo : undefined;
          setStatus("degraded");
          const retryable = code === "frecuencia_excedida" || code === "error_validacion";
          if (retryable && ackRetries < MAX_ACK_RETRIES && socket.connected) {
            ackRetries += 1;
            retryTimer = window.setTimeout(() => {
              if (!disposed && opGen === generation && socket.connected) {
                subscribeCurrent(true);
              }
            }, ACK_RETRY_DELAY_MS);
          }
          return;
        }

        subscribedResource = targetResource;
        ackRetries = 0;
        setStatus("active");
        onSubscribedRef.current();
      });
    };

    socket.on("connect", () => {
      if (disposed) return;
      const isReconnect = hasConnectedOnce;
      hasConnectedOnce = true;
      subscribeCurrent(isReconnect);
    });

    socket.on("disconnect", (reason) => {
      if (disposed) return;
      generation += 1;
      clearTimers();
      subscribedResource = null;
      if (reason === "io client disconnect") {
        return;
      }
      setStatus("reconnecting");
    });

    socket.on("connect_error", () => {
      if (disposed) return;
      setStatus((prev) => (prev === "degraded" ? "degraded" : "reconnecting"));
    });

    socket.io.on("reconnect_failed", () => {
      if (disposed) return;
      generation += 1;
      clearTimers();
      subscribedResource = null;
      setStatus("degraded");
    });

    socket.on("agenda.cambiada", (payload: unknown) => {
      if (disposed || !isValidChangedPayload(payload)) return;
      if (payload.recursoId !== resourceRef.current) return;
      if (!payload.fechas.includes(dateRef.current)) return;
      if (!rememberEventId(payload.eventoId)) return;

      onInvalidateRef.current({
        eventoId: payload.eventoId,
        recursoId: payload.recursoId,
        fechas: payload.fechas,
        receivedAtMs: performance.now(),
      });
    });

    return () => {
      disposed = true;
      generation += 1;
      clearTimers();
      const prevResource = subscribedResource;
      subscribedResource = null;

      if (prevResource && socket.connected) {
        let finished = false;
        const fallbackClose = window.setTimeout(() => {
          if (!finished) {
            finished = true;
            socket.removeAllListeners();
            socket.disconnect();
          }
        }, UNSUBSCRIBE_TIMEOUT_MS);

        socket.emit("agenda.desuscribir", { recursoId: prevResource }, () => {
          if (!finished) {
            finished = true;
            window.clearTimeout(fallbackClose);
            socket.removeAllListeners();
            socket.disconnect();
          }
        });
      } else {
        socket.removeAllListeners();
        socket.disconnect();
      }
    };
  }, [resourceId, featureEnabled]);

  return { status };
}
