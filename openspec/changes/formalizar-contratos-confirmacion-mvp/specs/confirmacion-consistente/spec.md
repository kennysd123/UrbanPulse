# Spec Delta

## Purpose

Proponer obligaciones funcionales verificables de confirmación consistente y separación financiera para el MVP, respaldadas por fuentes oficiales sin adoptar mecanismos pendientes. Los SHALL de este delta están pendientes de revisión humana y aprobación normativa; no autorizan Apply, Sync ni Archive. N01–N10 y S01–S27 son referencias locales de esta propuesta, no nuevos RF ni sustitutos de CA-01–CA-15 históricos; véase [trazabilidad](../../design.md).

## ADDED Requirements

### Requirement: N01 — Modalidades diferenciadas

El sistema SHALL preservar la reserva directa de cancha por recurso, fecha y bloque configurado, sin duración uniforme obligatoria, y de karaoke por sala, fecha e intervalo, sin exigir solicitud de evento ni cotización. Para salón y recreo SHALL preservar solicitud, revisión y cotización/condiciones registradas por el propietario y aceptadas por el cliente dentro de UrbanPulse. En recreos el alcance SHALL ser el ambiente o espacio definido por el propietario, sin presumir exclusividad del establecimiento o del día. Fuentes: RF04/06/07/10/12; DF-01–04; RN-02–06/09/11; ADR-003.

#### Scenario: S01 — Directa sin requisitos de evento

- **WHEN** un cliente reserva cancha o karaoke mediante su selección de recurso y periodo
- **THEN** la ausencia de solicitud de evento o cotización no se trata como incumplimiento de esa modalidad y se conservan todas las guardas de confirmación de N03

#### Scenario: S02 — Evento sobre espacio definido

- **WHEN** se tramita una solicitud de salón o evento privado en recreo
- **THEN** se conserva el flujo de solicitud, revisión y aceptación interna de cotización/condiciones, y en recreo no se atribuye exclusividad del local completo ni del día por la sola solicitud

### Requirement: N02 — Consulta y coordinación sin garantía

El sistema SHALL distinguir consulta de disponibilidad, registro/aceptación de solicitud, aceptación de condiciones y confirmación. Consultar o coordinar no SHALL asignar ni retener el recurso, otorgar exclusividad o garantizar disponibilidad futura por esos hechos. La aceptación de solicitud por el propietario no SHALL sustituir la aceptación de condiciones por el cliente ni confirmar por sí sola. Fuentes: DF-02–04; RN-10/RN-12 (derivadas), INV-03/INV-05; ADR-004.

#### Scenario: S03 — Consulta previa favorable

- **WHEN** una consulta muestra disponibilidad y posteriormente se evalúa confirmar
- **THEN** se exige disponibilidad válida al confirmar y no se invoca la consulta como garantía o retención

#### Scenario: S04 — Solicitud aceptada durante coordinación

- **WHEN** el propietario acepta una solicitud de evento mientras se coordinan condiciones
- **THEN** no se presenta una Reserva confirmada ni un recurso exclusivo por ese hecho y sigue siendo necesaria la aceptación interna del cliente

### Requirement: N03 — Resultado confirmado con condiciones conjuntas

El sistema SHALL producir una Reserva confirmada solo si ese resultado reconoce el pago requerido, total o adelanto configurado elegido, verificado por backend y aplicado una sola vez, junto con disponibilidad válida sin incompatibles concurrentes y las condiciones de identidad/autorización exigibles. Para eventos SHALL concurrir además cotización y condiciones aceptadas por el cliente dentro de UrbanPulse. El adelanto configurado suficiente SHALL satisfacer la condición financiera sin esperar recepción posterior del saldo. Rechazo, incertidumbre, falta de verificación/aplicación o cualquier guarda ausente SHALL impedir un resultado confirmado. Esta obligación no exige aplicación anterior a crear Reserva, orden físico de escrituras ni automatismo de eventos. Fuentes: RF04/06/12/18/19; DF-02–04; DP-02/DP-12; RN-04/09/11/13/15/19; ADR-003/004/007.

#### Scenario: S05 — Confirmación con adelanto suficiente

- **WHEN** se produce un resultado confirmado con adelanto configurado elegido y todas las guardas exigibles satisfechas
- **THEN** ese resultado reconoce el adelanto verificado y aplicado una sola vez y la disponibilidad válida, sin requerir haber recibido el saldo posterior

#### Scenario: S06 — Evento sin aceptación interna

- **WHEN** existe pago aprobado y disponibilidad pero falta aceptación del cliente dentro de UrbanPulse de la cotización y condiciones, aunque exista WhatsApp o aceptación del propietario
- **THEN** no se produce confirmación y se conserva la evidencia financiera disponible

#### Scenario: S07 — Pago aislado o incompleto

- **WHEN** solo consta aprobación, el resultado sigue incierto, existe rechazo o el resultado pretendido no reconoce el pago requerido verificado y aplicado
- **THEN** no se presenta una Reserva confirmada ni se completa esa condición por inferencia

### Requirement: N04 — Compatibilidad aun bajo concurrencia

El sistema SHALL impedir la coexistencia de Reservas confirmadas incompatibles del mismo recurso y periodo o fecha, incluso bajo concurrencia. La disponibilidad SHALL ser válida al confirmar junto con las demás guardas; pago aprobado o consulta anterior no elimina una incompatibilidad. Fuentes: RF04/06/12; DF-03/04; DP-12; RN-13; AC03/DA02/ADR-004. Los extremos temporales, espacios compartidos y mecanismo de garantía PC-04/05 permanecen pendientes.

#### Scenario: S08 — Competencia incompatible concurrente

- **WHEN** dos operaciones diferentes con pago verificado compiten concurrentemente por usos incompatibles del mismo recurso y periodo
- **THEN** no coexisten ambos resultados confirmados y cualquier aprobación sin confirmación conserva su evidencia conforme a N08

#### Scenario: S09 — Disponibilidad perdida

- **WHEN** el pago fue aprobado pero la disponibilidad es inválida al confirmar
- **THEN** no se confirma por la aprobación ni por una consulta previa favorable

### Requirement: N05 — Verificación financiera en backend

El sistema SHALL verificar en backend autenticidad y correlación de notificaciones y contrastar mediante el proveedor operación, estado, importe, moneda y propietario receptor contra el contexto esperado. El navegador no SHALL ser autoridad financiera. Los pagos electrónicos reales del MVP SHALL corresponder al propietario receptor identificado, sin recaudación para redistribución manual por UrbanPulse; la vinculación válida exigible para habilitar cobro conserva mecanismos pendientes. Fuentes: RF11/18/19; RC07/RC10; DF-06; DP-01/03/12; RN-14/RN-19; ADR-006/007.

#### Scenario: S10 — Retorno del navegador

- **WHEN** el navegador informa éxito sin evidencia verificada por backend mediante el proveedor
- **THEN** no se acredita pago verificado ni se confirma por ese retorno

#### Scenario: S11 — Evidencia financiera discordante

- **WHEN** falla autenticidad, correlación, estado, operación, importe, moneda o receptor frente al contexto esperado
- **THEN** la evidencia no satisface la condición financiera de confirmación y se preserva el resultado disponible sin aplicarlo arbitrariamente

#### Scenario: S12 — Receptor de la operación

- **WHEN** se solicita o evalúa iniciar una operación electrónica para un propietario receptor
- **THEN** se exige la vinculación financiera válida aplicable, impidiendo habilitar el cobro si es inexistente o inválida, y se mantiene al propietario como receptor, sin un flujo de recaudación y redistribución manual por UrbanPulse ni presumir liquidación por aprobación

### Requirement: N06 — Idempotencia financiera

El sistema SHALL procesar reintentos de la misma operación y webhooks idempotentemente, sin duplicar cobro solicitado ni aplicación del mismo pago, incluso por canales o identidades de evento distintos. Un resultado repetido no SHALL producir otra confirmación por esa repetición. Esta obligación no adopta identidad genérica de comando, máximo por intento/solicitud ni protocolo de deduplicación. Fuentes: HU09, criterios 4/6; RF11/18/19; DP-12; RN-14; PC-02/05/08 pendientes.

#### Scenario: S13 — Reintento de la misma operación

- **WHEN** se repite el inicio o procesamiento de la misma operación financiera
- **THEN** esa repetición no genera cobro solicitado, aplicación ni confirmación duplicados

#### Scenario: S14 — Mismo pago por canales distintos

- **WHEN** webhooks repetidos y una consulta comunican el mismo pago con distintas identidades de evento
- **THEN** se reconoce ese pago una sola vez, sin sumar otra aplicación ni duplicar confirmación

### Requirement: N07 — Contexto financiero fijado

El sistema SHALL mostrar y fijar al iniciar total, adelanto configurado, opción elegida, importe, moneda y propietario receptor. Cambios posteriores no SHALL alterar esos valores de la operación iniciada ni sustituir su receptor al procesar resultados. No SHALL imponerse importe, porcentaje o plazo universal. La regla no decide elegibilidad contractual V1/V2 ni confirmación tras revocación/cambio de titularidad. Fuentes: RF09/11/18; DP-02/03; DF-04/06; RN-17/18; PC-01/06/09/11 pendientes.

#### Scenario: S15 — Inicio con opción elegida

- **WHEN** el cliente elige total o adelanto configurado e inicia la operación
- **THEN** conoce y quedan fijados total, adelanto, opción, importe, moneda y propietario receptor, sin tarifa o porcentaje universal implícito

#### Scenario: S16 — Cambio posterior de configuración o titular

- **WHEN** cambian configuración de importes o titularidad después de iniciar la operación
- **THEN** se conserva su contexto financiero fijado y no se redirige el pago a otro receptor; no se deduce autorización para confirmar bajo políticas excepcionales pendientes

### Requirement: N08 — Evidencia sin confirmación e incertidumbre

El sistema SHALL conservar la trazabilidad y evidencia disponible de pagos aprobados sin confirmación para conciliación y devolución cuando corresponda: correlación, receptor, importe, motivo, intentos y resolución pendiente. No SHALL borrar una aprobación, forzar confirmación ni fingir rechazo o devolución completada. Un timeout o resultado incierto SHALL conservarse como incertidumbre, sin autorizar nuevo cobro por ese hecho. Identificación/correlación no acredita por sí sola aprobación ni recuperación efectiva; capacidades y protocolo siguen pendientes. Fuentes: HU09, criterio 7; RF19; DF-06; RN-15; PC-07/08/10.

#### Scenario: S17 — Aprobación con otra guarda incumplida

- **WHEN** existe aprobación verificada pero no puede obtenerse confirmación por falta de una guarda
- **THEN** se preserva la aprobación y su contexto trazable para conciliación y devolución cuando corresponda, sin inventar Reserva confirmada ni devolución ejecutada

#### Scenario: S18 — Resultado incierto tras timeout

- **WHEN** un timeout o respuesta perdida impide determinar el resultado financiero o de confirmación
- **THEN** se conserva incertidumbre y evidencia disponible, sin asumir rechazo, emitir otro cobro ni ejecutar devolución por inferencia

#### Scenario: S19 — Correlación sin resultado acreditado

- **WHEN** solo existe identificación/correlación de la operación sin evidencia autoritativa suficiente sobre su aprobación
- **THEN** no se declara aprobación detectada o recuperada y se conserva incertidumbre sin prometer detección independiente del webhook

#### Scenario: S20 — Movimientos realmente distintos

- **WHEN** la evidencia identifica dos movimientos externos diferentes relacionados con la operación
- **THEN** se conserva la evidencia de ambos para conciliación, sin borrar uno como supuesto duplicado ni relajar la aplicación única o las guardas

### Requirement: N09 — Pendiente contractual y consulta separada

El sistema SHALL calcular pendiente = total acordado − pago verificado y aplicado a la reserva, sea total o adelanto. Rechazos, incertidumbre y aprobaciones sin aplicación no SHALL descontarse. La recepción posterior SHALL mostrarse separadamente en el resumen autorizado del cliente y propietario, evitando doble descuento o volver a cobrar lo recibido. No SHALL restarse automáticamente una comisión al pago reconocido ni incrementarse automáticamente el saldo por ella. Pago total aplicado SHALL producir pendiente cero sin recepción ficticia; etiqueta de cero, precisión, límites y bruto/neto siguen pendientes. Fuentes: RF14/20; DP-03/04/08/10; RN-17/18/24; PC-06.

#### Scenario: S21 — Adelanto aplicado

- **WHEN** una reserva tiene total acordado T y adelanto A verificado y aplicado
- **THEN** el pendiente contractual es T − A, y una comisión no lo transforma automáticamente en una deuda mayor

#### Scenario: S22 — Aprobación sin aplicación

- **WHEN** hay un resultado aprobado todavía no aplicado, o rechazado o incierto
- **THEN** ese resultado no reduce el pendiente contractual como pago aplicado

#### Scenario: S23 — Pago total aplicado

- **WHEN** el pago verificado y aplicado cubre el total acordado
- **THEN** el pendiente es cero y no se crea recepción ficticia ni se adopta una etiqueta de cero

#### Scenario: S24 — Recepción posterior ya declarada

- **WHEN** cliente o propietario autorizados consultan una reserva con recepción posterior del saldo registrada
- **THEN** el resumen distingue total, operación, pago verificado y aplicado, pendiente y recepción declarada, sin restar de nuevo esa recepción como el pago electrónico ni presentar lo recibido como otro saldo por cobrar

### Requirement: N10 — Recepción posterior independiente

El sistema SHALL permitir solo al propietario autorizado registrar el saldo completo positivo de una Reserva confirmada propia, sin fraccionamiento posterior, conservando reserva, importe, método declarado, fecha de recepción, referencia cuando corresponda, autor y fecha/hora de registro. SHALL mantener una recepción activa, reintentos sin duplicados e historial de correcciones con autor y fecha. Registrar/corregir no SHALL cambiar Reserva o resultado electrónico ni acreditar verificación o liquidación del proveedor. Efectivo, Yape, Plin y transferencia son métodos declarados posteriores, sin afirmar soporte electrónico integrado. Se mantienen los estados informativos Pendiente de registro y Registrado como recibido, distintos de estados de Reserva/proveedor, y recepción según condiciones: cancha/karaoke el día del servicio; eventos según lo aceptado. Fuentes: HU14/RF20; RF14; DF-05; DP-04–11; RN-16/19/25; ADR-007/008. El procedimiento técnico no se adopta aquí.

#### Scenario: S25 — Registro autorizado completo

- **WHEN** el propietario autorizado registra el saldo completo positivo de una reserva confirmada propia conforme a las condiciones aplicables
- **THEN** se conserva la información trazable exigida y una recepción activa, mostrada separadamente sin modificar Reserva ni resultado electrónico o acreditar liquidación

#### Scenario: S26 — Registro improcedente

- **WHEN** se pretende registrar saldo fraccionado, de importe cero, sobre reserva no confirmada o ajena, o por actor no autorizado
- **THEN** no se admite como recepción posterior válida ni se crea recepción ficticia

#### Scenario: S27 — Reintento y corrección

- **WHEN** se repite el registro de recepción o se corrige un registro existente
- **THEN** el reintento no duplica recepciones activas y la corrección conserva historial, autor y fecha sin sustitución silenciosa, cambio de Reserva o resultado electrónico
