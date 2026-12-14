# — Gestión operativa de Establecimientos

## Purpose

Permitir gestionar, revisar y publicar fichas informativas en el perfil HTTPS mediante identidad y titularidad acreditadas, preservando la separación de la demo y la visibilidad autorizada.

## Requirements

### Requirement: Alta propia y vínculo acreditado

El perfil HTTPS SHALL permitir alta mediante `POST /api/v1/propietario/establecimientos` a un propietario autenticado con permiso de alta. SHALL generar su ID y crear un borrador con un único vínculo acreditado derivado del principal en la misma transacción que verifica elegibilidad y conserva evidencia. Entradas declaradas de identidad, estado o titularidad SHALL rechazarse. Fuentes HU06/RF08 y guardas RF08.

#### Scenario: Alta de borrador propio

- **WHEN** un propietario autorizado registra nombre, categoría y dirección con distrito admitido
- **THEN** recibe 201 tras confirmar borrador y vínculo, y la ficha no se publica automáticamente.

#### Scenario: Fallo al vincular o confirmar

- **WHEN** la elegibilidad deja de acreditarse o falla la persistencia del vínculo durante el alta
- **THEN** no queda un borrador ni un vínculo parcial y se devuelve el error aplicable.

### Requirement: Consultas y edición propias

El perfil HTTPS SHALL permitir listar y consultar establecimientos propios de los tres estados y editar borradores propios con permiso, con las excepciones de gestión separada de contacto y solicitud de corrección y de edición publicada limitada descritas abajo. SHALL verificar vigencia del permiso y titularidad en la transacción de escritura. El 404 de recurso ajeno, ausente o carente de evidencia SHALL ser uniforme. Un propietario que solicita editar un registro propio retirado SHALL recibir 409. En un registro publicado, en la sección descriptiva el propietario SHALL poder editar únicamente `nombrePublico`, `descripcionPublica` y `ubicacion.referencia`, con un evento que conserve valores anteriores, actor y fecha; dirección, distrito, coordenadas y cualquier otro campo SHALL recibir 409 salvo contacto, solicitud de corrección y atención informativa en secciones independientes de R1. La edición publicada SHALL NOT alterar importes, condiciones ni datos de Reservas existentes, ni la procedencia técnica de la ficha. El cambio geográfico de borrador con ocupación comprometida SHALL seguir recibiendo 409. La edición parcial SHALL preservar omisiones y tratar `null` como eliminación solo en opcionales autorizados. La consulta propia SHALL incluir el estado administrativo y las observaciones abiertas. Fuentes HU06/RF08, precedencia RF08 y D-12 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Aislamiento y paginación

- **WHEN** A lista y consulta con registros propios, ajenos y legados sin vínculo acreditable
- **THEN** solo incluye propios antes de paginar, y las consultas y ediciones ajenas, ausentes o sin vínculo comparten 404 neutro.

#### Scenario: Titular cambia antes del efecto

- **WHEN** se acredita inicialmente titularidad pero deja de ser verificable antes del efecto
- **THEN** la escritura no confirma cambios y conserva el 404 neutro aplicable.

#### Scenario: Edición publicada limitada

- **WHEN** el titular de un establecimiento publicado cambia su nombre público y su referencia, o intenta cambiar su dirección o distrito
- **THEN** el primer cambio se aplica con un evento que conserva los valores anteriores y sin alterar la procedencia técnica, las acreditaciones ni las declaraciones; el segundo recibe 409 sin cambios.

### Requirement: Revisión administrativa y transiciones acotadas

El administrador con permiso específico SHALL poder listar y consultar establecimientos bajo RF15, con búsqueda por nombre o descripción y por ubicación, filtros por distrito, estado de publicación, estado administrativo y observación abierta, y con los datos mínimos del titular (identificador, correo y estado de su cuenta). Un administrador con permiso de publicación SHALL poder transicionar borrador a publicado solo si constan nombre, categoría, distrito, dirección y titularidad acreditada y la ficha no está suspendida. Un administrador con permiso de retirada SHALL poder transicionar publicado a retirado con motivo registrado. La transición SHALL cotejar estado esperado y estado vigente, revalidar permiso y guardas, y conservar fecha, actor, transición y motivo aplicable junto al efecto. Al publicar, las observaciones abiertas SHALL cerrarse en la misma transacción. Las respuestas administrativas SHALL NOT incluir el contacto privado, datos de cobro ni datos de clientes. El administrador SHALL NOT adquirir titularidad, operar el establecimiento ni obtener permisos financieros. Las transiciones no enumeradas en este requisito y en el estado administrativo reversible quedan excluidas. Fuentes HU11/RF15, ADR-007 y D-04 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Publicación y retirada con historial

- **WHEN** cada operación autorizada se solicita con el estado esperado vigente y los mínimos o motivo aplicables
- **THEN** se confirma la transición, junto a su evidencia, y la visibilidad se ajusta al estado.

#### Scenario: Acceso insuficiente y concurrencia

- **WHEN** un principal carece de permiso específico o dos operaciones compiten con el mismo estado esperado
- **THEN** se deniega el acceso insuficiente, a lo sumo un efecto se confirma para ese estado y la transición obsoleta recibe 409 sin duplicar historial.

#### Scenario: Búsqueda y filtros administrativos

- **WHEN** el administrador filtra por `estado=borrador` y busca por una parte del nombre
- **THEN** recibe solo los borradores coincidentes con el correo de su titular, sin contacto privado.

#### Scenario: Publicación de una ficha suspendida

- **WHEN** el administrador intenta publicar un borrador suspendido
- **THEN** recibe `409 establecimiento_suspendido` y el borrador se conserva.

### Requirement: Catálogo y ficha de publicados

El catálogo y la ficha SHALL leer publicaciones desde la fuente relacional, con paginación determinista y filtros base de texto, categoría, distrito y ubicación en catálogo. Las lecturas iniciadas después del COMMIT de retirada o de suspensión administrativa SHALL excluir el establecimiento, y la ficha SHALL responder 404 uniforme para borrador, retirado, suspendido o inexistente. La ubicación SHALL conservar dirección civil y coordenadas únicamente como par opcional. Ambas lecturas SHALL omitir pares sin confirmación expresa del titular para difusión. Para cancha rige M04 y para las demás categorías la semana informativa propia de M02. La publicación SHALL seguir siendo informativa. La ficha SHALL distinguir la semana vigente estructurada de ausencia o lectura fallida, con hora de evaluación y sin persistir apertura. La ficha SHALL proyectar el horario semanal **vigente** del establecimiento (`horariosAtencion`), agrupando días consecutivos con el mismo intervalo, omitiendo los días cerrados e indicando el cruce de medianoche; sin horario vigente SHALL devolver una lista vacía y SHALL NOT inventar horarios. Un fallo al leer el horario SHALL NOT impedir la ficha. Fuentes RF01/HU01, RF02/HU02, alcance de retirada de ADR-010, D-04 de ADM01 y D-19 de ADM01-E (observación 24.1). RF16 permanece parcial.

#### Scenario: Visibilidad observada después de transición

- **WHEN** un mismo establecimiento pasa de borrador a publicado, se suspende, se reactiva y pasa de publicado a retirado
- **THEN** solo aparece mientras está publicado y activo, y nuevas lecturas posteriores a la suspensión o la retirada excluyen la ficha y su contacto.

#### Scenario: Ficha informativa sin dependencias operativas

- **WHEN** un borrador cumple los mínimos de publicación y carece de recursos, disponibilidad o condiciones financieras
- **THEN** se puede publicar informativamente sin habilitar una reserva o pago y sin simular datos inexistentes.

#### Scenario: Horario de atención publicado

- **WHEN** un establecimiento publicado tiene un horario vigente de lunes a viernes de 08:00 a 23:00 y sábado y domingo de 07:00 a 01:00 del día siguiente, y otro programado para el futuro
- **THEN** la ficha devuelve dos grupos («Lunes a viernes», «Sábado y domingo» con `diaSiguiente`) del horario vigente, sin el programado.

### Requirement: Contacto de WhatsApp con autorización explícita

El perfil HTTPS SHALL asociar el contacto al establecimiento y conservar el número normalizado y la autorización explícita de publicación. SHALL construir un enlace usando exclusivamente el destino https://wa.me/ y los dígitos del número normalizado. La ficha SHALL proyectar el enlace solo si permanece publicada y el contacto sigue autorizado. Los enlaces arbitrarios SHALL rechazarse. Fuentes RF17/HU12, RC08, RN-20 y DF-02 para el límite de aceptación.

#### Scenario: Contacto opcional y autorización revocada en borrador

- **WHEN** antes de publicar un borrador no se configura contacto o se elimina o desautoriza el que tenía
- **THEN** la ficha publicada carece de enlace y la ausencia de contacto no impide publicar.

#### Scenario: Enlace controlado

- **WHEN** se publica un contacto autorizado con número válido, o se intenta enviar una URL arbitraria
- **THEN** la ficha válida contiene el enlace generado y la URL arbitraria se rechaza sin modificar el contacto.

### Requirement: Migración aditiva del piloto coordinada

El perfil HTTPS SHALL utilizar una sola secuencia versionada para el esquema SQLite del piloto, conservar cuentas y sesiones al actualizar y rechazar bases ajenas o demo. SHALL preservar integridad referencial y revertir en forma segura una migración fallida. Fuentes ADR-008 y contrato implementado de persistencia M01.

#### Scenario: Base nueva y actualización desde M01

- **WHEN** el coordinador abre una base nueva o actualiza la versión vigente de M01
- **THEN** el esquema compatible se aplica en orden y las cuentas y sesiones válidas existentes conservan su uso.

#### Scenario: Error de migración o base ajena

- **WHEN** falla un paso de migración o el identificador corresponde a una base demo o ajena
- **THEN** el perfil no se inicia y la base conserva su estado anterior sin cambios parciales.

### Requirement: Contrato OpenAPI y separación HTTPS

El perfil SHALL usar la cookie y los roles efectivos del contrato M01, validar origen exacto en mutaciones HTTP y mantener separados los adaptadores demo Bearer. SHALL documentar en OpenAPI las nueve operaciones HTTPS, roles y permisos, códigos, cabeceras, DTO cerrados y errores saneados. Las rutas y respuestas demo SHALL conservar su compatibilidad. Fuentes ADR-005/007, M01 sincronizada y guardas RF08.

#### Scenario: Correspondencia entre Swagger y HTTP

- **WHEN** se verifican las rutas montadas sobre HTTPS mediante un navegador o Swagger de la instancia controlada
- **THEN** se observa correspondencia OpenAPI con éxito, rol insuficiente, credencial inválida y errores de entrada y origen, y una credencial Bearer demo no autoriza el perfil HTTPS.

### Requirement: Revocación acotada del contacto publicado

El PATCH privado SHALL aceptar como única sección de contacto el objeto contactoWhatsApp con número y autorización explícita para guardar o sustituir en publicado propio, o null para revocar. SHALL revalidar sesión, permiso, titularidad y estado dentro de la transacción. Al revocar SHALL eliminar el contacto vigente, conservar evidencia restringida y mantener el estado publicado. Las nuevas lecturas tras el COMMIT de revocación SHALL omitir el enlace. SHALL excluir edición mixta y cualquier modificación de retirados.

#### Scenario: Revocación de un contacto publicado

- **WHEN** el propietario acreditado revoca el contacto de su establecimiento publicado
- **THEN** la ficha sigue publicada y las nuevas lecturas omiten el enlace, con una evidencia única del efecto aunque se repita la petición.

#### Scenario: Revocación mixta o con permiso vencido

- **WHEN** el PATCH incluye otros campos, intenta reemplazar el número sin autorización booleana o con versión obsoleta o la autoridad deja de acreditarse antes del efecto
- **THEN** no cambia el establecimiento, el contacto ni su historial.

### Requirement: Política comercial general de gras bajo titularidad

M02 SHALL autorizar al titular vigente para consultar y cambiar su política general de gras con revisión esperada. SHALL distinguir predeterminados heredables y restricciones obligatorias versionadas, con vigencia verificable y trazabilidad del escritor mediante historial inmutable de solo anexión (`I1`: `desde >= ahora`, `desde > último desde`, `revisionEsperada` exacta), sin edición ni borrado de revisiones previas. La política general SHALL NOT crear horarios ni administrar la revisión específica M03. Fuente RF08, D01–D02, D6 (I1/I4), D9 y fe de erratas O13.

En el borde HTTP, M02 SHALL validar el patrón de `establecimientoId` devolviendo `400` ante entrada inválida (O13), y en `PUT` SHALL distinguir `400` (entrada inválida), `413` (`solicitud_demasiado_grande` sobre 16 384 bytes) y `415` (`tipo_contenido_no_admitido` cuando no es JSON UTF-8), ejecutando la escritura bajo la frontera transaccional serializada única (`I4`).

#### Scenario: Titular y revisión vigente

- **WHEN** el titular actual presenta un cambio válido en la revisión esperada con `desde` posterior y no retroactivo
- **THEN** M02 registra una única revisión vigente por anexión según su intervalo y conserva el historial inmutable.

#### Scenario: Solicitante ajeno o edición concurrente

- **WHEN** falta titularidad vigente o la revisión esperada ya no coincide en la frontera serializada
- **THEN** M02 rechaza el cambio (`401`/`403`/`404`/`409` según corresponda) sin modificar la política ni revelar información a terceros.

#### Scenario: Paridad de transporte 413, 415 y validación de identificador

- **WHEN** se envía a `PUT` un tipo de contenido no admitido, un cuerpo superior a 16 384 bytes, o un `establecimientoId` fuera de patrón en `GET`/`PUT`
- **THEN** M02 responde `415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` o `400`, respectivamente, sin ejecutar escritura.

#### Scenario: Revisión M02 concurrente con adquisición o compromiso vivo

- **WHEN** una revisión M02 no retroactiva compite con un inicio comercial M05 sobre la frontera serializada (`I4`)
- **THEN** la operación que entra primero se compromete y el inicio posterior con `condicionesVersion` obsoleta es rechazado con `409`, preservando intactas las instantáneas ya comprometidas (`I2`/`I5`).

### Requirement: Estado administrativo reversible del establecimiento

El sistema SHALL distinguir el estado administrativo (`activo` o `suspendido`) del estado de publicación, que se conserva como dimensión independiente. Un administrador SHALL poder suspender o reactivar un establecimiento no retirado cotejando el estado esperado y con motivo obligatorio. Mientras esté suspendido, el establecimiento SHALL NOT aparecer en el catálogo, la ficha, la agenda pública ni la consulta pública de horarios y tarifas, y SHALL NOT admitir selecciones, retenciones ni operaciones de reserva nuevas; la decisión SHALL tomarse en la misma transacción que la escritura de M05, sin crear otra autoridad de disponibilidad. Las Reservas confirmadas SHALL conservarse y seguir visibles para su cliente y para su propietario, que conserva el historial, la agenda operativa y la consulta de sus reservas. La suspensión SHALL rechazarse temporalmente con `409 operaciones_en_curso`, sin cambiar el estado, mientras el establecimiento tenga una retención vigente no confirmada, un intento de pago en curso o un resultado financiero incierto; la ausencia de retención vigente SHALL NOT considerarse suficiente. La suspensión SHALL NOT cancelar pagos, liberar retenciones, confirmar reservas ni ampliar los permisos financieros del administrador, y la recuperación y la conciliación M08 SHALL seguir disponibles. SHALL informar el número de Reservas confirmadas futuras. El titular SHALL ver el estado y el motivo. Cada transición SHALL registrar actor, motivo y fecha. Fuentes: HU11/RF15 y D-04 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Suspensión de un publicado con reservas futuras

- **WHEN** un administrador suspende un establecimiento publicado sin operaciones en curso y con una Reserva confirmada para mañana
- **THEN** la ficha deja de ser pública, una nueva selección responde como no encontrada, y la Reserva confirmada sigue visible para el cliente y el propietario sin cambios.

#### Scenario: Suspensión con operaciones financieras en curso

- **WHEN** existe una retención vigente no confirmada, o un intento de pago pendiente o incierto aunque la retención haya vencido
- **THEN** la suspensión recibe `409 operaciones_en_curso` con los conteos por tipo y el estado no cambia.

#### Scenario: Carrera entre suspensión e inicio de reserva

- **WHEN** una suspensión y un inicio de reserva compiten por el mismo establecimiento
- **THEN** si el inicio confirma primero, la suspensión recibe `409 operaciones_en_curso`; si la suspensión confirma primero, el inicio responde como no encontrado sin retención ni obligación.

#### Scenario: Reactivación

- **WHEN** el administrador reactiva el establecimiento suspendido con el estado esperado
- **THEN** recupera su visibilidad según su estado de publicación y queda registrado el evento.

### Requirement: Observaciones administrativas sobre borradores

Un administrador SHALL poder registrar observaciones de texto (1–1000) sobre un borrador. El titular SHALL verlas como abiertas en su consulta propia. Las observaciones abiertas SHALL cerrarse al publicarse el establecimiento, conservando autor y fecha. Las observaciones SHALL NOT aplicarse a establecimientos publicados ni retirados. Fuente: D-04 de ADM01.

#### Scenario: Observación y corrección

- **WHEN** el administrador observa un borrador, el titular lo corrige y el administrador lo publica
- **THEN** el titular ve la observación abierta antes de publicar y cerrada después, con autor y fecha.

#### Scenario: Observación sobre un publicado

- **WHEN** el administrador intenta observar un establecimiento publicado
- **THEN** recibe `409 conflicto_estado`.

### Requirement: Galería de fotografías del establecimiento

El titular autorizado SHALL poder gestionar una galería de hasta **10** fotografías por establecimiento propio en borrador, publicado o suspendido: cargar (multipart, una sola parte `archivo`, cabecera opcional `Idempotency-Key`), reemplazar, eliminar, elegir la portada y ordenar con el orden completo esperado. Un establecimiento retirado SHALL admitir solo la consulta de su galería (`409 establecimiento_retirado` en modificaciones). El sistema SHALL validar el contenido real (JPG, PNG o WebP por firma, coherencia con tipo declarado y extensión, máximo 5 MB, dimensiones mínimas y máximas, sin animación ni SVG, documentos o ejecutables), corregir la orientación, retirar metadatos y ubicación, y conservar una principal de hasta 1920 px y una miniatura de hasta 480 px en WebP. SHALL existir exactamente una portada mientras haya fotografías; al eliminar la portada SHALL pasar a serlo la primera del orden restante. El cupo SHALL respetarse bajo cargas concurrentes. Las fotografías SHALL NOT alterar publicación, observaciones, acreditaciones, declaraciones, horarios, tarifas, reservas ni pagos. El administrador SHALL ver las fotografías en el detalle de revisión y SHALL NOT modificarlas. Fuentes HU17/RF23, ADR-015 y D-13–D-18 de ADM01-E (12/12/2026).

#### Scenario: Cupo bajo concurrencia

- **WHEN** el titular envía a la vez más cargas válidas que el cupo restante
- **THEN** solo se registran hasta el máximo, las demás reciben `409 cupo_fotografias_agotado` con el máximo, y el orden queda 1..n con una sola portada.

#### Scenario: Contenido rechazado

- **WHEN** se envía un PNG con extensión `.jpg`, un SVG, un PDF, un ejecutable, un archivo truncado, una imagen animada o una de dimensiones excesivas
- **THEN** se rechaza con un error natural (415 o 422) sin registrar metadatos ni objetos.

#### Scenario: Visibilidad del contenido

- **WHEN** se solicita el contenido de una fotografía de un borrador, de un establecimiento suspendido o de uno publicado
- **THEN** los dos primeros solo se entregan al titular y al administrador (404 para los demás), y el publicado se entrega a cualquier visitante, siempre con `Cache-Control: private, no-cache`.

### Requirement: Fotografías en catálogo y ficha

El catálogo SHALL incluir la `portada` de cada establecimiento publicado que la tenga y la ficha SHALL incluir la galería del establecimiento y la de cada recurso activo, ordenadas y con URL de contenido servidas por el backend. Estas proyecciones SHALL leer solo metadatos: la indisponibilidad del almacenamiento SHALL NOT impedir el catálogo, la ficha, la disponibilidad, las reservas ni los pagos. Fuentes HU17/RF23, RF01/RF02 y ADR-015.

#### Scenario: Almacenamiento no disponible

- **WHEN** el almacenamiento de objetos no responde
- **THEN** catálogo y ficha responden 200 con sus metadatos y el contenido de la imagen responde 503 sin términos técnicos.

### Requirement: Consistencia del almacenamiento de fotografías

Las cargas SHALL procesarse fuera de toda transacción SQLite y registrarse como pendientes antes de guardar los objetos; la publicación SHALL ocurrir en una transacción corta. Un fallo o resultado incierto del almacenamiento SHALL dejar la fotografía como fallida y registrar obligaciones persistentes de limpieza de sus claves; el sistema SHALL NOT reenviar a ciegas una mutación de resultado incierto. Las pendientes vencidas tras un reinicio SHALL pasar a fallidas con su limpieza. La conciliación SHALL eliminar solo claves registradas y no en uso, con reintentos crecientes que sobreviven al reinicio. Un reemplazo SHALL conservar la fotografía anterior hasta que la nueva esté guardada. La repetición de una carga con la misma clave de idempotencia y el mismo archivo SHALL devolver la misma fotografía sin otra carga, y con otro archivo `409`. Fuentes RF23, ADR-015 y D-16 de ADM01-E.

#### Scenario: Carga incierta

- **WHEN** el almacenamiento agota el tiempo después de aplicar la escritura
- **THEN** la API responde `503 carga_no_confirmada`, no reintenta, la fotografía no aparece y la conciliación elimina los objetos registrados.

### Requirement: Migración v10 de metadatos multimedia

La autoridad de migraciones existente SHALL aplicar una migración aditiva v10 con las tablas de metadatos de fotografías y de obligaciones de limpieza, con restricciones de galería, orden único por galería, portada única, estados y claves foráneas, guarda de la versión previa v9, copia previa `VACUUM INTO` de una base existente, `integrity_check` y `foreign_key_check` limpios y apertura repetida sin nueva migración. SHALL NOT guardar imágenes ni Base64 en SQLite. Fuentes ADR-015 y D-17 de ADM01-E.

#### Scenario: Migración sobre una base v9

- **WHEN** se abre con la versión vigente una base v9 existente
- **THEN** se crea la copia previa, la versión pasa a 10 con integridad y claves foráneas limpias, y una segunda apertura no migra ni copia de nuevo.

### Requirement: Consentimiento por número en edición

El sistema SHALL normalizar a un único número internacional, condicionar el enlace al consentimiento vigente y comprobar versión en altas o sustituciones de contacto publicado. La suspensión de ficha SHALL permitir solo ocultar o eliminar contacto sin cambiar número. HU12/RF17, extensión propuesta de D-12.

#### Scenario: Actualización y reinicio

- **WHEN** el titular sustituye un número por otro válido con consentimiento y reinicia
- **THEN** solo el nuevo genera enlace y un guardado posterior con autorización falsa lo oculta sin borrar el número.

#### Scenario: Consentimiento obsoleto

- **WHEN** otra sesión revoca antes de guardar una edición anterior
- **THEN** la edición falla con 409 sin restaurar el enlace.

### Requirement: Corrección de ubicación publicada con revisión

El titular SHALL poder proponer una sola corrección pendiente por publicación activa sin cambiar la ubicación vigente. Solo administración autorizada SHALL decidirla con cotejo de versión, estado y compromisos, conservando actor, fecha, motivo y ubicación anterior y nueva. Propuesta GEO01 sobre D-04/D-12.

#### Scenario: Sin decisión

- **WHEN** se propone corregir distrito, dirección o par confirmado
- **THEN** el portal conserva la versión vigente y solo titular y revisor ven la solicitud.

#### Scenario: Conflicto o rechazo

- **WHEN** hay un compromiso vivo al aprobar, o el revisor rechaza
- **THEN** el conflicto devuelve 409 sin aplicar y el rechazo motivado cierra solo la solicitud.

#### Scenario: Corrección aprobada

- **WHEN** el revisor aprueba sin conflictos y con versión vigente
- **THEN** la nueva ubicación queda visible de forma atómica y se conserva el histórico sin mutar reservas.

### Requirement: Atención informativa fuera de cancha

Para karaoke, salón y recreo M02 SHALL admitir una semana informativa por titular con las mismas reglas civiles de intervalos que M04, sin generar bloques ni habilitar reservas. Propuesta derivada de OBS-ACE-04.

#### Scenario: Día cerrado

- **WHEN** el titular marca domingo cerrado y guarda un intervalo válido el sábado
- **THEN** la ficha publicada omite domingo y muestra el intervalo de sábado sin crear disponibilidad.
