import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "../../../shared/api/httpClient";
import {
  fetchUserSession,
  loginUser,
  logoutUser,
  probeRegistrationAvailability,
  type CredentialsPayload,
} from "../api/usuarios.api";
import type {
  AuthStatus,
  RegistrationAvailability,
  SessionNoticeReason,
  UserPrincipal,
} from "../types/session";

type AuthContextValue = {
  status: AuthStatus;
  principal?: UserPrincipal;
  notice: SessionNoticeReason;
  registrationAvailability: RegistrationAvailability;
  mutating: boolean;
  login: (payload: CredentialsPayload) => Promise<UserPrincipal>;
  logout: () => Promise<boolean>;
  refreshSession: () => Promise<AuthStatus>;
  recheckRegistration: () => Promise<void>;
  markRegistrationDisabled: () => void;
  invalidateSession: () => void;
  clearNotice: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [principal, setPrincipal] = useState<UserPrincipal>();
  const [notice, setNotice] = useState<SessionNoticeReason>("none");
  const [registrationAvailability, setRegistrationAvailability] =
    useState<RegistrationAvailability>("loading");
  const [mutating, setMutating] = useState(false);

  const generationRef = useRef(0);
  const mutationLockRef = useRef(false);
  const sessionAbortRef = useRef<AbortController | null>(null);
  const probeAbortRef = useRef<AbortController | null>(null);

  const recheckRegistration = useCallback(async () => {
    probeAbortRef.current?.abort();
    const controller = new AbortController();
    probeAbortRef.current = controller;
    setRegistrationAvailability("loading");
    const next = await probeRegistrationAvailability(controller.signal);
    if (!controller.signal.aborted) {
      setRegistrationAvailability(next);
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<AuthStatus> => {
    sessionAbortRef.current?.abort();
    const controller = new AbortController();
    sessionAbortRef.current = controller;
    const opGen = ++generationRef.current;

    try {
      const nextPrincipal = await fetchUserSession(controller.signal);
      if (controller.signal.aborted || opGen !== generationRef.current) {
        return "loading";
      }
      setPrincipal(nextPrincipal);
      setStatus("authenticated");
      setNotice("none");
      return "authenticated";
    } catch (error) {
      if (controller.signal.aborted || opGen !== generationRef.current) {
        return "loading";
      }
      if (error instanceof ApiError && error.status === 401) {
        setPrincipal(undefined);
        setStatus("anonymous");
        return "anonymous";
      }
      setPrincipal(undefined);
      setStatus("unavailable");
      return "unavailable";
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    void recheckRegistration();
    return () => {
      generationRef.current += 1;
      sessionAbortRef.current?.abort();
      probeAbortRef.current?.abort();
    };
  }, [refreshSession, recheckRegistration]);

  const login = useCallback(async (payload: CredentialsPayload): Promise<UserPrincipal> => {
    if (mutationLockRef.current) {
      throw new Error("Operación de sesión en curso.");
    }
    mutationLockRef.current = true;
    setMutating(true);
    sessionAbortRef.current?.abort();
    const opGen = ++generationRef.current;
    const controller = new AbortController();
    sessionAbortRef.current = controller;

    try {
      const nextPrincipal = await loginUser(payload, controller.signal);
      if (opGen !== generationRef.current) {
        throw new Error("Respuesta de inicio de sesión descartada por cambio de estado.");
      }
      setPrincipal(nextPrincipal);
      setStatus("authenticated");
      setNotice("none");
      return nextPrincipal;
    } finally {
      if (opGen === generationRef.current) {
        sessionAbortRef.current = null;
      }
      mutationLockRef.current = false;
      setMutating(false);
    }
  }, []);

  const logout = useCallback(async (): Promise<boolean> => {
    if (mutationLockRef.current) return false;
    mutationLockRef.current = true;
    setMutating(true);
    sessionAbortRef.current?.abort();
    const opGen = ++generationRef.current;
    const controller = new AbortController();
    sessionAbortRef.current = controller;

    try {
      await logoutUser(controller.signal);
      if (opGen !== generationRef.current) return false;
      setPrincipal(undefined);
      setStatus("ended");
      setNotice("ended");
      return true;
    } catch {
      if (opGen !== generationRef.current) return false;
      // Ante 503 o fallo de red: ocultar datos privados inmediatamente, suspender operaciones y no afirmar revocación
      setPrincipal(undefined);
      setStatus("logout_uncertain");
      setNotice("logout_uncertain");
      return false;
    } finally {
      if (opGen === generationRef.current) {
        sessionAbortRef.current = null;
      }
      mutationLockRef.current = false;
      setMutating(false);
    }
  }, []);

  const invalidateSession = useCallback(() => {
    generationRef.current += 1;
    sessionAbortRef.current?.abort();
    setPrincipal(undefined);
    setStatus("ended");
    setNotice("expired");
  }, []);

  const markRegistrationDisabled = useCallback(() => {
    probeAbortRef.current?.abort();
    setRegistrationAvailability("disabled");
  }, []);

  const clearNotice = useCallback(() => {
    setNotice("none");
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        principal,
        notice,
        registrationAvailability,
        mutating,
        login,
        logout,
        refreshSession,
        recheckRegistration,
        markRegistrationDisabled,
        invalidateSession,
        clearNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useUserSession(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useUserSession debe usarse dentro de AuthProvider.");
  }
  return ctx;
}
