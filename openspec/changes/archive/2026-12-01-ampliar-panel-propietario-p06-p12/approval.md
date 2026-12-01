# Aprobación · Propose R1

- **Revisión humana y Apply:** Aprobado explícitamente para Apply (`CONFORME PARA APPLY`) el 2026-12-01.
- **P12:** Referencia visual `UI-P12-calendario.png` aprobada explícitamente, limitada a las operaciones de solo lectura de RF09-C.
- **Transferencia de responsabilidad:** De Codex 02 a Antigravity el 2026-12-01 para la implementación, pruebas y verificación de las siete tareas aprobadas.
- **Base y rama:** `0690bbd3035717886c7e77b559678465b7e461b6` en `codex/frontend-panel-p06-p12`.
- **Verificación de Propose:** siete referencias visuales y OpenAPI servido cotejados. Validación OpenSpec strict aprobada.
- **Verify de Apply:** 7/7 tareas completadas, 15/15 comprobaciones HTTP contractuales (incluyendo 401, 403, 404 neutral, 200, 201 inactiva, PATCH 200, activación idempotente, 409 aislado en `/desactivar` y 4 variantes de P12), aislamiento entre titulares (404 neutral y bandeja vacía para segundo titular), regresión P01–P05 (201/200/200), manejo de 503 y descarte de sesión en recarga/cierre verificados. Verificación E2E en navegador escritorio (1280×800) y móvil (390×844), TypeScript, build y OpenSpec strict aprobados. Credenciales temporales revocadas y archivo temporal eliminado.
- **Aceptación técnica y staging selectivo:** Aceptado técnicamente el incremento `ampliar-panel-propietario-p06-p12` (16 archivos: 10 de `frontend/` y 6 artefactos OpenSpec). Cambios públicos de cancha (`CourtAvailability.tsx`, `styles.css`) excluidos del índice y conservados aparte en espera de contratos UI-C03/UI-C04. Compilación aislada del candidato staged verificada sin depender de los cambios públicos excluidos.
- **Cierre humano (Sync y Archive):** Aprobado el 2026-12-01 con dictamen `CONFORME CON OBSERVACIONES` (commit técnico `901e0eacee83cf140b1958c4f99872b5beec4b69`).

## Observaciones de cierre

- Manejo de 503 verificado mediante inspección de código, sin acreditar una respuesta inducida en navegador.
- Regresión P01–P05 comprobada mediante operaciones HTTP, sin repetir toda la verificación visual.
- Descarte de sesión comprobado mediante recarga; no ampliar la acreditación a escenarios no ejecutados.
- Desactivación efectiva de recursos activos permanece protegida.
- Calendario de solo lectura.
- Bandeja sin cotizaciones ni cambios de estado.

## Huellas SHA-256

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| `proposal.md` | `2fad1e0e87def5b4f008f23a7171c3775ceeaf3679e5c47e18f5b59fd8b8402e` |
| `design.md` | `a2505cc2ccf312b8da42cc0c2dc087c47a71db5702ba95903e27cd88a485cafa` |
| `specs/panel-operativo-propietario-web-demo/spec.md` | `843acb6f261d8a98bac029a71aa6f0be2931e8eb637f5594063f4619d5787508` |
| `tasks.md` | `ac9bb94d0182daf17e2fc871bc3e1ecde058b1402e753119cd7d6d1c38915fa8` |

## Historial

- 2026-12-01 · Codex 02 · Propose R1 generado, cotejado contra OpenAPI 30210 y láminas locales, validado con `openspec validate --strict`.
- 2026-12-01 · Responsable · Dictamen `CONFORME PARA APPLY` para `ampliar-panel-propietario-p06-p12`, aprobación visual explícita de `UI-P12-calendario.png` (solo lectura RF09-C) y transferencia de ejecución a Antigravity.
- 2026-12-01 · Responsable · Dictamen `CONFORME CON OBSERVACIONES` para cierre formal (commit técnico `901e0eacee83cf140b1958c4f99872b5beec4b69`, Sync de `panel-operativo-propietario-web-demo` y Archive).
