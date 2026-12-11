## MODIFIED Requirements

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

## ADDED Requirements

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
