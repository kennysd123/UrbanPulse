## MODIFIED Requirements

### Requirement: Autoridad operativa de acreditación del piloto HTTPS

El piloto SHALL autorizar emitir, consultar y revocar la acreditación técnica OBS01 y la acreditación CF01 del operador solo al operador técnico reconocido por el principal efectivo del sistema en el registro operativo controlado, mediante CLI independiente de M01. SHALL vincular:

- la instancia v4, el entorno y las huellas de esquema y composición;
- el inventario de escritores, la procedencia y la evidencia de importaciones y fuentes;
- el alcance temporal y espacial;
- el operador y su referencia;
- la emisión, la vigencia y la huella de integridad.

SHALL conservar el historial y registrar las revocaciones y sustituciones con su motivo. SHALL comprobar la evidencia técnica y exigir la evidencia externa documentada por el operador. SHALL NOT aceptar una bandera global, roles web ni identidades declaradas como autoridad técnica.

Para la cobertura CF01 de compromisos externos del ámbito propio, el piloto SHALL aceptar además la declaración trazable del propietario titular, según el requisito «Declaración operativa del propietario sobre compromisos externos». Esa declaración SHALL NOT sustituir, emitir ni falsificar OBS01. Fuentes: M04-OBS01 y DH-UX02-01.

#### Scenario: Emisión e inclusión acotada

- **WHEN** un operador autorizado presenta el manifiesto completo para la instancia y la ficha de procedencia acreditada, sin compromisos externos pendientes ni escritores o importaciones no cubiertos
- **THEN** se registra la acreditación íntegra, y solo se admiten recursos nuevos de esa ficha bajo inclusión explícita y con la modalidad y la procedencia verificadas.

#### Scenario: Frontera y evidencia insuficiente

- **WHEN** el operador no está inscrito, la base o la procedencia no corresponden, se omite la evidencia de importación o hay una fuente no conciliada
- **THEN** la CLI deniega la emisión, y una escritura sin cobertura vigente, sea del operador o del propietario, devuelve `409 compromisos_no_acreditados`.

#### Scenario: Vencimiento, cambio o revocación antes del efecto

- **WHEN** antes del efecto vence o se revoca la acreditación, cambian las fuentes o el alcance, o falla una comprobación técnica
- **THEN** se rechaza la mutación con `409 compromisos_no_acreditados` y se conservan el horario, la historia y el selector. El no-op autorizado conserva su semántica.

#### Scenario: Separación entre OBS01 y la declaración del propietario

- **WHEN** existe una declaración vigente del propietario, pero OBS01 está ausente, vencida o invalidada
- **THEN** el propietario puede registrar su configuración espacial y sus compromisos externos, mientras CF02 sigue degradando a «Por verificar» hasta que el operador acredite OBS01.

## ADDED Requirements

### Requirement: Declaración operativa del propietario sobre compromisos externos

El sistema SHALL permitir al propietario titular autorizado, con sesión, `Origin` exacto e `Idempotency-Key`, registrar mediante `POST /api/v1/propietario/establecimientos/{establecimientoId}/declaraciones-compromisos` una declaración para una revisión espacial existente y una ventana futura de 1 a 92 fechas civiles de Lima (30 por defecto), con uno de estos tipos:

- `sin_compromisos_pendientes` (A): no existen compromisos externos pendientes de registrar en el periodo;
- `compromisos_registrados` (B): existen compromisos externos y están registrados en CF01;
- `requiere_revision` (C): la información requiere revisión antes de publicar disponibilidad.

El backend SHALL verificar la identidad efectiva, la titularidad, la autorización, el origen, la integridad del contexto, la revisión espacial, la ventana y la coherencia con los compromisos registrados. El tipo (B) SHALL exigir al menos un compromiso externo CF01 vigente en la ventana, registrado previamente o en la misma operación compuesta. Si no lo hay, SHALL responder `409 declaracion_incompleta`.

La declaración SHALL registrarse como acreditación CF01 con:

- el origen `declaracion-propietario`, el declarante y la fecha;
- la revisión, el contexto y la huella de la propuesta;
- la ventana y el vencimiento;
- la huella de integridad.

SHALL poder revocarse mediante `POST …/declaraciones-compromisos/{declaracionId}/revocacion`, con un motivo, y SHALL consultarse mediante `GET …/declaraciones-compromisos`. Solo los tipos (A) y (B) vigentes conceden cobertura CF01. El tipo (C) queda registrado sin conceder cobertura.

El contexto de la declaración SHALL ligarse a la instancia, a la procedencia del establecimiento (titular y ubicación incluidos) y a la revisión de horario vigente. Por eso SHALL invalidarse cuando cambie la titularidad, la ubicación o el horario. SHALL conservarse cuando cambie el código del piloto, cuando se cree un recurso sin asignar o cuando se registre o revoque un compromiso externo. SHALL ligarse además a la revisión espacial y a la huella de su propuesta, de modo que una revisión nueva requiere su propia declaración.

El sistema SHALL NOT aceptar declaraciones sobre establecimientos ajenos, SHALL NOT afirmar que verifica por sí mismo la inexistencia de reservas externas no registradas y SHALL NOT eliminar controles técnicos.

#### Scenario: Propietario autorizado declara sin compromisos pendientes

- **WHEN** el titular declara (A) para la revisión vigente y una ventana de 30 días
- **THEN** se registra la declaración trazable, la configuración espacial informa cobertura `acreditada` y el propietario puede registrar ocupaciones y compromisos externos en la ventana.

#### Scenario: Acceso ajeno rechazado

- **WHEN** un propietario intenta declarar o revocar sobre un establecimiento ajeno, sin sesión, con un origen distinto o sin rol de propietario
- **THEN** recibe `404` neutral, `401` o `403` y no se registra ninguna declaración.

#### Scenario: Declaración ausente, vencida o revocada

- **WHEN** no existe declaración vigente, ha vencido la ventana o el titular la revocó
- **THEN** la cobertura es `indeterminada` y las escrituras CF01 devuelven `409 compromisos_no_acreditados` hasta una nueva declaración.

#### Scenario: Compromisos externos registrados

- **WHEN** el titular declara (B) y existe, o se registra en la misma operación, un compromiso telefónico de Cancha 2 de 6:00 PM a 8:00 PM
- **THEN** la declaración se registra y una nueva retención digital incompatible con ese intervalo resulta `No disponible`.

#### Scenario: Renovación ante un cambio de contexto

- **WHEN** el titular cambia el horario de atención o registra una revisión espacial nueva
- **THEN** la declaración anterior deja de conceder cobertura para el contexto nuevo, la consulta de estado sugiere renovarla y el titular la renueva desde la interfaz sin intervención del operador.

#### Scenario: Ausencia de acreditaciones ficticias

- **WHEN** se inspeccionan las acreditaciones tras una declaración
- **THEN** solo existe el registro de origen `declaracion-propietario` con el declarante real, no se crea ninguna acreditación OBS01 ni de operador, y el tipo (C) no concede cobertura.

### Requirement: Agenda operativa centralizada del propietario

`GET /api/v1/propietario/establecimientos/{establecimientoId}/agenda-operativa?desde&hasta[&zona]` SHALL devolver al titular autorizado, en una sola lectura coherente, para un periodo civil de America/Lima de hasta 7 días:

- `canchas`: todas las canchas del establecimiento, incluidas las que no tienen entradas, con su tipo (`independiente`, `completa`, `division`, `sin_espacio`) y, para la cancha completa, sus divisiones;
- `entradas`: Reservas confirmadas de UrbanPulse, retenciones temporales vigentes sin Reserva, restricciones y compromisos externos CF01 vigentes, cada una con su cancha, su periodo civil y `canchasRelacionadas` (las canchas que dejan de estar disponibles por compartir espacio);
- `compromisosFuturos`: total desde el instante de consulta, indicación de completitud y hasta 5 próximos.

La agenda SHALL ser de solo lectura y SHALL NOT crear otra autoridad de reservas: no retiene, confirma ni libera nada. Las relaciones espaciales SHALL calcularse en el backend; el frontend SHALL NOT recalcular la compatibilidad CF01. Las entradas derivadas por espacio compartido SHALL presentarse como relacionadas y SHALL NOT contarse como ocupaciones adicionales.

Las entradas SHALL NOT incluir datos personales de clientes: una Reserva se identifica con `reservaId`. Los importes se consultan con la consulta autorizada de Reservas del propietario.

Respuestas: `400` ante un periodo inválido, mayor de 7 días o que exceda 1000 entradas; `401` sin sesión; `403` sin rol; `404` neutral para establecimientos ajenos o inexistentes; `405` con `Allow: GET` para otros métodos; `503 contencion_temporal` ante contención del almacenamiento.

Las guardas de escritura CF01 SHALL conservarse: un registro incompatible con una Reserva, una retención u otra ocupación de la misma cancha o de una cancha que comparte su espacio SHALL responder `409 ocupacion_incompatible`, y la interfaz SHALL explicar el rechazo con las entradas de la agenda que coinciden, sin códigos internos.

Fuentes: RF de gestión operativa de disponibilidad, OBS-VP-10 y OBS-VP-11, y la extensión contractual compatible (D) autorizada en R3. El registro manual de Reservas (B6) sigue fuera de alcance.

#### Scenario: Calendario con todas las canchas

- **WHEN** el titular consulta un día con una Reserva en la división A, un mantenimiento en Cancha Principal y ninguna entrada en Cancha 2
- **THEN** la agenda incluye las cinco canchas, la Reserva con `canchasRelacionadas` igual a la cancha completa, y el mantenimiento sin relacionadas.

#### Scenario: Retención vencida

- **WHEN** una retención temporal vence sin confirmarse
- **THEN** deja de figurar en la agenda.

#### Scenario: Conflicto explicado

- **WHEN** el titular intenta registrar un mantenimiento de 8:00 AM a 10:00 AM sobre una cancha con una Reserva confirmada de 8:00 AM a 9:00 AM
- **THEN** el backend responde `409 ocupacion_incompatible` y la interfaz informa «No se puede registrar este mantenimiento. La cancha tiene una reserva confirmada entre las 8:00 AM y las 9:00 AM. Selecciona otro horario.»

#### Scenario: Bloqueo del horario de atención explicado

- **WHEN** el cambio del horario de atención se rechaza con `409 compromisos_no_acreditados`
- **THEN** la interfaz distingue los compromisos desde hoy, nombrando el más próximo, de la validación técnica pendiente cuando no hay compromisos.

#### Scenario: Acceso ajeno y periodo excesivo

- **WHEN** se consulta un establecimiento ajeno o un periodo de 8 días
- **THEN** responde `404` neutral o `400` sin efectos.
