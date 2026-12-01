# Aplicación web de demostración

## Purpose

Permitir descubrir establecimientos públicos y demostrar consultas y solicitudes iniciales de UrbanPulse desde un navegador conectado a la API REST local.

## Requirements

### Requirement: Descubrimiento y ficha pública

La aplicación SHALL presentar un inicio en español con buscador y accesos a canchas, karaokes, salones y recreos. SHALL consultar el catálogo REST con los filtros documentados de texto, categoría, distrito, dirección o referencia y servicio, y navegar según los metadatos de paginación. Cada tarjeta SHALL abrir la ficha pública por identificador. Corresponde al alcance de HU01/RF01 y HU02/RF02 documentado en la [propuesta](../../changes/archive/2026-12-01-sprint02-frontend-mvp/proposal.md).

#### Scenario: Buscar y abrir una ficha

- **WHEN** se busca por nombre y se agrega una categoría, un distrito, una ubicación o un servicio documentado
- **THEN** el catálogo muestra los resultados del GET filtrado, la navegación usa el desplazamiento que devuelve la API y la ficha muestra la información pública del establecimiento elegido.

#### Scenario: Respuestas de lectura diferenciadas

- **WHEN** la lectura está en curso, el catálogo devuelve 200 sin coincidencias, la ficha devuelve 404 o falla la petición
- **THEN** se muestra respectivamente carga, resultados vacíos con opción de ajustar filtros, ficha no encontrada o error con opción de reintentar la lectura.

### Requirement: Registro y consulta de solicitud inicial de demo

La aplicación SHALL ofrecer un formulario local de salón o recreo con datos sintéticos para el alcance inicial de HU05/RF07. SHALL validar modalidad, unidad, fecha y cantidad de asistentes y enviar los campos requeridos por OpenAPI. SHALL informar «Solicitud registrada» tras recibir 201 y permitir consultar la solicitud por su ID con el GET real. El formulario SHALL estar disponible desde la navegación de demo. El enlace desde una ficha SHALL requerir una asociación contractual entre ficha y unidad.

#### Scenario: Registrar y recuperar por identificador

- **WHEN** se envía una solicitud válida de salón o recreo y el POST devuelve 201
- **THEN** se abre la consulta por ID y se muestran los datos devueltos por el GET 200, incluso tras recargar la ruta.

#### Scenario: Rechazo o resultado incierto

- **WHEN** se recibe 400 o 409, o se pierde la respuesta de un POST
- **THEN** la interfaz conserva los datos, muestra el rechazo o la incertidumbre y permite consultar por identificador en caso incierto. Un envío pendiente impide un segundo POST simultáneo.

### Requirement: Consulta condicional de cancha

La aplicación SHALL habilitar la consulta HU03/RF03 por recurso publicado y fecha solo con el contrato REST aprobado, disponible y documentado en la instancia de demo. SHALL mostrar los bloques y los dictámenes de la respuesta con su alcance informativo. Cuando falte la operación, la ficha SHALL informar que la consulta aún no está habilitada.

#### Scenario: Resultados de cancha

- **WHEN** la API habilitada devuelve bloques, una configuración acreditada sin bloques, una configuración indeterminada o una falla técnica
- **THEN** la interfaz muestra el dictamen de cada bloque con sus límites civiles, ausencia de bloques configurados, imposibilidad de determinar disponibilidad o error, respectivamente. Las fichas y la consulta carecen de acciones de confirmación o pago.

### Requirement: Navegación y presentación adaptable

La aplicación SHALL ofrecer navegación operable con teclado y con controles etiquetados. Las pantallas SHALL adaptarse al ancho disponible y los cambios de estado deberán ser perceptibles por tecnologías de asistencia.

#### Scenario: Recorrido móvil y escritorio

- **WHEN** se recorren inicio, catálogo, ficha y solicitudes a 375 px y 1280 px
- **THEN** los controles y mensajes permanecen visibles y operables sin desplazamiento horizontal, y las rutas de catálogo, ficha y solicitud se pueden abrir directamente.
