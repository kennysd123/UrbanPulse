# identidad-acceso-usuarios-web Specification

## Purpose

Proveer en la aplicación web modular de UrbanPulse las interfaces `UI-U01` a `UI-U04` para el inicio de sesión, autorregistro condicionado, consulta de principal efectivo y cierre de sesión contra `M01 Usuarios` bajo el mismo origen HTTPS, preservando el perfil demo Bearer RF08 y la arquitectura `ADR-014`.

## Requirements

### Requirement: Fuente única de sesión y ciclo de vida por cookie

La aplicación web SHALL mantener una única fuente de estado de sesión persistente para toda la aplicación, consultar `GET /api/v1/usuarios/sesion` al iniciar o recargar sin almacenar secretos en JavaScript, `localStorage` ni `sessionStorage`, preservar `Cache-Control: no-store`, descartar respuestas asíncronas obsoletas mediante generaciones de solicitud y evitar mutaciones login/logout concurrentes sin reintentos automáticos de escritura.

#### Scenario: Sesión vigente tras recarga

- **WHEN** el usuario recarga la aplicación con una cookie `__Host-urbanpulse_sesion` vigente
- **THEN** `GET /api/v1/usuarios/sesion` devuelve `200` con `{ usuarioId, roles }` y la fuente única de sesión acredita el principal efectivo sin leer secretos desde JavaScript.

#### Scenario: Sesión inicial ausente

- **WHEN** la aplicación inicia o recarga sin sesión válida y `GET /api/v1/usuarios/sesion` responde `401`
- **THEN** el estado de sesión queda en modo visitante sin exponer datos privados y habilita el acceso a `/iniciar-sesion`.

#### Scenario: Pérdida de identidad durante la navegación

- **WHEN** una operación autenticada devuelve `401` o la cuenta pierde vigencia tras haber estado acreditada
- **THEN** se limpian inmediatamente los datos privados en memoria, se suspenden operaciones protegidas y se presenta el estado integrado `UI-U04` con acceso a `/iniciar-sesion`.

#### Scenario: Respuesta asíncrona obsoleta

- **WHEN** ocurre un cierre o cambio de identidad mientras una consulta previa de sesión sigue en vuelo y responde tardíamente con un principal antiguo
- **THEN** la respuesta obsoleta se descarta por generación de solicitud y nunca restaura el principal anterior.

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

### Requirement: Cuenta, cierre de sesión y estado UI-U04 (`/cuenta`)

La ruta `/cuenta` (`UI-U03`) SHALL mostrar únicamente `usuarioId` y `roles` efectivos (`cliente`, `propietario`, `administrador`) devueltos por el backend y ofrecer cierre mediante `DELETE /api/v1/usuarios/sesion`. Ante `204` sin cuerpo, SHALL limpiar datos privados y mostrar el estado integrado `UI-U04`; ante `503` o fallo de red en logout, SHALL ocultar datos privados, suspender operaciones protegidas, no afirmar revocación confirmada y permitir reintento explícito o resolución mediante `GET /api/v1/usuarios/sesion` (donde `200` acredita sesión aún vigente y `401` ausencia de sesión utilizable).

#### Scenario: Logout confirmado (HTTP 204)

- **WHEN** el usuario pulsa `Cerrar sesión` y `DELETE /api/v1/usuarios/sesion` responde `204` sin cuerpo
- **THEN** se limpian los datos privados en memoria y se muestra el estado integrado `UI-U04` sin crear rutas innecesarias, ofreciendo volver a `/iniciar-sesion`.

#### Scenario: Logout incierto (HTTP 503 o fallo de red)

- **WHEN** `DELETE /api/v1/usuarios/sesion` responde `503` o falla por red
- **THEN** la UI oculta inmediatamente datos privados y suspende operaciones protegidas, informa que no se confirmó la revocación y permite reintentar el cierre o verificar con `GET /api/v1/usuarios/sesion`.

### Requirement: Preservación demo RF08, arquitectura modular, accesibilidad y responsive

La integración SHALL respetar `ADR-014` (`frontend/src/modules/usuarios/` sin ciclos ni dependencias desde `shared/` hacia `modules/`), operar frontend y API bajo el mismo origen HTTPS conservando `Secure`, `HttpOnly` y validación TLS cuando el perfil HTTPS esté configurado, conservar el perfil demo Bearer (`/propietario/**`) sin redirección automática ni mezcla de identidades, y cumplir responsive (`1440px`, `768px`, `390px`) y accesibilidad.

#### Scenario: Coexistencia con perfil demo RF08

- **WHEN** el usuario opera en `/propietario/**` con credencial Bearer temporal (con o sin perfil HTTPS configurado) y navega por `/iniciar-sesion`, `/crear-cuenta` o `/cuenta`
- **THEN** ambos perfiles permanecen aislados sin mezclar credenciales ni redirigir operaciones demo hacia el piloto HTTPS, y `check:boundaries` reporta `0` violaciones y `0` ciclos.

#### Scenario: Responsive y accesibilidad en UI-U01 a UI-U04

- **WHEN** se navega por `/iniciar-sesion`, `/crear-cuenta` y `/cuenta` en `1440px`, `768px` y `390px` mediante teclado o lector de pantalla
- **THEN** no existe desbordamiento horizontal ni marcos de mockup, los controles son operables por teclado con foco visible y contraste adecuado, permiten gestores de contraseñas y respetan `prefers-reduced-motion`.

### Requirement: Solicitud del rol propietario en Mi cuenta

La aplicación web SHALL ofrecer en `/cuenta`, a una sesión sin rol propietario ni administrador, la acción «Quiero ofrecer mi establecimiento» con un formulario de nombre comercial, distrito, teléfono y mensaje opcional, y SHALL mostrar el estado de su última solicitud (pendiente, aprobada o rechazada con su motivo) obtenido del backend. Tras una aprobación, la aplicación SHALL volver a consultar la sesión para presentar el acceso de propietario sin cerrar sesión. SHALL NOT decidir roles ni permisos en el navegador. Fuentes: HU15, RF21 y D-02 de ADM01.

#### Scenario: Presentación y estado

- **WHEN** un cliente envía la solicitud válida
- **THEN** la interfaz muestra «Solicitud en revisión» con la fecha, impide el doble envío, y ante `409 solicitud_pendiente` muestra la solicitud existente.

#### Scenario: Aprobación con sesión abierta

- **WHEN** el administrador aprueba la solicitud mientras el cliente tiene la aplicación abierta
- **THEN** al volver a Mi cuenta o recargar, la sesión consultada incluye el rol propietario y aparece el acceso a «Mis establecimientos», conservando «Mis reservas».

### Requirement: Administración de cuentas y solicitudes en el panel administrativo

El panel administrativo SHALL incluir las secciones «Usuarios» y «Solicitudes de propietarios», consumiendo exclusivamente las operaciones administrativas documentadas. SHALL permitir buscar, filtrar, paginar y consultar el detalle, y SHALL exigir confirmación expresa y motivo para suspender, reactivar o rechazar. Tras cada mutación SHALL mostrar el resultado devuelto por el backend, y ante 409 SHALL volver a consultar y pedir una nueva decisión; ante `409 operaciones_en_curso` SHALL explicar que hay una reserva o un pago en curso y que puede intentarlo más tarde. SHALL NOT mostrar acciones sobre cuentas administradoras. Fuentes: HU16, RF21, RF22 y D-01/D-03 de ADM01.

#### Scenario: Aprobar una solicitud

- **WHEN** el administrador confirma «Aprobar» sobre una solicitud pendiente
- **THEN** se envía la decisión con `estadoEsperado: "pendiente"` y, tras 200, la solicitud aparece aprobada y la cuenta muestra el rol propietario.

#### Scenario: Suspender una cuenta titular

- **WHEN** el administrador abre la suspensión de una cuenta titular de establecimientos publicados
- **THEN** la interfaz advierte que sus establecimientos siguen publicados y que sus reservas se conservan, y exige motivo y confirmación antes de enviar.
