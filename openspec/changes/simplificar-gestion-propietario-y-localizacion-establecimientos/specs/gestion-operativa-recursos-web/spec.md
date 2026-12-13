## ADDED Requirements

### Requirement: Recorrido progresivo de recursos

La web SHALL conservar el formulario individual por categoría y ofrecer al titular de canchas una vía independiente por defecto y divisiones o combinaciones compatibles bajo demanda. SHALL reconciliar cada alta por ref con recursoId antes de completar capacidad y fotografías. HU07/RF09 y HU17/RF23 como base, OBS-ACE-01/02.

#### Scenario: Respuesta desordenada

- **WHEN** las altas vuelven en orden inverso y falla una fotografía
- **THEN** se conserva la asociación por ref y se reintenta solo el archivo fallido.

#### Scenario: Activación parcial

- **WHEN** el resultado separa activados y noActivados
- **THEN** se informa el resultado por cancha y se enlaza cada pendiente sin confundir vigencia futura con actividad actual.

### Requirement: Aplicación compartida recuperable

El titular SHALL previsualizar por cancha los cambios de horario o tarifa y confirmar explícitamente las sustituciones personalizadas. La web SHALL conservar resultados por recurso y operación. OBS-ACE-06.

#### Scenario: Conflicto parcial

- **WHEN** una tarifa se guarda y otra devuelve 409
- **THEN** se conserva el éxito y se recarga la revisión afectada antes de reconfirmar.

#### Scenario: Resultado incierto

- **WHEN** se pierde respuesta de una escritura
- **THEN** se coteja la lectura vigente y programada antes de ofrecer reintento sin repetir éxitos.
