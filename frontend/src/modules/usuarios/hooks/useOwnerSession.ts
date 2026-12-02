import { useCallback, useRef, useState } from "react";
import type { OwnerSessionState } from "../types/session";

/**
 * Estado y comportamiento de sesión temporal del propietario en memoria.
 * No persiste credenciales en storage ni implementa autenticación definitiva.
 */
export function useOwnerSession() {
  const [session, setSession] = useState<OwnerSessionState>();
  const [expired, setExpired] = useState(false);
  const generationRef = useRef(0);

  const startSession = useCallback((rawBearer: string): boolean => {
    const bearer = rawBearer.trim();
    if (!bearer || /\s/.test(bearer)) return false;
    setExpired(false);
    setSession({ bearer, generation: ++generationRef.current });
    return true;
  }, []);

  const clearSession = useCallback((reason: boolean, currentGeneration: number) => {
    if (currentGeneration !== generationRef.current) return;
    generationRef.current++;
    setSession(undefined);
    setExpired(reason);
  }, []);

  return {
    session,
    expired,
    startSession,
    clearSession,
  };
}
