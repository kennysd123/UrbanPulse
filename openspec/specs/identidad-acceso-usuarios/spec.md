# Identidad y acceso de Usuarios

## Purpose

Permitir el acceso de cuentas habilitadas mediante una sesión revocable en el perfil público y entregar a los módulos el principal verificado por Usuarios.

## Requirements

### Requirement: Alta y roles de fuente autorizada

El perfil público SHALL permitir el alta de cliente con correo y contraseña solamente mediante configuración explícita de la instancia controlada. La ruta SHALL estar ausente por defecto. El correo SHALL tratarse como identificador declarado. Usuarios SHALL asignar exclusivamente el rol cliente desde el backend, exigir unicidad del identificador de acceso normalizado y emitir un resultado uniforme para una solicitud sintácticamente válida, incluso ante una cuenta ya existente. Las cuentas propietarias y administrativas SHALL originarse en una operación restringida al operador autorizado, registrada y ajena al HTTP público. El rol administrador SHALL habilitar solo operaciones específicas de administración de establecimientos que se aprueben para RF15.

#### Scenario: Registro nuevo y registro repetido

- **WHEN** se envía dos veces una solicitud válida de alta con el mismo correo normalizado, incluso concurrentemente
- **THEN** la respuesta pública es uniforme y existe como máximo una cuenta cliente, con sus roles y credenciales originales en caso de repetición.

#### Scenario: Rol suministrado desde el navegador

- **WHEN** una solicitud de alta intenta fijar rol, identificador, permisos o titularidad
- **THEN** el contrato la rechaza y no crea cuenta, rol elevado ni vínculo.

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
