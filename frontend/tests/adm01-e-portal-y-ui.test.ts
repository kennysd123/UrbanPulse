import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { M02_FORM_STEPS } from "../src/modules/establecimientos/components/M02Ui";
import { PhotoDraftSelector } from "../src/modules/establecimientos/components/PhotoDraftSelector";
import { PhotoLightboxModal } from "../src/modules/establecimientos/components/PhotoLightboxModal";
import { PlaceCard } from "../src/modules/establecimientos/components/PlaceCard";
import { formatearHorarioAtencionPublico } from "../src/modules/establecimientos/pages/PublicPlaceDetailPage";
import { formatLimaReadable } from "../src/modules/establecimientos/api/politicaComercialGras.https.api";
import type { Place } from "../src/modules/establecimientos/types/establecimiento";
import { limitesGaleriaPorDefecto, type M02Fotografia } from "../src/modules/establecimientos/types/multimedia.https";
import { prepararArchivosBorrador } from "../src/modules/establecimientos/utils/multimediaQueue";
import { summarizeWeekLines } from "../src/modules/disponibilidad/utils/weeklyScheduleValidator";

declare const __ADM01_E_FRONTEND_SRC_DIR__: string | undefined;
declare const __ADM01_FRONTEND_SRC_DIR__: string | undefined;
const srcDir =
  typeof __ADM01_E_FRONTEND_SRC_DIR__ !== "undefined"
    ? __ADM01_E_FRONTEND_SRC_DIR__
    : typeof __ADM01_FRONTEND_SRC_DIR__ !== "undefined"
      ? __ADM01_FRONTEND_SRC_DIR__
      : resolve(process.cwd(), "src");

function samplePhoto(id: string, orden: number, portada = false): M02Fotografia {
  return {
    fotografiaId: id,
    orden,
    portada,
    ancho: 1600,
    alto: 900,
    bytes: 180_000,
    miniatura: { ancho: 480, alto: 270, bytes: 32_000 },
    creadaEn: "2026-12-12T16:00:00.000Z",
    urls: {
      principal: `/api/v1/establecimientos/est-1/fotografias/${id}/principal`,
      miniatura: `/api/v1/establecimientos/est-1/fotografias/${id}/miniatura`,
    },
  };
}

test("ADM01-E pasos del asistente de establecimiento (6 pasos) y selector de fotografías del borrador SSR", () => {
  assert.deepEqual([...M02_FORM_STEPS], [
    "Información general",
    "Ubicación",
    "Contacto",
    "Fotografías",
    "Vista previa",
    "Confirmación",
  ]);

  const limites = limitesGaleriaPorDefecto("establecimiento");
  const { items } = prepararArchivosBorrador({
    existentes: [],
    nuevos: [
      new File([new Uint8Array(1024)], "fachada.jpg", { type: "image/jpeg" }),
      new File([new Uint8Array(2048)], "interior.png", { type: "image/png" }),
    ],
    limites,
    createObjectUrl: () => "blob:selector-test",
  });

  const htmlVacio = renderToStaticMarkup(
    createElement(PhotoDraftSelector, {
      items: [],
      limites,
      onChange: () => {},
      onSkip: () => {},
    }),
  );
  assert.match(htmlVacio, /0 \/ 10/);
  assert.match(htmlVacio, /Omitir por ahora/);

  const html = renderToStaticMarkup(
    createElement(PhotoDraftSelector, {
      items,
      limites,
      onChange: () => {},
      onSkip: () => {},
    }),
  );
  assert.match(html, /2 \/ 10/);
  assert.match(html, /Portada/);
  assert.match(html, /Elegir portada/);
  assert.match(html, /Mover interior\.png una posición antes/);
});

test("ADM01-E PlaceCard renderiza miniatura lazy de portada cuando existe y placeholder por categoría cuando falta", () => {
  const basePlace: Place = {
    establecimientoId: "est-cat-1",
    nombrePublico: "Complejo Huamanga",
    categoria: "cancha",
    descripcionPublica: "Grass sintético techado.",
    ubicacion: {
      distrito: "ayacucho",
      direccionCivil: "Jr. Asamblea 145",
    },
    servicios: [],
  };

  const htmlSinPortada = renderToStaticMarkup(createElement(PlaceCard, { place: basePlace }));
  assert.ok(!htmlSinPortada.includes("loading=\"lazy\""), "Sin portada no debe renderizar imagen remota");
  assert.ok(htmlSinPortada.includes("Complejo Huamanga"));

  const conPortada: Place = {
    ...basePlace,
    portada: samplePhoto("foto-portada", 1, true),
  };
  const htmlConPortada = renderToStaticMarkup(createElement(PlaceCard, { place: conPortada }));
  assert.match(htmlConPortada, /src="\/api\/v1\/establecimientos\/est-1\/fotografias\/foto-portada\/miniatura"/);
  assert.match(htmlConPortada, /alt="Foto de Complejo Huamanga"/);
  assert.match(htmlConPortada, /loading="lazy"/);
  assert.match(htmlConPortada, /decoding="async"/);
});

test("ADM01-E PhotoLightboxModal renderiza visor accesible con aria-modal, contador «2 de 5» y url principal", () => {
  const fotos = [1, 2, 3, 4, 5].map((n) => samplePhoto(`foto-${n}`, n, n === 1));
  const html = renderToStaticMarkup(
    createElement(PhotoLightboxModal, {
      open: true,
      fotografias: fotos,
      initialIndex: 1,
      nombreEntidad: "Complejo Sol",
      onClose: () => {},
    }),
  );

  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /2 de 5/);
  assert.match(html, /\/api\/v1\/establecimientos\/est-1\/fotografias\/foto-2\/principal/);
  assert.match(html, /Cerrar visor de fotografías/);
  assert.match(html, /Fotografía anterior/);
  assert.match(html, /Fotografía siguiente/);
});

test("ADM01-E observación 24.1 y 24.2: horarios públicos 12 h AM/PM incluido diaSiguiente y resúmenes en español", () => {
  assert.equal(
    formatearHorarioAtencionPublico({
      dias: "Sábado y domingo",
      horaApertura: "07:00",
      horaCierre: "01:00",
      diaSiguiente: true,
    }),
    "Sábado y domingo · 7:00 AM – 1:00 AM (día siguiente)",
  );

  assert.equal(
    formatearHorarioAtencionPublico({
      dias: "Lunes a viernes",
      horaApertura: "08:00",
      horaCierre: "22:00",
    }),
    "Lunes a viernes · 8:00 AM – 10:00 PM",
  );

  const lineaSemana = summarizeWeekLines([
    { diaSemana: 1, intervalos: [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }] },
    { diaSemana: 2, intervalos: [] },
    { diaSemana: 3, intervalos: [] },
    { diaSemana: 4, intervalos: [] },
    { diaSemana: 5, intervalos: [] },
    { diaSemana: 6, intervalos: [{ horaApertura: "07:00", horaCierre: "01:00", diaSiguiente: true }] },
    { diaSemana: 7, intervalos: [] },
  ]);
  assert.equal(lineaSemana[0], "Lunes: 8:00 AM – 10:00 PM");
  assert.equal(lineaSemana[5], "Sábado: 7:00 AM – 1:00 AM (día siguiente)");

  const limaLegible = formatLimaReadable("2026-12-12T20:00:00");
  assert.match(limaLegible, /12 de diciembre de 2026 · 8:00 PM \(hora de Lima\)/);
});

test("ADM01-E observación 24.3, 24.7 y garantías estáticas (sin términos internos, sin localStorage, solo lectura en retirado/admin)", () => {
  const resourceFormSrc = readFileSync(
    resolve(srcDir, "modules/recursos/pages/OwnerResourceHttpsFormPage.tsx"),
    "utf8",
  );
  assert.ok(!resourceFormSrc.includes("ALTA DE RECURSO · UI-P07 V2"), "Obs 24.3: retirar identificador técnico UI-P07 V2");
  assert.match(resourceFormSrc, /color:\s*"#ffffff"/, "Obs 24.3: garantizar contraste blanco WCAG AA sobre fondo morado");
  assert.ok(
    resourceFormSrc.includes("Fotografías del recurso (opcional)"),
    "Debe incluir el bloque opcional de fotografías tras tarifa referencial",
  );

  // Obs 24.7 preservada
  const spatialSrc = readFileSync(
    resolve(srcDir, "modules/recursos/pages/OwnerSpatialConfigHttpsPage.tsx"),
    "utf8",
  );
  assert.ok(spatialSrc.includes("Renovar manifestación"));
  assert.ok(spatialSrc.includes("si amplías tu horario de atención, renueva la manifestación") || spatialSrc.includes("Si amplías tu horario de atención, renueva la manifestación"));

  const scheduleSrc = readFileSync(
    resolve(srcDir, "modules/disponibilidad/pages/OwnerScheduleHttpsPage.tsx"),
    "utf8",
  );
  assert.ok(scheduleSrc.includes("Configuración de canchas"));

  // Admin solo lectura: no importa métodos de mutación multimedia
  const adminSrc = readFileSync(
    resolve(srcDir, "modules/establecimientos/pages/AdminReviewDetailPage.tsx"),
    "utf8",
  );
  assert.ok(!adminSrc.includes("uploadOwnerPhotoHttps"));
  assert.ok(!adminSrc.includes("deleteOwnerPhotoHttps"));
  assert.ok(!adminSrc.includes("organizeOwnerGalleryHttps"));
  assert.ok(!adminSrc.includes("replaceOwnerPhotoHttps"));
  assert.ok(adminSrc.includes("solo lectura"));

  // Retirado solo lectura y cero creación duplicada de borrador en OwnerHttpsFormPage
  const ownerFormSrc = readFileSync(
    resolve(srcDir, "modules/establecimientos/pages/OwnerHttpsFormPage.tsx"),
    "utf8",
  );
  assert.ok(ownerFormSrc.includes("if (mode === \"create\" && createdDraft)"));
  assert.ok(ownerFormSrc.includes("Borrador creado ·"));

  const ownerDetailSrc = readFileSync(
    resolve(srcDir, "modules/establecimientos/pages/OwnerHttpsDetailPage.tsx"),
    "utf8",
  );
  assert.match(ownerDetailSrc, /soloLectura=\{item\.estadoPublicacion === "retirado"/);

  // Ausencia de términos internos de almacenamiento o keys en capa multimedia UI/API/cola y no uso de localStorage/VITE_
  const multimediaFiles = [
    "modules/establecimientos/api/multimedia.https.api.ts",
    "modules/establecimientos/utils/multimediaQueue.ts",
    "modules/establecimientos/components/PhotoDraftSelector.tsx",
    "modules/establecimientos/components/PhotoLightboxModal.tsx",
    "modules/establecimientos/components/ServerPhotoGallerySection.tsx",
    "modules/establecimientos/pages/PublicCatalogPage.tsx",
    "modules/establecimientos/pages/PublicPlaceDetailPage.tsx",
    "modules/establecimientos/pages/AdminReviewDetailPage.tsx",
  ];

  for (const rel of multimediaFiles) {
    const src = readFileSync(resolve(srcDir, rel), "utf8");
    assert.ok(!/localStorage|sessionStorage/i.test(src), `${rel} no debe persistir cola/claves multimedia en Web Storage`);
    assert.ok(!/VITE_[A-Z0-9_]*(R2|S3|BUCKET|STORAGE|SECRET|KEY)/i.test(src), `${rel} no debe usar variables VITE_ de almacenamiento`);
    // Comprobar strings de usuario (mensajes visibles): cero Cloudflare, R2, S3, SQLite, bucket en mensajes
    const literalStrings = src.match(/"[^"\n]*"|`[^`\n]*`/g) ?? [];
    for (const s of literalStrings) {
      if (s.includes("Content-Type") || s.includes("/fotografias/")) continue;
      assert.ok(
        !/\b(cloudflare|r2|s3|sqlite|bucket)\b/i.test(s),
        `Texto en ${rel} expone término interno prohibido: ${s}`,
      );
    }
  }
});
