# Delta · Consulta de agenda pública de gras HTTPS

## Purpose

Publicar el inventario elegible de gras sintético y consultar su programación completa por fecha civil, con estados sustentados y degradación explícita cuando falta evidencia de disponibilidad.

## ADDED Requirements

### Requirement: Inventario elegible en la ficha pública de cancha

La ficha publicada HTTPS SHALL conservar su contrato M02 y proyectar en `establecimiento.recursos` únicamente los recursos activos de gras sintético vinculados a la ficha publicada de categoría cancha. SHALL preservar la forma, el orden determinista por ID y el carácter informativo de capacidad y tarifa referenciales, omitiendo un dato opcional si falta acreditación o autorización para exponerlo. La composición ratificada SHALL emitir solo recursoId, nombre y modalidad, pues carece de política de exposición acreditada para capacidad o tarifa. SHALL conservar las demás modalidades y el catálogo. Fuentes RF02/RF15, RF03 y RN-02.

#### Scenario: Ficha publicada con recursos mezclados

- **WHEN** una ficha de cancha publicada contiene gras activo e inactivo, o existen recursos de otra ficha o modalidad
- **THEN** solo incluye sus recursos de gras activo, con datos referenciales válidos y permitidos.

#### Scenario: Ficha sin recursos elegibles y ficha fuera de publicación

- **WHEN** una ficha publicada carece de recursos elegibles o se consulta una ficha borrador o retirada
- **THEN** la primera conserva el 200 con recursos vacíos y las otras conservan la respuesta neutral de M02.

#### Scenario: El fallo de inventario no afirma ausencia

- **WHEN** no se puede obtener un inventario consistente para una ficha publicada
- **THEN** la operación responde 503 en vez de proyectar una lista vacía aparente.

### Requirement: Consulta pública neutral de agenda por recurso y fecha

El perfil HTTPS SHALL exponer solo GET de agenda por ID opaco canónico M03 y fecha civil gregoriana única en America/Lima. SHALL devolver 400 ante entrada inválida, 404 neutral cuando el recurso no sea de gras activo en su ficha de cancha publicada, y 405 con Allow GET ante verbo excluido. Una respuesta HEAD de método excluido SHALL omitir cuerpo. La consulta SHALL funcionar sin sesión y SHALL NOT reutilizar la ruta demo. Fuentes HU03, RF03 y ADR-005.

#### Scenario: Fecha válida y errores de entrada

- **WHEN** se consulta una fecha posible, o se envía un identificador inválido, falta fecha, se repite, hay query ajena, cuerpo positivo o fecha inexistente
- **THEN** una consulta válida y visible devuelve 200 y las variantes inválidas devuelven 400, sin lecturas de agenda para entradas inválidas.

#### Scenario: Visibilidad y modalidad con respuesta indistinguible

- **WHEN** el recurso no existe, está inactivo, pertenece a una ficha no publicada, carece de vínculo válido o su modalidad está excluida
- **THEN** devuelve el mismo 404 sin revelar el motivo ni evaluar disponibilidad.

#### Scenario: Verbo excluido

- **WHEN** se invoca la ruta con HEAD, POST, PUT o DELETE
- **THEN** devuelve 405 con Allow GET y HEAD carece de cuerpo.

### Requirement: Jornada derivada de la programación versionada

Disponibilidad SHALL reutilizar la semántica R1 para generar todos los bloques de 60 minutos del horario aplicable, alineados y ordenados por inicio en America/Lima, con extremos civiles completos y semiabiertos e identidad estable por recurso y comienzo civil. SHALL incluir arrastres válidos de la víspera según su revisión de origen. SHALL distinguir configuración generada, cerrada e indeterminada. Fuentes RN-02, RF03/RF09 y [R1](../../../../specs/gestion-operativa-disponibilidad/spec.md).

#### Scenario: Jornada completa y corrección futura

- **WHEN** aplica la jornada 07:00–23:00 y una revisión futura adelanta la apertura a 06:00
- **THEN** se consultan 16 y 17 bloques respectivamente, con las 16 claves compartidas intactas al comparar la misma fecha antes y después del cambio.

#### Scenario: Intervalos múltiples y cruce al cambiar de revisión

- **WHEN** la semana tiene dos intervalos disjuntos y un turno nocturno atraviesa medianoche al entrar otra revisión
- **THEN** se conservan los huecos y el arrastre de la revisión de apertura, con fecha final del día siguiente para el tramo que termina a las 00:00.

#### Scenario: Jornada cerrada frente a horario ausente o procedencia insuficiente

- **WHEN** hay configuración que cierra tras descontar arrastres, no hay horario, no hay revisión aplicable o no se acredita procedencia
- **THEN** el cierre devuelve 200 con estado cerrada y lista vacía; las demás variantes devuelven 200 indeterminada, lista vacía y motivo correspondiente.

### Requirement: Clasificación sustentada y degradación inicial

Cada bloque generado SHALL tener un estado de disponibilidad y permanecer en la agenda. La composición inicial SHALL emitir indeterminado incluso con OBS01 vigente o inventario de ocupaciones vacío. La semántica ratificada para habilitaciones posteriores SHALL exigir cobertura temporal, espacial y de fuentes coherente y suficiente para libre. SHALL exigir impedimento concluyente con atribución singular autoritativa para reservado o bloqueado. SHALL reservar impedido para incompatibilidad concluyente genérica o sin atribución singular. Contradicción pertinente, corte no coherente o carencia material SHALL preservar indeterminación. Fuentes RN-12/13, PC-04 y antecedentes D2–D6/AG-03.

#### Scenario: Ausencia de evidencia y acreditación de escritura vigente

- **WHEN** existe horario acreditado pero faltan fuentes de ocupación o relación espacial, aun con OBS01 vigente, tablas vacías o M05 ausente
- **THEN** se devuelven todos los bloques generados como indeterminados.

#### Scenario: Cobertura completa o parcial en una futura fuente ratificada

- **WHEN** las futuras fuentes autorizadas acreditan compatibilidad exhaustiva o dejan sin cubrir un periodo, espacio, escritor o fuente pertinente
- **THEN** la primera variante puede devolver libre en ese corte y la segunda permanece indeterminada.

#### Scenario: Atribución suficiente, genérica o contradictoria

- **WHEN** en una evaluación futura hay reserva confirmada válida, bloqueo operativo válido, impedimento concluyente genérico o múltiple, o contradicción pertinente sobre su fundamento
- **THEN** proyecta respectivamente reservado, bloqueado, impedido o indeterminado sin ocultar el bloque ni desempatar por origen.

#### Scenario: Cierre y bloqueo representan hechos distintos

- **WHEN** una jornada cerrada carece de arrastres o una futura restricción operativa cubre un bloque existente
- **THEN** el cierre carece de bloques y la restricción conserva el bloque configurado con su estado acreditado.

### Requirement: Instantánea íntegra y manejo de fallos

El sistema SHALL leer visibilidad, modalidad, actividad, procedencia, horario y revisiones en una unidad de lectura coherente. Cualquier fuente futura SHALL acreditar su relación con el corte lógico. Un faltante semántico legible SHALL degradar a indeterminado. Una adquisición fallida, corrupción estructural o imposibilidad de producir una respuesta íntegra SHALL devolver 503 sin resultados parciales. Fuentes ADR-008, RN-12 y antecedente D4.

#### Scenario: Publicación, actividad o selector cambia durante la lectura

- **WHEN** se modifica uno de esos datos mientras el servicio consulta la proyección o la agenda
- **THEN** el resultado observa una vista íntegra anterior o posterior, incluso una denegación posterior, sin mezclar revisiones ni estados de visibilidad.

#### Scenario: Fuente de otro corte y corrupción

- **WHEN** una futura fuente legible no corresponde al corte o una lectura falla de forma técnica
- **THEN** el primer caso degrada a indeterminado y el fallo técnico responde 503 sin lista parcial.

### Requirement: DTO saneado y consulta sin efecto

La agenda SHALL exponer solo IDs públicos, fecha, referencia temporal, instante de consulta, estado de configuración y bloques con clave estable, extremos civiles y estado. La indeterminación de configuración SHALL usar un código de motivo cerrado, sin referencias operativas. La consulta SHALL NOT escribir horarios, acreditar coberturas, reservar, retener, confirmar, cobrar ni revelar identidades privadas, pagos, compromisos o detalles de OBS01. Fuentes RN-12, N02 y ADR-007.

#### Scenario: Datos privados presentes en las fuentes

- **WHEN** las fuentes poseen identificadores de usuario o acreditación, textos privados o información financiera
- **THEN** ninguna de esas propiedades aparece en el DTO ni en errores y las lecturas no mutan persistencia.

#### Scenario: Lectura repetida sin garantía de confirmación

- **WHEN** se consulta nuevamente después de cambiar una revisión o un dato de visibilidad
- **THEN** se obtiene el estado del nuevo corte y ninguna respuesta anterior constituye reserva, retención o promesa de confirmación.

### Requirement: OpenAPI y preservación de perfiles

El perfil HTTPS SHALL documentar en Swagger/OpenAPI la agenda y el cambio de proyección de ficha, con parámetros y DTO cerrados donde corresponda, ejemplos, códigos y Cache-Control no-store en respuestas y errores. SHALL añadir una sola operación frente a las 21/22 de la base, conservar autorregistro deshabilitado por defecto, los contratos M01–M03 salvo la proyección autorizada, las operaciones privadas M04-R1 y los contratos demo. Fuentes ADR-005 y [contratos M02](../../../../specs/gestion-operativa-establecimientos/spec.md).

#### Scenario: Documentación real en ambos perfiles de autorregistro

- **WHEN** se inicia HTTPS con autorregistro deshabilitado y habilitado
- **THEN** Swagger y el OpenAPI servido describen la misma agenda con 22 y 23 operaciones respectivamente, sin ampliar otras rutas ni seguridad.

#### Scenario: Separación de demo y API privada

- **WHEN** se cotejan operaciones y rutas del perfil demo y de la API privada anterior
- **THEN** se preservan sus contratos y la composición demo no expone la agenda operativa HTTPS.
