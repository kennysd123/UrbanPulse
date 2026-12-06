# gestion-operativa-pagos Specification

## Purpose

Establecer la capacidad interna de registrar condiciones económicas, intentos y efectos financieros trazables para reservas y eventos de UrbanPulse.

## Requirements

### Requirement: Obligación respaldada y condiciones inmutables

M08 SHALL fijar por proceso las condiciones económicas emitidas por la autoridad de negocio, incluidos total, adelanto cuando corresponda, opción, importe, PEN, receptor y versión. MUST verificar identidad, titularidad y contexto.

#### Scenario: Total obligatorio de gras
- **WHEN** la autoridad acredita total PEN 10 000 y modo total obligatorio
- **THEN** se fija el pago de 10 000 y se rechaza elegir adelanto.

#### Scenario: Adelanto fijo o elección de gras
- **WHEN** el modo exige adelanto fijo de 2 500 sobre 10 000
- **THEN** se fija un pago requerido de 2 500 y se rechaza la opción total en ese modo.
- **AND** cuando el modo permite elección se admite cualquiera de las dos opciones acreditadas.

#### Scenario: Modalidad o condiciones sin autoridad
- **WHEN** el cliente aporta un importe, un proceso demo o una política ajena a la modalidad
- **THEN** el sistema ignora el importe del cliente como fuente y rechaza cualquier inicio sin condiciones de autoridad válidas.

#### Scenario: Cambio posterior de tarifa
- **WHEN** una operación existente se consulta o se reintenta después de un cambio de tarifa
- **THEN** conserva sus importes y versión originales. Una nueva petición incompatible sobre el mismo proceso devuelve conflicto.

### Requirement: Aritmética exacta en PEN

M08 SHALL aceptar solo importes enteros en céntimos y aplicar las reglas de redondeo y rangos ratificadas para esta revisión.

#### Scenario: Adelanto porcentual y saldo
- **WHEN** se aplica un adelanto de 50 % sobre 101 céntimos
- **THEN** el importe fijado es 51 y el pendiente contractual es 50.

#### Scenario: Valores inválidos o desbordamiento
- **WHEN** hay pago cero para obligación positiva, fracción de céntimo, importe negativo, moneda distinta de PEN, adelanto fijo superior al total, porcentaje que redondea a cero o resultado fuera del rango exacto
- **THEN** el sistema rechaza la operación sin filas parciales ni ajustes silenciosos.

#### Scenario: Pago total o adelanto igual al total
- **WHEN** se aplica el total, incluso si la opción ratificada de adelanto fija un importe igual
- **THEN** el pendiente contractual es cero y la opción elegida permanece registrada.

### Requirement: Idempotencia durable y recuperación

M08 SHALL comprometer cada efecto de negocio, registro de la petición e historial de forma indivisible. MUST mantener separados los ámbitos de actor y las guardas globales del sujeto.

#### Scenario: Petición duplicada tras respuesta perdida y reinicio
- **WHEN** el mismo principal reenvía la misma clave y solicitud tras commit, pérdida de respuesta y reinicio
- **THEN** recupera el resultado original y los mismos IDs sin repetir efectos.

#### Scenario: Reutilización de clave con cambio de petición
- **WHEN** el mismo actor reusa la clave del comando con una solicitud distinta
- **THEN** recibe conflicto y el efecto previo sigue intacto.

#### Scenario: Actores distintos o claves concurrentes
- **WHEN** dos actores reutilizan la misma clave o hay dos comandos concurrentes sobre el mismo derecho
- **THEN** el sistema no comparte resultados entre actores ni duplica un efecto, incluso con claves distintas.

#### Scenario: Fallo intermedio
- **WHEN** se induce un fallo antes del commit después de una escritura intermedia
- **THEN** no quedan efectos parciales ni falsos éxitos y la misma clave permite un reintento autorizado.

### Requirement: Verificación y transiciones independientes

M08 MUST distinguir intento, obligación, aplicación y estado del sujeto. SHALL requerir evidencia acreditada y correlacionada de proveedor para declarar un resultado verificado, y aplicación única para satisfacer la condición económica.

#### Scenario: Pago no verificado o evidencia incongruente
- **WHEN** llega una declaración de navegador o evidencia sin coincidencia de importe, moneda, receptor, intento u operación
- **THEN** no se marca aprobado verificado, no se aplica y no se altera Reserva.

#### Scenario: Transición inválida
- **WHEN** se pide retroceder un estado terminal con observaciones tardías incompatibles
- **THEN** se conserva el resultado y la evidencia histórica y se registra la incidencia.

#### Scenario: Duplicación de aplicación
- **WHEN** dos comandos o eventos distintos pretenden aplicar el mismo pago verificado
- **THEN** solo hay una aplicación económica. Un intento de asignarla a otro destino o reaplicar sobre una obligación satisfecha con otro pago produce conflicto.

#### Scenario: Aprobación sin confirmación
- **WHEN** se registra un pago verificado y falta aplicación, aceptación o disponibilidad
- **THEN** M08 conserva la aprobación y su evidencia y no declara Reserva confirmada.

#### Scenario: Resultado incierto o proveedor no disponible
- **WHEN** el adaptador de prueba informa una respuesta incierta o indisponibilidad durante una consulta de resolución
- **THEN** se conserva la correlación y el caso recuperable, sin promover la aprobación ni permitir otro intento con posible efecto mientras se desconoce el estado.

### Requirement: Protección de la consulta y aislamiento de perfiles

M08 MUST autorizar cada comando y consulta, incluidas las repeticiones. R1 SHALL exponer el fundamento por puertos internos y mantener fuera del transporte HTTP todo comando y consulta financiera.

#### Scenario: Consulta ajena
- **WHEN** un actor sin titularidad consulta una operación o intenta recuperar un resultado anterior
- **THEN** no obtiene datos financieros ni indicios de existencia en la consulta, y no se crea ningún efecto.

#### Scenario: Doble de proveedor confinado
- **WHEN** se inicia cualquiera de los perfiles de producto o se inspecciona Swagger/OpenAPI
- **THEN** no hay proveedor de prueba montado ni rutas financieras para crear, consultar, pagar o aplicar, y las rutas vigentes conservan su contrato.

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

### Requirement: Identidad financiera interna del receptor para obligaciones de gras

M08 SHALL emitir un receptorId interno estable sustentado por titularidad M02 verificada. SHALL correlacionar por separado propietario local, identidad interna y vínculos externos por proveedor y ambiente. SHALL conservar el receptor y titular históricos de la obligación. Un vínculo externo ausente SHALL NOT impedir una obligación interna válida de A ni habilitar despacho. Esta regla complementa la elegibilidad del vínculo de receptor en R2A, que sigue vigente para su alcance.

#### Scenario: Propietario acreditado sin vínculo externo

- **WHEN** hay titularidad válida y no existe un receptor habilitado en un PSP
- **THEN** puede fijarse la obligación interna con identidad M08 y no se habilita despacho ni se genera un ID PSP.

#### Scenario: Cambio de titular después del compromiso

- **WHEN** cambia la titularidad o una asociación externa posterior
- **THEN** se conserva el receptor interno y titular de la obligación histórica. Un inicio nuevo se somete a la titularidad actual.

### Requirement: Fijación participante de obligación de inicio de gras

M08 SHALL verificar el sujeto M05 y su instantánea de autoridad, aplicar DF-M08, mantener la unicidad por sujeto y fijar una obligación interna pendiente junto al inicio y su retención. SHALL preservar la separación entre obligación, intento, verificación, aplicación y confirmación. SHALL ofrecer los identificadores originales en recuperación autorizada.

#### Scenario: Obligación con opción e importe acreditados

- **WHEN** M05 aporta la selección, versión, total y opción efectiva válidos
- **THEN** M08 compromete una sola obligación pendiente, con PEN exacto y adelanto válido cuando corresponda, sin intentos de pago.

#### Scenario: Duplicación concurrente o contexto inválido

- **WHEN** dos procesos repiten la fijación de un sujeto o la instantánea no tiene autoridad válida
- **THEN** se recupera la obligación comprometida equivalente o se rechaza la petición, sin segundo efecto ni obligación parcial.
