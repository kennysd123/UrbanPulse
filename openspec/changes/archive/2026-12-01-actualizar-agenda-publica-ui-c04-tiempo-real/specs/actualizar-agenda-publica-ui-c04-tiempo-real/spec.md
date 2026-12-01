# Specification: actualizar-agenda-publica-ui-c04-tiempo-real

## Purpose

Integrar en UI-C04 el cliente Socket.IO para recibir invalidaciones en tiempo real (`agenda.cambiada`) sobre la agenda pública de cancha, disparando reconsultas autoritativas `GET R3` con control de concurrencia, recuperación ante pérdidas y degradación limpia a REST.

## ADDED Requirements

### Requirement: RTUI-01 — Suscripción Socket.IO con ACK obligatorio y limpieza

Al abrir UI-C04 para una cancha elegible, la aplicación SHALL conectarse al mismo origen en `/socket.io` (proxied con soporte WebSocket y HTTP long-polling) y emitir `agenda.suscribir` con `{ recursoId }` esperando ACK contractual. La aplicación SHALL NOT considerar activa la suscripción hasta recibir `{ ok: true, recursoId }`. Al recibir el ACK satisfactorio inicial o tras reconexión, SHALL ejecutar `GET R3`. Ante cambio de cancha dentro de React o desmontaje del componente, SHALL emitir `agenda.desuscribir` para el recurso previo y liberar los listeners y la conexión; ante navegación completa del navegador o cierre de pestaña que destruya el contexto JavaScript, la limpieza de salas recae en el evento `disconnect` del servidor sin exigir entrega garantizada de `agenda.desuscribir`.

#### Scenario: Suscripción inicial, cambio de recurso y desmontaje

- **WHEN** el visitante abre UI-C04 para `demo-rec-cancha-01-a`, luego navega a otro recurso o abandona la vista
- **THEN** UI-C04 espera ACK `{ ok: true, recursoId }` antes de marcar el canal activo, ejecuta `GET R3` tras el ACK y emite `agenda.desuscribir` al cambiar de recurso o desmontar

### Requirement: RTUI-02 — Validación de eventos, deduplicación y autoridad REST R3

Ante un evento `agenda.cambiada`, UI-C04 SHALL validar que `eventoId` sea válido, que `recursoId` coincida exactamente con la cancha visualizada y que `fechas` incluya la fecha `YYYY-MM-DD` actualmente consultada. SHALL mantener una deduplicación acotada de al menos los últimos 50 `eventoId` recibidos. Ante un evento pertinente y no duplicado, SHALL ejecutar `GET R3` y SHALL NOT calcular ni mutar estados de bloques directamente desde el payload del evento.

#### Scenario: Evento pertinente, duplicado, desordenado o de otra cancha/fecha

- **WHEN** UI-C04 recibe `agenda.cambiada` para su cancha y fecha, luego recibe el mismo `eventoId` duplicado, o recibe eventos de otra cancha, otra fecha o desordenados
- **THEN** solo dispara `GET R3` una vez por `eventoId` pertinente, descarta duplicados y eventos de otra cancha/fecha sin disparar `GET`, y ante un evento desordenado no duplicado resuelve mediante la lectura autoritativa `GET R3`

### Requirement: RTUI-03 — Concurrencia, coalescencia y prevención de respuestas obsoletas

UI-C04 SHALL utilizar `AbortController` y secuencia monotónica para cancelar o descartar respuestas `GET R3` obsoletas al cambiar de recurso o fecha. Si llega una invalidación pertinente mientras hay un `GET R3` en vuelo para la misma cancha y fecha, SHALL marcar `reconsultaPendiente` (coalesciendo múltiples avisos en vuelo) y ejecutar una nueva lectura `GET R3` inmediatamente al concluir la lectura en curso.

#### Scenario: Invalidación durante GET en curso y cambio de fecha/recurso

- **WHEN** llegan dos eventos `agenda.cambiada` pertinentes mientras un `GET R3` está en curso, o el usuario cambia de fecha/recurso durante la carga
- **THEN** los eventos en vuelo se coalescen en una única reconsulta posterior al término del `GET` actual, y al cambiar fecha/recurso se aborta el `GET` previo impidiendo que una respuesta obsoleta sobrescriba el estado visible

### Requirement: RTUI-04 — Recuperación ante fallos, visibilidad y degradación REST

UI-C04 SHALL conservar el polling REST de respaldo cada 30 segundos mientras la pestaña esté visible (`document.visibilityState === "visible"`), incluso cuando Socket.IO esté conectado; SHALL pausarlo cuando la pestaña esté oculta y ejecutar `GET R3` inmediato al volver a visible; SHALL ejecutar re-suscripción con ACK y `GET R3` al reconectar Socket.IO; y SHALL conservar el botón manual `Actualizar disponibilidad`. Si Socket.IO está deshabilitado o falla, UI-C04 y el catálogo UI-C03 SHALL seguir operando normalmente por REST sin bloqueos.

#### Scenario: Pérdida silenciosa, desconexión/reconexión, pestaña oculta y Socket.IO deshabilitado

- **WHEN** se pierde silenciosamente un evento, se desconecta y reconecta el socket, la pestaña pasa a oculta y regresa a visible, o el backend tiene Socket.IO deshabilitado
- **THEN** el polling de 30 s, la reconexión con ACK + `GET R3` y el retorno de visibilidad recuperan la revisión vigente, y en perfil sin Socket.IO la agenda R3 y el catálogo operan sin errores bloqueantes

### Requirement: RTUI-05 — Indicadores discretos y preservación de alcance

UI-C04 SHALL mostrar indicadores discretos coherentes con UrbanPulse V1 para: actualización en tiempo real activa, reconectando, actualización periódica, actualizando agenda y última consulta exitosa (`consultadaEn` en `America/Lima`). SHALL NOT presentar la conexión Socket.IO como garantía de disponibilidad, SHALL conservar los cinco estados públicos y SHALL NOT modificar el editor P12.

#### Scenario: Visualización de indicadores y preservación de P12

- **WHEN** el usuario consulta UI-C04 en los distintos estados de red y cuando un propietario opera P12
- **THEN** UI-C04 muestra el estado discreto correspondiente sin afirmar garantía de reserva/disponibilidad y el editor P12 conserva íntegramente su comportamiento previo
