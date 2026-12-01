# Revisión del change · Propose R1

- **Estado metodológico:** Archivada (cierre formal completado)
- **Revisión de artefactos:** Aprobada explícitamente para Apply el 2026-12-01 (`CONFORME PARA APPLY CON OBSERVACIONES`)
- **Validación técnica:** ejecutada con `openspec validate agenda-publica-cancha-ui-c03-c04 --strict --no-interactive` el 2026-12-01
- **Aprobación Apply:** Aprobada el 2026-12-01 (7 tareas autorizadas; sin Propose R2)
- **Evidencia del responsable:** Aprobación explícita de staging (14 archivos), commit técnico (`5facf61d900e423c00703c448f71505d62be22e8`), Sync y Archive el 2026-12-01 con dictamen `CONFORME CON OBSERVACIONES`
- **Verify limpio:** 7/7 tareas completadas; `tsc --noEmit`, `vite build`, `openspec validate --strict` y `git diff --check` OK; verificación E2E en navegador escritorio (`1280×800`) y móvil (`390×844`) sobre `http://127.0.0.1:5174` → `30211` y `http://127.0.0.1:5173` → `30215`.
- **Selección/staging y commit:** Staging selectivo de 14 archivos aprobado y ejecutado en commit técnico `5facf61d900e423c00703c448f71505d62be22e8` (`tree: 965b3e74406c61e111f7b281d13d94393eb593cb`, `manifest_sha256: 8891985af251ef2b240ade8e9c5dd9cc0245cdb55b7fa66719988035e57978f7`)
- **Push/PR:** sin autorización separada (no ejecutado)
- **Sync:** Autorizado para `agenda-publica-cancha-ui-c03-c04`
- **Cierre/Archive:** Autorizado por el responsable el 2026-12-01

## Observaciones de aceptación

- Polling automático de 30 segundos acreditado en navegador.
- Recuperación ante 503 acreditada.
- Descarte de respuestas obsoletas acreditado.
- Pertenencia cruzada acreditada.
- Suspensión y recuperación por visibilidad verificadas únicamente mediante inspección de código debido a las limitaciones de `webview_browser`.
- Los servidores `5173` y `5174` comparten el mismo árbol frontend.
- La degradación R2 es una solución temporal hasta la integración unificada.
- La agenda utiliza datos sintéticos.
- `Continuar con la reserva` permanece deshabilitado.
- Socket.IO todavía no está implementado.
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
- 2026-12-01 · Responsable · Dictamen `CONFORME CON OBSERVACIONES` para cierre formal de `agenda-publica-cancha-ui-c03-c04`; autorizados commit técnico (`5facf61d900e423c00703c448f71505d62be22e8`), correcciones documentales, Sync y Archive.
