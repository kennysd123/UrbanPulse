# Specification: notificacion-tiempo-real-agenda-cancha

## Purpose

Definir el canal de notificaciones en tiempo real mediante Socket.IO para anunciar cambios confirmados en la agenda pública de cancha (R3) tras mutaciones pertinentes de RF09-D, preservando REST R3 como fuente autoritativa, la privacidad pública, la atomicidad de SQLite y las fronteras de Clean Architecture.

## ADDED Requirements

### Requirement: NTR-01 — Emisión exclusiva post-commit ante cambio pertinente

El backend SHALL emitir el evento `agenda.cambiada` únicamente después de confirmar (`COMMIT`) la transacción SQLite de RF09-D, cuando `cambioAplicado` sea `true` y exista una modificación pertinente para la agenda pública R3 del recurso afectado. Fuentes ADR-002, ADR-005, ADR-013 (candidato) y `configuracion-operativa-bloques-cancha-rf09-demo`.

#### Scenario: Revisión nueva confirmada en SQLite

- **WHEN** un propietario autorizado ejecuta `POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques` y la transacción SQLite hace `COMMIT` con `cambioAplicado: true`
- **THEN** el adaptador de notificaciones en el borde HTTP emite `agenda.cambiada` hacia la sala del `recursoId` público afectado después del `COMMIT` y sin bloquear la respuesta HTTP `201`

### Requirement: NTR-02 — Prohibición de emisión ante rollback, rechazo o conjunto idéntico

El sistema SHALL NOT emitir `agenda.cambiada` cuando la transacción SQLite haga `ROLLBACK`, cuando ocurra un error previo al commit, cuando la respuesta sea `400`, `401`, `403`, `404`, `409` (`revision_desactualizada`, `solapamiento_configuracion`, `compromiso_pertinente`, `cobertura_insuficiente`, `fuente_incoherente`, `recurso_no_elegible`, `revision_no_determinable`) o `503`, ni cuando `cambioAplicado` sea `false` (conjunto idéntico al vigente).

#### Scenario: Conjunto idéntico, conflicto 409 o rollback

- **WHEN** RF09-D devuelve `200` con `cambioAplicado: false`, rechaza con `409` por `revision_desactualizada` o `compromiso_pertinente`, o falla con `503` ejecutando `ROLLBACK` en SQLite
- **THEN** no se emite ningún evento `agenda.cambiada` hacia los clientes conectados

### Requirement: NTR-03 — Carga útil mínima y saneamiento estricto

La carga del evento `agenda.cambiada` SHALL limitarse a `{ eventoId, recursoId, fechas }`, donde `eventoId` es un identificador opaco único por emisión, `recursoId` es el identificador público de la cancha y `fechas` es un arreglo no vacío de fechas gregorianas `YYYY-MM-DD` únicas y ordenadas. El evento SHALL NOT incluir bloques, estados de disponibilidad, credenciales, datos de propietarios, clientes, compromisos, importes ni textos privados.

#### Scenario: Inspección de carga emitida

- **WHEN** se emite `agenda.cambiada` tras una revisión confirmada de cancha
- **THEN** el payload contiene exclusivamente `eventoId`, `recursoId` y `fechas`, omitiendo cualquier dato privado, revisión interna o estado calculado de bloques

### Requirement: NTR-04 — Suscripción segura por recurso público y límites de conexión

El servidor Socket.IO SHALL habilitarse únicamente cuando `URBANPULSE_AGENDA_TIEMPO_REAL=1` (preservando el comportamiento REST anterior cuando esté deshabilitado). SHALL permitir suscribir y desuscribir sockets a salas por `recursoId` público mediante `agenda.suscribir` y `agenda.desuscribir` con **ACK obligatorio** (`{ ok: true, recursoId }` o `{ ok: false, codigo }`). Para `agenda.suscribir`, el servidor SHALL validar formato de payload y acreditar mediante los repositorios públicos existentes que el recurso existe, es activo, tiene categoría `cancha`, modalidad `gras_sintetico` y pertenece a un establecimiento con `estado_publicacion = 'publicado'`, sin exigir disponibilidad acreditada. Ante recursos inexistentes o no públicos SHALL devolver una respuesta neutral (`recurso_no_suscribible`) sin exponer titularidades ni información privada. SHALL hacer idempotente la suscripción repetida al mismo recurso (sin consumir otra posición del límite de 10 suscripciones por socket) y la desuscripción de una sala no ocupada. SHALL aplicar límites de tamaño de mensaje, frecuencia de suscripción, orígenes permitidos, limpieza al desconectar y compatibilidad con proxy de mismo origen (`/socket.io`).

#### Scenario: Suscripción válida, idempotente, recurso no elegible y límite excedido

- **WHEN** un cliente envía `agenda.suscribir` con una cancha pública elegible, repite la suscripción al mismo recurso, consulta un recurso inexistente/no público/incompatible, supera el límite de 10 suscripciones o envía un payload inválido
- **THEN** el ACK responde respectivamente `{ ok: true, recursoId }`, `{ ok: true, recursoId }` sin consumir cupo adicional, `{ ok: false, codigo: "recurso_no_suscribible" }` neutral, `{ ok: false, codigo: "limite_suscripciones" }` o `{ ok: false, codigo: "payload_invalido" }`

#### Scenario: Desuscripción idempotente y limpieza al desconectar

- **WHEN** un cliente envía `agenda.desuscribir` sobre una sala suscrita o no ocupada, o se desconecta
- **THEN** responde `{ ok: true, recursoId }` en ambos casos de desuscripción y libera automáticamente las membresías de sala al desconectar

### Requirement: NTR-05 — Derivación de fechas afectadas y bloques nocturnos

El sistema SHALL derivar `fechas` conforme a la proyección real de R3, que agrupa los bloques por fecha civil de inicio (`fecha_inicio` en `America/Lima`). La mutación de una revisión para la fecha `F` SHALL incluir `F` en `fechas`. Un bloque nocturno que cruza medianoche hacia `F+1` SHALL NOT asumir automáticamente que la consulta R3 de `F+1` cambia, salvo que una regla o mutación explícita afecte también la configuración iniciada en `F+1`.

#### Scenario: Revisión con bloque nocturno en fecha F

- **WHEN** RF09-D confirma una revisión para `2026-12-10` que incluye un bloque `23:00` a `01:00` del `2026-12-11`
- **THEN** el evento `agenda.cambiada` incluye `["2026-12-10"]` conforme a la proyección por fecha de inicio de R3, sin invalidar innecesariamente consultas de `2026-12-11`

### Requirement: NTR-06 — Autoridad REST R3 y recuperación ante pérdidas o fallos

REST R3 (`GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`) SHALL continuar siendo la única fuente autoritativa de consulta. El evento `agenda.cambiada` SHALL NOT sustituir la lectura REST, representar una reserva ni acreditar disponibilidad. Si la emisión falla después del `COMMIT` en SQLite, el backend SHALL preservar la modificación persistida y el resultado HTTP `201`, registrar el fallo sin datos privados y permitir recuperación mediante REST. El contrato de cliente futuro (UI-C04) SHALL contemplar ACK obligatorio antes de considerar activa una suscripción, `GET R3` tras suscripción o reconexión exitosa, deduplicación acotada por `eventoId`, reconsulta pendiente si llega aviso durante un `GET` en vuelo, prevención de respuestas obsoletas, retorno a pestaña visible, cambio de recurso/fecha, actualización manual y polling REST de respaldo permanente (referencia 30 segundos) mientras la pestaña esté visible, incluso con Socket.IO conectado.

#### Scenario: Fallo de emisión post-commit y recuperación mediante GET R3

- **WHEN** falla el adaptador Socket.IO después del `COMMIT` en SQLite, o el cliente pierde eventos silenciosamente y consulta mediante `GET R3` o polling de respaldo
- **THEN** RF09-D conserva la revisión persistida y responde `201`, y el cliente recupera la revisión vigente mediante `GET R3` sin depender de garantías *exactly-once* del transporte Socket.IO

### Requirement: NTR-07 — Preservación de Clean Architecture y límites del monolito

La integración de Socket.IO SHALL ubicarse en Infraestructura y/o Presentación (borde HTTP del monolito modular). Las entidades de Dominio y los casos de uso independientes del transporte SHALL NOT importar `socket.io`. La implementación SHALL NOT introducir microservicios, modificar el alcance de Redis (ADR-010) o RabbitMQ (ADR-011), ni cerrar PC-05 o RF13.

#### Scenario: Aislamiento de dependencias hacia el núcleo

- **WHEN** se inspeccionan las importaciones de `backend/src/*/dominio/**` y `backend/src/*/aplicacion/**`
- **THEN** ninguna capa de Dominio ni caso de uso puro importa `socket.io` ni depende de detalles de transporte WebSocket
