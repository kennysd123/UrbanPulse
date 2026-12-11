import { useCallback, useEffect, useMemo, useRef } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import type { UserRole } from "../types/session";
import { useUserSession } from "./useUserSession";

export function useAdminIsolation(requiredRole: UserRole = "administrador") {
  const { status, principal, invalidateSession } = useUserSession();

  const identityKey = useMemo(() => {
    if (status !== "authenticated" || !principal) {
      return `state:${status}`;
    }
    const sortedRoles = [...principal.roles].sort().join(",");
    return `user:${principal.usuarioId}:${sortedRoles}`;
  }, [status, principal]);

  const generationRef = useRef(0);
  const identityKeyRef = useRef(identityKey);
  const controllersRef = useRef<Set<AbortController>>(new Set());

  useEffect(() => {
    identityKeyRef.current = identityKey;
    generationRef.current += 1;
    for (const controller of controllersRef.current) {
      controller.abort();
    }
    controllersRef.current.clear();
  }, [identityKey]);

  const isAuthorized = useMemo(() => {
    if (status !== "authenticated" || !principal) return false;
    return principal.roles.includes(requiredRole);
  }, [status, principal, requiredRole]);

  const beginRequest = useCallback(() => {
    const controller = new AbortController();
    controllersRef.current.add(controller);
    const generation = generationRef.current;
    const keySnapshot = identityKeyRef.current;
    return {
      signal: controller.signal,
      isCurrent: () => generation === generationRef.current && keySnapshot === identityKeyRef.current,
      finish: () => {
        controllersRef.current.delete(controller);
      },
    };
  }, []);

  const handleAuthError = useCallback(
    (error: unknown, isCurrent: () => boolean) => {
      if (!isCurrent()) return false;
      if (error instanceof ApiError && error.status === 401) {
        invalidateSession();
        return true;
      }
      return false;
    },
    [invalidateSession],
  );

  return {
    status,
    principal,
    identityKey,
    isAuthorized,
    operationsSuspended: status === "logout_uncertain" || status === "ended" || status === "unavailable",
    beginRequest,
    handleAuthError,
  };
}
