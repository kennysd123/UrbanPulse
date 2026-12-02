# Tasks: Modularización Frontend UrbanPulse V2

> **Puerta SDD**: Este artefacto incorpora las correcciones F00-OBS01 a F00-OBS05 y cuenta con aprobación condicionada para ejecutar `Apply`, `Tests` y `Verify` en `approval.md`. No modificar `backend/`, `openspec/specs/`, `main` ni demos activas.

## 1. Precondiciones y aprobación

- [x] 1.1 Revisar `proposal.md` y `design.md`, subsanar F00-OBS01 a F00-OBS05 y registrar la aprobación condicionada de `Apply` en `approval.md`.
- [x] 1.2 Verificar entorno limpio en el worktree `C:\Users\Jose Valentin\.codex\worktrees\sprint03-frontend-modular-v2\UrbanPulse` (`npm ci` en `frontend/` sin modificar `package-lock.json`).
- [x] 1.3 Implementar `frontend/scripts/check-module-boundaries.mjs`, registrar `check:boundaries` en `frontend/package.json` y acreditar detección de violación y ciclo mediante fixtures temporales.

## 2. Inventario previsto de Apply — Migración incremental

- [x] 2.1 Crear `frontend/src/shared/` (`api/httpClient.ts`, `hooks/useRead.ts`, `components/States.tsx`, `components/OwnerUi.tsx` base, `types/common.ts`, `utils/formatters.ts`) sin dependencias hacia `modules/` ni `app/`.
- [x] 2.2 Crear `frontend/src/modules/usuarios/` (`types/session.ts`, `hooks/useOwnerSession.ts`, `components/OwnerLoginView.tsx`, `components/PrivateError.tsx`, `index.ts`) gestionando el estado y comportamiento de sesión Bearer temporal exclusivamente en memoria (sin registro, contraseñas ni autenticación definitiva).
- [x] 2.3 Migrar `frontend/src/modules/solicitudes/` (`api/solicitudes.api.ts`, `types/solicitud.ts`, `pages/EventRequestPage.tsx`, `pages/RequestDetailPage.tsx`, `pages/OwnerRequestsPage.tsx`, `index.ts`) preservando recuperación de incertidumbre y `P10–P11`.
- [x] 2.4 Migrar `frontend/src/modules/recursos/` (`api/recursos.api.ts`, `types/recurso.ts`, `pages/OwnerResourcesPage.tsx`, `index.ts`) preservando `P06–P09`.
- [x] 2.5 Migrar `frontend/src/modules/disponibilidad/` (`api/disponibilidad.api.ts`, `types/disponibilidad.ts`, `hooks/useAgendaRealtime.ts`, `hooks/useAgendaFeed.ts`, `utils/ownerCalendarEditor.ts`, `components/CourtAvailabilityPanel.tsx`, `pages/CourtAgendaPage.tsx`, `pages/OwnerCalendarPage.tsx`, `index.ts`) preservando `UI-C04`, fallback R2, polling REST 30s, Socket.IO y editor `P12`.
- [x] 2.6 Migrar `frontend/src/modules/establecimientos/` (`api/establecimientos.api.ts`, `types/establecimiento.ts`, `components/CategoryIcon.tsx`, `components/PlaceCard.tsx`, `components/EstablishmentSelector.tsx`, `pages/HomePage.tsx`, `pages/CatalogPage.tsx`, `pages/PlaceDetailPage.tsx`, `pages/OwnerDraftsPage.tsx`, `index.ts`) preservando `UI-C01–UI-C03` y `P02–P05` usando slot opcional para `CourtAvailabilityPanel` (sin ciclo con `disponibilidad`).
- [x] 2.7 Reorganizar `frontend/src/app/` (`main.tsx`, `App.tsx`, `layouts/PublicLayout.tsx`, `layouts/OwnerLayout.tsx`, `layouts/owner.css`, y verificar ruta de `styles.css`) preservando `P01`, todas las URLs y enlaces de navegación.
- [x] 2.8 Eliminar carpetas heredadas vacías (`src/api/`, `src/components/`, `src/pages/`) y comprobar que no existan carpetas vacías para `reservas/`, `pagos/` ni `servicios/`.

## 3. Criterios de aceptación y verificación (Tests y Verify)

- [x] 3.1 **TypeScript**: ejecutar `npm run typecheck` (`tsc --noEmit`) con 0 errores.
- [x] 3.2 **Build y preview**: ejecutar `npm run build` (`tsc --noEmit && vite build`) y comprobar arranque en `vite dev` y `vite preview`.
- [x] 3.3 **Dependencias circulares y fronteras**: ejecutar `npm run check:boundaries` confirmando 0 ciclos, 0 imports desde `shared/` hacia `modules/`/`app/`, `modules/` sin dependencia a `app/`, consumo externo vía `index.ts` y sin auto-imports al propio `index.ts`.
- [x] 3.4 **Rutas públicas y privadas**: verificar navegación directa e historial atrás/adelante en `/`, `/establecimientos`, `/establecimientos/:id`, `/establecimientos/:id/recursos/:recursoId`, `/solicitudes/nueva`, `/solicitudes/:id`, `/propietario/**` y 404.
- [x] 3.5 **Smoke funcional**: validar portal público, catálogo y filtros, ficha `UI-C03`, fallback R2, agenda R3 `UI-C04`, panel propietario (`P01`), establecimientos (`P02–P05`), recursos (`P06–P09`), solicitudes (`P10–P11`), editor `P12`, Socket.IO y vista móvil (~375px) en entorno aislado (`5188`/`4173` + backend SHA base `30288` con SQLite aislada).
- [x] 3.6 **Recorridos críticos F00-OBS05** (3/3 verificados):
  - Aislamiento de datos privados ante cambio o pérdida de credencial (**PASS**).
  - Recuperación de solicitudes ante respuestas inciertas sin duplicar escrituras (**PASS**: F00-V01 vía proxy HTTP temporal en `30289`; `POST` persistió `bf448406-91cd-40eb-85b7-90b33b67de92`, respuesta interrumpida → UI mostró incertidumbre sin reintento automático → `Consultar estado` recuperó por `GET` 200 → exactamente 1 fila en SQLite).
  - Recorrido integrado `P12 → POST RF09-D → persistencia → Socket.IO → GET R3 → UI-C04` (**PASS** en `vite preview` 4173, y Socket.IO verificado en `vite dev` 5188 mediante `URBANPULSE_WS_ORIGENES`).

## 4. Documentación, handoff y cierre Git

- [x] 4.1 Registrar **ADR-014** en `Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md` y `Doc/01-analisis-de-sistema/adr/ADR-014-arquitectura-frontend-modular.md`, y actualizar `frontend/README.md` (sin sobrescribir ADR-013 ni otras decisiones).
- [x] 4.2 Generar `.ai-context/handoff-frontend-modular-v2.md` para coordinación con Codex (`codex/sprint03-modulo-usuarios`) y actualizar `.ai-context/session-handoff.md`.
- [x] 4.3 Ejecutar `openspec validate --all --strict --no-interactive` y `git diff --check`, sin ejecutar `git add`, `git commit`, `git push`, `Sync`, `Archive` ni `merge`.
