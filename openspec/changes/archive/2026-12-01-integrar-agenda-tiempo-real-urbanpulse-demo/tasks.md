# Tasks: integrar-agenda-tiempo-real-urbanpulse-demo

- [x] 1.1 Verificar referencias Git, base común (`49035b3`) y realizar merge `--no-ff` en `integration/urbanpulse-tiempo-real` (`e410940`).
- [x] 1.2 Ejecutar `npm ci`, compilación backend, `typecheck`/`build` frontend, `openspec validate --all --strict --no-interactive` y `git diff --check`.
- [x] 2.1 Ejecutar prueba dirigida de fallo posterior al commit (`POST RF09-D` real → HTTP `201` + persistencia + `GET R3`).
- [x] 2.2 Ejecutar prueba dinámica de límites operativos (`30/10s`, `4096` B, `100` conexiones, origen no permitido, limpieza).
- [x] 3.1 Levantar demo integrada aislada (`5187` → `30232`) con SQLite sintética nueva y ejecutar smoke test visual en navegador (P12 → `POST RF09-D` `201` → `agenda.cambiada` → `GET R3` → UI-C04 sin recarga).
- [x] 4.1 Aplicar actualización documental en `README.md` y `backend/README.md` e incorporar la prueba portable `backend/test/integracion/notificacion-tiempo-real-agenda-limites.test.ts` (`backend/tsconfig.json` reportado como adicional antes de ampliar staging).
