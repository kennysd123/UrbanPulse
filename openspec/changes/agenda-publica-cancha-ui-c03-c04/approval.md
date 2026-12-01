# Revisión del change · Propose R1

- **Estado metodológico:** En implementación
- **Revisión de artefactos:** Aprobada explícitamente para Apply el 2026-12-01 (`CONFORME PARA APPLY CON OBSERVACIONES`)
- **Validación técnica:** ejecutada con `openspec validate agenda-publica-cancha-ui-c03-c04 --strict --no-interactive` el 2026-12-01
- **Aprobación Apply:** Aprobada el 2026-12-01 (7 tareas autorizadas; sin Propose R2)
- **Evidencia del responsable:** pendiente
- **Verify limpio:** 7/7 tareas completadas; `tsc --noEmit`, `vite build`, `openspec validate --strict` y `git diff --check` OK; verificación E2E en navegador escritorio (`1280×800`) y móvil (`390×844`) sobre `http://127.0.0.1:5174` → `30211` y `http://127.0.0.1:5173` → `30215` (UI-C03, UI-C04, `2026-12-10`/`11`/`12`, bloque nocturno, selección libre, actualización manual, polling automático de 30 s, 503 inducido con recuperación, descarte de respuestas obsoletas, pertenencia cruzada entre establecimientos, degradación controlada R2 en `5173` y regresiones catálogo/solicitudes/P06–P12). Observación: la suspensión/recuperación por visibilidad de pestaña (`visibilitychange`) está verificada en código (`useAgendaFeed`), sin disparo nativo de cambio de visibilidad en `webview_browser`.
- **Selección/staging y commit:** sin autorización
- **Push/PR:** sin autorización separada
- **Sync:** pendiente de revisión de destinos
- **Cierre/Archive:** pendiente del responsable
- **Base y rama:** `7cb73d2dd4133922a2d3ca8ee10f4a7fe52d6413` en `codex/frontend-panel-p06-p12` (con dos cambios públicos previos preservados en `CourtAvailability.tsx` y `styles.css`)

## Huellas SHA-256

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| `proposal.md` | `fd81f968b19bd3e5ec46b7a1e96ba44abee7f78b4b6bf1231b52a8cc1cb18a01` |
| `design.md` | `3d958a7d9e51d8a316d88005853c7df183cb12060ba80cd48cf6de982b969dc6` |
| `specs/agenda-publica-cancha-ui-c03-c04/spec.md` | `2df7b324b1cd0bce081f5791c1c3451731ff8c3bdcf26de7cbbe00779ee86fe6` |
| `tasks.md` | `2576c91efb4aa6b537114cdb21b5b5a921bb9c51eaa55423503b039168c7ab1b` |

## Historial

- 2026-12-01 · Antigravity · Propose R1 generado a partir del handoff R3 de Codex 01 (`http://127.0.0.1:30211/openapi.json`) y referencias aprobadas UI-C03/UI-C04.
- 2026-12-01 · Responsable · Dictamen `CONFORME PARA APPLY CON OBSERVACIONES` para `agenda-publica-cancha-ui-c03-c04`; autorizadas Apply, Tests y Verify de las 7 tareas.
- 2026-12-01 · Antigravity · Observación de compatibilidad entre entornos (`5173 -> 30215` sin R3 pero con P01–P12 y R2; `5174 -> 30211` con R3 y R2 pero sin endpoints privados de propietario): ambos servidores Vite comparten `frontend/`. Se aplicó degradación controlada en `PlaceDetail.tsx`: cuando `GET /api/v1/demo/canchas/{recursoId}/agenda` no figura en `/openapi.json`, las tarjetas de cancha muestran `"Agenda R3 no habilitada en este entorno"` sin enlace muerto a UI-C04 y degradan al módulo R2 existente (`CourtAvailabilityPanel`) sin inventar estados R3. Pendiente futura integración unificada (catálogo, UI-C03/C04, R3, P01–P12, futuro RF09-D y Socket.IO).
