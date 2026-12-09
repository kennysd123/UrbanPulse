import {
  formatM02Categoria,
  formatM02Distrito,
  isValidEstablishmentId,
  type M02Navegacion,
  type M02Propia,
} from "../types/establecimiento.https";

export const OWNER_EST_STORAGE_PREFIX = "urbanpulse:owner-est:";

export function buildOwnerEstablishmentStorageKey(identityKey: string): string {
  return `${OWNER_EST_STORAGE_PREFIX}${identityKey}`;
}

export function readStoredEstablishmentId(identityKey: string, storage?: Pick<Storage, "getItem"> | null): string | null {
  if (!storage || !identityKey.startsWith("user:")) return null;
  try {
    const raw = storage.getItem(buildOwnerEstablishmentStorageKey(identityKey));
    return raw && isValidEstablishmentId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredEstablishmentId(
  identityKey: string,
  establecimientoId: string | null,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
): void {
  if (!storage || !identityKey.startsWith("user:")) return;
  try {
    const key = buildOwnerEstablishmentStorageKey(identityKey);
    if (establecimientoId && isValidEstablishmentId(establecimientoId)) {
      storage.setItem(key, establecimientoId);
    } else {
      storage.removeItem(key);
    }
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

export function clearAllOwnerEstablishmentStorage(storage?: Pick<Storage, "length" | "key" | "removeItem"> | null): void {
  if (!storage) return;
  try {
    const toDelete: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(OWNER_EST_STORAGE_PREFIX)) {
        toDelete.push(k);
      }
    }
    for (const k of toDelete) {
      storage.removeItem(k);
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function isSingleCompleteCollection(items: M02Propia[], navigation: M02Navegacion | null): boolean {
  return Boolean(
    navigation &&
      navigation.desplazamiento === 0 &&
      !navigation.hayMas &&
      !navigation.limiteNavegacionAlcanzado &&
      items.length === 1,
  );
}

export function resolveInitialEstablishmentSelection(params: {
  items: M02Propia[];
  navigation: M02Navegacion | null;
  urlEstId?: string | null;
  storedEstId?: string | null;
}): string | null {
  const { items, navigation, urlEstId, storedEstId } = params;

  if (urlEstId && isValidEstablishmentId(urlEstId)) {
    return urlEstId;
  }

  if (storedEstId && isValidEstablishmentId(storedEstId)) {
    const found = items.some((item) => item.establecimientoId === storedEstId);
    if (found || navigation?.hayMas) {
      return storedEstId;
    }
  }

  if (isSingleCompleteCollection(items, navigation)) {
    return items[0].establecimientoId;
  }

  return null;
}

export function resolveEstablishmentSwitchTarget(currentPath: string, nextEst: M02Propia): string {
  const encodedId = encodeURIComponent(nextEst.establecimientoId);
  const cleanPath = currentPath.split("?")[0].replace(/\/+$/, "") || "/";

  if (
    cleanPath === "/cuenta/recursos" ||
    /^\/cuenta\/establecimientos\/[^/]+\/recursos(?:\/|$)/.test(cleanPath)
  ) {
    return `/cuenta/establecimientos/${encodedId}/recursos`;
  }

  if (
    cleanPath === "/cuenta/disponibilidad" ||
    /^\/cuenta\/establecimientos\/[^/]+\/disponibilidad(?:\/|$)/.test(cleanPath)
  ) {
    return nextEst.categoria === "cancha"
      ? `/cuenta/establecimientos/${encodedId}/disponibilidad`
      : "/cuenta/disponibilidad";
  }

  if (
    cleanPath === "/cuenta/espacio" ||
    /^\/cuenta\/establecimientos\/[^/]+\/espacio$/.test(cleanPath)
  ) {
    return `/cuenta/establecimientos/${encodedId}/espacio`;
  }

  if (
    cleanPath === "/cuenta/ocupaciones" ||
    /^\/cuenta\/establecimientos\/[^/]+\/ocupaciones$/.test(cleanPath)
  ) {
    return `/cuenta/establecimientos/${encodedId}/ocupaciones`;
  }

  if (
    cleanPath === "/cuenta/reservas-gras" ||
    /^\/cuenta\/establecimientos\/[^/]+\/reservas-gras$/.test(cleanPath)
  ) {
    return nextEst.categoria === "cancha"
      ? `/cuenta/establecimientos/${encodedId}/reservas-gras`
      : "/cuenta/reservas-gras";
  }

  if (/^\/cuenta\/establecimientos\/[^/]+\/editar$/.test(cleanPath)) {
    return nextEst.estadoPublicacion === "borrador"
      ? `/cuenta/establecimientos/${encodedId}/editar`
      : `/cuenta/establecimientos/${encodedId}`;
  }

  if (
    cleanPath !== "/cuenta/establecimientos" &&
    cleanPath !== "/cuenta/establecimientos/nuevo" &&
    /^\/cuenta\/establecimientos\/[^/]+$/.test(cleanPath)
  ) {
    return `/cuenta/establecimientos/${encodedId}`;
  }

  return cleanPath;
}

export function formatEstablishmentOptionLabel(item: M02Propia, allItems: M02Propia[]): string {
  const base = `${item.nombrePublico} · ${formatM02Categoria(item.categoria)} · ${formatM02Distrito(item.ubicacion.distrito)}`;
  const hasSameBase = allItems.some(
    (other) =>
      other.establecimientoId !== item.establecimientoId &&
      other.nombrePublico.trim().toLowerCase() === item.nombrePublico.trim().toLowerCase() &&
      other.categoria === item.categoria &&
      other.ubicacion.distrito === item.ubicacion.distrito,
  );
  if (hasSameBase && item.ubicacion.direccionCivil.trim()) {
    return `${base} (${item.ubicacion.direccionCivil.trim()})`;
  }
  return base;
}

export function formatOwnerEstadoLabel(estado: M02Propia["estadoPublicacion"]): string {
  switch (estado) {
    case "publicado":
      return "Publicado";
    case "retirado":
      return "Retirado";
    case "borrador":
    default:
      return "Borrador";
  }
}

export function upsertOwnerEstablishment(items: M02Propia[], next: M02Propia): M02Propia[] {
  const index = items.findIndex((item) => item.establecimientoId === next.establecimientoId);
  if (index === -1) {
    return [next, ...items];
  }
  const copy = [...items];
  copy[index] = next;
  return copy;
}
