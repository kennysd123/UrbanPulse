## MODIFIED Requirements

### Requirement: Consultas y edición propias

El perfil HTTPS SHALL permitir listar y consultar establecimientos propios de los tres estados y editar borradores propios con permiso, con las excepciones de revocación de contacto publicado y de edición publicada limitada descritas abajo. SHALL verificar vigencia del permiso y titularidad en la transacción de escritura. El 404 de recurso ajeno, ausente o carente de evidencia SHALL ser uniforme. Un propietario que solicita editar un registro propio retirado SHALL recibir 409. En un registro publicado, el propietario SHALL poder editar únicamente `nombrePublico`, `descripcionPublica` y `ubicacion.referencia`, con un evento que conserve valores anteriores, actor y fecha; dirección, distrito, coordenadas y cualquier otro campo SHALL recibir 409 salvo la revocación acotada de contacto. La edición publicada SHALL NOT alterar importes, condiciones ni datos de Reservas existentes, ni la procedencia técnica de la ficha. La edición parcial SHALL preservar omisiones y tratar `null` como eliminación solo en opcionales autorizados. La consulta propia SHALL incluir el estado administrativo y las observaciones abiertas. Fuentes HU06/RF08, precedencia RF08 y D-12 de ADM01 (aprobada el 11/12/2026).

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

El catálogo y la ficha SHALL leer publicaciones desde la fuente relacional, con paginación determinista y filtros base de texto, categoría, distrito y ubicación en catálogo. Las lecturas iniciadas después del COMMIT de retirada o de suspensión administrativa SHALL excluir el establecimiento, y la ficha SHALL responder 404 uniforme para borrador, retirado, suspendido o inexistente. La ubicación SHALL conservar dirección civil y coordenadas únicamente como par opcional. La publicación SHALL seguir siendo informativa. Fuentes RF01/HU01, RF02/HU02, alcance de retirada de ADR-010 y D-04 de ADM01. RF16 permanece parcial.

#### Scenario: Visibilidad observada después de transición

- **WHEN** un mismo establecimiento pasa de borrador a publicado, se suspende, se reactiva y pasa de publicado a retirado
- **THEN** solo aparece mientras está publicado y activo, y nuevas lecturas posteriores a la suspensión o la retirada excluyen la ficha y su contacto.

#### Scenario: Ficha informativa sin dependencias operativas

- **WHEN** un borrador cumple los mínimos de publicación y carece de recursos, disponibilidad o condiciones financieras
- **THEN** se puede publicar informativamente sin habilitar una reserva o pago y sin simular datos inexistentes.

## ADDED Requirements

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
