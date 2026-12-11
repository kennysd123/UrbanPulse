## ADDED Requirements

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
