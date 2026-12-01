# Revisión del change · Propose R1

- **Estado metodológico:** Apply, Tests, Verify y verificación dirigida (`RTUI-CIERRE-01`–`RTUI-CIERRE-05`) completados; staging selectivo autorizado (12 archivos); pendiente de commit técnico, Sync y Archive
- **Revisión de artefactos:** Aprobada explícitamente para Apply el 2026-12-01 (`CONFORME PARA APPLY CON OBSERVACIONES`) y aceptada para staging selectivo (`CONFORME CON OBSERVACIONES`)
- **Validación técnica:** Aprobada con `openspec validate --all --strict --no-interactive` el 2026-12-01
- **Aprobación Apply:** Aprobada el 2026-12-01 (6 tareas autorizadas con observaciones `RTUI-OBS-01`–`RTUI-OBS-06`)
- **Verificación dirigida (`RTUI-CIERRE-01`–`RTUI-CIERRE-05`):**
  - `RTUI-CIERRE-01`: Vite `preview` temporal (`4173 → 30221`) con proxy `/socket.io`, HTTP long-polling, upgrade WebSocket, ACK satisfactorio y `GET R3` posterior al ACK; instancia cerrada al terminar.
  - `RTUI-CIERRE-02`: ACK retrasado de `demo-rec-cancha-01-a` tras cambio en React a `demo-rec-cancha-integracion-a` descartado sin activar suscripción previa ni alterar el recurso vigente.
  - `RTUI-CIERRE-03`: Pérdida silenciosa de `agenda.cambiada` con socket en estado `active` recuperada automáticamente por polling REST de `30 s` (`revBefore → revExpected`).
  - `RTUI-CIERRE-04`: Cambio de recurso y desmontaje React emiten `agenda.desuscribir` y cierran sin conexiones huérfanas; navegación completa (`<a href>`) y cierre de pestaña dependen de `disconnect` y limpieza automática en servidor.
  - `RTUI-CIERRE-05`: Correlación de `t_post_start`, `t_post_resp`, `t_recv_observer`, `t_get_end` y `t_dom` mediante `Date.now()` en reloj único del host (sin mezclar `performance.now()` entre contextos); `p95 = 266 ms` (`t_dom - t_post_start`, cota conservadora desde inicio POST; no equivale a medición exacta de `t_commit` SQLite).
- **Limitaciones registradas:** `t_commit` exacto de SQLite no instrumentado al mantenerse `backend/` intacto; backend en `30231` ejecutado sobre commit `b79f9c72f28f6c1ceb22471716b9484394e5a69c` (`codex/agenda-tiempo-real`); `PC-05`, `RF13`, reservas y pagos fuera de alcance.
- **Staging / Commit / Sync / Archive / Push:** No autorizados
- **Base y rama:** `01342728e9e0ecbf1bbc87e0f2e9ebaf585ca8da` en `codex/frontend-agenda-tiempo-real` (worktree independiente `frontend-agenda-tiempo-real`)
- **Contrato backend de referencia:** `notificar-cambios-agenda-cancha-tiempo-real` (`ADR-013`, `http://127.0.0.1:30221`)

## Huellas SHA-256

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| `proposal.md` | `e3c61c889a8b248d2e38b0f9cff1d5bbacc7682c5705b03220257591e3e04810` |
| `design.md` | `34f0d163b9862ff7e80fc2de7aff7a6ad5b95bd9f2529d0e0cff6a94f781ebcc` |
| `specs/actualizar-agenda-publica-ui-c04-tiempo-real/spec.md` | `eee8c1f005b110332f2bb91ccf0efb860c7e0ee4c25f27f48ba98d23f7790299` |
| `tasks.md` | `a9c6eca7e2b313a33edb4708907ba5f12ef0d3cbf44b2d4c2256ada087cf2f77` |

## Historial

- 2026-12-01 · Antigravity 01 · Propose R1 generado sobre `01342728e9e0ecbf1bbc87e0f2e9ebaf585ca8da` consumiendo el contrato definitivo `ADR-013` / `contrato-eventos.md` / `handoff-antigravity01-tiempo-real-agenda.md` del worktree `agenda-tiempo-real`. Sin instalación de `socket.io-client` ni modificaciones funcionales.
- 2026-12-01 · Responsable · Dictamen `CONFORME PARA APPLY CON OBSERVACIONES` (`RTUI-OBS-01`–`RTUI-OBS-06`); autorizadas Apply, Tests y Verify de las 6 tareas.
- 2026-12-01 · Antigravity 01 · Apply, Tests y Verify completados en entorno aislado `5186 → 30231` (6/6 tareas, 30 mutaciones nominales `p95 = 266 ms` desde `t_post_start` hasta `t_dom` / `41 ms` desde `t_post_resp`, `typecheck`, `build`, `openspec validate --strict` y `git diff --check` conformes; pendiente de revisión para staging/commit).
