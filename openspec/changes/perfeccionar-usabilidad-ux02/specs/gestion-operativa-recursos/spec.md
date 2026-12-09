## MODIFIED Requirements

### Requirement: Revisión espacial protegida e histórica

El sistema SHALL ofrecer consulta privada y nuevas revisiones prospectivas al propietario autorizado en HTTPS, condicionar la escritura a la revisión esperada y preservar la representación de las ocupaciones previamente acreditadas. La titularidad y el permiso SHALL verificarse dentro de la frontera que decide la escritura. Una nueva revisión SHALL rechazarse cuando cambie la composición física de un recurso con un compromiso vigente o futuro (ocupación CF01 vigente, Reserva confirmada o retención activa) que termine después del inicio de la nueva vigencia, o cuando cualquier compromiso del ámbito abarque ese inicio. Los compromisos de recursos cuya composición no cambia SHALL NOT impedir la revisión. Fuentes: RF09, RN-12/13, DH-B06, DH-B07 y DH-UX02-02.

#### Scenario: Cambio de titularidad o revisión concurrente

- **WHEN** caduca la sesión, cambia el permiso o el titular, o dos escritores presentan la misma revisión esperada
- **THEN** solo una escritura autorizada con revisión vigente puede surtir efecto; los intentos denegados o desactualizados no alteran el historial.

#### Scenario: Revisión incompatible con un compromiso

- **WHEN** se intenta cambiar la vigencia o las unidades efectivas de un recurso con un compromiso vigente o futuro, un compromiso del ámbito abarca el inicio de la nueva vigencia, o se desconoce la cobertura afectada
- **THEN** se rechaza la mutación con `409 ocupacion_incompatible` o `409 compromisos_no_acreditados` y se preservan la revisión referenciada por el compromiso y su auditoría.

#### Scenario: Recurso independiente no afectado

- **WHEN** la Cancha 1 tiene una Reserva confirmada para la semana siguiente y el propietario añade una Cancha 2 independiente sin cambiar la composición de la Cancha 1
- **THEN** la nueva revisión se registra, la Cancha 1 conserva sus unidades y la Reserva conserva su ocupación sin reasignación.

#### Scenario: Lectura de un establecimiento retirado

- **WHEN** el titular autorizado consulta un establecimiento retirado o intenta revisar su composición
- **THEN** conserva acceso al historial privado permitido y la escritura se rechaza.

## ADDED Requirements

### Requirement: Configuración compuesta de canchas independientes y divisibles

El sistema SHALL ofrecer al propietario titular, en HTTPS, una operación compuesta `POST /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas` que, con `Origin` exacto, sesión, `Idempotency-Key` y `revisionEsperada`, ejecute en una única transacción SQLite, o no ejecute en absoluto:

- la revalidación de identidad y titularidad;
- la comprobación de revisión e idempotencia;
- el alta de canchas nuevas inactivas;
- la reutilización de recursos y unidades existentes;
- la composición de asignaciones;
- la verificación de ocupaciones, Reservas y retenciones;
- el registro de los compromisos externos declarados;
- el registro de la revisión espacial y de la declaración del propietario;
- la activación de las canchas solicitadas que cumplan los requisitos comerciales.

Una cancha nueva SHALL configurarse por defecto como independiente, con una unidad física propia generada por el sistema. Una cancha divisible SHALL componerse con exactamente dos divisiones, existentes o nuevas, y la cancha completa SHALL ocupar la unión de sus unidades. El propietario SHALL NOT tener que crear unidades físicas, comprender matrices de asignaciones ni usar herramientas de terminal.

El sistema SHALL rechazar estas solicitudes:

- con `409 nombre_duplicado`, nombres de cancha duplicados;
- con `409 division_invalida`, divisiones que reorganicen canchas ya divididas o reutilicen un recurso en dos papeles;
- con `409 revision_desactualizada`, revisiones desactualizadas;
- con `409 vigencia_invalida`, vigencias anteriores al instante actual o a la última revisión.

Los reintentos con la misma clave y el mismo cuerpo SHALL devolver el resultado comprometido sin duplicar recursos, y la misma clave con un cuerpo distinto SHALL devolver `409 clave_idempotencia_reutilizada`.

La operación SHALL NOT crear una segunda autoridad de disponibilidad: CF01, M04, CF02 y M05 siguen siendo las autoridades. Una cancha sin horario o sin política comercial SHALL permanecer inactiva y fuera de la oferta pública. Fuentes: RF09, RN-12/13, DH-UX02-01 y DH-UX02-02.

#### Scenario: Una cancha independiente

- **WHEN** un establecimiento sin canchas configuradas solicita el alta de «Cancha 1» con la declaración (A) y la activación
- **THEN** se crea el recurso con una unidad propia, se registra la revisión 1 y la declaración, y la cancha se activa si existen horario y política comercial; en caso contrario queda inactiva con sus pendientes.

#### Scenario: Varias canchas independientes reservables simultáneamente

- **WHEN** el propietario configura «Cancha 1», «Cancha 2» y «Cancha 3» independientes y dos clientes reservan Cancha 1 y Cancha 2 en el mismo intervalo
- **THEN** cada cancha resuelve una unidad distinta y ambas retenciones se aceptan sin incompatibilidad.

#### Scenario: Cancha divisible

- **WHEN** el propietario divide «Cancha Principal» en «Cancha A» y «Cancha B»
- **THEN** la principal ocupa A+B y cada división su unidad. En un mismo intervalo:
  - reservar la principal impide A y B;
  - reservar A impide la principal pero permite B;
  - reservar B impide la principal pero permite A;
  - reservar A y B impide la principal.

  Las retenciones vigentes, las Reservas confirmadas, los compromisos externos y los bloqueos operativos siguen estas mismas reglas.

#### Scenario: Establecimiento mixto y recursos existentes

- **WHEN** un establecimiento con «Cancha 1» independiente con Reservas futuras añade una cancha divisible nueva en dos divisiones nuevas
- **THEN** «Cancha 1» conserva su unidad y sus Reservas, y la cancha divisible y sus divisiones se registran sin duplicar recursos existentes.

#### Scenario: Fallo en una etapa

- **WHEN** falla una etapa después del alta de recursos: un compromiso declarado incompatible, una cobertura no acreditable o un fallo técnico inducido
- **THEN** no persiste ningún recurso, unidad, revisión, declaración, compromiso ni activación; la respuesta informa el conflicto o el fallo técnico sin éxito falso.

#### Scenario: Concurrencia con la creación de reservas

- **WHEN** una retención o una Reserva sobre una cancha cuya composición cambia se registra antes de que la operación compuesta decida, o la operación compite por la frontera de escritura
- **THEN** la operación observa el compromiso y responde `409 ocupacion_incompatible`, o termina con contención técnica sin efectos parciales.

### Requirement: Estado de configuración de canchas y orientación del siguiente paso

El sistema SHALL ofrecer al propietario titular `GET /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas` con la información de cada cancha, el estado del establecimiento y el siguiente paso sugerido.

Por cada cancha SHALL informar:

- el nombre, la actividad y el tipo (`independiente`, `divisible` o `division`), con su principal o sus divisiones;
- el origen de la configuración comercial: heredada, específica o ausente;
- si es publicable;
- los pendientes, entre: asignación espacial, horario, política comercial, activación, declaración del propietario, validación técnica del entorno y vigencia programada;
- su papel en la revisión en vigor, que es nulo si la cancha solo figura en una revisión programada.

Del establecimiento SHALL informar el estado del horario, la política comercial, la declaración del propietario y la validación técnica OBS01, distinguidos entre sí.

El sistema SHALL distinguir de forma explícita la configuración en vigor de la programada, sin que el cliente compare instantes. SHALL informar:

- el estado (`vigente` o `programada`) de la última revisión registrada y su fecha de entrada en vigor;
- la revisión en vigor en el instante de la consulta.

La disponibilidad actual SHALL resolverse con la revisión en vigor en cada bloque y SHALL NOT anticipar una revisión programada. Fuente: OBS-UX02-BE-01.

La consulta SHALL NOT exponer datos de clientes ni afirmar disponibilidad.

#### Scenario: Cancha pendiente de requisitos comerciales

- **WHEN** una cancha nueva está asignada pero el establecimiento carece de política comercial
- **THEN** la cancha figura inactiva y no publicable, con el pendiente `politica_comercial`, y el siguiente paso orienta a registrar la política.

#### Scenario: Revisión programada

- **WHEN** el titular añade una cancha con una vigencia desplazada tras un compromiso que abarca el instante actual
- **THEN**:
  - la consulta informa `estadoRevision: "programada"`, la fecha de entrada en vigor y la revisión en vigor;
  - la cancha nueva figura con papel en vigor nulo, el pendiente `vigencia_programada` y no publicable;
  - sus bloques anteriores a la entrada en vigor no figuran libres;
  - al llegar la fecha, la revisión pasa a `vigente`.

#### Scenario: Acceso ajeno

- **WHEN** un actor sin sesión, sin rol de propietario o sin titularidad consulta el estado
- **THEN** recibe `401`, `403` o `404` neutral, respectivamente, sin divulgar datos del establecimiento.
