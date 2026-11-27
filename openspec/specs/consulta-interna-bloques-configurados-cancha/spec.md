# consulta-interna-bloques-configurados-cancha Specification

## Purpose

Permitir que la demo local consulte la configuración registrada de una cancha por recurso y fecha civil de inicio. La salida describe bloques configurados y su revisión.

## Requirements

### Requirement: Entrada civil e identidad de cancha

La operación SHALL recibir un identificador de recurso no vacío ni compuesto solo de espacios y una fecha civil gregoriana válida. SHALL usar el identificador exacto y validar la entrada antes de leer. SHALL distinguir entrada inválida, recurso inexistente y recurso con modalidad fuera del alcance antes de interpretar la configuración.

#### Scenario: Entrada inválida

- **WHEN** el identificador está vacío o solo contiene espacios, o se solicita el 29 de febrero de 2025
- **THEN** devuelve entrada inválida y omite la lectura

#### Scenario: Identidad y modalidad

- **WHEN** la entrada es válida y se consulta un recurso inexistente o, por separado, un recurso de otra modalidad
- **THEN** devuelve respectivamente recurso inexistente o modalidad fuera del alcance, sin proyectar bloques

#### Scenario: Configuración registrada de una cancha inactiva

- **WHEN** una cancha de la demo está inactiva y tiene exactamente una revisión válida para la fecha
- **THEN** devuelve esa configuración registrada sin cambiar el estado del recurso

### Requirement: Cardinalidad explícita de revisiones

Para una cancha identificada, la operación SHALL consultar las revisiones registradas para esa fecha de inicio. Con cero revisiones SHALL devolver configuración ausente. Con una SHALL devolver su identificador y bloques, incluida la lista explícitamente vacía. Con varias SHALL devolver múltiples revisiones sin seleccionar una revisión, proyectar bloques, combinar registros ni afirmar vigencia.

#### Scenario: Configuración ausente y registrada vacía

- **WHEN** la cancha carece de revisión en una fecha aunque tenga registros en otra, y para una fecha distinta existe exactamente una revisión sin bloques
- **THEN** la primera consulta devuelve configuración ausente y la segunda devuelve esa revisión con lista vacía

#### Scenario: Dos revisiones registradas

- **WHEN** la misma cancha y fecha tienen dos revisiones, aunque una esté vacía o se haya registrado después
- **THEN** devuelve múltiples revisiones sin adjuntar una revisión elegida ni sus bloques

### Requirement: Exactitud e integridad de los bloques

Para una única revisión, la operación SHALL devolver identificadores y extremos civiles completos en la referencia funcional America/Lima, con la fecha de inicio igual a la fecha consultada y fin estrictamente posterior. SHALL conservar duraciones variables, adyacencia semiabierta y finales explícitos de otro día. SHALL ordenar por inicio y desempatar por identificador con comparación binaria de la demo. Dentro de la revisión SHALL rechazar el conjunto si se repite un identificador de bloque, aun con extremos idénticos. SHALL conservar bloques explícitos con solapamiento sin emitir una decisión de compatibilidad.

#### Scenario: Bloques exactos junto a medianoche

- **WHEN** la única revisión contiene bloques adyacentes de 22:00 a 23:00 y de 23:00 a 00:30 del día siguiente
- **THEN** devuelve ambos en orden de inicio, con sus extremos y fechas exactos, sin recortar, unir ni completar bloques

#### Scenario: Empate de inicio

- **WHEN** dos bloques válidos con identificadores distintos comienzan a la misma hora
- **THEN** devuelve ambos ordenados por identificador binario dentro del empate y sin clasificar el solapamiento

#### Scenario: Configuración inconsistente

- **WHEN** la lectura de una revisión única entrega un bloque repetido, un extremo ausente o inválido, un inicio de otra fecha o un fin igual o anterior al inicio, en variantes separadas
- **THEN** devuelve fallo técnico por datos inválidos sin publicar una lista parcial ni tratarla como vacía

### Requirement: Frontera de solo lectura

La operación SHALL distinguir fallos de lectura o datos observados inválidos de configuración ausente. SHALL consultar únicamente datos de identificación y configuración. SHALL preservar los registros y omitir la generación de bloques, la evaluación de disponibilidad y las escrituras sobre configuración, reservas o pagos.

#### Scenario: Fuente inaccesible

- **WHEN** el repositorio devuelve un error de lectura o lanza una excepción
- **THEN** devuelve fallo técnico por lectura fallida, separado de ausencia de configuración

#### Scenario: Encabezado inválido

- **WHEN** una lectura exitosa identifica un recurso distinto al solicitado o entrega un encabezado mal formado, en variantes separadas
- **THEN** devuelve fallo técnico por datos inválidos sin proyectar bloques

#### Scenario: Horario comercial sin revisión

- **WHEN** la cancha tiene horario comercial y no existe una revisión registrada para la fecha
- **THEN** devuelve configuración ausente, sin generar bloques, usar el evaluador de G7-F9 ni producir cambios en la base
