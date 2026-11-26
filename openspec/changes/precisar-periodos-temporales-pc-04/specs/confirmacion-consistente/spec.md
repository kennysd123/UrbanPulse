# Spec Delta

## ADDED Requirements

### Requirement: Intersección de periodos semiabiertos

Al comparar periodos válidos y comparables, el sistema SHALL incluir el inicio y excluir el fin de cada periodo, con semántica `[inicio, fin)`. SHALL reconocer cruce temporal si existe intersección interior. Si dos periodos comparten únicamente el extremo final de uno con el inicial del otro, el sistema SHALL indicar que ese punto queda fuera del cruce temporal. La conclusión se limita a los periodos comparados y no acredita disponibilidad integral ni liberación física.

#### Scenario: Adyacencia de bloques de cancha

- **WHEN** se comparan dos bloques configurados válidos de la misma cancha y fecha, de 09:00 a 10:00 y de 10:00 a 11:30, con referencia común
- **THEN** el resultado temporal indica que no hay solapamiento por el extremo común de las 10:00

#### Scenario: Cruce interior de intervalos de karaoke

- **WHEN** se comparan dos intervalos válidos de la misma sala y fecha, de 19:00 a 21:00 y de 20:30 a 22:00, con referencia común
- **THEN** el resultado temporal identifica un cruce de 20:30 a 21:00, con fin excluido

### Requirement: Referencia funcional para comparar fechas y horas

El sistema SHALL interpretar las fechas y horas que intervienen en evaluaciones temporales del MVP en la referencia funcional común `America/Lima`. Si la referencia es ambigua o contradictoria, SHALL requerir que quede aclarada antes de acreditar la comparabilidad de los periodos.

#### Scenario: Referencia ambigua o contradictoria

- **WHEN** se intenta comparar dos periodos con fechas y horas consignadas y la referencia de uno de ellos sigue siendo ambigua o contradictoria
- **THEN** la comparación no acredita comparabilidad mientras la referencia siga sin aclarar

### Requirement: Validez de un periodo completo

Cuando una operación exige un periodo completo, el sistema SHALL exigir inicio y fin con sus fechas y horas explícitas, comparables en la referencia funcional común, e inicio estrictamente anterior al fin. Si el periodo cruza medianoche, SHALL exigir la fecha final explícita. El sistema SHALL considerar inválido el periodo si sus extremos comparables coinciden o están invertidos. Si falta una fecha u hora exigible de un extremo, el sistema SHALL considerar incompleto el periodo. Si la referencia temporal impide comparar los extremos, el sistema SHALL dejar sin acreditar su comparabilidad. En cualquiera de estos casos, el sistema SHALL dejar sin acreditar que se satisface la condición de periodo completo, válido y comparable. El sistema SHALL abstenerse de completar o corregir por inferencia los datos faltantes o inválidos. En cancha SHALL respetar los extremos propios del bloque configurado seleccionado, con su fecha. En karaoke SHALL respetar la selección directa de sala, fecha e intervalo. El sistema SHALL evaluar la validez temporal con independencia de que los periodos tengan duraciones distintas.

#### Scenario: Duración cero

- **WHEN** se evalúa un periodo que debe estar completo y sus extremos explícitos y comparables coinciden
- **THEN** el periodo es inválido por duración cero

#### Scenario: Extremos invertidos

- **WHEN** se evalúa un periodo que debe estar completo y su fin explícito y comparable es anterior al inicio
- **THEN** el periodo es inválido y la evaluación no invierte los extremos

#### Scenario: Cruce de medianoche con fecha final explícita

- **WHEN** se evalúa un intervalo de karaoke que empieza a las 23:00 de una fecha y termina a la 01:00 de la fecha siguiente, ambas explícitas en la referencia común
- **THEN** el intervalo satisface la condición de validez temporal

#### Scenario: Cruce de medianoche sin fecha final

- **WHEN** se evalúa un intervalo de karaoke consignado de 23:00 a 01:00 con fecha inicial y sin la fecha final exigible para el cruce
- **THEN** el intervalo no satisface la condición de periodo completo válido y la evaluación no añade un día por inferencia

### Requirement: Horario parcial en la solicitud inicial de evento

El sistema SHALL admitir información horaria parcial al registrar una solicitud inicial de salón o recreo con fecha, cantidad de personas y servicios requeridos conforme a RF07. SHALL permitir que el horario se complete durante la coordinación. La falta de un horario completo no SHALL impedir por sí sola ese registro inicial. El registro conserva N01 y N02, sin atribuir por ese hecho retención, exclusividad, contratación diaria o confirmación. El sistema SHALL aplicar esta admisión de horario parcial únicamente al registro inicial de solicitudes de salón o recreo. Para la reserva directa, el sistema SHALL conservar los datos exigibles de cada modalidad conforme a N01: recurso, fecha y bloque configurado en cancha, y sala, fecha e intervalo en karaoke.

#### Scenario: Registro inicial de evento sin horario completo

- **WHEN** el cliente solicita un salón o un ambiente definido de recreo con fecha, cantidad de personas y servicios requeridos, y todavía faltan las horas de inicio y fin
- **THEN** la falta de las horas restantes no impide el registro inicial y el periodo queda por completar durante la coordinación

### Requirement: Correspondencia del periodo de evento con las condiciones aceptadas

Antes de iniciar la evaluación destinada a determinar si procede confirmar una reserva de salón o recreo, el sistema SHALL exigir un periodo completo, explícito, comparable y válido que corresponda al periodo comprendido en las condiciones aceptadas por el cliente dentro de UrbanPulse. Durante la coordinación pueden realizarse consultas preliminares de disponibilidad conforme a N02. El sistema SHALL mantener la aceptación sin acreditar cuando solo conste la completitud del periodo. Si el periodo evaluado difiere del aceptado, el sistema SHALL limitar la aceptación anterior al periodo que esta comprende. La confirmación SHALL conservar las guardas de N03 y N04.

#### Scenario: Completitud durante la coordinación sin aceptación implícita

- **WHEN** durante la coordinación se completan las fechas y horas de una solicitud inicial parcial con extremos explícitos, comparables y en orden válido, y el cliente aún no ha aceptado dentro de UrbanPulse las condiciones que incluyen ese periodo
- **THEN** el periodo satisface la condición de validez temporal, la aceptación correspondiente sigue sin acreditarse y falta esa precondición si se pretende evaluar la confirmación

#### Scenario: Periodo evaluado distinto del aceptado

- **WHEN** el cliente aceptó dentro de UrbanPulse condiciones para un periodo de 18:00 a 22:00 y se pretende evaluar la confirmación para esa misma fecha de 18:00 a 23:00
- **THEN** la aceptación del primer periodo no acredita el segundo y falta la precondición para evaluar su confirmación
