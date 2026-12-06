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

El perfil HTTPS SHALL permitir listar y consultar establecimientos propios de los tres estados y editar borradores propios con permiso, con la excepción de revocación de contacto publicado descrita abajo. SHALL verificar vigencia del permiso y titularidad en la transacción de escritura. El 404 de recurso ajeno, ausente o carente de evidencia SHALL ser uniforme. Un propietario que solicita editar un registro propio fuera de borrador SHALL recibir 409 salvo la revocación acotada de contacto de un publicado. La edición parcial SHALL preservar omisiones y tratar `null` como eliminación solo en opcionales autorizados. Fuentes HU06/RF08 y precedencia RF08.

#### Scenario: Aislamiento y paginación

- **WHEN** A lista y consulta con registros propios, ajenos y legados sin vínculo acreditable
- **THEN** solo incluye propios antes de paginar, y las consultas y ediciones ajenas, ausentes o sin vínculo comparten 404 neutro.

#### Scenario: Titular cambia antes del efecto

- **WHEN** se acredita inicialmente titularidad pero deja de ser verificable antes del efecto
- **THEN** la escritura no confirma cambios y conserva el 404 neutro aplicable.

### Requirement: Revisión administrativa y transiciones acotadas

El administrador con permiso específico SHALL poder listar y consultar establecimientos bajo RF15. Un administrador con permiso de publicación SHALL poder transicionar borrador a publicado solo si constan nombre, categoría, distrito, dirección y titularidad acreditada. Un administrador con permiso de retirada SHALL poder transicionar publicado a retirado con motivo registrado. La transición SHALL cotejar estado esperado y estado vigente, revalidar permiso y guardas, y conservar fecha, actor, transición y motivo aplicable junto al efecto. El incremento SHALL excluir otras transiciones y gestión de usuarios. Fuentes HU11/RF15 y ADR-007.

#### Scenario: Publicación y retirada con historial

- **WHEN** cada operación autorizada se solicita con el estado esperado vigente y los mínimos o motivo aplicables
- **THEN** se confirma la transición, junto a su evidencia, y la visibilidad se ajusta al estado.

#### Scenario: Acceso insuficiente y concurrencia

- **WHEN** un principal carece de permiso específico o dos operaciones compiten con el mismo estado esperado
- **THEN** se deniega el acceso insuficiente, a lo sumo un efecto se confirma para ese estado y la transición obsoleta recibe 409 sin duplicar historial.

### Requirement: Catálogo y ficha de publicados

El catálogo y la ficha SHALL leer publicaciones desde la fuente relacional, con paginación determinista y filtros base de texto, categoría, distrito y ubicación en catálogo. Las lecturas iniciadas después del COMMIT de retirada SHALL excluir el establecimiento, y la ficha SHALL responder 404 uniforme para borrador, retirado o inexistente. La ubicación SHALL conservar dirección civil y coordenadas únicamente como par opcional. La publicación SHALL seguir siendo informativa. Fuentes RF01/HU01, RF02/HU02 y alcance de retirada de ADR-010. RF16 permanece parcial.

#### Scenario: Visibilidad observada después de transición

- **WHEN** un mismo establecimiento pasa de borrador a publicado y de publicado a retirado
- **THEN** solo aparece mientras está publicado y nuevas lecturas posteriores a la retirada excluyen la ficha y su contacto.

#### Scenario: Ficha informativa sin dependencias operativas

- **WHEN** un borrador cumple los mínimos de publicación y carece de recursos, disponibilidad o condiciones financieras
- **THEN** se puede publicar informativamente sin habilitar una reserva o pago y sin simular datos inexistentes.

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

El PATCH privado SHALL permitir únicamente el objeto exacto `{"contactoWhatsApp":null}` como modificación de un establecimiento propio publicado. SHALL revalidar sesión, permiso, titularidad y estado dentro de la transacción. SHALL eliminar el contacto vigente, conservar evidencia restringida y mantener el estado publicado. Las nuevas lecturas después del COMMIT SHALL omitir el enlace. SHALL excluir sustitución de número, edición mixta y cualquier modificación de retirados.

#### Scenario: Revocación de un contacto publicado

- **WHEN** el propietario acreditado revoca el contacto de su establecimiento publicado
- **THEN** la ficha sigue publicada y las nuevas lecturas omiten el enlace, con una evidencia única del efecto aunque se repita la petición.

#### Scenario: Revocación mixta o con permiso vencido

- **WHEN** el PATCH incluye otros campos, intenta reemplazar el número o la autoridad deja de acreditarse antes del efecto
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
