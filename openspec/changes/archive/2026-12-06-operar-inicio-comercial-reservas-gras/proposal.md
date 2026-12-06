# R4 Focalizada candidata — Inicio comercial de reservas de gras

## Why

Durante la ejecución modular del corte R3 Backend First (`operar-inicio-comercial-reservas-gras`, manifiesto aprobado `53580b54852c0edbb12cc73d3b2747fd550ed351ec5a511f61887a3687207da6`) se identificaron discrepancias contractuales (`D1–D10`) y bloqueos de composición (`BLQ-A4-01` a `BLQ-A4-05`, `OBS-A4-01`). R4 incorpora las once decisiones ratificadas por el responsable para preparar los artefactos contractuales focalizados sin crear otro Change, sin reiniciar Explore ni rediseñar el Incremento A.

## What Changes

- **D3 · Elegibilidad temporal CF02:** CF02 aplica `DF-A02` en `consultar` y `reevaluar` (`inicioMs > ahoraMs`, horizonte `[hoy, hoy+29]` America/Lima, rechazo total o parcial con `SELECCION_INCOMPATIBLE`, sin generar condiciones `Libre`), preservando M04-R2 fuera de esta restricción. Diferencial candidato `d3-df-a02-cf02.patch` referenciado, sin aplicar.
- **D2 y BLQ-A4-04 · Cota comercial de 24 bloques y transporte:** Máximo de **24 bloques consecutivos** (mínimo 1) por operación comercial Gras, garantizado por backend en CF02 y M05, sin alterar el horizonte de 30 días ni la agenda informativa, y preservando el replay/recuperación histórica. Se mantienen `maxHeaderSize = 16 384` bytes y límite de cuerpo `POST` de `16 384` bytes.
- **D4 · Revisiones comerciales por bloque (alternativa mínima):** `Revisiones.politica` y `Revisiones.configuracion` representan las revisiones aplicables al último bloque de la selección, manteniendo intactos el canon v2, los 12 vectores históricos y el DDL, condicionado a demostrar las diez garantías de identidad y reconstrucción inequívoca (en caso contrario, `BLOQUEO-R4-D4-CANON`).
- **D6 · Protección de compromisos vivos (opción 1):** Sin nuevo puerto en Incremento A; la protección se sostiene conjuntamente en los invariantes `I1–I5` (y caducidad de 600 s) y su acreditación en Verify integrado.
- **D9 y A5.1 · Paridad HTTP y OpenAPI consolidada:** Incorporación de `413`/`415` en PUT M02/M03 (`d9-transporte-413-415.patch` referenciado sin aplicar) y POST M05, `400`/`503` en GET M02/M03, `400` en GET M05, `politica_no_registrada`, `WWW-Authenticate`, `Retry-After`, encabezados comunes, `405`, cota de 24 bloques, ejemplos consistentes y adaptación localizada `3.0.3 → 3.1.0` en el agregador A4. Se conserva la fe de erratas `O13`.
- **BLQ-A4-01, BLQ-A4-02, BLQ-A4-03, BLQ-A4-05 y OBS-A4-01:** Revalidación M01 por petición vía vínculo privado (`WeakMap<Actor, string>`), alcance de exclusión acreditada OBS01 para el perfil aislado (no emitida aún), migraciones ordenadas por tramos en transacción única preservando 13 tablas y 2 índices sin asignar `v6`, entorno reproducible (`Node 24.22.3`, `npm 11.19.1`, `TypeScript 5.9.3`, `npm ci`) y copia portátil candidata del fixture `canon-v2-vectores.json` (sin materializar aún).

## Capabilities

- Nueva candidata: `inicio-comercial-reservas-gras-web`, condicionada a ratificación A5 (tarea `5.2` postergada).
- Modificadas: `gestion-operativa-establecimientos`, `gestion-operativa-recursos`, `gestion-operativa-disponibilidad`, `confirmacion-consistente` y `gestion-operativa-pagos` (preservada sin cambios funcionales bajo D4 mínima y D6 opción 1).

## Impact

Base oficial `integration/urbanpulse-funcional`, HEAD `1e44a0973d2787f4e211e03f569868660ff8b4d8`, árbol `75df898009bbcd8ecb7159c071a8718a771bd588`. Se preservan íntegros el manifiesto aprobado R3 ([SHA256SUMS-R3-APROBADA.txt](SHA256SUMS-R3-APROBADA.txt)), el registro humano R3 ([approval.md](approval.md)), `DF-A01–DF-A10`, el canon v2, los 12 vectores históricos, el DDL consolidado R3 y las entregas/recepciones A1, A2 y A3.

**Alcance de esta autorización:** preparar únicamente los artefactos contractuales R4 candidatos para verificación humana posterior. No constituye aprobación del manifiesto R4, autorización de Apply funcional, remediación en carriles, integración, acreditación OBS01 efectiva ni staging/commit/publicación.

[Diseño R4](design.md) · [Diferencias R3 → R4](anexos/revision-r4-candidata.md) · [Registro histórico R3](approval.md)
