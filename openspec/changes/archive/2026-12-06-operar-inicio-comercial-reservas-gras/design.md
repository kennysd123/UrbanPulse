# Diseño R4 Focalizado candidato

## Context

R2 y R3 quedan preservadas por sus huellas y registros históricos (`SHA256SUMS-R3-APROBADA.txt`: `53580b54852c0edbb12cc73d3b2747fd550ed351ec5a511f61887a3687207da6`). R4 es una revisión contractual focalizada y diferenciada del mismo Change `operar-inicio-comercial-reservas-gras` sobre la base `integration/urbanpulse-funcional` (`1e44a0973d2787f4e211e03f569868660ff8b4d8`, tree `75df898009bbcd8ecb7159c071a8718a771bd588`).

## Goals / Non-Goals

- Consolidar las once decisiones ratificadas (`D3`, `D4` mínima, `D6` opción 1, `D9`, `D2` 24 bloques, `BLQ-A4-01`, `BLQ-A4-02`, `BLQ-A4-03`, `BLQ-A4-05`, `OBS-A4-01`, `A5.1`) sin modificar el canon v2, los 12 vectores históricos, el DDL de 13 tablas y 2 índices ni los contratos congelados de A3.
- Excluye Apply funcional, aplicación de parches D3/D9, materialización del fixture en backend, asignación de `PRAGMA user_version = 6`, emisión de acreditaciones OBS01, habilitación comercial/pagos reales y tarea `5.2`.

## Decisions

1. **D3 · Elegibilidad temporal CF02:** `consultar` y `reevaluar` rechazan cualquier selección con algún bloque `inicioMs <= ahoraMs` o fuera de `[hoy, hoy+29]` en `America/Lima`, emitiendo `SELECCION_INCOMPATIBLE` y sin generar condiciones `Libre`. M05 conserva su revalidación en escritura; M04-R2 queda fuera de esta restricción.
2. **D2 y BLQ-A4-04 · Cota de 24 bloques, transporte y precedencia de replay:** Máximo 24 bloques consecutivos (mínimo 1) por operación comercial Gras en CF02 y M05, con backend como garante. Aunque en el estado actual prehabilitación no existen operaciones históricas consolidadas >24 bloques, para preservar cualquier recuperación idempotente futura sin abrir brechas de seguridad, `POST /operaciones-gras` retira `maxItems: 24` del esquema base del DTO (conservando `minItems: 1`, unicidad, patrones, estructura cerrada y límite técnico de `16 384` B) y aplica la precedencia estricta: (1) seguridad y límites técnicos de transporte (`415`, `413 <= 16 384` B, JSON UTF-8, `Idempotency-Key`), (2) validación estructural imprescindible del DTO base (campos, patrones, `clavesDeBloque` no vacío y único), (3) autenticación y revalidación M01 (`401`/`403` antes de acceder a idempotencia), (4) resolución idempotente autorizada (`200` desde instantánea/recibo persistido sin revalidar la cota comercial de 24 bloques, o `409 CLAVE_IDEMPOTENTE_INCONGRUENTE` si difiere el comando), y (5) validación comercial de nuevas adquisiciones (`1..24` bloques consecutivos → `400 ENTRADA_INVALIDA` o `409 SELECCION_INCOMPATIBLE` en dominio). `GET /recursos/{recursoId}/condiciones-gras` conserva `maxItems: 24` y `GET /operaciones-gras/{procesoId}` no aplica cota comercial. Con 24 bloques e IDs máximos (64 chars), `GET CF02` (~4 KiB) y `POST M05` (~2.5 KiB) caben bajo `maxHeaderSize = 16 384` B y `LIMITE_CUERPO_OPERACION_GRAS = 16 384` B, sin aumentar `maxHeaderSize`.
3. **D4 · Revisiones por bloque (alternativa mínima):** Cada bloque se tarifa individualmente según las revisiones M02/M03 vigentes en su inicio, sin prorrateo, con total en céntimos PEN (`BigInt`) y adelanto único sobre el total. Modalidad y par de adelanto deben ser idénticos en todos los bloques (`compatible = idéntico`). `Revisiones.politica` y `Revisiones.configuracion` representan las revisiones aplicables al último bloque, condicionado a demostrar las 10 garantías de inmutabilidad, determinismo, compatibilidad M05/M08/v2 y detección de cambios intermedios; de fallar alguna, se registra `BLOQUEO-R4-D4-CANON` sin introducir canon v3 automáticamente.
4. **D6 · Protección de compromisos vivos (opción 1):** Sin puerto nuevo en Incremento A. La protección se garantiza conjuntamente mediante `I1` (solo anexión A1), `I2` (instantánea inmutable A2/A3), `I3` (replay sin recálculo A2), `I4` (frontera transaccional serializada única A4 + cotejo `condicionesVersion` A2) e `I5` (preservación de receptor/importe históricos A3), más caducidad a 600 s.
5. **D9 y A5.1 · Paridad HTTP y OpenAPI/Swagger:** `400` (entrada inválida), `413` (`solicitud_demasiado_grande`), `415` (`tipo_contenido_no_admitido`) en PUT M02/M03 y POST M05; `400`/`503` en GET M02/M03; `400` en GET M05; `WWW-Authenticate` en `401`, `Retry-After` (`>= 1`) en `429`, encabezados `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`, `405` y neutralidad `404`. El YAML permanece en `3.0.3` y la adaptación localizada a `3.1.0` se realiza en el agregador A4 (`/openapi.json`, `/docs`).
6. **BLQ-A4-01 · Revalidación M01:** Vínculo privado por petición `WeakMap<Actor, string>` (huella SHA-256) sin exponer token/huella en DTOs ni logs; revalidación obligatoria en fábrica A4 reutilizando `consultarPrincipalPorHuella` sobre la conexión y reloj del `Corte`/`Escritura`.
7. **BLQ-A4-02 · Exclusión acreditada OBS01:** Aplicable exclusivamente al perfil aislado del Incremento A si se acredita ausencia de productores de confirmación, inventario completo de escritores, huellas, entorno, ventana y mecanismo de invalidación. Ocupaciones CF01 y retenciones M05 siguen siendo impedimentos pertinentes. Mientras no se acredite, CF02 mantiene `Por verificar` y bloquea inicios.
8. **BLQ-A4-03 · Migraciones por tramos:** Transacción única controlada por A4 (`BEGIN IMMEDIATE`, `COMMIT`, `ROLLBACK`) en orden estricto: v5 existente → M02/M03 (A1) → `MIGRACION_PADRES_INICIO_GRAS` (A2) → `aplicarTramo3M08` (A3) → `aplicarTramo4M08` (A3) + `MIGRACION_RESULTADO_INICIO_GRAS` (A2) → validación y registro global. Conserva exactamente 13 tablas y 2 índices, sin asignar `v6` ni modificar `PRAGMA user_version` todavía.
9. **BLQ-A4-05 y OBS-A4-01:** Entorno `Node.js 24.22.3`, `npm 11.19.1`, `TypeScript 5.9.3` con `npm ci` limpio en A4 (sin junctions ajenos). Copia portátil candidata del fixture en `backend/test/fixtures/canon-v2-vectores.json` (30 417 bytes, SHA-256 `a9c25430ced55a8884cc1e7567d8929c5da3796d01ef5ce70e8cef7d6101f3f5`) verificada sobre bytes crudos, sin materializar aún.

## Risks / Trade-offs

- Si la verificación integrada en A4 no logra demostrar alguna de las 10 garantías de `D4` mínima, se detiene y registra `BLOQUEO-R4-D4-CANON` antes de cualquier promoción.
- Mientras no exista acreditación OBS01 efectiva para la composición integrada, `CF02` debe mantener `Por verificar` y bloquear adquisiciones.

## Migration Plan

Ver [SQLite y OBS01](anexos/sqlite-obs01.md) y [DDL consolidado](anexos/ddl-consolidado-orden-y-obs01-r2.md). Ejecución exclusiva en copias aisladas cuando se autorice Apply A4.

## Open Questions

Ver [decisiones ratificadas y remanentes](anexos/decisiones-pendientes.md), [diferencias R3 → R4](anexos/revision-r4-candidata.md) y [matriz de pruebas](anexos/matriz-pruebas.md).
