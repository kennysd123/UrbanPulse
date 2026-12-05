# Spec Delta

## ADDED Requirements

### Requirement: Preparación idempotente del despacho financiero

M08 SHALL preparar el despacho sobre una obligación y un intento previamente autorizados, conservando la correlación, la versión de condiciones, receptor, PEN e importe requerido. MUST persistir el marcador de emisión posible antes de invocar el adaptador.

#### Scenario: Repetición equivalente de la preparación
- **WHEN** el actor autorizado reenvía la misma clave y contenido
- **THEN** recupera los mismos identificadores y condiciones, con una sola adquisición de despacho.

#### Scenario: Claves o contenidos incompatibles
- **WHEN** se reutiliza una clave con otro contenido o dos solicitudes compiten sobre el mismo intento
- **THEN** se rechaza la colisión y solo la adquisición ganadora puede invocar el adaptador.

#### Scenario: Cambio de condiciones posterior
- **WHEN** cambia la tarifa o configuración que originó la obligación
- **THEN** el intento mantiene su importe, versión y receptor y la preparación no crea otra obligación por el mismo proceso.

### Requirement: Elegibilidad del vínculo de receptor

M08 MUST evaluar por separado titularidad, identidad externa, consentimiento, acceso, identidad sintética, ambiente acreditado, autorización y revocación. Para el arnés de R2A, la elegibilidad SHALL provenir de señales explícitamente experimentales.

#### Scenario: Identidad sintética con ambiente aún incierto
- **WHEN** coincide el vendedor de prueba pero no se acredita el ambiente financiero requerido
- **THEN** se conserva la identidad observada y se impide adquirir la guarda de despacho.

#### Scenario: Credencial disponible sin autorización o receptor diferente
- **WHEN** hay acceso declarado pero falta autorización, consentimiento o correspondencia con el receptor
- **THEN** se rechaza la preparación sin atribuir el pago a otra cuenta.

#### Scenario: Revocación previo al despacho
- **WHEN** el vínculo se revoca antes de la adquisición de la guarda
- **THEN** se bloquea el despacho y se conserva la versión histórica.

#### Scenario: Revocación durante un intento en vuelo
- **WHEN** la revocación ocurre después de adquirir la guarda
- **THEN** se bloquean nuevas emisiones y la conciliación mantiene el vínculo histórico sin reasignar el receptor.

### Requirement: Recuperación de despacho incierto

Tras el compromiso del marcador de emisión posible, M08 SHALL recuperar mediante consulta correlacionada fuera de la transacción. MUST preservar el estado recuperable y abstenerse de reenviar automáticamente el despacho.

#### Scenario: Fallo antes de comprometer el despacho
- **WHEN** la escritura de preparación falla antes de commit
- **THEN** el adaptador no recibe una solicitud y no quedan efectos parciales de preparación.

#### Scenario: Interrupción después de commit
- **WHEN** el proceso se interrumpe después de comprometer la guarda y antes de conocer el resultado
- **THEN** al reabrir se consulta el mismo intento y no se vuelve a invocar el inicio.

#### Scenario: Timeout o búsqueda sin evidencia definitiva
- **WHEN** el ensayo devuelve timeout, indisponibilidad o búsqueda sin coincidencia
- **THEN** el estado sigue incierto o pendiente de resolución, con otro intento de efecto bloqueado.

#### Scenario: Rechazo definitivo acreditado
- **WHEN** la consulta acredita un rechazo definitivo del mismo intento
- **THEN** M08 registra el rechazo durable y permite considerar otro intento solo bajo las guardas de R1.

### Requirement: Notificación y verificación independiente

M08 MUST autenticar las señales de prueba, reconsultar la fuente del mismo intento fuera de la transacción y normalizar únicamente observaciones correlacionadas. SHALL registrar duplicación y contradicciones sin que una notificación determine por sí sola un pago verificado.

#### Scenario: Señal no confiable o incongruente
- **WHEN** llega una señal con autenticidad ausente o el resultado consultado difiere en receptor, moneda, importe o correlación
- **THEN** no se acredita aprobación ni se aplica el pago.

#### Scenario: Reentrega o dos eventos del mismo pago
- **WHEN** llega el mismo evento otra vez o un evento diferente identifica el mismo pago
- **THEN** la evidencia conserva trazabilidad y la aplicación se produce a lo sumo una vez.

#### Scenario: Observación tardía contradictoria
- **WHEN** una observación posterior resulta incompatible con el hecho acreditado
- **THEN** se preserva el hecho previo y se registra una incidencia recuperable.

### Requirement: Simulación aislada y aplicación separada

R2A SHALL ejecutar el adaptador determinista solo en un arnés de pruebas con fuentes sintéticas autorizadas. MUST mantener separado el estado financiero del resultado de Reserva y la liquidación.

#### Scenario: Resultados deterministas por caso
- **WHEN** el arnés selecciona aprobación, rechazo definitivo, pendiente, incertidumbre o indisponibilidad
- **THEN** los casos producen estados distinguibles, reproducibles y etiquetados como experimentales.

#### Scenario: Aprobado tardío sin condiciones para confirmar
- **WHEN** se acredita una aprobación simulada y falta disponibilidad o aceptación del sujeto
- **THEN** la evidencia se conserva para conciliación y no se confirma una reserva.

#### Scenario: Superficie y artefactos operativos preservados
- **WHEN** se verifica la composición HTTPS, demo, OpenAPI y el DDL de la base operativa
- **THEN** el doble, sus estados experimentales y el nuevo esquema temporal quedan fuera de esos perfiles, que conservan sus contratos.
