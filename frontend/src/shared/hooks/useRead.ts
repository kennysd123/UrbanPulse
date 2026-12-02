import { useEffect, useState } from "react";
import { read } from "../api/httpClient";

type Result<T> = { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; error: unknown };

export function useRead<T>(path: string, bearer?: string) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ path: string; attempt: number; result: Result<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    void read<T>(path, controller.signal, bearer).then(
      (data) => {
        if (!controller.signal.aborted) setResponse({ path, attempt, result: { status: "ready", data } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResponse({ path, attempt, result: { status: "error", error } });
      },
    );
    return () => controller.abort();
  }, [path, attempt, bearer]);

  const result: Result<T> = response?.path === path && response.attempt === attempt
    ? response.result
    : { status: "loading" };
  return { result, retry: () => setAttempt((value) => value + 1) };
}
