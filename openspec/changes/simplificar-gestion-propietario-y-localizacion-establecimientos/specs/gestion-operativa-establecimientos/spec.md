## MODIFIED Requirements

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

### Requirement: Revocación acotada del contacto publicado

El PATCH privado SHALL aceptar como única sección de contacto el objeto contactoWhatsApp con número y autorización explícita para guardar o sustituir en publicado propio, o null para revocar. SHALL revalidar sesión, permiso, titularidad y estado dentro de la transacción. Al revocar SHALL eliminar el contacto vigente, conservar evidencia restringida y mantener el estado publicado. Las nuevas lecturas tras el COMMIT de revocación SHALL omitir el enlace. SHALL excluir edición mixta y cualquier modificación de retirados.

#### Scenario: Revocación de un contacto publicado

- **WHEN** el propietario acreditado revoca el contacto de su establecimiento publicado
- **THEN** la ficha sigue publicada y las nuevas lecturas omiten el enlace, con una evidencia única del efecto aunque se repita la petición.

#### Scenario: Revocación mixta o con permiso vencido

- **WHEN** el PATCH incluye otros campos, intenta reemplazar el número sin autorización booleana o con versión obsoleta o la autoridad deja de acreditarse antes del efecto
- **THEN** no cambia el establecimiento, el contacto ni su historial.

## ADDED Requirements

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
