## ADDED Requirements

### Requirement: Reorganización de canchas sin validación del operador

«Canchas registradas» y «Configuración de canchas» SHALL ofrecer al propietario, mediante la operación compuesta, añadir canchas independientes, crear una cancha divisible con canchas nuevas o existentes, separar una división conservando la completa o las partes, y retirar una cancha, con la fecha de vigencia elegida o calculada. SHALL conservar la representación gráfica de UX02, con las canchas independientes como piezas separadas y no como partes de una sola superficie. Ante `409 ocupacion_incompatible` SHALL listar los compromisos en conflicto con fecha y hora en formato es-PE de 12 horas, y SHALL permitir elegir otra fecha. El editor avanzado de bajo nivel SHALL NOT formar parte de la navegación del propietario, y los mensajes habituales SHALL NOT mencionar OBS01, revisiones, huellas, versiones SQLite ni al operador. Fuente: D-08 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Separar una división con reservas futuras

- **WHEN** el propietario separa una cancha divisible y el backend desplaza la vigencia por una Reserva confirmada
- **THEN** la interfaz informa «El cambio se aplicará el [fecha] a las [hora], después de las reservas ya confirmadas», y la distribución vigente se sigue mostrando hasta entonces.

#### Scenario: Sin mensajes técnicos

- **WHEN** el propietario completa la configuración de un establecimiento nuevo con la acreditación técnica vigente
- **THEN** no aparece ninguna indicación de validación técnica pendiente ni de contactar al operador.
