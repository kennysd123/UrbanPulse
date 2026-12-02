## MODIFIED Requirements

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

### Requirement: Contrato de identidad documentado

OpenAPI SHALL describir únicamente rutas de la composición habilitada, con esquemas, cookie o mecanismo propio de la instancia, códigos de error y ejemplos saneados. El esquema `Credenciales` del piloto SHALL declarar `minLength: 8` y `maxLength: 128` para `contrasena`. Los consumidores existentes SHALL conservar el contrato de su instancia de demo.

#### Scenario: Correspondencia HTTP

- **WHEN** se ejercitan los casos de éxito, sesión ausente y denegación en la API y desde Swagger UI en un entorno controlado
- **THEN** las rutas, cabeceras, cuerpos y resultados coinciden con OpenAPI y no se exponen secretos ni operaciones internas.

#### Scenario: Longitud documentada en el piloto

- **WHEN** se consulta la documentación habilitada del piloto con autorregistro habilitado o deshabilitado
- **THEN** OpenAPI y Swagger UI describen el intervalo de 8 a 128, y el contrato del registro solo se expone cuando el autorregistro está habilitado.
