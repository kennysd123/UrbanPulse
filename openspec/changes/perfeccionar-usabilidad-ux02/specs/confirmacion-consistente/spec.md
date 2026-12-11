## ADDED Requirements

### Requirement: Una operación pendiente por cliente; la Reserva confirmada no cuenta

`POST /operaciones-gras` SHALL admitir como máximo una **operación pendiente** por cliente. Una operación es pendiente cuando su retención está vigente (`ahora < venceEn`) y su proceso no tiene una Reserva confirmada y persistida por M05. Con una operación pendiente, una nueva adquisición SHALL responder `409 RETENCION_ACTIVA_EXISTENTE`, sin retención, obligación ni otro efecto.

La retención de un proceso con Reserva confirmada SHALL NOT contar en ese límite. El cliente SHALL poder iniciar otra reserva compatible en cuanto M05 confirma la anterior, sin esperar el vencimiento de su retención de 600 s.

La exclusión SHALL depender exclusivamente de la Reserva `confirmada` persistida en M05-B. SHALL NOT excluir:

- un pago aprobado, verificado o aplicado que aún no tiene Reserva;
- un pago pendiente, en proceso o incierto;
- una retención expirada, que deja de contar como antes al alcanzar `venceEn`.

La decisión SHALL leerse en el mismo ámbito transaccional serializado que la nueva adquisición (`I4`). Dos inicios concurrentes del mismo cliente SHALL dejar como máximo una operación pendiente.

Esta regla afecta solo al cómputo de operaciones pendientes por cliente. SHALL NOT alterar:

- la retención ni su vigencia, ni su historial;
- la ocupación de la Reserva, que sigue impidiendo selecciones incompatibles de la misma cancha, de su cancha completa o de sus divisiones (`409 COBERTURA_INSUFICIENTE`);
- los importes históricos y la confirmación única;
- la idempotencia del inicio y de la confirmación;
- la cuota de cinco adquisiciones por cliente en 60 s (`429 LIMITE_INICIOS_EXCEDIDO`).

**Trazabilidad.** Sustituye la formulación «Una retención activa por cliente» de DF-A02 (`changes/archive/2026-12-06-operar-inicio-comercial-reservas-gras/anexos/decisiones-pendientes.md`), según la cual la retención de una Reserva confirmada seguía contando hasta su vencimiento original. El resto de DF-A02 no cambia. Fuente: decisión del responsable en `URBANPULSE — SPRINT03 — UX02 — FINAL-REMEDIATION-M05-01` (OBS-VP-03/04).

#### Scenario: Reserva consecutiva inmediata tras la confirmación

- **WHEN** un cliente tiene una retención pendiente, intenta otra operación, paga, obtiene la Reserva confirmada y, sin esperar 600 s, inicia una reserva compatible
- **THEN** la segunda operación responde `409 RETENCION_ACTIVA_EXISTENTE` y la de después de la confirmación responde `201`
- **AND** la primera Reserva sigue `confirmada`, con los mismos importes, y su retención se conserva sin cambios

#### Scenario: La protección espacial no cambia

- **WHEN** tras confirmar una Reserva de la cancha completa, el mismo u otro cliente intenta el mismo horario en esa cancha o en una de sus divisiones
- **THEN** M05 responde `409 COBERTURA_INSUFICIENTE`, y una división u otra cancha en un horario compatible se admite

#### Scenario: Un pago sin Reserva sigue contando

- **WHEN** la operación pendiente tiene el pago en proceso, incierto o aprobado y verificado sin confirmación
- **THEN** un nuevo inicio del mismo cliente responde `409 RETENCION_ACTIVA_EXISTENTE`, sin liberar la retención ni reintentar el pago, y solo tras la confirmación de M05 se admite el siguiente

#### Scenario: Vencimiento de una operación pendiente

- **WHEN** la operación pendiente no se confirma
- **THEN** cuenta hasta `venceEn` (600 s exactos) y deja de contar al alcanzarlo, como antes
- **AND** una Reserva confirmada sigue `confirmada` y ocupando su horario después de que venza su retención

#### Scenario: Concurrencia, reintentos y reapertura

- **WHEN** el mismo cliente lanza dos inicios simultáneos, repite un inicio o una confirmación con la misma clave, o el backend se reinicia sobre la misma base
- **THEN** como máximo un inicio crea una operación pendiente y el otro responde `409 RETENCION_ACTIVA_EXISTENTE`
- **AND** las repeticiones devuelven el mismo resultado sin otra retención, Reserva ni aplicación
- **AND** tras reabrir la base, la decisión es la misma porque depende solo del estado persistido
