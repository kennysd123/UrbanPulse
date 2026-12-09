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
