# Tasks: integrar-configuracion-disponibilidad-gras-frontend

## 1. Tipos, API HTTPS y entrada de Disponibilidad

- [x] 1.1 Crear `frontend/src/modules/disponibilidad/types/disponibilidad.https.ts` con los DTOs cerrados de OpenAPI (`M04Horario`, `M04Edicion`, `M04HorarioEditado`, `M04Dia`, `M04Conflicto`, `M04Bloques`, `M04Bloque`, `M04Revision`) y `utils/weeklyScheduleValidator.ts` (validación `HH:00`, solapamientos incluyendo `diaSiguiente`, ayudas locales).
- [x] 1.2 Crear `frontend/src/modules/disponibilidad/api/disponibilidad.https.api.ts` consumiendo exclusivamente las 3 operaciones M04 con `AbortSignal`, manejo de errores cerrados (`400`, `401`, `403`, `404`, `409`, `413`, `415`, `503`) y rutas SPA.
- [x] 1.3 Implementar `OwnerAvailabilityEntryPage.tsx` (`/cuenta/disponibilidad`) resolviendo 0, 1 completo o selector paginado de establecimientos `cancha`, e incorporar `Disponibilidad` como acceso permanente en el menú lateral de `App.tsx`.

## 2. Editor semanal (UI-P12A V2) y confirmación (UI-P12C V2)

- [x] 2.1 Implementar `OwnerScheduleHttpsPage.tsx` (`UI-P12A V2`) con banner institucional original, estado vigente vs última programación, editor de 7 días ISO con múltiples intervalos y `diaSiguiente`, ayudas locales (`Copiar a todos`, `Copiar a lunes–viernes`, `Restablecer`), diálogo `Cambios sin guardar` y modo solo lectura para `retirado`.
- [x] 2.2 Integrar `ConfirmModal` (`UI-P12C V2`) diferenciando alta inicial (`revisionEsperada: null`) de corrección futura, prevención de doble envío, manejo de conflictos `409` (incluyendo `compromisos_no_acreditados` sin exponer CLI) y relectura `GET` tras mutación incierta.

## 3. Vista previa de bloques (UI-P12B V2)

- [x] 3.1 Implementar `OwnerBlocksPreviewHttpsPage.tsx` (`UI-P12B V2`) con selector de recursos propios de gras (activos e inactivos), consulta por fecha `YYYY-MM-DD`, tarjetas con `bloqueId` estable e `inicio`/`fin` explícitos, `revisionesHorario` y estados `generada`, `cerrada` e `indeterminada`.

## 4. Proxy, fronteras, Verify y cierre

- [x] 4.1 Actualizar `frontend/vite.config.ts` (proxy estricto para `horarios-atencion` y `bloques` en `https` sin habilitar `POST` bloques ni R2), `frontend/src/modules/disponibilidad/index.ts`, `frontend/src/modules/recursos/index.ts`, `frontend/scripts/check-module-boundaries.mjs` (permitir `disponibilidad -> recursos` sin ciclos) y `frontend/src/app/App.tsx`.
- [x] 4.2 Ejecutar `typecheck`, `check:boundaries`, `build` HTTPS y `demo`, y pruebas reales con SQLite v4 aislada (acreditación v4 en fixture), navegador Chromium (`1440`/`768`/`390` px), estados `400/401/403/404/409/413/415/503`, aislamiento de identidad y preservación `demo`, generando `.ai-context/resultado-verify-m04-frontend.json` y evidencias visuales.
