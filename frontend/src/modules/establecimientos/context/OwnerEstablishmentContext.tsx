import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { getOwnerEstablishmentHttps, listOwnerEstablishmentsHttps } from "../api/establecimientos.https.api";
import { useIdentityIsolation } from "../hooks/useIdentityIsolation";
import { isValidEstablishmentId, type M02Navegacion, type M02Propia } from "../types/establecimiento.https";
import {
  clearAllOwnerEstablishmentStorage,
  readStoredEstablishmentId,
  resolveInitialEstablishmentSelection,
  upsertOwnerEstablishment,
  writeStoredEstablishmentId,
} from "../utils/ownerEstablishmentContextState";

const CONTEXT_PAGE_LIMIT = 20;

export interface OwnerEstablishmentContextValue {
  status: ReturnType<typeof useIdentityIsolation>["status"];
  isAuthorized: boolean;
  operationsSuspended: boolean;
  items: M02Propia[];
  navigation: M02Navegacion | null;
  loading: boolean;
  loadingMore: boolean;
  errorMsg?: string;
  forbidden: boolean;
  selectedId: string | null;
  selectedEstablishment: M02Propia | null;
  selectEstablishment: (establecimientoId: string | null) => void;
  upsertEstablishment: (item: M02Propia, select?: boolean) => void;
  reload: () => void;
  loadMore: () => void;
  hasUnsavedChanges: boolean;
  setUnsavedChanges: (source: string, dirty: boolean) => void;
  pendingNavigation: { to: string; action: (to: string) => void } | null;
  requestGuardedNavigate: (to: string, action: (to: string) => void) => void;
  confirmPendingNavigation: () => void;
  cancelPendingNavigation: () => void;
}

const OwnerEstablishmentContext = createContext<OwnerEstablishmentContextValue | null>(null);

function getSessionStorageSafe(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function OwnerEstablishmentProvider({
  urlEstId,
  children,
}: {
  urlEstId?: string | null;
  children: ReactNode;
}) {
  const {
    status,
    identityKey,
    isAuthorized,
    operationsSuspended,
    beginRequest,
    handleAuthError,
  } = useIdentityIsolation("propietario");

  const [items, setItems] = useState<M02Propia[]>([]);
  const [extraItem, setExtraItem] = useState<M02Propia | null>(null);
  const [navigation, setNavigation] = useState<M02Navegacion | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>();
  const [forbidden, setForbidden] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const dirtySourcesRef = useRef<Set<string>>(new Set());
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [pendingNavigation, setPendingNavigation] = useState<{ to: string; action: (to: string) => void } | null>(null);

  const prevIdentityRef = useRef<string>(identityKey);

  // Limpiar estado y almacenamiento ante cambio de identidad o sesión no autenticada
  useEffect(() => {
    const identityChanged = prevIdentityRef.current !== identityKey;
    prevIdentityRef.current = identityKey;

    if (identityChanged || status !== "authenticated" || !isAuthorized || operationsSuspended) {
      setItems([]);
      setExtraItem(null);
      setNavigation(null);
      setSelectedId(null);
      setErrorMsg(undefined);
      setForbidden(false);
      dirtySourcesRef.current.clear();
      setHasUnsavedChanges(false);
      setPendingNavigation(null);

      if (status !== "loading") {
        clearAllOwnerEstablishmentStorage(getSessionStorageSafe());
      }
    }
  }, [identityKey, status, isAuthorized, operationsSuspended]);

  // Cargar colección inicial del propietario
  useEffect(() => {
    if (status === "loading") {
      setLoading(true);
      return;
    }
    if (!isAuthorized || operationsSuspended || status !== "authenticated") {
      setLoading(false);
      return;
    }

    const req = beginRequest();
    setLoading(true);
    setErrorMsg(undefined);
    setForbidden(false);

    listOwnerEstablishmentsHttps({ limite: CONTEXT_PAGE_LIMIT, desplazamiento: 0 }, req.signal)
      .then((res) => {
        if (!req.isCurrent()) return;
        setItems(res.establecimientos);
        setNavigation(res.navegacion);
        setLoading(false);

        const storedId = readStoredEstablishmentId(identityKey, getSessionStorageSafe());
        const resolved = resolveInitialEstablishmentSelection({
          items: res.establecimientos,
          navigation: res.navegacion,
          urlEstId,
          storedEstId: storedId,
        });
        setSelectedId((prev) => {
          const next = urlEstId && isValidEstablishmentId(urlEstId) ? urlEstId : prev ?? resolved;
          if (next && !urlEstId) {
            writeStoredEstablishmentId(identityKey, next, getSessionStorageSafe());
          }
          return next;
        });
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoading(false);
        if (handleAuthError(err, req.isCurrent)) return;
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        } else {
          setErrorMsg("No pudimos cargar tus establecimientos.");
        }
      })
      .finally(() => {
        req.finish();
      });
  }, [status, isAuthorized, operationsSuspended, identityKey, reloadTick, beginRequest, handleAuthError]);

  // Sincronizar URL -> selección activa (soporta deep-link, recarga y popstate atrás/adelante)
  useEffect(() => {
    if (status !== "authenticated" || !isAuthorized || operationsSuspended) return;
    if (!urlEstId || !isValidEstablishmentId(urlEstId)) return;

    const inList = items.some((it) => it.establecimientoId === urlEstId);
    const matchesExtra = extraItem?.establecimientoId === urlEstId;

    if (inList || matchesExtra) {
      setSelectedId(urlEstId);
      writeStoredEstablishmentId(identityKey, urlEstId, getSessionStorageSafe());
      return;
    }

    if (loading) return;

    // Si el establecimiento está fuera de la primera página o vino por enlace directo, validarlo vía backend
    const req = beginRequest();
    getOwnerEstablishmentHttps(urlEstId, req.signal)
      .then((item) => {
        if (!req.isCurrent()) return;
        setExtraItem(item);
        setSelectedId(item.establecimientoId);
        writeStoredEstablishmentId(identityKey, item.establecimientoId, getSessionStorageSafe());
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        if (handleAuthError(err, req.isCurrent)) return;
        // Si es 404/400 (ajeno o inexistente), no contaminar el selector
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setExtraItem(null);
        }
      })
      .finally(() => {
        req.finish();
      });
  }, [urlEstId, items, extraItem, loading, status, isAuthorized, operationsSuspended, identityKey, beginRequest, handleAuthError]);

  const allKnownItems = useMemo(() => {
    if (!extraItem) return items;
    if (items.some((it) => it.establecimientoId === extraItem.establecimientoId)) return items;
    return [extraItem, ...items];
  }, [items, extraItem]);

  const selectedEstablishment = useMemo(() => {
    if (!selectedId) return null;
    return allKnownItems.find((it) => it.establecimientoId === selectedId) ?? null;
  }, [allKnownItems, selectedId]);

  const selectEstablishment = useCallback(
    (establecimientoId: string | null) => {
      if (establecimientoId && !isValidEstablishmentId(establecimientoId)) return;
      setSelectedId(establecimientoId);
      writeStoredEstablishmentId(identityKey, establecimientoId, getSessionStorageSafe());
    },
    [identityKey],
  );

  const upsertEstablishment = useCallback(
    (item: M02Propia, select = true) => {
      setItems((prev) => upsertOwnerEstablishment(prev, item));
      setExtraItem((prev) => (prev?.establecimientoId === item.establecimientoId ? item : prev));
      if (select) {
        setSelectedId(item.establecimientoId);
        writeStoredEstablishmentId(identityKey, item.establecimientoId, getSessionStorageSafe());
      }
    },
    [identityKey],
  );

  const reload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const loadMore = useCallback(() => {
    if (!navigation?.hayMas || navigation.siguienteDesplazamiento === null || loadingMore) return;
    if (status !== "authenticated" || !isAuthorized || operationsSuspended) return;

    const req = beginRequest();
    setLoadingMore(true);

    listOwnerEstablishmentsHttps(
      { limite: CONTEXT_PAGE_LIMIT, desplazamiento: navigation.siguienteDesplazamiento },
      req.signal,
    )
      .then((res) => {
        if (!req.isCurrent()) return;
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.establecimientoId));
          const merged = [...prev];
          for (const item of res.establecimientos) {
            if (!seen.has(item.establecimientoId)) {
              seen.add(item.establecimientoId);
              merged.push(item);
            }
          }
          return merged;
        });
        setNavigation(res.navegacion);
        setLoadingMore(false);
      })
      .catch((err) => {
        if (!req.isCurrent()) return;
        setLoadingMore(false);
        handleAuthError(err, req.isCurrent);
      })
      .finally(() => {
        req.finish();
      });
  }, [navigation, loadingMore, status, isAuthorized, operationsSuspended, beginRequest, handleAuthError]);

  const setUnsavedChanges = useCallback((source: string, dirty: boolean) => {
    const prevSize = dirtySourcesRef.current.size;
    if (dirty) {
      dirtySourcesRef.current.add(source);
    } else {
      dirtySourcesRef.current.delete(source);
    }
    const nextSize = dirtySourcesRef.current.size;
    if ((prevSize > 0) !== (nextSize > 0)) {
      setHasUnsavedChanges(nextSize > 0);
    }
  }, []);

  const requestGuardedNavigate = useCallback(
    (to: string, action: (target: string) => void) => {
      if (dirtySourcesRef.current.size > 0) {
        setPendingNavigation({ to, action });
        return;
      }
      action(to);
    },
    [],
  );

  const confirmPendingNavigation = useCallback(() => {
    if (!pendingNavigation) return;
    const { to, action } = pendingNavigation;
    dirtySourcesRef.current.clear();
    setHasUnsavedChanges(false);
    setPendingNavigation(null);
    action(to);
  }, [pendingNavigation]);

  const cancelPendingNavigation = useCallback(() => {
    setPendingNavigation(null);
  }, []);

  const value = useMemo<OwnerEstablishmentContextValue>(
    () => ({
      status,
      isAuthorized,
      operationsSuspended,
      items: allKnownItems,
      navigation,
      loading,
      loadingMore,
      errorMsg,
      forbidden,
      selectedId,
      selectedEstablishment,
      selectEstablishment,
      upsertEstablishment,
      reload,
      loadMore,
      hasUnsavedChanges,
      setUnsavedChanges,
      pendingNavigation,
      requestGuardedNavigate,
      confirmPendingNavigation,
      cancelPendingNavigation,
    }),
    [
      status,
      isAuthorized,
      operationsSuspended,
      allKnownItems,
      navigation,
      loading,
      loadingMore,
      errorMsg,
      forbidden,
      selectedId,
      selectedEstablishment,
      selectEstablishment,
      upsertEstablishment,
      reload,
      loadMore,
      hasUnsavedChanges,
      setUnsavedChanges,
      pendingNavigation,
      requestGuardedNavigate,
      confirmPendingNavigation,
      cancelPendingNavigation,
    ],
  );

  return <OwnerEstablishmentContext.Provider value={value}>{children}</OwnerEstablishmentContext.Provider>;
}

export function useOwnerEstablishmentContext(): OwnerEstablishmentContextValue {
  const ctx = useContext(OwnerEstablishmentContext);
  if (!ctx) {
    throw new Error("useOwnerEstablishmentContext debe usarse dentro de OwnerEstablishmentProvider");
  }
  return ctx;
}

export function useOptionalOwnerEstablishmentContext(): OwnerEstablishmentContextValue | null {
  return useContext(OwnerEstablishmentContext);
}
