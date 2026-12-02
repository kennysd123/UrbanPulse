# Revisión del change

- Change: `integrar-agenda-tiempo-real-urbanpulse-demo`
- Rama: `integration/urbanpulse-tiempo-real` (`e410940c70e5e8dd835bf255d966bc6ce645879c`)
- Primer padre del merge: `32428732abbe616643152c499b63b0a0dc086647` (`codex/frontend-agenda-tiempo-real`)
- Segundo padre del merge: `b79f9c72f28f6c1ceb22471716b9484394e5a69c` (`codex/agenda-tiempo-real`)
- Estado metodológico: **Archivada (`skip_specs: true`)**
- Validación técnica: `openspec validate --all --strict --no-interactive` — **PASS** (01/12/2026)
- SHA técnico: `bbc6c5bd3fa30f0952e245bd322bcbbcdf884184` (tree `77093256a40c4ccb9e0953a40469abe1852c68bf`, SHA-256 índice `9ed239b621aedb6960d6c0a9bbd194dc52b8bc472ad57bc50eb63dfe9f1330d8`)
- Aprobación Apply y ampliación de alcance:
  - Dictamen `CONFORME PARA FINALIZAR APPLY DOCUMENTAL Y STAGING CONDICIONADO` (01/12/2026)
  - Dictamen `CONFORME PARA AMPLIACIÓN DE STAGING, COMMIT TÉCNICO Y ARCHIVE` (01/12/2026): autorizada la incorporación de `backend/tsconfig.json` como noveno archivo (limitado a incluir `test/integracion/notificacion-tiempo-real-agenda-limites.test.ts` para descubrimiento por `tsc` y `npm test`).
- Verify limpio: **PASS**
  - Compilaciones: `npm ci` (`backend`/`frontend`), `npx --prefix backend tsc -p backend/tsconfig.json`, `npm --prefix frontend run typecheck`, `npm --prefix frontend run build` (`vite v8.4.0`) — **PASS**.
  - Socket.IO: `socket.io@4.8.4` y `socket.io-client@4.8.4`.
  - Prueba portable: `node --test dist/test/integracion/notificacion-tiempo-real-agenda-limites.test.js` — **2/2 PASS** (`POST RF09-D` real con fallo post-commit → HTTP `201` + persistencia + `GET R3`; límites dinámicos `30/10s`, `4096` B, `100` conexiones, origen no permitido, limpieza).
  - Recorrido visual integrado en navegador (`5187 → 30232`): autenticación propietario temporal, P12 alta `14:00–15:30`, `POST RF09-D` `201`, notificación Socket.IO, `GET R3` automático y visualización del bloque `14:00–15:30` en UI-C04 sin recargar; credencial temporal revocada (`REVOCACION=revocada`).
  - Evidencia experimental previa conservada: `30/30` mutaciones nominales (`p50 = 138 ms`, `p95 = 266 ms`, `p99 = 288 ms`, medidas desde **inicio `POST` → `DOM`**, reloj `Date.now()` compartido en Windows, **sin medición exacta del instante `COMMIT` SQLite → `DOM`**).
- Limitaciones vigentes: `PC-05`, `RF13`, Outbox, reservas y pagos abiertos/fuera de alcance; evidencia local no acredita rendimiento en producción.

## Evidencia histórica de staging (8 archivos previos a ampliación)

- Tree anterior: `2c0789ee0126f313662a3f49ff8854803b80c1ae`
- SHA-256 anterior (`git ls-files --stage` UTF-8): `b2776e64959ec1fca110675a2e2493ce4558b61d7eaffa527d29759eaf692c09`

## Huellas SHA-256 registradas (01/12/2026)

- `README.md`: `991cd1204d1200b83c7ef997d7ccfdf37d358143f22af832f330e8135e430db0`
- `backend/README.md`: `6112282ca302ad1581dfeb3b16f91723b04bb97ed1e2c665ded85a21247ba376`
- `backend/tsconfig.json`: `5e86d7f3385c698d746a2e85d43e5cfe4043b96eb042744893b32b77415e82b5`
- `backend/test/integracion/notificacion-tiempo-real-agenda-limites.test.ts`: `c6d7b3161594d9beb007032f6b1b4d9310aaeda6827904281a0a66539c5835a2`
- `openspec/changes/integrar-agenda-tiempo-real-urbanpulse-demo/.openspec.yaml`: `dc3dfa95657e29789c7057ae15f67058bb55f315e89ebbccb6d1763dde1ae1c8`
- `openspec/changes/integrar-agenda-tiempo-real-urbanpulse-demo/proposal.md`: `ed4a7630fc3412ec5c5860b16488cde327ac9ae79a8c8bc9d31c427043fb767d`
- `openspec/changes/integrar-agenda-tiempo-real-urbanpulse-demo/design.md`: `0873a3a1742c49a16c869fee4af36dd7242514bac936fb51487fb9619e0cfef6`
- `openspec/changes/integrar-agenda-tiempo-real-urbanpulse-demo/tasks.md`: `f8b16795dbe671386bd43e1864cb3b249bd809a28f466237bdb6daaa3a22330a`

## Historial

- 2026-12-01: Merge controlado `e410940c70e5e8dd835bf255d966bc6ce645879c` y Verify integrado.
- 2026-12-01: Apply documental (`README.md`, `backend/README.md`), prueba portable, smoke visual P12 → UI-C04 y staging inicial de 8 archivos (`2c0789ee0126f313662a3f49ff8854803b80c1ae`).
- 2026-12-01: Autorizada ampliación de staging a `backend/tsconfig.json`, commit técnico y Archive (`skip_specs: true`).
