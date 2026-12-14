## MODIFIED Requirements

### Requirement: Gestión privada del propietario HTTPS (`/cuenta/establecimientos/**`)

La aplicación web SHALL habilitar para el rol `propietario` autenticado por cookie las rutas `/cuenta/establecimientos`, `/cuenta/establecimientos/nuevo`, `/cuenta/establecimientos/:establecimientoId/editar` y `/cuenta/establecimientos/:establecimientoId`, con alta en seis pasos según D-20, un solo POST de borrador y edición por secciones de información general, ubicación, contacto, horarios y fotografías. La categoría SHALL permanecer inmutable y el contacto publicado SHALL admitir cambios separados según R1.

#### Scenario: Alta propia en borrador

- **WHEN** un propietario autenticado completa los 6 pasos visuales y confirma el envío en `/cuenta/establecimientos/nuevo`
- **THEN** se emite un único `POST /api/v1/propietario/establecimientos` y al recibir `201` se muestra el borrador creado sin publicarlo automáticamente.

#### Scenario: Alta con respuesta perdida o incierta

- **WHEN** `POST /api/v1/propietario/establecimientos` falla por timeout, red o `503`
- **THEN** no se reintenta `POST` automáticamente, se informa resultado incierto y se ofrece consultar `/cuenta/establecimientos` sin atribuir inequívocamente un registro encontrado al envío perdido.

#### Scenario: Edición de borrador propio

- **WHEN** el propietario edita campos permitidos de un establecimiento propio en `borrador`
- **THEN** se envía `PATCH /api/v1/propietario/establecimientos/{id}` únicamente con los campos modificados y el estado actualizado se refleja solo tras recibir `200`.

#### Scenario: Limpieza de campos opcionales con null

- **WHEN** el propietario solicita eliminar `descripcionPublica`, `ubicacion.referencia`, `ubicacion.coordenadas` o `contactoWhatsApp` de un borrador
- **THEN** el frontend envía `null` en la propiedad correspondiente de `M02Edicion` sin alterar los demás campos omitidos.

#### Scenario: Categoría inmutable en edición

- **WHEN** el propietario abre `/cuenta/establecimientos/:id/editar`
- **THEN** el campo `categoria` se muestra en solo lectura y nunca se incluye en el cuerpo `PATCH`.

#### Scenario: Aislamiento entre propietarios

- **WHEN** un propietario consulta o intenta editar un establecimiento ajeno y el backend responde `404`
- **THEN** la interfaz muestra estado neutro de recurso no disponible sin revelar titularidad ajena.

#### Scenario: Revocación acotada de WhatsApp en publicado

- **WHEN** el propietario confirma el diálogo de revocación en `/cuenta/establecimientos/:id` para un establecimiento `publicado` con contacto
- **THEN** se envía `PATCH` con `{"contactoWhatsApp":null}`, tras `200` se actualiza el detalle privado manteniendo el estado `publicado` y nuevas consultas a la ficha pública omiten el enlace.

## ADDED Requirements

### Requirement: Ubicación voluntaria y navegación pública

La web SHALL usar Leaflet y Geoapify en modo real a demanda, con atribución visible, sin geocodificar ni almacenar teselas. La web SHALL mantener dirección, distrito y referencia editables según estado y ofrecer mapa opcional con zoom, toque, arrastre y alternativa por teclado. Solo SHALL solicitar posición por acción expresa y guardar el punto tras confirmación. El portal SHALL cargar mapa a demanda y ofrecer Cómo llegar solo para un par público confirmado. OBS-ACE-05.

#### Scenario: Mapa real con captura habilitada

- **WHEN** el titular coloca o desplaza el marcador sobre la cartografía
- **THEN** se calcula el par local y se solicita confirmación sin guardar automáticamente ni enviar identificadores del proveedor.

#### Scenario: Modos aislados

- **WHEN** falta configuración válida o se solicita simulación fuera de pruebas
- **THEN** se evita toda petición cartográfica y se conserva la dirección y el ingreso manual.

#### Scenario: Permiso denegado o impreciso

- **WHEN** no se consigue una posición fiable
- **THEN** se conserva el formulario con selección manual y no se guarda el centro inicial.

#### Scenario: Fallo del proveedor

- **WHEN** las teselas fallan en la ficha
- **THEN** siguen disponibles dirección, reintento, fotos, disponibilidad, reserva y pago demo sin pedir ubicación al cliente.

#### Scenario: Sin par confirmado

- **WHEN** solo hay dirección
- **THEN** se muestra texto sin destino ni mapa ficticios.

#### Scenario: Destino válido

- **WHEN** se pulsa Cómo llegar
- **THEN** se abre Google Maps con destino codificado sin origen ni clave.

#### Scenario: Ampliación accesible

- **WHEN** el titular amplía, cambia la orientación o vuelve al formulario con Cerrar mapa o Escape
- **THEN** la vista SHALL conservar centro, zoom, marcador, confirmación, atribución y formulario sin escrituras. Al cerrar se restauran foco y desplazamiento.

#### Scenario: Prioridad de acciones

- **WHEN** el titular elige o mueve el punto
- **THEN** la web SHALL distinguir candidato morado y confirmado verde mediante texto e icono, solicitar nueva confirmación y conservar el ajuste manual entre las opciones secundarias.

#### Scenario: Ficha comercial

- **WHEN** se consulta una ficha
- **THEN** la web SHALL destacar la reserva y agrupar contacto autorizado, ruta válida y compartir sin cargar el mapa antes de solicitarlo.

### Requirement: Guía accionable de preparación

El detalle SHALL distinguir preparación, publicación y activación según lecturas privadas, ofrecer acceso por pendiente y señalar opcionales sin porcentajes. OBS-ACE-06.

#### Scenario: Publicación sin cancha lista

- **WHEN** la administración publica con recursos incompletos
- **THEN** la guía conserva pendientes y no ofrece reserva por ese solo hecho.

#### Scenario: Corrección pendiente

- **WHEN** el propietario propone una nueva dirección
- **THEN** el detalle distingue vigente y propuesta y la revisión administrativa permite decidir con motivo.

### Requirement: Captura voluntaria de la entrada

La web SHALL capturar automáticamente el par al seleccionar o terminar de desplazar el marcador, solicitar confirmación explícita de la entrada y conservar una vía sin proveedor. Fuente D-GEO01-02 ratificada.

#### Scenario: Selección de entrada
- **WHEN** se mueve el punto tras confirmarlo
- **THEN** cambia el candidato local, se invalida la confirmación y no hay escritura hasta reconfirmar y guardar.

#### Scenario: Sin servicio
- **WHEN** no hay clave, falla la red o se agota la cuota
- **THEN** se conserva la dirección, el punto guardado y el resto del formulario, con reintento manual.

### Requirement: Apertura informativa y compartición pública

La ficha SHALL mostrar apertura según semana vigente de Lima y actualizarla sin inferir disponibilidad. SHALL permitir compartir exclusivamente la URL pública por acción voluntaria. Mandato secciones 16 y 29.

#### Scenario: Medianoche y continuidad
- **WHEN** una sesión atraviesa medianoche o el extremo de dos intervalos adyacentes
- **THEN** se mantienen arrastres y continuidad y se recalcula el cierre sin usar una semana aún futura.

#### Scenario: Ausencia o fallo de lectura
- **WHEN** falta información fiable
- **THEN** se muestra Horario no informado y no se deduce cierre de una lista vacía.

#### Scenario: Compartición limpia
- **WHEN** el visitante pulsa Compartir
- **THEN** se comparte la ruta pública sin query, sesión o fragmento mediante Web Share o copia y se identifica el alcance local.

#### Scenario: Sin publicación
- **WHEN** la relectura responde 404 por suspensión o retiro
- **THEN** se retiran apertura, mapa, contacto y acción de compartir.
