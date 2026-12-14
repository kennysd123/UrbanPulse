import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { destinoReserva } from "../src/modules/reservas/utils/destinoReserva";
import { UbicacionDetalleReserva } from "../src/modules/reservas/components/UbicacionDetalleReserva";
import { PublicLocationSection } from "../src/modules/establecimientos/components/PublicLocationSection";

const punto = { latitud: -13.16058, longitud: -74.22568 };
const local = { nombre: "Cancha Norte", direccion: "Calle Uno", distrito: "ayacucho", referencia: "Puerta azul", coordenadas: punto };
const ident = { fuente: "datos_actuales", establecimiento: local, recurso: null } as const;
const ubicacion = { direccionCivil: local.direccion, distrito: "ayacucho", referencia: local.referencia, coordenadas: punto } as const;
const ficha = { establecimientoId: "local", ubicacion };

test("UX-F07 sin ficha confirmada, retirada, ajena o con otra dirección no hay destino", () => {
  assert.equal(destinoReserva("local", ident), undefined);
  assert.equal(destinoReserva("otro", ident, ficha), undefined);
  for (const cambio of [{ direccionCivil: "Otra" }, { referencia: "B" }, { coordenadas: undefined }]) {
    assert.equal(destinoReserva("local", ident, { ...ficha, ubicacion: { ...ubicacion, ...cambio } }), undefined);
  }
});

test("UX-F07 rechaza un par ausente, no finito o fuera de rango incluso con coincidencia", () => {
  for (const coordenadas of [null, { ...punto, latitud: NaN }, { ...punto, longitud: 181 }, { ...punto, latitud: -91 }]) {
    assert.equal(destinoReserva("local", { ...ident, establecimiento: { ...local, coordenadas } },
      { ...ficha, ubicacion: { ...ubicacion, coordenadas: coordenadas ?? undefined } }), undefined);
  }
});

test("UX-F07 una corrección requiere dos lecturas vigentes coincidentes y no cambia la reserva", () => {
  const antes = structuredClone(ident);
  const nuevo = { ...punto, latitud: -13.15 };
  const corregida = { ...ficha, ubicacion: { ...ubicacion, coordenadas: nuevo } };
  assert.equal(destinoReserva("local", ident, corregida), undefined);
  assert.deepEqual(destinoReserva("local", { ...ident, establecimiento: { ...local, coordenadas: nuevo } }, corregida), nuevo);
  assert.deepEqual(ident, antes);
});

test("UX-F07 detalle inicial mantiene dirección y soporte plegado sin mapa ni ruta especulativa", () => {
  const html = renderToStaticMarkup(createElement(UbicacionDetalleReserva, {
    identificacion: ident, establecimientoId: "local", formatoDistrito: (d) => d,
  }));
  for (const dato of [local.nombre, local.direccion, local.referencia, "Copiar dirección", "<details>", "Copiar coordenadas"]) {
    assert.ok(html.includes(dato));
  }
  assert.doesNotMatch(html, /maps\/dir|public-map-surface|<img/);
});

test("UX-F07 destino autorizado sin proveedor conserva enlace explícito sin datos privados y mapa diferido", () => {
  const html = renderToStaticMarkup(createElement(PublicLocationSection, {
    nombreEstablecimiento: local.nombre, reserva: true,
    ubicacion: { ...ubicacion, coordenadas: destinoReserva("local", ident, ficha) },
  }));
  assert.match(html, /Ubicación de tu reserva/);
  assert.match(html, /href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;destination=-13\.16058%2C-74\.22568"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /Ver mapa/);
  assert.match(html, /Copiar dirección/);
  assert.doesNotMatch(html, /public-map-surface|<img|geolocation/);
});
