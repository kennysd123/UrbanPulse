import { useCallback, useEffect, useRef, useState } from "react";
import { read } from "../../../shared/api/httpClient";
import { isIsoDate } from "../../../shared/utils/formatters";
import { agendaPath } from "../api/disponibilidad.api";
import type { CourtAgendaResponse } from "../types/disponibilidad";
import { useAgendaRealtime } from "./useAgendaRealtime";

const POLL_INTERVAL_MS = 30000;

/**
 * Reusable REST + Socket.IO invalidation feed for the R3 court agenda.
 */
export function useAgendaFeed(resourceId: string, date: string, enabled: boolean) {
  const [state, setState] = useState<{
    status: "idle" | "loading" | "ready" | "error";
    data?: CourtAgendaResponse;
    error?: unknown;
    refreshing: boolean;
  }>({ status: "idle", refreshing: false });

  const requestSeq = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const reconsultaPendiente = useRef(false);

  const fetchAgenda = useCallback(
    async (mode: "replace" | "poll" | "realtime") => {
      if (!enabled || !isIsoDate(date)) return;
      if (mode === "poll" && (inFlight.current || document.visibilityState !== "visible")) return;
      if (mode === "realtime" && inFlight.current) {
        reconsultaPendiente.current = true;
        return;
      }

      if (mode === "replace") {
        reconsultaPendiente.current = false;
        activeController.current?.abort();
      }

      const controller = new AbortController();
      activeController.current = controller;
      inFlight.current = true;
      const seq = ++requestSeq.current;

      setState((prev) =>
        mode === "replace"
          ? { status: "loading", data: undefined, error: undefined, refreshing: true }
          : { ...prev, refreshing: true },
      );

      try {
        const data = await read<CourtAgendaResponse>(agendaPath(resourceId, date), controller.signal);
        if (controller.signal.aborted || seq !== requestSeq.current) return;
        setState({ status: "ready", data, error: undefined, refreshing: false });
      } catch (error) {
        if (controller.signal.aborted || seq !== requestSeq.current) return;
        setState({ status: "error", data: undefined, error, refreshing: false });
      } finally {
        if (seq === requestSeq.current) {
          inFlight.current = false;
          activeController.current = null;
          if (reconsultaPendiente.current) {
            reconsultaPendiente.current = false;
            void fetchAgenda("realtime");
          }
        }
      }
    },
    [resourceId, date, enabled],
  );

  const handleRealtimeTrigger = useCallback(() => {
    void fetchAgenda("realtime");
  }, [fetchAgenda]);

  const realtime = useAgendaRealtime({
    resourceId,
    date,
    enabled: enabled && isIsoDate(date),
    onSubscribed: handleRealtimeTrigger,
    onInvalidate: handleRealtimeTrigger,
  });

  useEffect(() => {
    if (!enabled || !isIsoDate(date)) return;
    void fetchAgenda("replace");
    return () => {
      requestSeq.current += 1;
      reconsultaPendiente.current = false;
      activeController.current?.abort();
      activeController.current = null;
      inFlight.current = false;
    };
  }, [fetchAgenda, enabled, date]);

  useEffect(() => {
    if (!enabled || !isIsoDate(date)) return;
    let timer: number | undefined;

    const schedule = () => {
      window.clearInterval(timer);
      if (document.visibilityState === "visible") {
        timer = window.setInterval(() => {
          void fetchAgenda("poll");
        }, POLL_INTERVAL_MS);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchAgenda("poll");
        schedule();
      } else {
        window.clearInterval(timer);
        timer = undefined;
      }
    };

    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchAgenda, enabled, date]);

  return {
    ...state,
    realtimeStatus: realtime.status,
    refresh: () => void fetchAgenda("replace"),
  };
}
