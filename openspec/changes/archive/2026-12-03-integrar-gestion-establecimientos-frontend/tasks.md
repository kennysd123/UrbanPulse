# Tareas — `integrar-gestion-establecimientos-frontend`

## 1. Contrato, tipos y composición HTTPS

- [x] 1.1 Extender `frontend/vite.config.ts` con proxy TLS explícito (`secure: true`, `changeOrigin: false`, `ca`) para las rutas M02 acreditadas, sin capturar rutas `M03+` ni alterar `/propietario/**`.
- [x] 1.2 Definir tipos exactos `frontend/src/modules/establecimientos/types/establecimiento.https.ts` y cliente REST `frontend/src/modules/establecimientos/api/establecimientos.https.api.ts` para las 9 operaciones de `openapi-m02-https.json`.

## 2. Aislamiento de sesión y navegación por roles

- [x] 2.1 Añadir prop opcional `renderRoleActions` en `AccountPage.tsx` (sin dependencias hacia `establecimientos` y sin modificar `LoginPage.tsx`, `RegisterPage.tsx` ni `validacion-contrasena.ts`).
- [x] 2.2 Configurar en `frontend/src/app/App.tsx` y `PublicLayout.tsx` el enrutamiento definitivo (`/establecimientos/**`, `/cuenta/establecimientos/**`, `/admin/**`), manteniendo `/propietario/**` aislado y añadiendo `AdminLayout.tsx` en `app/` sin crear un 9.º módulo.
- [x] 2.3 Implementar limpieza de memoria, `AbortController`, generación de identidad y manejo de `401` (`invalidateSession`) para consultas y formularios privados M02.

## 3. Portal público (`UI-C01`, `UI-C02 V2`, `UI-C03 V2`, `UI-C03 V2-R`)

- [x] 3.1 Adaptar `CatalogPage.tsx` (`UI-C02 V2`) a filtros reales (`q`, `categoria`, `distrito`, `ubicacion`), paginación, placeholders decorativos por categoría y vista cuadrícula/lista.
- [x] 3.2 Adaptar `PlaceDetailPage.tsx` (`UI-C03 V2` + comportamiento `UI-C03 V2-R`) mostrando `M02Ficha`, validación estricta de `enlaceWhatsApp`, `"Contacto no disponible"` sin enlaces ocultos ni CTA `"Consultar disponibilidad"`, y `404` neutro.

## 4. Portal del propietario HTTPS (`UI-P01` a `UI-P05 V2`)

- [x] 4.1 Implementar vista `/cuenta/establecimientos` (`UI-P01` + `UI-P02`) con resumen acotado y listado paginado de establecimientos propios en los 3 estados.
- [x] 4.2 Implementar stepper de 5 pasos visuales (`EstablishmentFormStepper`) y vistas `/cuenta/establecimientos/nuevo` (`UI-P03 V2`, `POST` único + recuperación ante respuesta incierta) y `/editar` (`UI-P04 V2`, categoría inmutable, limpieza con `null`, `409`).
- [x] 4.3 Implementar `/cuenta/establecimientos/:id` (`UI-P05 V2`) separando configuración de contacto vs exposición pública efectiva y diálogo de revocación `{"contactoWhatsApp":null}` solo en `publicado`.

## 5. Portal administrativo (`UI-A01`, `UI-A02`, `UI-A03`)

- [x] 5.1 Implementar `/admin` (`UI-A01`) y `/admin/establecimientos` (`UI-A02`) con KPIs de resultados cargados o `"No disponible"`, filtros locales explícitos y tabla responsive convertida a tarjetas en móvil.
- [x] 5.2 Implementar `/admin/establecimientos/:id` (`UI-A03`) con `titularidadAcreditada`, vista previa privada en borrador, diálogos mutuamente excluyentes de `Publicar` y `Retirar` (motivo obligatorio), `estadoEsperado` y manejo de `409`.

## 6. Verificación integral (solo tras aprobación de Apply)

- [x] 6.1 Ejecutar `typecheck`, `check:boundaries` (0 violaciones, 0 ciclos), `build` y `openspec validate --all --strict --no-interactive`.
- [x] 6.2 Ejecutar piloto HTTPS combinado (`M01+M02`) y Chromium CDP acreditando los 24 escenarios (`M02-F-OBS07`), responsive `1440`/`768`/`390` px, accesibilidad, preservación demo RF08/M01 y el recorrido integral por interfaz.
