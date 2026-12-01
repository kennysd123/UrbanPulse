# consulta-privada-configuracion-temporal-rf09-demo Specification

## Purpose

Permitir que el panel del propietario consulte horarios informativos y bloques registrados de cancha, conservando la separación entre configuración y disponibilidad acreditada.

## Requirements

### Requirement: CT-01 — Titularidad y alcance privado

La demo SHALL exigir bearer vigente, rol propietario y titularidad persistida sobre el establecimiento en la misma instantánea que los datos consultados. Para bloques SHALL acreditar el par exacto, categoría cancha y modalidad `gras_sintetico`. Las lecturas propias SHALL admitir establecimientos en borrador, publicados y retirados y recursos activos e inactivos. Fuentes HU07/RF09, RN-19 y ADR-007.

#### Scenario: Acceso autorizado sin cambio de estado

- **WHEN** el titular consulta sus horarios o los bloques de una cancha propia válida, incluidos borrador, retirado e inactivo en variantes separadas
- **THEN** recibe 200 y conserva el estado de los registros

#### Scenario: Acceso inválido o fuera de alcance

- **WHEN** falta bearer válido, venció o se revocó, el rol es incorrecto, la ficha o el par es inexistente, ajeno o cruzado, o el recurso propio no es una cancha compatible, en variantes separadas
- **THEN** responde respectivamente 401, 403, 404 neutral o 409 por incompatibilidad acreditada, sin exponer datos de terceros

### Requirement: CT-02 — Horario de atención informativo

El GET privado de horarios SHALL devolver el horario informativo almacenado para el establecimiento propio, con solo sus campos `dias`, `horaApertura` y `horaCierre` en el orden registrado. SHALL conservar la lista vacía y rechazar datos estructuralmente inválidos como fallo de lectura, sin inferir cierre, crear bloques ni alterar horarios. Fuente HU07/RF09 y proyección informativa existente.

#### Scenario: Horarios existentes, vacíos o inválidos

- **WHEN** el propietario consulta un horario existente, uno vacío o uno con datos inconsistentes, en variantes separadas
- **THEN** obtiene 200 con los textos registrados, 200 con lista vacía o 503, respectivamente, sin evaluar disponibilidad

### Requirement: CT-03 — Bloques de cancha por fecha civil de inicio

El GET privado de bloques SHALL recibir una sola fecha gregoriana `YYYY-MM-DD` válida y aplicar G7-F10. SHALL conservar extremos civiles completos en `America/Lima`, fin posterior con fecha explícita, duraciones variables, adyacencia y solapamientos registrados. SHALL ordenar por inicio y luego por ID binario. Fuentes RN-01/02 y G7-F10.

#### Scenario: Fecha de inicio, cruce de medianoche y solapamientos

- **WHEN** la única revisión contiene bloques válidos adyacentes, solapados o que cruzan medianoche, en variantes separadas
- **THEN** devuelve sus extremos completos y su orden, preserva el fin del día indicado y omite bloques iniciados en otra fecha

#### Scenario: Configuración registrada, vacía e indeterminada

- **WHEN** hay una revisión con bloques, una revisión vacía, cero revisiones o varias revisiones, en variantes separadas
- **THEN** las dos primeras variantes devuelven 200 con estado registrado y su revisión, las otras devuelven 200 con estado indeterminado, su motivo y lista vacía sin elegir revisión, y ninguna acredita disponibilidad

#### Scenario: Lectura fallida o periodo inválido

- **WHEN** falla SQLite o la revisión única contiene extremos inválidos o IDs duplicados, en variantes separadas
- **THEN** responde 503 sin proyectar una lista parcial ni tratar el fallo como configuración vacía

### Requirement: CT-04 — Contrato REST y preservación de compromisos

El perfil privado SHALL documentar ambos GET en Swagger/OpenAPI, incluidos parámetros, seguridad, DTO, estados, errores y ejemplos. SHALL rechazar cuerpos, parámetros ajenos y otros métodos en esas rutas. SHALL omitir escrituras de horario, bloques, ocupaciones, restricciones, evidencia, solicitudes y compromisos. Fuentes RN-12/13 y ADR-004/005.

#### Scenario: Peticiones repetidas y llamadas fuera del contrato

- **WHEN** se repite una consulta válida sobre la misma configuración o se envía un cuerpo, query inválida o método distinto de GET, en variantes separadas
- **THEN** la consulta repetida conserva su resultado y las variantes inválidas devuelven 400 o 405 con `Allow: GET` según corresponda, sin escrituras

#### Scenario: Consulta privada frente a disponibilidad pública

- **WHEN** se consulta una revisión privada registrada, incluso vacía, y la consulta pública carece de los testigos exigidos
- **THEN** la información privada conserva su alcance y la disponibilidad pública permanece indeterminada según su contrato, sin garantías, retenciones, confirmaciones ni pagos
