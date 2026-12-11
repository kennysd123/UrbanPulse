## MODIFIED Requirements

### Requirement: Protección de compromisos frente a alta o corrección

Antes de una escritura con efecto, el sistema SHALL revalidar bajo la unidad transaccional autoridad, vigencia y cobertura autoritativa del ámbito, recursos, periodos, arrastres, dependencias espaciales y referencias afectados. SHALL exigir acreditación de aislamiento persistente y trazable, vinculada a la instancia y al alcance, vigente y revocable. SHALL rechazar 409 ante acreditación ausente o invalidada, fuente no conciliada, compromiso que quedaría invalidado o cobertura insuficiente.

En un cambio de horario, SHALL reunir en la misma transacción el universo completo de compromisos afectados: Reservas confirmadas, retenciones vigentes y compromisos externos CF01 vigentes cuyo fin es posterior al inicio civil de la vigencia nueva. Un compromiso SHALL considerarse incompatible cuando alguna de sus horas, abierta según la configuración anterior, queda cerrada según la historia resultante, incluido el arrastre que cruza la medianoche. Las restricciones operativas del propietario (mantenimiento, limpieza o cierre) SHALL NOT exigir apertura. Si todos los compromisos son compatibles, el cambio SHALL aplicarse conservando la vigencia mínima de mañana. Si alguno es incompatible, SHALL responder `409 horario_incompatible` sin escrituras parciales, con los primeros 20 conflictos ordenados (fecha, inicio, fin, cancha y tipo, sin datos de clientes), el total de conflictos y una vigencia sugerida calculada sobre el universo completo: el día civil siguiente al fin del último conflicto. Cada nuevo intento SHALL revalidarse de forma autoritativa.

SHALL conservar la protección de RF09-D demo y SHALL NOT cancelar, mover, liberar ni alterar una reserva o retención existente. Fuentes RF09-D, RN-12/13, ratificación operativa M04-OBS01 y D-06 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Fuente insuficiente o compromiso incompatible

- **WHEN** un cambio quitaría un bloque comprometido, o no se puede acreditar ausencia en el universo afectado
- **THEN** devuelve 409 sin mutar horarios ni referencias: `horario_incompatible` con los conflictos cuando el compromiso es conocido, y `compromisos_no_acreditados` cuando falta acreditación o cobertura. La mera falta de tablas o filas no acredita ausencia.

#### Scenario: Sesión o revisión cambia antes del efecto

- **WHEN** se revoca sesión o permiso, se retira la ficha o cambia la revisión esperada antes del efecto transaccional
- **THEN** la escritura se deniega y el registro histórico previo se mantiene.

#### Scenario: Ampliación compatible con reservas futuras

- **WHEN** existe una Reserva confirmada de 21:00 a 22:00 y el titular amplía el cierre de 22:00 a 23:00 desde mañana, con la acreditación técnica vigente
- **THEN** la revisión nueva se guarda, la Reserva permanece intacta y el horario se conserva tras recargar.

#### Scenario: Reducción incompatible

- **WHEN** existe esa misma Reserva y el titular reduce el cierre a 21:00 desde una fecha anterior a la Reserva
- **THEN** recibe `409 horario_incompatible` con el conflicto de esa fecha y una vigencia sugerida posterior, sin escritura.

#### Scenario: Conflicto que cruza la medianoche

- **WHEN** existe una Reserva de 23:00 a 01:00 y el titular cierra el arrastre posterior a la medianoche
- **THEN** recibe `409 horario_incompatible` con el conflicto y una vigencia sugerida posterior al día civil en que termina la Reserva.

#### Scenario: Más de veinte conflictos

- **WHEN** el cambio afecta 25 compromisos en fechas distintas
- **THEN** la respuesta muestra 20 conflictos, informa un total de 25 y sugiere la vigencia posterior al último de los 25.

#### Scenario: Restricción fuera del horario nuevo

- **WHEN** solo existe un mantenimiento registrado en una franja que el horario nuevo cierra
- **THEN** el cambio se aplica y el mantenimiento se conserva.

### Requirement: Autoridad operativa de acreditación del piloto HTTPS

El piloto SHALL autorizar emitir, consultar y revocar la acreditación técnica OBS01 (de establecimiento o de instancia) y la acreditación CF01 del operador solo al operador técnico reconocido por el principal efectivo del sistema en el registro operativo controlado, mediante CLI independiente de M01 o el sembrador oficial de demostración. SHALL vincular:

- la instancia, el entorno y las huellas de esquema y composición;
- el inventario de escritores, la procedencia y la evidencia de importaciones y fuentes;
- el alcance temporal y espacial (un establecimiento o la instancia);
- el operador y su referencia;
- la emisión, la vigencia y la huella de integridad.

SHALL conservar el historial y registrar las revocaciones y sustituciones con su motivo. SHALL comprobar la evidencia técnica y exigir la evidencia externa documentada por el operador. SHALL NOT aceptar una bandera global, roles web ni identidades declaradas como autoridad técnica, ni exponer emisión o revocación mediante HTTP.

Para la cobertura CF01 de compromisos externos del ámbito propio, el piloto SHALL aceptar además la declaración trazable del propietario titular, según el requisito «Declaración operativa del propietario sobre compromisos externos». Esa declaración SHALL NOT sustituir, emitir ni falsificar OBS01. Fuentes: M04-OBS01, DH-UX02-01 y D-05 de ADM01 (aprobada el 11/12/2026).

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

- **WHEN** existe una declaración vigente del propietario, pero OBS01 (de establecimiento o de instancia) está ausente, vencida o invalidada
- **THEN** el propietario puede registrar su configuración espacial y sus compromisos externos, mientras CF02 sigue degradando a «Por verificar» hasta que exista una acreditación técnica vigente.

### Requirement: Declaración operativa del propietario sobre compromisos externos

El sistema SHALL permitir al propietario titular autorizado, con sesión, `Origin` exacto e `Idempotency-Key`, registrar mediante `POST /api/v1/propietario/establecimientos/{establecimientoId}/declaraciones-compromisos` una declaración para una revisión espacial existente y una ventana futura de 1 a 92 fechas civiles de Lima (30 por defecto), con uno de estos tipos:

- `sin_compromisos_pendientes` (A): no existen compromisos externos pendientes de registrar en el periodo;
- `compromisos_registrados` (B): existen compromisos externos y están registrados en CF01;
- `requiere_revision` (C): la información requiere revisión antes de publicar disponibilidad.

El backend SHALL verificar la identidad efectiva, la titularidad, la autorización, el origen, la integridad del contexto, la revisión espacial, la ventana y la coherencia con los compromisos registrados. El tipo (B) SHALL exigir al menos un compromiso externo CF01 vigente en la ventana, registrado previamente o en la misma operación compuesta. Si no lo hay, SHALL responder `409 declaracion_incompleta`.

La declaración SHALL registrarse como acreditación CF01 con:

- el origen `declaracion-propietario`, el declarante y la fecha;
- la revisión, el contexto y la huella de la propuesta;
- las revisiones de horario conocidas al declarar (franjas declaradas);
- la ventana y el vencimiento;
- la huella de integridad.

SHALL poder revocarse mediante `POST …/declaraciones-compromisos/{declaracionId}/revocacion`, con un motivo, y SHALL consultarse mediante `GET …/declaraciones-compromisos`. Solo los tipos (A) y (B) vigentes conceden cobertura CF01. El tipo (C) queda registrado sin conceder cobertura.

El contexto de la declaración SHALL ligarse a la instancia y a la procedencia del establecimiento (titular y ubicación incluidos), y SHALL NOT ligarse a la revisión de horario: SHALL invalidarse cuando cambie la titularidad o la ubicación, y SHALL conservarse cuando cambie el horario, el código del piloto, cuando se cree un recurso sin asignar o cuando se registre o revoque un compromiso externo. SHALL ligarse además a la revisión espacial y a la huella de su propuesta, de modo que una revisión nueva requiere su propia declaración. Una declaración registrada antes de ADM01, cuyo contexto incluía la revisión de horario, SHALL seguir concediendo cobertura solo si no está revocada ni vencida, su contexto coincide con el contexto anterior calculado para una revisión de horario del establecimiento con la instancia y la procedencia vigentes, y su revisión espacial y su propuesta siguen siendo las aplicadas; su ventana y sus franjas SHALL NOT ampliarse.

Para la disponibilidad pública de un establecimiento acreditado solo por la acreditación técnica de instancia, una declaración (A) o (B) SHALL cubrir un periodo únicamente si es vigente para la revisión espacial aplicable a ese periodo, su ventana lo contiene y cada hora del periodo estaba abierta según las franjas declaradas. Las franjas que un cambio de horario abra después de la declaración SHALL resolverse como «Por verificar» hasta una declaración nueva, sin presumir la ausencia de compromisos externos.

El sistema SHALL NOT aceptar declaraciones sobre establecimientos ajenos, SHALL NOT afirmar que verifica por sí mismo la inexistencia de reservas externas no registradas, SHALL NOT reactivar declaraciones vencidas o revocadas y SHALL NOT eliminar controles técnicos. Fuentes: DH-UX02-01 y D-07 de ADM01 (aprobada el 11/12/2026).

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

#### Scenario: Cambio de horario con declaración vigente

- **WHEN** el titular tiene una declaración vigente y aplica un cambio compatible de horario que no abre franjas nuevas
- **THEN** la declaración sigue vigente y el propietario puede registrar compromisos externos y mantenimientos sin declarar otra vez.

#### Scenario: Franjas nuevas no declaradas

- **WHEN** el titular amplía el cierre de 22:00 a 23:00 y su declaración se registró con el horario anterior, en un establecimiento acreditado por la instancia
- **THEN** los bloques de 22:00 a 23:00 se resuelven «Por verificar» y los demás bloques conservan su estado, hasta que el titular registra una declaración nueva.

#### Scenario: Declaración previa a ADM01

- **WHEN** existe una declaración registrada antes de ADM01 con el contexto que incluía la revisión de horario, y no está revocada ni vencida
- **THEN** sigue concediendo cobertura en su misma ventana si la instancia, la procedencia y la revisión espacial coinciden; si está vencida, revocada o su procedencia cambió, no concede cobertura.

#### Scenario: Renovación ante un cambio de revisión espacial

- **WHEN** el titular registra una revisión espacial nueva
- **THEN** la declaración de la revisión anterior no cubre la nueva y la operación compuesta registra la declaración correspondiente.

#### Scenario: Ausencia de acreditaciones ficticias

- **WHEN** se inspeccionan las acreditaciones tras una declaración
- **THEN** solo existe el registro de origen `declaracion-propietario` con el declarante real, no se crea ninguna acreditación OBS01 ni de operador, y el tipo (C) no concede cobertura.

## ADDED Requirements

### Requirement: Acreditación técnica de ámbito de instancia

El operador técnico inscrito SHALL poder emitir, consultar y revocar, por la CLI de acreditaciones o por el sembrador oficial de demostración, una acreditación técnica de ámbito de instancia con el mismo manifiesto y las mismas comprobaciones que OBS01, salvo el establecimiento. SHALL vincular instancia, entorno, versión, huellas de esquema y composición, escritores, política operativa y operador emisor, con vencimiento, huella de integridad, sustitución y revocación con motivo. La vigencia SHALL ser como máximo de 7 días en el entorno de demostración y de 24 horas en cualquier otro entorno; el entorno de producción sigue sin habilitar.

Para cada establecimiento, la autoridad SHALL aplicar este orden:

1. Si el establecimiento tiene o tuvo una acreditación de establecimiento, SHALL evaluarse esa acreditación con sus reglas; una acreditación de establecimiento revocada, vencida, sustituida sin reemplazo o inválida SHALL NOT suplirse con la de instancia.
2. Si nunca tuvo una, la acreditación de instancia SHALL considerarse vigente para él solo si se mantienen sus vínculos técnicos, no ha vencido ni se ha revocado y la procedencia de negocio de la ficha y de cada recurso es verificable en ese momento (alta HTTPS, categoría cancha y recursos de gras con procedencia M04).

La acreditación de instancia SHALL NOT aprobar datos de negocio por sí sola: la disponibilidad pública de esos establecimientos SHALL exigir además la declaración vigente del propietario para el periodo (requisito «Declaración operativa del propietario sobre compromisos externos»). SHALL NOT emitirse desde HTTP ni por roles web, SHALL NOT ser una bandera que omita comprobaciones y SHALL NOT sustituir la declaración del propietario. Fuente: D-05 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Establecimiento nuevo reservable

- **WHEN** la acreditación de instancia está vigente y un propietario aprobado crea, configura con su declaración, publica y activa su primera cancha
- **THEN** CF02 resuelve sus bloques libres declarados como `Libre` y M05 admite iniciar una operación, sin acción del operador para ese establecimiento.

#### Scenario: Precedencia de la acreditación de establecimiento

- **WHEN** un establecimiento tuvo una acreditación propia que se revocó o venció, y la de instancia está vigente
- **THEN** el establecimiento no queda acreditado por la de instancia y CF02 degrada a «Por verificar».

#### Scenario: Invalidación de la acreditación de instancia

- **WHEN** cambia la huella de esquema o de composición, cambia la política o el operador, vence o se revoca
- **THEN** deja de acreditar, CF02 degrada a «Por verificar», los cambios de horario reciben `409 compromisos_no_acreditados` y queda registrado el motivo.

#### Scenario: Emisión sin operador inscrito o con vigencia excesiva

- **WHEN** un principal no inscrito en la política operativa intenta emitirla, o el manifiesto pide una vigencia mayor que la admitida para su entorno
- **THEN** la CLI la deniega y no se registra acreditación.

#### Scenario: Procedencia no acreditada

- **WHEN** un establecimiento con la acreditación de instancia vigente tiene un recurso sin procedencia M04
- **THEN** no queda acreditado y CF02 degrada a «Por verificar».
