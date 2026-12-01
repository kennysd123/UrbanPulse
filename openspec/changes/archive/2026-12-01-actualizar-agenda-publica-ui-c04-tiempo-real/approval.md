# Revisión del change · Propose R1

- **Estado metodológico:** Cerrado
- **Revisión de artefactos:** Aprobada explícitamente para Apply (`CONFORME PARA APPLY CON OBSERVACIONES`), aceptada para staging (`CONFORME CON OBSERVACIONES`) y cerrada formalmente (`CONFORME PARA COMMIT, SYNC Y ARCHIVE`) el 2026-12-01
- **Validación técnica:** Aprobada con `openspec validate --all --strict --no-interactive` el 2026-12-01
- **Aprobación Apply:** Aprobada el 2026-12-01 (6/6 tareas completadas con observaciones `RTUI-OBS-01`–`RTUI-OBS-06`)
- **Verificación dirigida (`RTUI-CIERRE-01`–`RTUI-CIERRE-05`):**
  - `RTUI-CIERRE-01`: Vite `preview` temporal (`4173 → 30221`) con proxy `/socket.io`, HTTP long-polling, upgrade WebSocket, ACK satisfactorio y `GET R3` posterior al ACK; instancia cerrada al terminar.
  - `RTUI-CIERRE-02`: ACK retrasado de `demo-rec-cancha-01-a` tras cambio en React a `demo-rec-cancha-integracion-a` descartado sin activar suscripción previa ni alterar el recurso vigente.
  - `RTUI-CIERRE-03`: Pérdida silenciosa de `agenda.cambiada` con socket en estado `active` recuperada automáticamente por polling REST de `30 s` (`revBefore → revExpected`).
  - `RTUI-CIERRE-04`: Cambio de recurso y desmontaje React emiten `agenda.desuscribir` y cierran sin conexiones huérfanas; navegación completa (`<a href>`) y cierre de pestaña dependen de `disconnect` y limpieza automática en servidor.
  - `RTUI-CIERRE-05`: Correlación de `t_post_start`, `t_post_resp`, `t_recv_observer`, `t_get_end` y `t_dom` mediante `Date.now()` en reloj único del host Windows (sin mezclar `performance.now()` entre contextos); `30/30` mutaciones nominales exitosas (`p50 = 138 ms`, `p95 = 266 ms`, `p99 = 288 ms` desde inicio POST hasta actualización visual DOM).
- **Evidencias y limitaciones vigentes:**
  - Reloj `Date.now()` compartido en el host Windows (no monotónico).
  - Sin instrumentación directa del instante `COMMIT` SQLite (`backend/` intacto); la medición exacta `commit → DOM` no se declara acreditada.
  - Credenciales temporales utilizadas en Verify emitidas en memoria y revocadas; scripts, reportes JSON, capturas y huellas conservados fuera del repositorio.
  - Backend de referencia ejecutado en `30231` sobre commit `b79f9c72f28f6c1ceb22471716b9484394e5a69c` (`codex/agenda-tiempo-real`); `PC-05`, `RF13`, reservas y pagos fuera de alcance.
- **Staging técnico:** Autorizado y ejecutado (12 archivos explícitos; `tree: 01c667f557f3dd2392807761c9f1000e551c519f`; `manifest_sha256: 93a489679076ea99ddd93ccfe15ad6df31f95f690b84dbce45e60a54f450d088`)
- **Commit técnico:** Autorizado y ejecutado (`ab4fc52da197f9e5fea1a93f7ab22a4cdcba0256`, mensaje `feat(frontend): actualizar agenda publica en tiempo real con Socket.IO`)
- **Sync:** Autorizado y ejecutado (`openspec/specs/actualizar-agenda-publica-ui-c04-tiempo-real/spec.md`)
- **Archive:** Autorizado y ejecutado (`openspec/changes/archive/2026-12-01-actualizar-agenda-publica-ui-c04-tiempo-real`)
- **Base y rama:** `01342728e9e0ecbf1bbc87e0f2e9ebaf585ca8da` en `codex/frontend-agenda-tiempo-real` (worktree independiente `frontend-agenda-tiempo-real`)

## Huellas SHA-256 originales (Propose R1)

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| `proposal.md` | `e3c61c889a8b248d2e38b0f9cff1d5bbacc7682c5705b03220257591e3e04810` |
| `design.md` | `34f0d163b9862ff7e80fc2de7aff7a6ad5b95bd9f2529d0e0cff6a94f781ebcc` |
| `specs/actualizar-agenda-publica-ui-c04-tiempo-real/spec.md` | `eee8c1f005b110332f2bb91ccf0efb860c7e0ee4c25f27f48ba98d23f7790299` |
| `tasks.md` | `a9c6eca7e2b313a33edb4708907ba5f12ef0d3cbf44b2d4c2256ada087cf2f77` |
| `approval.md` (Propose R1) | `3a16041de89b4c19f10c62336f6e31a89985bb5494b6bdf8c6e0c25f37bf0495` |

## Huellas SHA-256 finales (Sync y Archive)

| Artefacto | SHA-256 |
|---|---|
| `archive/.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| `archive/proposal.md` | `e3c61c889a8b248d2e38b0f9cff1d5bbacc7682c5705b03220257591e3e04810` |
| `archive/design.md` | `34f0d163b9862ff7e80fc2de7aff7a6ad5b95bd9f2529d0e0cff6a94f781ebcc` |
| `archive/specs/actualizar-agenda-publica-ui-c04-tiempo-real/spec.md` | `a63eb257a77caf0b82bf3225293231b4cc3eedd0b5b24f63dca7c77ed975e1ee` |
| `archive/tasks.md` | `01c57941e3f3d4ea97a94605e4e767e3e4041258332acf5af9bee3be6f92b57a` |
| `openspec/specs/actualizar-agenda-publica-ui-c04-tiempo-real/spec.md` | `a95c145d2e0e7f54d1502fdf27be7d2b631dfa43e8f025a175e8298d3ac8d737` |

## Historial

- 2026-12-01 · Antigravity 01 · Propose R1 generado sobre `01342728e9e0ecbf1bbc87e0f2e9ebaf585ca8da` consumiendo el contrato definitivo `ADR-013` / `contrato-eventos.md` / `handoff-antigravity01-tiempo-real-agenda.md` del worktree `agenda-tiempo-real`.
- 2026-12-01 · Responsable · Dictamen `CONFORME PARA APPLY CON OBSERVACIONES` (`RTUI-OBS-01`–`RTUI-OBS-06`); autorizadas Apply, Tests y Verify de las 6 tareas.
- 2026-12-01 · Antigravity 01 · Apply, Tests, Verify (30 mutaciones) y verificación dirigida (`RTUI-CIERRE-01`–`RTUI-CIERRE-05`) completados en `5186 → 30231`; staging selectivo de 12 archivos (`tree: 01c667f557f3dd2392807761c9f1000e551c519f`).
- 2026-12-01 · Responsable · Dictamen `CONFORME PARA COMMIT, SYNC Y ARCHIVE`; ejecutado commit técnico `ab4fc52da197f9e5fea1a93f7ab22a4cdcba0256`, Sync y Archive.
