# Tasks

## 1. Preparación y contratos

- [x] 1.1 Ampliar el proxy de `frontend/vite.config.ts` exclusivamente con `POST .../revisiones-bloques` y agregar tipos/rutas `RF09-D` en `frontend/src/api/owner.ts`.
- [x] 1.2 Detectar la disponibilidad de `POST .../revisiones-bloques` en `/openapi.json` desde `frontend/src/pages/OwnerPanel.tsx` diferenciando operación no publicada de error de lectura.

## 2. Editor P12 y ajustes visuales

- [x] 2.1 Implementar en `frontend/src/pages/OwnerCalendar.tsx` (y helper de validación si aplica) el modo de edición de bloques con `Editar bloques`, alta/retiro/edición de inicio y fin (incluyendo bloques nocturnos), resumen de cambios, advertencia de cambios sin guardar y confirmación previa al envío.
- [x] 2.2 Implementar validaciones civiles `America/Lima` (formato, fecha de inicio, fin posterior, no vacío, sin duplicados ni solapamientos, adyacencia permitida) y manejo de respuestas `201`, `200`, `409` (`revision_desactualizada` con comparador, `compromiso_pertinente`, `cobertura_insuficiente`), `503`/timeout, `401`/`403`/`404`, anti doble envío y descarte al cambiar titular.
- [x] 2.3 Actualizar `frontend/src/pages/owner.css` para el editor responsive y resolver `UI-OBS-01` (`#owner-access` a `1280×800`) y `UI-OBS-02` (`white-space: nowrap` en `Activo`, `Inactivo` y `Revisión`).

## 3. Verificación aislada

- [x] 3.1 Ejecutar `npm --prefix frontend run typecheck`, `npm --prefix frontend run build`, `openspec validate editar-bloques-cancha-propietario-p12 --strict --no-interactive` y `git diff --check`.
- [x] 3.2 Levantar entorno aislado `5181` con backend y SQLite sintética propia (`demo-est-cancha-01` / `demo-rec-cancha-01-a`, `2026-12-10` en `r1`, preservando `5180/30218`) y verificar en navegador escritorio/móvil los 16 escenarios de aceptación, visibilidad en R3 y regresión P01–P12/UI-C04.
