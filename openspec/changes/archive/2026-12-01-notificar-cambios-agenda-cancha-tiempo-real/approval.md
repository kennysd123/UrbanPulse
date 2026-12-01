# Revisión del change

- Change: `notificar-cambios-agenda-cancha-tiempo-real`
- Rama: `codex/agenda-tiempo-real`
- Base integrada: `integration/urbanpulse-expansion-funcional` (`49035b3f29c8702d12a6e097d0745a31104932e6`)
- Estado metodológico: **Archivada (cierre backend formal autorizado; integración UI-C04 pendiente de Antigravity 01)**
- Validación técnica: `openspec validate --all --strict --no-interactive` — **PASS** (01/12/2026)
- Aprobación Apply: **aprobada con observaciones (`RT-OBS-01`–`RT-OBS-05`) para adopción piloto de ADR-013 y Apply backend exclusivo (sin `frontend/`)**
- Evidencia del responsable:
  - Dictamen `CONFORME CON OBSERVACIONES PARA ADOPCIÓN DE ADR-013 Y APPLY CONDICIONADO` (01/12/2026)
  - Dictamen `CONFORME CON OBSERVACIONES MENORES` (`REALTIME-BACKEND-ACCEPTANCE-STAGING`, 01/12/2026)
  - Dictamen `CONFORME PARA COMMIT, SYNC Y ARCHIVE, CON PRECISIONES DOCUMENTALES` (`REALTIME-BACKEND-FORMAL-CLOSURE`, 01/12/2026)
- Verify limpio: **PASS backend con precisiones** (ver sección de precisiones abajo)
- Selección/staging y commit técnico: **ejecutado** (`6a9e1c0bd07a63e605257c99fc1b2b3bbd2452d1`, tree `9f2877f5551235b36d39ca6bba8683f5a47b41ee`, SHA-256 índice `ce9dd4449b2ba12213386e0799346977f64d04411534f1063632c00d186f4fbc`)
- Sync: **autorizado y ejecutado** sobre `openspec/specs/notificacion-tiempo-real-agenda-cancha/spec.md` (sin modificar RF09-D ni R3)
- Cierre/Archive: **autorizado y ejecutado** (`openspec archive --yes`)
- Push/PR: sin autorización separada

## Precisiones documentales obligatorias (01/12/2026)

### Medición experimental
- `t_commit` **no** se mide directamente desde el interior de SQLite; el script experimental utiliza `Math.min(t_emit, t_post_resp)` como aproximación sobre `performance.now()`.
- El intervalo `p95 = 20.186 ms` se etiqueta como **referencia temporal poscommit aproximada hasta `GET R3` (`t_get_end`)**, no como medición E2E completa.
- Resultados preservados de ambas ejecuciones experimentales (`30/30` mutaciones exitosas, `0` perdidos, `0` errores en `demo-rec-cancha-01-a`, `2026-12-10`):
  - **Ejecución 1 (puerto `30221`, pre-reporte):** `recv_desde_emit`: p50 `1.06 ms`, p95 `4.052 ms`, p99 `5.824 ms`; `get_end_desde_commit` (aprox.): p50 `9.288 ms`, p95 `14.543 ms`, p99 `22.896 ms`; `ciclo_post_a_get`: p50 `134.976 ms`, p95 `271.301 ms`, p99 `324.782 ms`.
  - **Ejecución 2 (puerto efímero `0`, reporte JSON guardado):** `recv_desde_emit`: p50 `0.789 ms`, p95 `5.408 ms`, p99 `6.39 ms`; `get_end_desde_commit` (aprox.): p50 `5.632 ms`, p95 `20.186 ms`, p99 `21.358 ms`; `ciclo_post_a_get`: p50 `186.19 ms`, p95 `287.419 ms`, p99 `424.288 ms`.
- **No** se afirma acreditado el objetivo de frescura visual `p95 <= 2000 ms` hasta `t_dom` (queda pendiente de UI-C04).

### Pruebas automatizadas
- La regresión completa de **1748 pruebas aprobadas** (`1752` totales, `4` omitidas preexistentes, `0` fallidas) corresponde a la ejecución **anterior** a la incorporación del trigger temporal de rollback `503` en `notificacion-tiempo-real-agenda.test.ts`.
- Las pruebas dirigidas actualizadas (`node --test dist/test/integracion/notificacion-tiempo-real-agenda.test.js`) aprobaron **`2/2`** (`18160.47 ms`).
- El fallo del adaptador Socket.IO se comprobó mediante una **prueba aislada** (`AdaptadorSocketAgendaPublica` con emisor simulado).
- La comprobación conjunta de **`POST` real + fallo real de notificación + respuesta HTTP `201` + persistencia conservada** queda **pendiente de Verify integrado**.
- Los límites de **frecuencia (`30/10s`)**, **tamaño de mensajes (`4096` B)** y **conexiones máximas (`100`)** se verificaron **por inspección de código** (`servidor-socket-agenda-publica.ts`), sin prueba dinámica dedicada en esta fase.

### Reproducibilidad
- El script experimental (`medir-30-mutaciones.mjs`, SHA-256 `16af7dc8d944ab643badab2e61f990c9367bb11697041d4047245f216e444a0a`) y el reporte JSON (`reporte-30-mutaciones.json`, SHA-256 `e571ed89e387a9583b50119155e45b501a8e4efc9518cdb7389f252b4221ea6f6`) se conservan **fuera del repositorio** en el directorio scratch de la sesión.
- El script actual contiene rutas locales absolutas y **no** forma parte del commit; su futura adaptación portable queda pendiente.

## Huellas SHA-256 históricas — Propose R1 (01/12/2026)

- `Doc/01-analisis-de-sistema/adr/ADR-013-notificaciones-tiempo-real-agenda.md`: `20db944c3ee5eceb4e890964ca76581c657a34aa27c9d5b0e0bbb2ffb3c6f47c`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/.openspec.yaml`: `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/proposal.md`: `4359b70119e640eefbcfeb5ce401bce489dd489d5ed1d1b70e6c012fa6fd5774`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/specs/notificacion-tiempo-real-agenda-cancha/spec.md`: `abdd3fc8b6ca8844de9e33f770c9fd378f7e6d55ed4a0e599f14c1ee26088a83`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/design.md`: `c681fed938ce3d50213c0f7cee614e6e4d2cf0e991c6bd896ec61b7483747ed4`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/tasks.md`: `3d0819f0a10742cd13c18075122717468eca34cb22afe718d217bcbfa255958e`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/contrato-eventos.md`: `c8315cd46171dcf9bce44cf3ce93bbeea78a4ceaa25e20c1e62e5da9a0638b12`

## Huellas SHA-256 — Revisión ajustada con RT-OBS-01..05 (01/12/2026)

- `Doc/01-analisis-de-sistema/adr/ADR-013-notificaciones-tiempo-real-agenda.md`: `614be86e0c48cea3cad13597c7591d071b62f861505d80e8c776f22c0cb9dd0d`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/.openspec.yaml`: `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/proposal.md`: `4359b70119e640eefbcfeb5ce401bce489dd489d5ed1d1b70e6c012fa6fd5774`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/specs/notificacion-tiempo-real-agenda-cancha/spec.md`: `ea5699a7bec48ccb8077e9e8579e73fea0357fe322f6ecf2d4be9ea93d737062`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/design.md`: `827a8cb26ad1860f4c4c8aee5dbffae6bfcb61dd4a8950552e477d391e23a5a3`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/tasks.md`: `62a482f7ec5ee5418e299bc9ea05b78433f7aad30347ee8c7a539f8a64f2c3cf`
- `openspec/changes/notificar-cambios-agenda-cancha-tiempo-real/contrato-eventos.md`: `b87a3bdffc1e180eaa09548688ab7b034fcc638bfde0c77a57e30b2fc1fa2493`

## Huellas SHA-256 finales — Documentos modificados durante Verify (01/12/2026)

- `tasks.md`: `69b5497ed90f6463514e4f75ea76f1945a9affbf31c9d23cb963110e8c7b353d`
- `contrato-eventos.md`: `e0f0da5323ff86c58e680a44af6b579322c7109a85443bd369b56a2542744501`
- `backend/README.md`: `5133d16b98c35bfd8c6462614a46c1cfc6ae300cb5251d1a93a7482decd85e7f`
- `backend/src/disponibilidad/infraestructura/servidor-socket-agenda-publica.ts`: `cf80b3a1a5bc68fb96b8d865b83aa401390d4a438e626094d93c8dff8595282b`
- `backend/src/solicitudes/presentacion/servidor-demo-solicitudes-http.ts`: `03f6ecfc38edf6ff3e18c9b35d66686334e9f454def8db7c0ace7df060f2d59b`
- `backend/test/integracion/notificacion-tiempo-real-agenda.test.ts`: `f530b0d42cb3f5b7caa447f23b30916d6d7a091a43dcd4d9c76817cf498c8b10`

## Historial

- 2026-12-01: Creación de rama/worktree `codex/agenda-tiempo-real` desde `49035b3f29c8702d12a6e097d0745a31104932e6` y generación de artefactos Propose R1. Validación strict aprobada.
- 2026-12-01: Dictamen humano `CONFORME CON OBSERVACIONES` recibido. Adoptada ADR-013 para el piloto, incorporadas `RT-OBS-01`–`RT-OBS-05` y ejecutado Apply backend.
- 2026-12-01: Dictamen `CONFORME CON OBSERVACIONES MENORES` recibido. Resueltas `RT-CIERRE-01`–`RT-CIERRE-03`, registrado Verify backend y realizado commit técnico `6a9e1c0bd07a63e605257c99fc1b2b3bbd2452d1`.
- 2026-12-01: Dictamen `CONFORME PARA COMMIT, SYNC Y ARCHIVE, CON PRECISIONES DOCUMENTALES` recibido. Incorporadas precisiones documentales obligatorias, ejecutados Sync y Archive (`openspec archive --yes`).
