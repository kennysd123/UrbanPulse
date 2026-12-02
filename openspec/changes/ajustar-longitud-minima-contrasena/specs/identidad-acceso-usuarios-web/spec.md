## MODIFIED Requirements

### Requirement: Inicio de sesión en UI-U01 (`/iniciar-sesion`)

La ruta `/iniciar-sesion` SHALL presentar el diseño fiel a `UI-U01-iniciar-sesion.png` (sin marcos de dispositivo ni controles diferidos sin contrato como Google OAuth o recuperación de contraseña) con campos `correo` (máximo `254` caracteres) y `contrasena` (`8` a `128` puntos de código Unicode inclusive y sin truncar) con alternancia visible/oculto, previniendo doble envío y consultando `GET /api/v1/usuarios/sesion` ante pérdida de respuesta de `POST` antes de repetir la mutación.

#### Scenario: Login exitoso

- **WHEN** el usuario envía credenciales válidas a `POST /api/v1/usuarios/sesion` y recibe `200` con `{ usuarioId, roles }`
- **THEN** la fuente única de sesión acredita el principal efectivo (para `cliente`, `propietario` o `administrador`) y navega a `/cuenta` o al portal sin almacenar secretos en JS.

#### Scenario: Entrada inválida en inicio de sesión (HTTP 400)

- **WHEN** el usuario ingresa datos fuera de formato/rango o el backend responde `400 solicitud_invalida`
- **THEN** la interfaz muestra el error de validación accesible asociado al formulario sin simular éxito ni reintentar automáticamente.

#### Scenario: Credenciales inválidas (HTTP 401)

- **WHEN** `POST /api/v1/usuarios/sesion` responde `401 no_autenticado`
- **THEN** la interfaz muestra un aviso genérico de credenciales incorrectas sin revelar existencia de cuenta y mantiene el formulario utilizable.

#### Scenario: Acceso denegado en inicio de sesión (HTTP 403)

- **WHEN** `POST /api/v1/usuarios/sesion` responde `403 acceso_denegado`
- **THEN** la interfaz muestra el error de acceso/origen denegado y no establece sesión.

#### Scenario: Límite de intentos en autenticación (HTTP 429)

- **WHEN** `POST /api/v1/usuarios/sesion` o `POST /api/v1/usuarios/registro` responde `429 limite_intentos` con cabecera `Retry-After`
- **THEN** la interfaz comunica el tiempo de espera indicado en `Retry-After` segundos y evita reintentos automáticos inmediatos.

#### Scenario: Error temporal en autenticación (HTTP 503)

- **WHEN** `POST /api/v1/usuarios/sesion` responde `503 servicio_no_disponible` o falla por error de red
- **THEN** la interfaz informa indisponibilidad temporal sin simular éxito y permite consultar el estado de sesión antes de repetir el envío.

#### Scenario: Límite Unicode en el formulario de inicio

- **WHEN** se introduce una contraseña de 7, 8, 128 o 129 puntos de código, incluidos caracteres fuera del plano básico
- **THEN** el formulario bloquea 7 y 129 con aviso accesible, y envía la contraseña exacta de 8 o 128 si los demás campos son válidos.

### Requirement: Autorregistro condicionado en UI-U02 (`/crear-cuenta`)

El cliente SHALL detectar la disponibilidad de autorregistro mediante `GET /api/v1/usuarios/registro` en el mismo origen (`405` con `Allow` que incluya `POST` acredita habilitación; `404` indica deshabilitación; `503`, fallo de red o respuesta inesperada indica capacidad indeterminada), impidiendo todo envío `POST` mientras no esté habilitado. Cuando esté habilitado, `/crear-cuenta` SHALL reproducir `UI-U02-crear-cuenta.png` (sin *Nombre completo*, *Términos y condiciones* ni *Google*), validar que `contrasena` tenga de 8 a 128 puntos de código Unicode inclusive y que `confirmarContrasena` coincida exactamente, sin enviar la confirmación ni truncar o normalizar la contraseña, enviar únicamente `{ correo, contrasena }` y manejar `202` sin cuerpo o cambio de configuración entre sonda y `POST`.

#### Scenario: Registro habilitado (sonda 405 Allow: POST)

- **WHEN** `GET /api/v1/usuarios/registro` responde `405` con `Allow` incluyendo `POST`
- **THEN** se habilita la navegación y el formulario `/crear-cuenta` con validación local de `confirmarContrasena` y envío exclusivo de `{ correo, contrasena }`.

#### Scenario: Registro deshabilitado (sonda 404)

- **WHEN** `GET /api/v1/usuarios/registro` responde `404`
- **THEN** se oculta el enlace de registro, se bloquea cualquier envío `POST` en `/crear-cuenta` y se informa que el registro público no está habilitado.

#### Scenario: Capacidad de registro indeterminada

- **WHEN** `GET /api/v1/usuarios/registro` falla por red o responde `503` o un código inesperado
- **THEN** se distingue de `404` como capacidad no determinable, se impide el envío `POST` hasta acreditar disponibilidad y se ofrece reintentar la verificación.

#### Scenario: Registro nuevo y repetido uniforme (HTTP 202)

- **WHEN** el usuario envía `{ correo, contrasena }` válido (nuevo o ya existente) a `POST /api/v1/usuarios/registro` y recibe `202` sin cuerpo
- **THEN** la interfaz procesa la respuesta vacía sin error, presenta confirmación uniforme sin afirmar creación garantizada de cuenta nueva ni asignar roles y dirige a `/iniciar-sesion`.

#### Scenario: Registro pasa a deshabilitado entre la sonda y el POST

- **WHEN** la sonda inicial acreditó `405 Allow: POST`, pero al enviar `POST /api/v1/usuarios/registro` el servidor responde `404`
- **THEN** la interfaz actualiza el estado de disponibilidad a deshabilitado, bloquea nuevos envíos y muestra el aviso correspondiente con enlace a `/iniciar-sesion`.

#### Scenario: Límite Unicode y confirmación en el formulario de alta

- **WHEN** el autorregistro está habilitado y el usuario introduce una contraseña de 7, 8, 128 o 129 puntos de código
- **THEN** el formulario bloquea 7 y 129, y admite 8 o 128 si el correo es válido y la confirmación coincide. Envía solo `correo` y `contrasena`.
