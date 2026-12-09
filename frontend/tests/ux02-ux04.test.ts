import test from "node:test";
import assert from "node:assert/strict";
import {
  clearAllOwnerEstablishmentStorage,
  formatEstablishmentOptionLabel,
  formatOwnerEstadoLabel,
  isSingleCompleteCollection,
  readStoredEstablishmentId,
  resolveEstablishmentSwitchTarget,
  resolveInitialEstablishmentSelection,
  upsertOwnerEstablishment,
  writeStoredEstablishmentId,
} from "../src/modules/establecimientos/utils/ownerEstablishmentContextState";
import type { M02Navegacion, M02Propia } from "../src/modules/establecimientos/types/establecimiento.https";

function makeEst(overrides: Partial<M02Propia> = {}): M02Propia {
  return {
    establecimientoId: "11111111-1111-4111-8111-111111111111",
    nombrePublico: "Complejo Huamanga",
    categoria: "cancha",
    ubicacion: {
      distrito: "ayacucho",
      direccionCivil: "Av. Mariscal Cáceres 120",
    },
    estadoPublicacion: "publicado",
    ...overrides,
  };
}

function makeNav(overrides: Partial<M02Navegacion> = {}): M02Navegacion {
  return {
    limite: 20,
    desplazamiento: 0,
    hayMas: false,
    siguienteDesplazamiento: null,
    limiteNavegacionAlcanzado: false,
    ...overrides,
  };
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test("resolución 0, 1 y múltiples establecimientos respeta colección completa y precedencia de URL", () => {
  const estA = makeEst({ establecimientoId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", nombrePublico: "Cancha A" });
  const estB = makeEst({ establecimientoId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", nombrePublico: "Karaoke B", categoria: "karaoke" });

  // 0 establecimientos
  assert.equal(
    resolveInitialEstablishmentSelection({ items: [], navigation: makeNav(), urlEstId: null, storedEstId: null }),
    null,
  );

  // 1 establecimiento completo -> autoselección
  assert.equal(isSingleCompleteCollection([estA], makeNav()), true);
  assert.equal(
    resolveInitialEstablishmentSelection({ items: [estA], navigation: makeNav(), urlEstId: null, storedEstId: null }),
    estA.establecimientoId,
  );

  // Página parcial (hayMas: true) con 1 item -> NO autoseleccionar
  assert.equal(isSingleCompleteCollection([estA], makeNav({ hayMas: true, siguienteDesplazamiento: 1 })), false);
  assert.equal(
    resolveInitialEstablishmentSelection({
      items: [estA],
      navigation: makeNav({ hayMas: true, siguienteDesplazamiento: 1 }),
      urlEstId: null,
      storedEstId: null,
    }),
    null,
  );

  // Múltiples establecimientos: URL prevalece sobre storedEstId
  assert.equal(
    resolveInitialEstablishmentSelection({
      items: [estA, estB],
      navigation: makeNav(),
      urlEstId: estB.establecimientoId,
      storedEstId: estA.establecimientoId,
    }),
    estB.establecimientoId,
  );
});

test("continuidad de navegación entre las 6 secciones y compatibilidad de categoría cancha", () => {
  const cancha = makeEst({ establecimientoId: "est-cancha-1", categoria: "cancha", estadoPublicacion: "publicado" });
  const salon = makeEst({ establecimientoId: "est-salon-1", categoria: "salon", estadoPublicacion: "borrador" });

  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/recursos", salon), "/cuenta/establecimientos/est-salon-1/recursos");
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/espacio", salon), "/cuenta/establecimientos/est-salon-1/espacio");
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/ocupaciones", salon), "/cuenta/establecimientos/est-salon-1/ocupaciones");

  // Horarios de atención solo para cancha
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/disponibilidad", cancha), "/cuenta/establecimientos/est-cancha-1/disponibilidad");
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/disponibilidad", salon), "/cuenta/disponibilidad");

  // Edición solo si nuevo destino está en borrador
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/editar", salon), "/cuenta/establecimientos/est-salon-1/editar");
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos/old/editar", cancha), "/cuenta/establecimientos/est-cancha-1");

  // Resumen se mantiene en resumen
  assert.equal(resolveEstablishmentSwitchTarget("/cuenta/establecimientos", cancha), "/cuenta/establecimientos");
});

test("desambiguación de negocios con nombres iguales sin exponer UUIDs", () => {
  const est1 = makeEst({
    establecimientoId: "uuid-secret-1111",
    nombrePublico: "El Golazo",
    categoria: "cancha",
    ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. Asamblea 101" },
  });
  const est2 = makeEst({
    establecimientoId: "uuid-secret-2222",
    nombrePublico: "El Golazo",
    categoria: "cancha",
    ubicacion: { distrito: "ayacucho", direccionCivil: "Av. Independencia 450" },
  });

  const label1 = formatEstablishmentOptionLabel(est1, [est1, est2]);
  const label2 = formatEstablishmentOptionLabel(est2, [est1, est2]);

  assert.notEqual(label1, label2);
  assert.match(label1, /Jr\. Asamblea 101/);
  assert.match(label2, /Av\. Independencia 450/);
  assert.equal(label1.includes("uuid-secret"), false);
  assert.equal(label2.includes("uuid-secret"), false);
});

test("aislamiento de identidad y limpieza completa de sessionStorage", () => {
  const storage = createMemoryStorage();
  const idUser1 = "user:owner-1:propietario";
  const idUser2 = "user:owner-2:propietario";

  writeStoredEstablishmentId(idUser1, "est-1", storage);
  writeStoredEstablishmentId(idUser2, "est-2", storage);

  assert.equal(readStoredEstablishmentId(idUser1, storage), "est-1");
  assert.equal(readStoredEstablishmentId(idUser2, storage), "est-2");
  assert.equal(readStoredEstablishmentId("state:anonymous", storage), null);

  clearAllOwnerEstablishmentStorage(storage);
  assert.equal(readStoredEstablishmentId(idUser1, storage), null);
  assert.equal(readStoredEstablishmentId(idUser2, storage), null);
});

test("estados reales del backend y upsert tras alta o edición", () => {
  assert.equal(formatOwnerEstadoLabel("borrador"), "Borrador");
  assert.equal(formatOwnerEstadoLabel("publicado"), "Publicado");
  assert.equal(formatOwnerEstadoLabel("retirado"), "Retirado");

  const est1 = makeEst({ establecimientoId: "est-1", nombrePublico: "Inicial" });
  const created = makeEst({ establecimientoId: "est-2", nombrePublico: "Nuevo" });
  const afterCreate = upsertOwnerEstablishment([est1], created);
  assert.equal(afterCreate.length, 2);
  assert.equal(afterCreate[0].establecimientoId, "est-2");

  const updated = makeEst({ establecimientoId: "est-1", nombrePublico: "Actualizado" });
  const afterUpdate = upsertOwnerEstablishment(afterCreate, updated);
  assert.equal(afterUpdate.length, 2);
  assert.equal(afterUpdate.find((e) => e.establecimientoId === "est-1")?.nombrePublico, "Actualizado");
});
