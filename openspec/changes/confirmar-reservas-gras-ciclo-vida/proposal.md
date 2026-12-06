# Propose coordinado — Incremento B M05: confirmación, ciclo de vida y disponibilidad real de reservas de gras

## Why

El Incremento A dejó una operación comercial de gras **retenida 600 s con obligación M08 pendiente** que, por requisito ratificado, *no representa una reserva confirmada*. RF04/RF12/RF14/RF19 y N03–N09 de [confirmacion-consistente](../../specs/confirmacion-consistente/spec.md) exigen ahora el paso siguiente: producir una Reserva confirmada solo con pago requerido verificado y aplicado una vez y disponibilidad válida bajo concurrencia, permitir su consulta y convertirla en fuente autoritativa de ocupación. Mientras no exista ese productor, la exclusión OBS01 de «reservas confirmadas comerciales» del perfil aislado sigue siendo la única base de cobertura y no puede reutilizarse cuando el productor exista.

## What Changes

- **B1 · Confirmación consistente de una operación comercial de gras (M05).** Caso de uso único, idempotente por `procesoId`, ejecutado en la frontera serializada del coordinador SQLite existente, sin llamadas externas dentro de la transacción. Revalida identidad M01, titularidad del proceso, vigencia de la retención, titularidad M02 frente a la instantánea, disponibilidad física (sin recalcular precio) y la situación financiera expuesta por M08; solicita a M08 la **aplicación única** en la misma frontera y persiste la Reserva confirmada, que referencia la instantánea inmutable de Incremento A.
- **B2 · Ciclo de vida acotado.** Proyección de la operación `retenida | expirada | confirmada` y Reserva persistida solo como `confirmada`. Sin cancelación, expiración, finalización ni reapertura de Reserva (RF13/RN-23 pendientes). Consulta de reservas propias del cliente y del propietario titular (RF14/HU10), con resumen financiero proyectado por M08.
- **B3 · Disponibilidad real.** Las reservas confirmadas pasan a ser impedimento durable en CF02, en la confirmación y en los escritores operativos (CF01, M04 y M03). La exclusión OBS01 de reservas confirmadas pierde efecto en toda composición con el productor habilitado, lo que exige una reacreditación con nuevo inventario de escritores y una nueva huella.
- **Contrato candidato M05 ↔ M08** ([anexo](anexos/contrato-m05-m08-candidato.md)) para consolidarlo con el contrato de Codex: situación financiera de solo lectura, aplicación para confirmar dentro de la frontera compartida, lectores M05 consumidos por M08 y reparto de responsabilidades ante pagos aprobados sin confirmación.
- **API REST candidata** ([anexo](anexos/endpoints-y-openapi-candidato.md)): `POST /api/v1/operaciones-gras/{procesoId}/confirmacion`, `GET /api/v1/reservas-gras`, `GET /api/v1/reservas-gras/{reservaId}`, `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras` y una ampliación de `GET /api/v1/operaciones-gras/{procesoId}`. **BREAKING (aditivo):** la enumeración `estado` de la operación incorpora `confirmada` y el objeto añade `reservaId`; afecta al consumidor A5.2.
- **SQLite candidato posterior a v6** ([anexo](anexos/sqlite-obs01-incremento-b.md)): dos tablas M05 nuevas, la reutilización de `m05_a_retencion_unidades` para la ocupación y una dependencia FK hacia la tabla de aplicación que defina M08. **No se asigna número de versión.**

## Capabilities

### New Capabilities

- `consulta-reservas-gras`: consulta autorizada de reservas de gras del cliente y del propietario titular, con resumen financiero separado (RF14/HU10, N09).

### Modified Capabilities

- `confirmacion-consistente`: requisitos añadidos de confirmación de gras, unicidad e idempotencia, competencia al confirmar, retención expirada, estados del ciclo de vida y evidencia de no confirmación.
- `gestion-operativa-disponibilidad`: reservas confirmadas como productor autoritativo, protección de compromisos M05 en escritores operativos y reacreditación OBS01.
- `gestion-operativa-pagos`: **sin delta en este change.** Las obligaciones M08 del contrato quedan como candidatas en el anexo, para consolidarlas con Codex (titular M08). Su delta lo redactará el titular tras la consolidación.

## Impact

- **Base:** `integration/urbanpulse-funcional` `b463f047dc302be75b9aac85acbf4f8d0ea84af0`, árbol `2607c7634e639be4887edbe6549fb59ff50b4201`, SQLite global v6 (`MIGRACIONES_HTTPS_V6`). Worktree exclusivo `D:\UrbanPulse-Worktrees\Sprint03-Incremento-B`, rama `claude/sprint03-incremento-b-m05`.
- **Código afectado en un Apply futuro:** `backend/src/reservas/**` (exclusivo M05). Compartidos con coordinación: el coordinador y el registro SQLite (`backend/src/piloto/**`), los evaluadores OBS01, los escritores CF01/M04/M03 y el agregador OpenAPI. Véase el [inventario](anexos/inventario-compartido.md).
- **Dependencias:** M08 piloto con intento, evidencia y aplicación verificables (frente Codex). Sin ellos, la confirmación responde siempre «no procede» y es segura, pero no produce reservas.
- **Fuentes y niveles:** N01–N10 y los requisitos temporales de `confirmacion-consistente` (spec vigente); RF04/RF12/RF14/RF19 aprobados; RF13 pendiente; RN-13/15/18/23 aprobadas; PC-02/03/05/07/08/10 abiertos; ADR-001–009 adoptadas; ADR-012 propuesta. Las decisiones DF-A01–DF-A10 y R4 (D2, D3, D4 mínima, D6 opción 1, BLQ-A4-01/02/03) están ratificadas para el change `operar-inicio-comercial-reservas-gras`. Ese change no está versionado en HEAD `b463f04` y existe sin seguimiento en el checkout custodio.
- **Fuera de alcance:** el Apply, los cobros reales, la integración del proveedor, la habilitación de reservas públicas reales, el frontend (A5.2 y futuro), karaoke y eventos, RF13 (cancelación), devoluciones, la recepción posterior RF20, la asignación de v7, Sync, Archive y las operaciones Git de escritura.
- **Contradicciones detectadas** (no resueltas en silencio; detalle en [design.md](design.md#contradicciones-detectadas)): la retención y la expiración, ratificadas en R4 frente al documento de estados y PC-05; D6 opción 1, que depende de la caducidad de 600 s; el requisito M08-R1 de «fuera del transporte HTTP» frente a la consulta RF14; y textos históricos v4/v5.
