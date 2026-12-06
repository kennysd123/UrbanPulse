# Delta de confirmacion-consistente

## ADDED Requirements

### Requirement: Confirmación deliberada de una operación comercial de gras

M05 SHALL producir una Reserva confirmada de gras únicamente mediante el caso de uso de confirmación de un `procesoId` comprometido por el inicio comercial, ejecutado dentro de una sola frontera de escritura serializada del coordinador transaccional vigente. Dentro de esa frontera SHALL, en este orden lógico y sin invocar proveedores externos:

1. revalidar la sesión concreta mediante M01 antes de leer idempotencia, operación o datos financieros;
2. exigir que el actor sea el cliente del proceso o el principal de servicio que autorice la composición (DH-B02), y responder `404` neutral ante procesos ajenos o inexistentes;
3. exigir retención vigente (`ahoraMs < venceEnMs`) conforme al requisito de retención expirada de esta spec;
4. exigir que la titularidad M02 vigente del establecimiento coincida con la de la instantánea fijada (N07);
5. revalidar la disponibilidad física de las unidades y del periodo semiabierto de la instantánea frente a retenciones activas de otros procesos, reservas confirmadas, ocupaciones CF01 y cobertura OBS01 vigente, sin recalcular tarifa, total, adelanto ni requerido;
6. obtener de M08 una situación `aprobado_verificado` correlacionada con el sujeto, cuyo importe sea igual al requerido, con moneda PEN, el receptor de la obligación y la huella de la instantánea;
7. solicitar a M08, en la misma frontera, la aplicación única de ese pago al sujeto M05;
8. persistir la Reserva confirmada y su evaluación, y comprometer todo como un único efecto atómico.

Una guarda de negocio incumplida SHALL dejar cero Reservas y cero aplicaciones; su única escritura admitida es la evaluación durable del requisito de evidencia de no confirmación, comprometida intencionadamente cuando M08 informa `aprobado_verificado` (DH-B11). Un fallo técnico, una contención o una respuesta M08 que impida aplicar SHALL revertir la frontera completa: cero aplicaciones, cero Reservas, cero evaluaciones y cero filas parciales, preservando la evidencia financiera comprometida previamente por M08 (Tx-V). El navegador no SHALL aportar importes, estados financieros ni receptor. El adelanto configurado elegido, verificado y aplicado SHALL satisfacer la condición financiera sin esperar el saldo. Fuentes: RF04, RF12, RF19; N03, N04, N05, N07; DF-04; RN-13/RN-15; DF-A01; R4 I2/I4.

#### Scenario: Confirmación con adelanto verificado

- **WHEN** el cliente del proceso solicita confirmar dentro de la retención vigente, la titularidad no cambió, las unidades siguen libres y M08 informa `aprobado_verificado` por el adelanto requerido, en PEN, con el receptor y la huella de la instantánea
- **THEN** M08 registra una aplicación única, M05 persiste una Reserva `confirmada` que referencia la instantánea, y la respuesta es `201` con `reservaId`, sin exigir el saldo restante

#### Scenario: Pago no verificado, incierto o rechazado

- **WHEN** M08 informa ausencia de intento, intento en proceso, resultado incierto, rechazo verificado o incidencia
- **THEN** no se produce aplicación ni Reserva, se responde `409 CONFIRMACION_NO_PROCEDENTE` con el motivo correspondiente, y no se solicita otro cobro ni se renueva la retención

#### Scenario: Evidencia financiera discordante

- **WHEN** la situación `aprobado_verificado` difiere de la obligación fijada en importe, moneda, receptor o huella de instantánea
- **THEN** M05 no solicita la aplicación, no confirma, responde `409` con motivo `PAGO_DISCORDANTE`, registra la evaluación durable y conserva la situación para conciliación conforme a N08

#### Scenario: Titularidad cambiada después del inicio

- **WHEN** la titularidad M02 vigente del establecimiento difiere de la fijada en la instantánea
- **THEN** no se confirma, se responde `409 CONFIRMACION_NO_PROCEDENTE` con motivo `TITULARIDAD_CAMBIADA` y el receptor histórico se conserva sin redirigir el pago

#### Scenario: Fallo inducido antes del commit

- **WHEN** se induce un fallo después de la aplicación M08 y antes del commit de la Reserva
- **THEN** la transacción revierte la aplicación, la Reserva y la evaluación, se responde `503 RESULTADO_INCIERTO` con `Retry-After`, la evidencia Tx-V permanece y un reintento posterior puede confirmar sin duplicar efectos

### Requirement: Preservación histórica de las condiciones de la reserva

La Reserva confirmada de gras SHALL referenciar la instantánea comercial inmutable del proceso: bloques, unidades, periodo, tarifa por bloque, total, adelanto, modalidad, opción, requerido, moneda, receptor y `condicionesVersion`. No SHALL recalcularlos ni copiarlos con otro valor. Cambios posteriores en M02, M03, la malla o la titularidad no SHALL alterar lo que la Reserva presenta. Fuentes: N07; R4 I1/I2/I5; DP-03.

#### Scenario: Cambio comercial posterior a la confirmación

- **WHEN** después de confirmar se publica una nueva revisión M02 o M03 con otra tarifa o modalidad
- **THEN** la consulta de la Reserva sigue mostrando los bloques, el desglose, el total, el requerido y la `condicionesVersion` originales

### Requirement: Unicidad, idempotencia y recuperación de la confirmación

El sistema SHALL mantener como máximo una Reserva por `procesoId`, por retención y por aplicación M08. La confirmación SHALL ser idempotente por recurso: repetirla, desde el mismo cliente o desde otro disparador autorizado, SHALL devolver `200` con la misma Reserva, sin otra aplicación, evaluación de éxito ni efecto. Ante una respuesta perdida, el cliente SHALL poder recuperar el resultado repitiendo la confirmación o consultando la operación. La contención agotada o una base no verificable SHALL devolver `503` con `Retry-After`, sin éxito falso ni conflicto de negocio. Fuentes: N06, N08; RF11/RF19; R4 I3/I4.

#### Scenario: Repetición tras respuesta perdida y reinicio

- **WHEN** la confirmación se comprometió, la respuesta se perdió, el proceso se reinició y el cliente repite la solicitud
- **THEN** recibe `200` con el mismo `reservaId` y M08 conserva exactamente una aplicación

#### Scenario: Disparadores concurrentes sobre el mismo proceso

- **WHEN** el cliente y un disparador de servicio autorizado solicitan a la vez confirmar el mismo proceso
- **THEN** exactamente una ejecución crea la Reserva y la otra observa la Reserva existente y responde `200` sin efectos adicionales

#### Scenario: Contención agotada

- **WHEN** la espera por la frontera de escritura se agota
- **THEN** se responde `503 CONTENCION_TEMPORAL` con `Retry-After`, sin filas parciales y sin informar conflicto de negocio

### Requirement: Competencia por unidades compartidas al confirmar

Al confirmar, M05 SHALL considerar impedimento cualquier intersección de unidades físicas y del periodo semiabierto con: retenciones activas de otros procesos, Reservas confirmadas, ocupaciones CF01 vigentes y superficies compuestas que compartan unidades, aunque los identificadores de recurso sean distintos. SHALL permitir la adyacencia sin solapamiento. Ante un impedimento SHALL responder `409 CONFIRMACION_NO_PROCEDENTE` con motivo `DISPONIBILIDAD_INCOMPATIBLE` sin divulgar su detalle privado. Si la cobertura no puede acreditarse, SHALL responder con motivo `COBERTURA_INSUFICIENTE`. En ambos casos SHALL conservar la aprobación financiera conforme a N08. Fuentes: N04, RN-13; requisitos de exclusión espacial vigentes; CF01.

#### Scenario: Cancha completa frente a mitad compartida

- **WHEN** existe una Reserva confirmada sobre la mitad A de una cancha y se pretende confirmar la cancha completa A+B en un periodo solapado
- **THEN** la segunda confirmación no procede con `DISPONIBILIDAD_INCOMPATIBLE` y no se registra aplicación

#### Scenario: Periodos adyacentes

- **WHEN** dos procesos con pago aplicable ocupan la misma unidad de 18:00 a 19:00 y de 19:00 a 20:00
- **THEN** ambos pueden confirmarse si cumplen las demás guardas

### Requirement: Retención expirada con resultado financiero posterior

Conforme a DH-B01 (ratificada en `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01`), M05 SHALL NOT confirmar un proceso cuya retención haya expirado (`ahoraMs >= venceEnMs`), aunque M08 informe `aprobado_verificado`. SHALL responder `409 CONFIRMACION_NO_PROCEDENTE` con motivo `RETENCION_EXPIRADA`, sin aplicación, y registrar la evaluación conforme al requisito de evidencia de no confirmación; la aprobación queda pendiente de aplicar para conciliación. No SHALL crearse una Reserva por inferencia. Ni el intento de confirmación ni la consulta SHALL renovar o extender la retención. No SHALL ejecutarse devolución, nuevo cobro ni cancelación por este hecho. Fuentes: DF-A01; N03, N08; RN-15/RN-18/RN-23; PC-05/PC-07/PC-10 abiertos.

#### Scenario: Aprobación tardía después del vencimiento

- **WHEN** M08 acredita `aprobado_verificado` a los 650 s de la adquisición y el cliente solicita confirmar
- **THEN** no se confirma, se responde `RETENCION_EXPIRADA`, la aprobación permanece sin aplicar y disponible para conciliación, y la retención no se renueva

#### Scenario: Umbral exacto de expiración

- **WHEN** la confirmación se evalúa a los 599 s, a los 600 s (`ahoraMs === venceEnMs`) y a los 601 s de la adquisición, con aprobación concordante
- **THEN** a los 599 s confirma; a los 600 s y 601 s responde `RETENCION_EXPIRADA` sin aplicación

### Requirement: Estados de la operación y de la reserva de gras

La operación comercial de gras SHALL proyectar `estado` con precedencia determinista: `confirmada` si existe Reserva para el proceso; en otro caso `retenida` si `ahoraMs < venceEnMs`; en otro caso `expirada`. La Reserva de gras SHALL persistirse únicamente en estado `confirmada`. El sistema SHALL NOT ofrecer operaciones ni estados de cancelación, expiración, finalización, reapertura o reembolso de Reserva mientras RF13 y PC-10 sigan pendientes. Fuentes: RF13, RF14; RN-23; documento de estados (B. Reserva); DF-A01.

#### Scenario: Proyección antes y después de confirmar

- **WHEN** se consulta una operación a los 599 s sin Reserva, a los 600 s sin Reserva, y a los 900 s con Reserva confirmada a los 300 s
- **THEN** los estados proyectados son `retenida`, `expirada` y `confirmada` respectivamente

#### Scenario: Ausencia de operaciones de ciclo no aprobadas

- **WHEN** un cliente intenta cancelar, finalizar o reabrir una Reserva de gras por cualquier ruta
- **THEN** no existe ruta ni transición de dominio para ello y la Reserva permanece `confirmada`

### Requirement: Evidencia de no confirmación con pago aprobado

Cuando M08 informe `aprobado_verificado` y la confirmación no proceda por una guarda de M05, M05 SHALL registrar de forma durable el proceso, el motivo, el momento, el origen del disparador y la situación financiera observada, como máximo una vez por par proceso/motivo. SHALL ofrecer ese registro a M08 y a la conciliación mediante un puerto de lectura. No SHALL borrar la aprobación, aplicar el pago, fingir rechazo ni ejecutar devolución. Cuando no exista aprobación verificada, la denegación SHALL responderse sin registrar evaluación durable. Fuentes: N08, RF19, RN-15, PC-07.

#### Scenario: Aprobado sin disponibilidad

- **WHEN** M08 informa `aprobado_verificado` y la confirmación no procede por `DISPONIBILIDAD_INCOMPATIBLE`
- **THEN** se conserva una evaluación con ese motivo legible por M08 y no se crea aplicación ni Reserva

#### Scenario: Repetición de la misma denegación

- **WHEN** el cliente repite la confirmación diez veces y persiste el mismo motivo
- **THEN** existe una única evaluación durable para ese proceso y motivo
