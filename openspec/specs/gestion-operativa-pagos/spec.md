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
