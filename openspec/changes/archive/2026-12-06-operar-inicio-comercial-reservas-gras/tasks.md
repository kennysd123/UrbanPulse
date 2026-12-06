# Tareas de R4 Focalizada — Incremento A

Todas las tareas del Incremento A (A1–A5.2) han sido implementadas, integradas en `integration/urbanpulse-funcional` y verificadas conforme a R4 (`7fb2e2301faf2f551a8da8790ac378dc73689331eba7c0f3b4fe5ac860fe809a`), preservando `approval-r4.md`, `approval.md` e `INCIDENCIA-CUSTODIA-R3-01`.

## A1 · Claude
- [x] 1.1 Autoridad M02/M03, titularidad, revisiones solo anexión, paridad HTTP `413`/`415` (`d9-transporte-413-415.patch`) y preservación de `O13` (400 en validación de IDs).
- [x] 1.2 Resolución CF02, elegibilidad temporal `DF-A02` (`d3-df-a02-cf02.patch`), cota máxima de 24 bloques consecutivos, revisiones por bloque `D4` mínima y cálculo PEN, más actualización de fragmentos OpenAPI.

## A2 · Antigravity
- [x] 2.1 Selección M05 con cota máxima de 24 bloques consecutivos (conservando `OBS-A2-05`, `OBS-A2-06`, 600 s y fronteras), autorización y revalidación espacial/temporal.
- [x] 2.2 Instantánea, resultado y replay autorizados (preservando operaciones históricas consolidadas), expiración según reloj backend e historial.

## A3 · Antigravity (anteriormente Codex 02)
- [x] 3.1 Identidad financiera opaca con titularidad M02 acreditada y preservación histórica (`I5`, sin cambios funcionales previstos bajo `D4` mínima y `D6` opción 1).
- [x] 3.2 Obligación pendiente participante, deduplicación y recuperación dentro del ámbito común (condicionado a verificación de las 10 garantías `D4` mínima).

## A4 · Antigravity (anteriormente Codex 01)
- [x] 4.1 Composición HTTPS y transacción única (`I4`), revalidación M01 por petición (`BLQ-A4-01` `WeakMap`), concurrencia real, carreras CF01/M02/M03/M05/M08 y fallos por frontera; mantener `maxHeaderSize = 16 384` B (`BLQ-A4-04`).
- [x] 4.2 Migraciones por tramos ordenados en transacción única (`BLQ-A4-03`, 13 tablas y 2 índices, asignando `v6` en `integration/urbanpulse-funcional`), respaldo/restauración sobre aislados y criterios de exclusión acreditada OBS01 (`BLQ-A4-02`).
- [x] 4.3 Entorno reproducible (`BLQ-A4-05`: Node `24.22.3`, npm `11.19.1`, `npm ci` limpio), fixture portátil `canon-v2-vectores.json` (`OBS-A4-01`), acreditación `I1–I5` y las 10 garantías `D4` mínima, Verify transversal (`1861/1865 PASS`, M08 `29/29`, integrado `4/4`, `SEC-02` `37/37` en `node:24-alpine`) y revisión Git.

## A5 · Alcance y documentación
- [x] 5.1 Publicar y probar correspondencia HTTPS/OpenAPI/Swagger (`3.0.3 → 3.1.0` localizada en agregador A4, `400`/`413`/`415`/`503`/`405`/`WWW-Authenticate`/`Retry-After`/encabezados/cota 24 bloques) sobre la composición integrada, incluido Try It Out en navegador real (`/docs`).
- [x] 5.2 Frontend comercial gras en identidad morada UrbanPulse (`OwnerHttpsDetailPage`, `OwnerResourceHttpsDetailPage`, `CourtAgendaHttpsPage`, `OperacionGrasHttpsPage`), `typecheck`/`check:boundaries`/`build` (`https` y `demo`), `test:cf01` (`6/6`), `run-a52-tests.mjs` (`2/2`) y E2E Chrome CDP (`360/390/768/1280 px` sin desborde).
