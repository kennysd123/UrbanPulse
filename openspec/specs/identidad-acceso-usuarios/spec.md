# Identidad y acceso de Usuarios

## Purpose

Permitir el acceso de cuentas habilitadas mediante una sesión revocable en el perfil público y entregar a los módulos el principal verificado por Usuarios.

## Requirements

### Requirement: Alta y roles de fuente autorizada

El perfil público SHALL permitir el alta de cliente con correo y contraseña solamente mediante configuración explícita de la instancia controlada. La ruta SHALL estar ausente por defecto. El correo SHALL tratarse como identificador declarado. Usuarios SHALL asignar exclusivamente el rol cliente desde el backend, exigir unicidad del identificador de acceso normalizado y emitir un resultado uniforme para una solicitud sintácticamente válida, incluso ante una cuenta ya existente. Las cuentas administrativas SHALL originarse en una operación restringida al operador autorizado, registrada y ajena al HTTP. El rol propietario SHALL originarse en esa misma operación del operador o en la aprobación administrativa de una solicitud del rol propietario (RF21), y en ningún otro caso. El rol administrador SHALL habilitar solo las operaciones de administración de establecimientos aprobadas para RF15 y las de solicitudes y cuentas aprobadas para RF21 y RF22. Ninguna operación HTTP SHALL asignar el rol administrador ni gestionar otros roles o privilegios. Fuentes: RF08, RF15, RF21, RF22, ADR-007 y D-01/D-02 de ADM01 (aprobadas el 11/12/2026).

#### Scenario: Registro nuevo y registro repetido

- **WHEN** se envía dos veces una solicitud válida de alta con el mismo correo normalizado, incluso concurrentemente
- **THEN** la respuesta pública es uniforme y existe como máximo una cuenta cliente, con sus roles y credenciales originales en caso de repetición.

#### Scenario: Rol suministrado desde el navegador

- **WHEN** una solicitud de alta, de solicitud de propietario o administrativa intenta fijar rol, roles, identificador, permisos o titularidad
- **THEN** el contrato la rechaza y no crea cuenta, rol elevado ni vínculo.

#### Scenario: Rol administrador fuera del operador

- **WHEN** cualquier petición HTTP, incluida la de un administrador autenticado, intenta conceder el rol administrador
- **THEN** no existe operación que lo permita y la cuenta conserva sus roles.

### Requirement: Autenticación y secreto persistido

Usuarios SHALL validar la contraseña en el backend, persistir únicamente su derivación lenta con sal individual y parámetros versionados, y limitar intentos de alta e inicio por IP de conexión, identificador normalizado y capacidad global, con Retry-After. La derivación SHALL usar scrypt con parámetros versionados y coste equivalente para cuentas inexistentes. El límite de contraseña SHALL admitir de 8 a 128 puntos de código inclusive, sin truncar, en el registro de clientes, el inicio de sesión y el aprovisionamiento CLI de propietarios y administradores del piloto controlado. Usuarios SHALL persistir únicamente la huella de un secreto de sesión de alta entropía con sus metadatos. Registros, errores y documentación SHALL excluir secretos, credenciales y huellas. El fallo de infraestructura SHALL impedir la autenticación.

#### Scenario: Inicio de sesión

- **WHEN** una cuenta habilitada presenta credenciales válidas dentro de los límites
- **THEN** recibe el principal mínimo y una sesión nueva en cookie protegida, y el entorno persiste su huella sin devolver el secreto en JSON.

#### Scenario: Autenticación denegada

- **WHEN** la cuenta no existe, está deshabilitada o su contraseña es incorrecta
- **THEN** las respuestas de autenticación son genéricas y equivalentes, sin sesión ni evidencia de existencia de cuenta.

#### Scenario: Límites de contraseña

- **WHEN** el piloto valida credenciales para registro habilitado, inicio de sesión o aprovisionamiento CLI de propietario o administrador
- **THEN** rechaza contraseñas de 7 y 129 puntos de código y permite continuar con 8 y 128 cuando se satisfacen las demás condiciones de la operación.

#### Scenario: Continuidad de credenciales y sesiones

- **WHEN** se actualiza al nuevo mínimo conservando la persistencia del piloto
- **THEN** las cuentas existentes conservan sus credenciales, las sesiones previas válidas continúan utilizables bajo sus reglas de vencimiento y revocación, y las contraseñas almacenadas no requieren migración.

### Requirement: Sesión revocable y rol efectivo

La sesión SHALL tener vencimiento absoluto y SHALL dejar de autorizar nuevas solicitudes a partir de su vencimiento o revocación. Cada operación privada SHALL resolver la cuenta habilitada y roles efectivos desde fuente autorizada. El cierre SHALL revocar antes de informar éxito y SHALL permitir repetir la operación para una sesión ausente o ya inválida. Las escrituras HTTP con cookie SHALL verificar el origen del navegador. Las respuestas de identidad SHALL incluir `Cache-Control: no-store`.

#### Scenario: Revocación, caducidad y cambio de rol

- **WHEN** una sesión se cierra, alcanza el vencimiento, o la cuenta cambia de estado o rol
- **THEN** la siguiente solicitud con sesión revocada, vencida o cuenta deshabilitada recibe 401, y una sesión válida con rol retirado recibe 403 al intentar la operación que lo exige.

#### Scenario: Origen ajeno a la aplicación

- **WHEN** una escritura llega desde fuera del origen autorizado
- **THEN** se deniega y se conservan cuenta, sesión y datos de negocio.

### Requirement: Autorización sobre el recurso y composición pública

Usuarios SHALL acreditar el principal y la elegibilidad, y el módulo dueño SHALL comprobar permiso y relación con el recurso. Las futuras operaciones RF08 habilitadas SHALL conservar el orden de credencial (401 con desafío), rol y operación (403), identificador (400), titularidad (404 uniforme cuando no es acreditable), contenido (400) y efecto. La escritura privada SHALL revalidar titularidad en el límite atómico de su efecto. El perfil público SHALL impedir acceso a datos, credenciales, siembras, emisión y revocación internas de la demo.

#### Scenario: Acceso a un establecimiento

- **WHEN** un propietario intenta operar sobre un establecimiento propio, ajeno, desconocido o sin titular acreditado
- **THEN** solo el propio puede proseguir con el permiso correspondiente y las otras tres variantes producen un 404 uniforme sin efecto.

#### Scenario: Credencial sintética contra la instancia pública

- **WHEN** se presentan una credencial de demo o una ruta exclusiva de demo en la instancia pública
- **THEN** la credencial no acredita principal y la operación de demo no está montada.

### Requirement: Contrato de identidad documentado

OpenAPI SHALL describir únicamente rutas de la composición habilitada, con esquemas, cookie o mecanismo propio de la instancia, códigos de error y ejemplos saneados. El esquema `Credenciales` del piloto SHALL declarar `minLength: 8` y `maxLength: 128` para `contrasena`. Los consumidores existentes SHALL conservar el contrato de su instancia de demo.

#### Scenario: Correspondencia HTTP

- **WHEN** se ejercitan los casos de éxito, sesión ausente y denegación en la API y desde Swagger UI en un entorno controlado
- **THEN** las rutas, cabeceras, cuerpos y resultados coinciden con OpenAPI y no se exponen secretos ni operaciones internas.

#### Scenario: Longitud documentada en el piloto

- **WHEN** se consulta la documentación habilitada del piloto con autorregistro habilitado o deshabilitado
- **THEN** OpenAPI y Swagger UI describen el intervalo de 8 a 128, y el contrato del registro solo se expone cuando el autorregistro está habilitado.

### Requirement: Correo del principal autenticado

El principal que devuelven `GET /api/v1/usuarios/sesion` y el inicio de sesión `POST /api/v1/usuarios/sesion` SHALL incluir `correo`, el correo normalizado de la cuenta habilitada a la que pertenece la sesión vigente, junto con `usuarioId` y los roles efectivos. El correo SHALL resolverse desde la fuente autorizada en cada petición. SHALL NOT incluir contraseñas, derivaciones, huellas, tokens ni datos de otros usuarios. Los roles SHALL seguir siendo de solo lectura para el frontend. OpenAPI SHALL documentar `correo` en el esquema `Principal`. Fuente: DH-UX02-05.

#### Scenario: Correo del usuario autenticado

- **WHEN** un cliente o un propietario con sesión vigente consulta la sesión o inicia sesión
- **THEN** recibe su propio `correo`, su `usuarioId` y sus `roles`, con `Cache-Control: no-store`.

#### Scenario: Sesión ausente o revocada

- **WHEN** la sesión no existe, ha vencido o fue revocada
- **THEN** responde `401` sin correo ni datos de cuenta.

### Requirement: Solicitud del rol propietario

Una cuenta habilitada y autenticada sin rol propietario ni administrador SHALL poder presentar una solicitud del rol propietario con nombre comercial (1–120), distrito admitido, teléfono en formato internacional y un mensaje opcional (≤ 500). La solicitud SHALL quedar `pendiente`. SHALL existir como máximo una solicitud pendiente por cuenta, incluso ante solicitudes concurrentes. Un administrador SHALL poder aprobarla o rechazarla cotejando el estado esperado; el rechazo SHALL exigir motivo. La aprobación SHALL añadir únicamente el rol propietario conservando los roles existentes, registrar actor, fecha y solicitud, y confirmarse en la misma unidad transaccional que la decisión. El rol SHALL ser efectivo en la siguiente petición de cualquier sesión vigente de la cuenta. Una solicitud de una cuenta suspendida SHALL NOT aprobarse (`409 cuenta_suspendida`). El solicitante SHALL poder consultar sus solicitudes, su resultado y el motivo de rechazo, y SHALL poder presentar otra tras un rechazo. Una solicitud decidida SHALL conservar actor y fecha; la persistencia SHALL impedir estados parciales (decisión sin actor o fecha, pendiente con datos de decisión, rechazo sin motivo). Fuentes: HU15, RF21 y D-01/D-02 de ADM01.

#### Scenario: Solicitud y aprobación

- **WHEN** un cliente presenta una solicitud válida y un administrador la aprueba con `estadoEsperado: "pendiente"`
- **THEN** la solicitud pasa a `aprobada`, la cuenta tiene los roles cliente y propietario, y la siguiente petición de su sesión puede dar de alta un establecimiento.

#### Scenario: Duplicado y concurrencia

- **WHEN** la misma cuenta envía dos solicitudes concurrentes, o dos administradores deciden a la vez la misma solicitud
- **THEN** existe una sola solicitud pendiente, la segunda presentación recibe `409 solicitud_pendiente` con el identificador existente, y solo una decisión se aplica mientras la otra recibe `409 conflicto_estado`.

#### Scenario: Rechazo y nueva solicitud

- **WHEN** un administrador rechaza sin motivo, o rechaza con motivo y el cliente vuelve a solicitar
- **THEN** el rechazo sin motivo recibe 400 sin cambios; el rechazo con motivo queda visible para el solicitante y se admite una nueva solicitud pendiente.

#### Scenario: Solicitante no admitido

- **WHEN** solicita una cuenta que ya es propietaria o administradora, o una petición sin sesión
- **THEN** recibe 403 o 401 y no se crea ninguna solicitud.

### Requirement: Administración mínima de cuentas

Un administrador SHALL poder listar cuentas con búsqueda por correo, filtro por rol y por estado y paginación, y consultar el detalle administrativo de una cuenta. Las respuestas SHALL limitarse a correo, roles, estado, fecha de alta, conteo de establecimientos titulares, solicitudes, eventos administrativos y establecimientos titulares, y SHALL NOT incluir contraseñas, derivaciones, sales, huellas, sesiones, datos de cobro ni datos de reservas. Un administrador SHALL poder suspender o reactivar una cuenta de cliente o propietario cotejando el estado esperado y con motivo obligatorio. La suspensión SHALL revocar las sesiones de la cuenta en la misma transacción, SHALL impedir el inicio de sesión y SHALL NOT modificar Reservas, retenciones, obligaciones, pagos, saldos, establecimientos ni titularidades, ni suspender sus establecimientos. Mientras la cuenta tenga como cliente una retención vigente no confirmada o un intento de pago en curso o incierto, la suspensión SHALL rechazarse con `409 operaciones_en_curso` para no abandonar una operación financiera en curso; la ausencia de retención vigente no basta para descartar esos intentos. Las cuentas administradoras SHALL NOT suspenderse ni reactivarse por HTTP. Cada transición SHALL registrar actor, motivo y fecha. Fuentes: HU16, RF22 y D-01/D-03 de ADM01.

#### Scenario: Suspensión con sesión abierta

- **WHEN** un administrador suspende una cuenta de cliente con una sesión vigente y una Reserva confirmada
- **THEN** la siguiente petición de esa sesión recibe 401, el inicio de sesión se deniega de forma genérica, y la Reserva y su estado financiero permanecen sin cambios.

#### Scenario: Operación financiera en curso

- **WHEN** el cliente tiene una retención vigente sin confirmar o un intento de pago pendiente o incierto
- **THEN** la suspensión recibe `409 operaciones_en_curso`, la cuenta conserva su estado y la operación sigue su curso con sus autoridades M05 y M08.

#### Scenario: Cuenta administradora protegida

- **WHEN** un administrador intenta suspender una cuenta con rol administrador, incluida la propia
- **THEN** recibe 403 y la cuenta conserva su estado.

#### Scenario: Acceso sin rol administrador

- **WHEN** un cliente o un propietario consulta o modifica una ruta administrativa de cuentas o solicitudes
- **THEN** recibe 403 sin datos de otras cuentas.

### Requirement: Cuenta administrativa de demostración

El entorno de demostración SHALL disponer de la cuenta `administrador@urbanpulse.test` creada por el aprovisionamiento oficial del operador. En una base de demostración nueva, el sembrador oficial SHALL crearla con la credencial sintética de demostración. En una base existente, SHALL crearse con `npm run aprovisionar`, que lee la contraseña sin eco. La credencial SHALL NOT figurar en el código funcional del backend ni del frontend, y la cuenta SHALL existir solo en bases de entorno de demostración. Fuente: D-10 de ADM01.

#### Scenario: Base de demostración nueva

- **WHEN** el lanzador oficial prepara una base de demostración vacía
- **THEN** existen las cuentas de propietario, cliente y administrador de demostración, y la del administrador consta en el registro de aprovisionamiento con el operador.

#### Scenario: Entorno no demostrativo

- **WHEN** el sembrador se ejecuta sobre una base de otro entorno
- **THEN** no crea la cuenta administrativa de demostración.

### Requirement: Actor según el rol exigido por la operación

Cuando una cuenta tenga varios roles, cada operación privada SHALL autorizarla con el rol que esa operación exige, revalidado desde fuente autorizada, junto con la titularidad que corresponda, sin elegir un rol predeterminado ni aceptar una selección de rol del navegador. Fuente: D-11 de ADM01.

#### Scenario: Cliente aprobado como propietario

- **WHEN** una cuenta con roles cliente y propietario consulta sus reservas como cliente, inicia una reserva como cliente y consulta la agenda de reservas de su establecimiento como propietario
- **THEN** cada operación se autoriza con el rol correspondiente, y ninguna responde `ROL_NO_PERMITIDO`.

#### Scenario: Rol ausente

- **WHEN** una cuenta solo cliente consulta la agenda de reservas de un establecimiento
- **THEN** recibe `ROL_NO_PERMITIDO`.
