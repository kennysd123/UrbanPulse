# Delta CF01 — Disponibilidad operativa

## ADDED Requirements

### Requirement: Ocupación privada por restricción o compromiso externo

El sistema SHALL permitir al titular autorizado consultar ocupaciones propias y registrar, revisar o revocar prospectivamente restricciones y compromisos externos por tipo, periodo y composición aplicable. SHALL preservar clase, estado, auditoría y versiones, limitar datos al propósito operativo y conservar la separación de reservas confirmadas, pagos y conciliación.

#### Scenario: Alta según el hecho operativo

- **WHEN** se registra una limpieza o un compromiso telefónico con periodo y ámbito acreditados
- **THEN** quedan identificados como restricción o compromiso externo, respectivamente, sin generar reserva confirmada, pago, ingreso acreditado ni comisión.

#### Scenario: Revisión y revocación prospectivas

- **WHEN** el titular envía una revisión vigente para modificar o revocar una ocupación, o intenta alterar una etapa histórica
- **THEN** los efectos permitidos se aplican prospectivamente y conservan las versiones anteriores; el intento retroactivo es rechazado.

#### Scenario: Acceso o datos ajenos al propósito

- **WHEN** un actor carece de sesión, permiso o titularidad, o intenta aportar datos de cliente o de pago en una mutación
- **THEN** se rechaza la operación sin divulgar detalles ajenos ni persistir esos datos.

### Requirement: Exclusión espacial y temporal con persistencia íntegra

El sistema SHALL impedir dos ocupaciones operativas incompatibles en una unidad común y periodos semiabiertos solapados. SHALL comprobar en una misma frontera las autoridades y el conjunto de unidades aplicables, así como guardar el resultado y sus efectos de forma atómica. Distinguirá conflicto, falta de cobertura y fallo técnico.

#### Scenario: Competencia incompatible multiproceso

- **WHEN** procesos independientes compiten sobre A/A, A/C o B/C en intervalos parcialmente solapados, contenidos o iguales, y las autoridades, base y espera son suficientes
- **THEN** exactamente uno guarda todos sus efectos y el otro recibe conflicto de negocio sin filas parciales.

#### Scenario: Competencia compatible multiproceso

- **WHEN** procesos independientes compiten por A/B, C/D o intervalos adyacentes sobre la misma unidad, con guardas y espera satisfechas
- **THEN** ambos guardan íntegramente sus ocupaciones.

#### Scenario: Cambio de autoridad o cobertura

- **WHEN** se revisa el mapeo físico o el horario, vence una acreditación, o falta cobertura de fuentes pertinentes antes de que se decida la escritura
- **THEN** las guardas observan las autoridades vigentes y cualquier operación incompatible o no acreditada queda sin efectos, con un motivo identificable.

#### Scenario: Contención agotada o fallo inducido

- **WHEN** se agota la espera técnica o se produce un fallo antes de confirmar la transacción
- **THEN** el intento afectado termina con error técnico y sin éxito falso ni filas parciales; no se informa como conflicto de negocio.

### Requirement: Repetición segura y recuperación de ocupaciones

El sistema SHALL asociar una clave de idempotencia a la identidad del comando, su ámbito, el actor y el resultado duradero. SHALL resolver el resultado comprometido con autoridad vigente y preservar la distinción entre un resultado histórico y una nueva ocupación.

#### Scenario: Misma clave en procesos distintos

- **WHEN** el mismo actor y ámbito repiten concurrentemente la clave con peticiones equivalentes o con contenido diferente
- **THEN** una petición equivalente recupera el mismo resultado y una distinta recibe conflicto, con un solo efecto persistido. Claves de actores distintos tienen ámbitos de idempotencia independientes.

#### Scenario: Respuesta perdida y reinicio

- **WHEN** se pierde la respuesta después del commit y el actor autorizado reintenta tras reinicio o cambio de revisión
- **THEN** obtiene el resultado comprometido sin evaluar una nueva adquisición ni inferir disponibilidad actual.

### Requirement: Lectura operativa con cobertura explícita y continuidad pública

El sistema SHALL mostrar en privado ocupaciones acreditadas, periodo consultado y estado de cobertura, conservando la privacidad y el contrato de agenda pública M04-R2. Todo endpoint nuevo o modificado SHALL documentarse y verificarse contra el OpenAPI generado por HTTPS.

#### Scenario: Lectura privada con fuentes parciales

- **WHEN** existen restricciones o compromisos externos acreditados, pero la composición o la cobertura operativa es incompleta, vencida o revocada
- **THEN** la lectura privada identifica los hechos accesibles y señala indeterminación; la ausencia de registros no genera estado libre.

#### Scenario: Agenda pública y separación de perfiles

- **WHEN** se consulta la agenda pública de gras después de aplicar la configuración y la ocupación privadas
- **THEN** M04-R2 conserva sus bloques informativos no reservables, no expone datos privados ni habilita selección; las rutas privadas nuevas solo figuran en el contrato HTTPS.
