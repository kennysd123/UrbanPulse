# Tasks: integrar-agenda-publica-gras-frontend

## 1. Contrato DTO y cliente HTTPS público

- [x] 1.1 Crear `frontend/src/modules/disponibilidad/types/agendaPublica.https.ts` con los tipos cerrados de `AgendaGrasRespuesta`, `AgendaGrasBloque`, `AgendaGrasExtremo`, etiquetas de estado (`indeterminado` → `Por verificar`, `cerrada`, `indeterminada`) y validador runtime estricto del DTO.
- [x] 1.2 Crear `frontend/src/modules/disponibilidad/api/agendaPublica.https.api.ts` consumiendo exclusivamente `GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` con `AbortSignal`, validación de `recursoId`/`fecha` y mapeo de errores `400`, `404`, `405`, `503` y DTO inesperado.

## 2. Componentes y páginas UI-C03 V3 / UI-C04 V3

- [x] 2.1 Crear `frontend/src/modules/disponibilidad/components/PublicAgendaBlocksGrid.tsx` para renderizar bloques con `bloqueId` estable, `inicio`/`fin` explícitos (cruce de medianoche y arrastre de víspera), etiquetas no reservables y estados `generada`, `cerrada`, `indeterminada`, `cargando` y error sin habilitar reservas ni `UI-C04G`.
- [x] 2.2 Crear `frontend/src/modules/disponibilidad/pages/CourtAgendaHttpsPage.tsx` (`UI-C04 V3`) con lectura pública sin sesión, selector de cancha, selector de fecha civil `America/Lima` (`Hoy` y `?fecha=`), actualización manual, `AbortController` + generación de solicitud y sincronización de URL/navegación atrás.
- [x] 2.3 Actualizar `frontend/src/modules/establecimientos/pages/PublicPlaceDetailPage.tsx` (`UI-C03 V3`) agregando la sección **Nuestras canchas** (`recursoId`, `nombre`, `modalidad`), enlace **Consultar horarios** mediante prop `getCourtAgendaUrl`, estado sin canchas y error de inventario sin fan-out ni datos ficticios.

## 3. Enrutamiento, proxy y verificación planificada

- [x] 3.1 Actualizar `frontend/src/modules/disponibilidad/index.ts`, `frontend/src/modules/establecimientos/index.ts` (exportación pública de `getPublicEstablishmentHttps` y `M02Ficha` requerida por `check-module-boundaries.mjs`), `frontend/src/app/App.tsx` (inyección `getCourtAgendaUrl` y enrutamiento `CourtAgendaHttpsPage` en `https` preservando `CourtAgendaPage` en `demo`) y `frontend/vite.config.ts` (proxy estricto `^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/agenda(?:\?.*)?$` solo en `https`).
- [x] 3.2 Ejecutar `typecheck`, `check:boundaries` (0 ciclos/violaciones), builds efectivos `URBANPULSE_PROPIETARIO_PERFIL=https` y `demo`, y suite Verify dirigida en Chromium + HTTPS real + SQLite v4 (ficha con/sin canchas, error técnico, consulta sin sesión, navegación directa, cambio rápido/respuestas obsoletas, 16/17 bloques, intervalos disjuntos, medianoche/arrastre, cerrada/indeterminada/legado v3→v4, 400/404/503, DTO inesperado, preservación `P12A/B/C` y `demo`, responsive `1440`/`768`/`390` px y accesibilidad focalizada).
