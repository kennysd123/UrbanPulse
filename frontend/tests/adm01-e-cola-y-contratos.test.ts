import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyMultimediaError,
  deleteOwnerPhotoHttps,
  getOwnerGalleryHttps,
  organizeOwnerGalleryHttps,
  uploadOwnerPhotoHttps,
} from "../src/modules/establecimientos/api/multimedia.https.api";
import {
  limitesGaleriaPorDefecto,
  MultimediaHttpError,
  type M02Fotografia,
  type M02Galeria,
} from "../src/modules/establecimientos/types/multimedia.https";
import {
  ejecutarColaFotografiasBorrador,
  eliminarArchivoBorrador,
  mapearFotosPorRecursosCreados,
  marcarPortadaBorrador,
  prepararArchivosBorrador,
  reordenarArchivosBorrador,
  revocarUrlsBorrador,
  validarArchivoFotografiaCliente,
} from "../src/modules/establecimientos/utils/multimediaQueue";

function stubFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = handler as typeof fetch;
  return {
    restore() {
      globalThis.fetch = prevFetch;
    },
  };
}

function makeFakeFile(name: string, type: string, size: number): File {
  const bytes = new Uint8Array(size);
  return new File([bytes], name, { type });
}

function makePhoto(id: string, orden: number, portada = false): M02Fotografia {
  return {
    fotografiaId: id,
    orden,
    portada,
    ancho: 1200,
    alto: 800,
    bytes: 120_000,
    miniatura: { ancho: 480, alto: 320, bytes: 24_000 },
    creadaEn: "2026-12-12T15:00:00.000Z",
    urls: {
      principal: `/api/v1/establecimientos/est-1/fotografias/${id}/principal`,
      miniatura: `/api/v1/establecimientos/est-1/fotografias/${id}/miniatura`,
    },
  };
}

function makeGallery(fotos: M02Fotografia[], max = 10, habilitada = true): M02Galeria {
  return {
    entidad: max === 10 ? "establecimiento" : "recurso",
    establecimientoId: "est-1",
    ...(max === 5 ? { recursoId: "rec-1" } : {}),
    habilitada,
    limites: limitesGaleriaPorDefecto(max === 10 ? "establecimiento" : "recurso"),
    cargasEnCurso: 0,
    fotografias: fotos.map((f) => ({ ...f, contenidoDisponible: true })),
  };
}

test("ADM01-E validación previa de archivos, límites dinámicos 10/5 y revocación de object URLs", () => {
  const limitesEst = limitesGaleriaPorDefecto("establecimiento");
  const limitesRec = limitesGaleriaPorDefecto("recurso");
  assert.equal(limitesEst.maximoFotografias, 10);
  assert.equal(limitesRec.maximoFotografias, 5);

  assert.match(validarArchivoFotografiaCliente(makeFakeFile("vacio.jpg", "image/jpeg", 0), limitesEst) ?? "", /vacío/i);
  assert.match(
    validarArchivoFotografiaCliente(makeFakeFile("grande.jpg", "image/jpeg", 5 * 1024 * 1024 + 1), limitesEst) ?? "",
    /tamaño máximo/i,
  );
  assert.match(
    validarArchivoFotografiaCliente(makeFakeFile("doc.pdf", "application/pdf", 1024), limitesEst) ?? "",
    /JPG, PNG o WebP/i,
  );
  assert.equal(validarArchivoFotografiaCliente(makeFakeFile("ok.webp", "image/webp", 2048), limitesEst), undefined);

  const createdUrls: string[] = [];
  const revokedUrls: string[] = [];
  let seq = 1;
  const makeUrl = () => {
    const url = `blob:test-${seq++}`;
    createdUrls.push(url);
    return url;
  };
  const revokeUrl = (url: string) => revokedUrls.push(url);

  // Al intentar añadir 6 archivos válidos a un recurso (máx 5), descarta 1 por cupo y conserva 5
  const seisArchivos = Array.from({ length: 6 }, (_, i) => makeFakeFile(`f${i + 1}.jpg`, "image/jpeg", 1024));
  const prep = prepararArchivosBorrador({
    existentes: [],
    nuevos: seisArchivos,
    limites: limitesRec,
    createObjectUrl: makeUrl,
  });
  assert.equal(prep.items.length, 5);
  assert.equal(prep.descartadosPorCupo, 1);
  assert.equal(prep.items[0].portada, true);
  assert.equal(createdUrls.length, 5);

  // Reordenamiento y cambio de portada en memoria
  const moved = reordenarArchivosBorrador(prep.items, 0, 2);
  assert.equal(moved[2].localId, prep.items[0].localId);
  const conNuevaPortada = marcarPortadaBorrador(moved, moved[1].localId);
  assert.equal(conNuevaPortada.filter((i) => i.portada).length, 1);
  assert.equal(conNuevaPortada[1].portada, true);

  // Quitar la portada designa otra válida y revoca su object URL
  const targetId = conNuevaPortada[1].localId;
  const expectedRevoked = conNuevaPortada[1].previewUrl;
  const trasEliminar = eliminarArchivoBorrador(conNuevaPortada, targetId, revokeUrl);
  assert.deepEqual(revokedUrls, [expectedRevoked]);
  assert.equal(trasEliminar.length, 4);
  assert.equal(trasEliminar.filter((i) => i.portada).length, 1);

  revocarUrlsBorrador(trasEliminar, revokeUrl);
  assert.equal(revokedUrls.length, 5);
});

test("ADM01-E cliente HTTP multimedia: multipart con único campo `archivo`, DELETE sin cuerpo y PATCH con orden completo", async () => {
  const calls: Array<{ url: string; method: string; body: unknown; headers: Record<string, string> }> = [];
  const sampleGallery = makeGallery([makePhoto("foto-1", 1, true), makePhoto("foto-2", 2, false)]);

  const env = stubFetch(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const headers: Record<string, string> = {};
    if (init?.headers && !(init.headers instanceof Headers)) {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
        headers[k.toLowerCase()] = v;
      }
    }
    calls.push({ url, method, body: init?.body, headers });

    if (method === "POST") {
      assert.ok(init?.body instanceof FormData, "POST debe usar FormData");
      const entries = Array.from((init.body as FormData).entries());
      assert.equal(entries.length, 1, "El backend exige una única parte en multipart/form-data");
      assert.equal(entries[0][0], "archivo");
      return new Response(JSON.stringify({ fotografia: makePhoto("foto-3", 3, false) }), { status: 201 });
    }
    if (method === "DELETE" || method === "GET") {
      assert.equal(init?.body, undefined, `${method} no debe enviar cuerpo`);
      assert.ok(!url.includes("?"), `${method} de galerías no debe enviar query string`);
      return new Response(JSON.stringify(sampleGallery), { status: 200 });
    }
    if (method === "PATCH") {
      assert.match(headers["content-type"] ?? "", /^application\/json/);
      return new Response(JSON.stringify(sampleGallery), { status: 200 });
    }
    return new Response("{}", { status: 500 });
  });

  try {
    const ref = { entidad: "establecimiento" as const, establecimientoId: "est-1" };
    await getOwnerGalleryHttps(ref);
    await uploadOwnerPhotoHttps(ref, makeFakeFile("frente.jpg", "image/jpeg", 2048), {
      idempotencyKey: "clave_idempotente_123456",
    });
    await organizeOwnerGalleryHttps(ref, { orden: ["foto-2", "foto-1"], portadaId: "foto-2" });
    await deleteOwnerPhotoHttps(ref, "foto-1");

    assert.equal(calls.length, 4);
    assert.equal(calls[1].headers["idempotency-key"], "clave_idempotente_123456");
    assert.equal(calls[2].body, JSON.stringify({ orden: ["foto-2", "foto-1"], portadaId: "foto-2" }));
  } finally {
    env.restore();
  }
});

test("ADM01-E clasificación de errores 413/415/422/409/503 y cola secuencial con reintento usando la misma Idempotency-Key", async () => {
  const err413 = classifyMultimediaError(new MultimediaHttpError(413, "archivo_demasiado_grande"));
  assert.equal(err413.retryable, false);

  const err415 = classifyMultimediaError(new MultimediaHttpError(415, "formato_no_coincide"));
  assert.equal(err415.retryable, false);

  const err422 = classifyMultimediaError(new MultimediaHttpError(422, "imagen_animada"));
  assert.equal(err422.retryable, false);

  const errCupo = classifyMultimediaError(new MultimediaHttpError(409, "cupo_fotografias_agotado", undefined, undefined, 5));
  assert.equal(errCupo.stopQueue, true);
  assert.match(errCupo.message, /5/);

  const errGaleria = classifyMultimediaError(new MultimediaHttpError(409, "galeria_cambiada"));
  assert.equal(errGaleria.reloadGallery, true);

  const errRetirado = classifyMultimediaError(new MultimediaHttpError(409, "establecimiento_retirado"));
  assert.equal(errRetirado.readOnlyRetired, true);

  // Simular cola de 3 fotografías donde la 2da falla con 503 temporal y luego se reintenta con la misma Idempotency-Key
  const limites = limitesGaleriaPorDefecto("establecimiento");
  const { items: initialItems } = prepararArchivosBorrador({
    existentes: [],
    nuevos: [
      makeFakeFile("portada_original.jpg", "image/jpeg", 1024),
      makeFakeFile("segunda_portada_elegida.jpg", "image/jpeg", 1024),
      makeFakeFile("tercera.png", "image/png", 1024),
    ],
    limites,
    createObjectUrl: () => "blob:mock",
  });
  const conPortada = marcarPortadaBorrador(initialItems, initialItems[1].localId);
  const keyFoto2 = conPortada[1].idempotencyKey;

  const attemptKeys: string[] = [];
  let failSecondOnce = true;
  let organizedPayload: unknown;

  const ports = {
    async uploadPhoto(_ref: unknown, file: File, opts: { idempotencyKey: string }) {
      attemptKeys.push(opts.idempotencyKey);
      if (file.name.startsWith("segunda") && failSecondOnce) {
        failSecondOnce = false;
        throw new MultimediaHttpError(503, "procesamiento_saturado", undefined, 10);
      }
      const id = file.name.startsWith("portada") ? "f-1" : file.name.startsWith("segunda") ? "f-2" : "f-3";
      return {
        status: 201 as const,
        idempotentReplay: false,
        fotografia: makePhoto(id, id === "f-1" ? 1 : id === "f-2" ? 2 : 3, id === "f-1"),
      };
    },
    async getGallery() {
      return makeGallery([
        makePhoto("f-1", 1, true),
        makePhoto("f-2", 2, false),
        makePhoto("f-3", 3, false),
      ]);
    },
    async organizeGallery(_ref: unknown, input: unknown) {
      organizedPayload = input;
      return makeGallery([
        makePhoto("f-1", 1, false),
        makePhoto("f-2", 2, true),
        makePhoto("f-3", 3, false),
      ]);
    },
  };

  const pass1 = await ejecutarColaFotografiasBorrador({
    ref: { entidad: "establecimiento", establecimientoId: "est-1" },
    items: conPortada,
    ports,
  });
  assert.equal(pass1.cargadas, 2);
  assert.equal(pass1.totalValidas, 3);
  assert.equal(pass1.pendientesORechazadas, 1);
  assert.equal(pass1.items[1].status, "error");
  assert.equal(pass1.items[1].retryable, true);
  assert.equal(pass1.items[1].idempotencyKey, keyFoto2);

  // Reintento individual conservando EXACTAMENTE la misma Idempotency-Key
  const pass2 = await ejecutarColaFotografiasBorrador({
    ref: { entidad: "establecimiento", establecimientoId: "est-1" },
    items: pass1.items,
    targetLocalId: pass1.items[1].localId,
    ports,
  });
  assert.equal(pass2.cargadas, 3);
  assert.equal(pass2.pendientesORechazadas, 0);
  // Verifica que en el reintento de la 2da foto se usó la misma key y luego alineó portada
  assert.equal(attemptKeys[1], keyFoto2);
  assert.equal(attemptKeys[3], keyFoto2);
  assert.deepEqual(organizedPayload, { portadaId: "f-2" });
});

test("ADM01-E 503 carga_no_confirmada recarga la galería sin reenviar a ciegas y reconcilia o permite reintento manual", async () => {
  const limites = limitesGaleriaPorDefecto("recurso");
  const { items } = prepararArchivosBorrador({
    existentes: [],
    nuevos: [makeFakeFile("cancha.jpg", "image/jpeg", 1024)],
    limites,
    createObjectUrl: () => "blob:mock",
  });
  const keyInicial = items[0].idempotencyKey;

  // Caso A: el servidor sí llegó a guardar la foto antes de cortar la respuesta -> reconcilia sin reenvío
  let postCountA = 0;
  const resA = await ejecutarColaFotografiasBorrador({
    ref: { entidad: "recurso", establecimientoId: "est-1", recursoId: "rec-1" },
    items,
    ports: {
      async uploadPhoto() {
        postCountA += 1;
        throw new MultimediaHttpError(503, "carga_no_confirmada");
      },
      async getGallery() {
        return makeGallery([makePhoto("foto-rec-1", 1, true)], 5);
      },
      async organizeGallery() {
        return makeGallery([makePhoto("foto-rec-1", 1, true)], 5);
      },
    },
  });
  assert.equal(postCountA, 1, "No debe reenviar POST tras carga_no_confirmada");
  assert.equal(resA.cargadas, 1);
  assert.equal(resA.items[0].status, "cargada");
  assert.equal(resA.items[0].fotografia?.fotografiaId, "foto-rec-1");

  // Caso B: no aparece en la galería recargada -> pasa a `incierta` conservando la misma Idempotency-Key para reintento manual
  let postCountB = 0;
  const resB = await ejecutarColaFotografiasBorrador({
    ref: { entidad: "recurso", establecimientoId: "est-1", recursoId: "rec-1" },
    items,
    ports: {
      async uploadPhoto() {
        postCountB += 1;
        throw new MultimediaHttpError(503, "carga_no_confirmada");
      },
      async getGallery() {
        return makeGallery([], 5);
      },
    },
  });
  assert.equal(postCountB, 1, "No debe reenviar automáticamente tras carga_no_confirmada");
  assert.equal(resB.cargadas, 0);
  assert.equal(resB.items[0].status, "incierta");
  assert.equal(resB.items[0].retryable, true);
  assert.equal(resB.items[0].idempotencyKey, keyInicial);
  assert.match(resB.items[0].serverError ?? "", /Revisamos la galería/i);
});

test("ADM01-E cupo_fotografias_agotado detiene el resto de la cola manteniendo errores claros por archivo", async () => {
  const limites = limitesGaleriaPorDefecto("recurso");
  const { items } = prepararArchivosBorrador({
    existentes: [],
    nuevos: [
      makeFakeFile("a.jpg", "image/jpeg", 1024),
      makeFakeFile("b.jpg", "image/jpeg", 1024),
      makeFakeFile("c.jpg", "image/jpeg", 1024),
    ],
    limites,
    createObjectUrl: () => "blob:mock",
  });

  let attempts = 0;
  const res = await ejecutarColaFotografiasBorrador({
    ref: { entidad: "recurso", establecimientoId: "est-1", recursoId: "rec-1" },
    items,
    ports: {
      async uploadPhoto() {
        attempts += 1;
        throw new MultimediaHttpError(409, "cupo_fotografias_agotado", undefined, undefined, 5);
      },
      async getGallery() {
        return makeGallery([], 5);
      },
    },
  });

  assert.equal(attempts, 1, "Al detectar cupo agotado debe detener el resto de la cola");
  assert.equal(res.pendientesORechazadas, 3);
  assert.match(res.avisoGeneral ?? "", /5 fotografías/);
  assert.equal(res.items[1].status, "error");
  assert.equal(res.items[2].status, "error");
});

test("ADM01-E asistente compuesto mapea `recursosCreados[].ref -> recursoId` para subir fotos sin activar recursos", () => {
  const limites = limitesGaleriaPorDefecto("recurso");
  const prepPrincipal = prepararArchivosBorrador({
    existentes: [],
    nuevos: [makeFakeFile("principal.jpg", "image/jpeg", 1024)],
    limites,
    createObjectUrl: () => "blob:p1",
  });
  const prepDivB = prepararArchivosBorrador({
    existentes: [],
    nuevos: [
      makeFakeFile("divb_1.png", "image/png", 1024),
      makeFakeFile("bad.pdf", "application/pdf", 1024),
    ],
    limites,
    createObjectUrl: () => "blob:b1",
  });

  const grupos = mapearFotosPorRecursosCreados(
    [
      { ref: "principal", recursoId: "rec-principal-10", nombre: "Cancha Principal" },
      { ref: "div_a", recursoId: "rec-div-a-11", nombre: "Cancha A" },
      { ref: "div_b", recursoId: "rec-div-b-12", nombre: "Cancha B" },
    ],
    {
      principal: prepPrincipal.items,
      div_a: [],
      div_b: prepDivB.items,
    },
  );

  assert.equal(grupos.length, 2);
  assert.equal(grupos[0].recursoId, "rec-principal-10");
  assert.equal(grupos[0].items.length, 1);
  assert.equal(grupos[1].recursoId, "rec-div-b-12");
  // Filtra archivos con error previo de cliente antes de enviar
  assert.equal(grupos[1].items.length, 1);
  assert.equal(grupos[1].items[0].file.name, "divb_1.png");
});
