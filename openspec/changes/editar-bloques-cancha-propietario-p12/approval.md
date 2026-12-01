# Revisión del change · Propose R1

- **Estado metodológico:** En implementación
- **Revisión de artefactos:** Aprobada explícitamente para Apply el 2026-12-01 (`CONFORME PARA APPLY CON OBSERVACIONES`)
- **Validación técnica:** ejecutada con `openspec validate editar-bloques-cancha-propietario-p12 --strict --no-interactive` el 2026-12-01
- **Aprobación Apply:** Aprobada el 2026-12-01 (7 tareas autorizadas con precisiones de elegibilidad `gras_sintetico` + ficha pública, validaciones civiles, protección de borrador, recuperación `201`/`200`/`409`/`503` y ajustes `UI-OBS-01`/`UI-OBS-02`)
- **Evidencia del responsable:** pendiente
- **Verify limpio:** 7/7 tareas completadas y verificaciones dirigidas A–G acreditadas en navegador (`5181 → 30222` real y `5183 → 30228 → 30225` con inyección controlada):
  - Recorrido real: `P12 → POST 201 (rf09d-...) → GET privado → R3 → UI-C04` mostrando la nueva revisión sin inventar disponibilidad libre.
  - `HTTP 200 cambioAplicado: false`, retiro de bloques (`POST 201`), regresión de lectura (`2026-12-11` vacía y `2026-12-12` indeterminada), prevención de doble envío (1 solo `POST`), protección de borrador al cambiar fecha/recurso/establecimiento/cancelar/titular.
  - Inyección controlada (`30228`): `409 revision_desactualizada` con comparador, `409 compromiso_pertinente`, `409 cobertura_insuficiente`, `503` con borrador preservado, fallo de relectura posterior a `201` con bloqueo y recuperación, respuesta perdida tras persistencia real en SQLite independiente con reconciliación, y operación `POST` no publicada en `/openapi.json`.
  - Ajustes visuales `UI-OBS-01` (`#owner-access` a `1280×800`) y `UI-OBS-02` (badges en una línea y elipsis en móvil `390×844` sin desbordamiento).
  - Límites preservados: sin alta inicial en configuraciones indeterminadas, sin Socket.IO, `PC-05` abierto y sin reservas ni pagos.
- **Aceptación técnica y staging selectivo:** Aceptado técnicamente el 2026-12-01 (13 archivos: 7 de `frontend/` y 6 artefactos OpenSpec) para staging selectivo; `backend/` y `UI-C04` (`CourtAgenda.tsx`) intactos. Credenciales temporales revocadas y proxies temporales cerrados.
- **Selección/staging y commit:** sin autorización
- **Push/PR:** sin autorización separada
- **Sync:** pendiente de revisión de destinos
- **Cierre/Archive:** pendiente del responsable
- **Base y rama:** `49035b3f29c8702d12a6e097d0745a31104932e6` en `codex/frontend-editor-bloques-p12` (worktree independiente `frontend-editor-bloques-p12`)

## Huellas SHA-256

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| `proposal.md` | `f2506d63aef98c6f0e0a151618fd1bdd4074c64f2a366d38f8e7e6f82d0ac3b2` |
| `design.md` | `ccde2bfb2e845e1d0dea9ff949ccfaea4933bed527af631b347e4d20652b7a63` |
| `specs/editar-bloques-cancha-propietario-p12/spec.md` | `70af62a6736ab39e816a3cab0de479640408b44b22b9e297015019502cb1f745` |
| `tasks.md` | `c88e478ee61c20f9edb11e0d6c4ec449a6eb52e8bcfc4e3d76283870f7b8d0c9` |

## Historial

- 2026-12-01 · Antigravity · Propose R1 generado sobre `49035b3f29c8702d12a6e097d0745a31104932e6` con contrato RF09-D de `http://127.0.0.1:30218/openapi.json` y ajustes visuales `UI-OBS-01` / `UI-OBS-02`.
- 2026-12-01 · Responsable · Dictamen `CONFORME PARA APPLY CON OBSERVACIONES` para `editar-bloques-cancha-propietario-p12`; autorizadas Apply, Tests y Verify de las 7 tareas.
- 2026-12-01 · Antigravity · Verificaciones dirigidas A–G completadas (`5181 → 30222` real y `5183 → 30228 → 30225`), aceptación técnica y staging selectivo de 13 archivos registrados.
