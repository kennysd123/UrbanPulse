## ADDED Requirements

### Requirement: Cambio de horario con conflictos explicados

El editor de horarios de atención SHALL enviar el cambio aunque existan reservas futuras y SHALL presentar la respuesta del backend. Ante `409 horario_incompatible` SHALL conservar el formulario, listar cada conflicto con fecha, horas en formato de 12 horas, cancha y tipo («reserva confirmada», «reserva en proceso de pago» o «compromiso externo»), sin datos del cliente, SHALL indicar cuando existen más conflictos que los mostrados y SHALL ofrecer aplicar el cambio desde la vigencia sugerida, que el backend revalida. Ante `409 compromisos_no_acreditados` SHALL indicar que la plataforma no puede confirmar el cambio en este momento, sin pedir al propietario que contacte al operador. Fuente: D-06 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Reducción con una reserva afectada

- **WHEN** el propietario reduce el cierre a 9:00 p. m. y existe una reserva de 9:00 p. m. a 10:00 p. m. el sábado
- **THEN** la interfaz muestra ese conflicto y la opción de aplicar el horario desde el día siguiente a la última reserva afectada.

#### Scenario: Conflictos adicionales

- **WHEN** el backend informa 25 conflictos y devuelve 20
- **THEN** la interfaz muestra los 20 e indica que hay 5 conflictos más.

#### Scenario: Ampliación aplicada

- **WHEN** el propietario amplía el cierre y el backend responde 200
- **THEN** la interfaz confirma el cambio con su fecha de vigencia y el horario se conserva al recargar.
