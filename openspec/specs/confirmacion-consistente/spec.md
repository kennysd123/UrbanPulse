# confirmacion-consistente Specification

## Purpose

Definir las obligaciones funcionales verificables de confirmación consistente y separación financiera para el MVP, respaldadas por fuentes oficiales sin adoptar mecanismos pendientes. N01–N10 y S01–S27 son referencias locales de esta capability, no nuevos RF ni sustitutos de CA-01–CA-15 históricos. Procedencia: [delta normativo R2](../../changes/formalizar-contratos-confirmacion-mvp/specs/confirmacion-consistente/spec.md); véase su [trazabilidad](../../changes/formalizar-contratos-confirmacion-mvp/design.md).

## Requirements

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

El sistema SHALL impedir la coexistencia de Reservas confirmadas incompatibles del mismo recurso y periodo o fecha, incluso bajo concurrencia. La disponibilidad SHALL ser válida al confirmar junto con las demás guardas; pago aprobado o consulta anterior no elimina una incompatibilidad. Fuentes: RF04/06/12; DF-03/04; DP-12; RN-13; AC03/DA02/ADR-004. Para el alcance temporal mínimo de esta capability, se aplican la semántica de extremos semiabiertos, la referencia funcional común y los criterios de completitud, validez y comparabilidad de los requisitos temporales de esta spec. Permanecen pendientes el alcance de la ocupación efectiva y la liberación física, la compatibilidad de espacios compartidos y el mecanismo de garantía bajo concurrencia. PC-04, P04-05 y PC-05 permanecen abiertos.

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

### Requirement: Intersección de periodos semiabiertos

Al comparar periodos válidos y comparables, el sistema SHALL incluir el inicio y excluir el fin de cada periodo, con semántica `[inicio, fin)`. SHALL reconocer cruce temporal si existe intersección interior. Si dos periodos comparten únicamente el extremo final de uno con el inicial del otro, el sistema SHALL indicar que ese punto queda fuera del cruce temporal. La conclusión se limita a los periodos comparados y no acredita disponibilidad integral ni liberación física.

#### Scenario: Adyacencia de bloques de cancha

- **WHEN** se comparan dos bloques configurados válidos de la misma cancha y fecha, de 09:00 a 10:00 y de 10:00 a 11:30, con referencia común
- **THEN** el resultado temporal indica que no hay solapamiento por el extremo común de las 10:00

#### Scenario: Cruce interior de intervalos de karaoke

- **WHEN** se comparan dos intervalos válidos de la misma sala y fecha, de 19:00 a 21:00 y de 20:30 a 22:00, con referencia común
- **THEN** el resultado temporal identifica un cruce de 20:30 a 21:00, con fin excluido

### Requirement: Referencia funcional para comparar fechas y horas

El sistema SHALL interpretar las fechas y horas que intervienen en evaluaciones temporales del MVP en la referencia funcional común `America/Lima`. Si la referencia es ambigua o contradictoria, SHALL requerir que quede aclarada antes de acreditar la comparabilidad de los periodos.

#### Scenario: Referencia ambigua o contradictoria

- **WHEN** se intenta comparar dos periodos con fechas y horas consignadas y la referencia de uno de ellos sigue siendo ambigua o contradictoria
- **THEN** la comparación no acredita comparabilidad mientras la referencia siga sin aclarar

### Requirement: Validez de un periodo completo

Cuando una operación exige un periodo completo, el sistema SHALL exigir inicio y fin con sus fechas y horas explícitas, comparables en la referencia funcional común, e inicio estrictamente anterior al fin. Si el periodo cruza medianoche, SHALL exigir la fecha final explícita. El sistema SHALL considerar inválido el periodo si sus extremos comparables coinciden o están invertidos. Si falta una fecha u hora exigible de un extremo, el sistema SHALL considerar incompleto el periodo. Si la referencia temporal impide comparar los extremos, el sistema SHALL dejar sin acreditar su comparabilidad. En cualquiera de estos casos, el sistema SHALL dejar sin acreditar que se satisface la condición de periodo completo, válido y comparable. El sistema SHALL abstenerse de completar o corregir por inferencia los datos faltantes o inválidos. En cancha SHALL respetar los extremos propios del bloque configurado seleccionado, con su fecha. En karaoke SHALL respetar la selección directa de sala, fecha e intervalo. El sistema SHALL evaluar la validez temporal con independencia de que los periodos tengan duraciones distintas.

#### Scenario: Duración cero

- **WHEN** se evalúa un periodo que debe estar completo y sus extremos explícitos y comparables coinciden
- **THEN** el periodo es inválido por duración cero

#### Scenario: Extremos invertidos

- **WHEN** se evalúa un periodo que debe estar completo y su fin explícito y comparable es anterior al inicio
- **THEN** el periodo es inválido y la evaluación no invierte los extremos

#### Scenario: Cruce de medianoche con fecha final explícita

- **WHEN** se evalúa un intervalo de karaoke que empieza a las 23:00 de una fecha y termina a la 01:00 de la fecha siguiente, ambas explícitas en la referencia común
- **THEN** el intervalo satisface la condición de validez temporal

#### Scenario: Cruce de medianoche sin fecha final

- **WHEN** se evalúa un intervalo de karaoke consignado de 23:00 a 01:00 con fecha inicial y sin la fecha final exigible para el cruce
- **THEN** el intervalo no satisface la condición de periodo completo válido y la evaluación no añade un día por inferencia

### Requirement: Horario parcial en la solicitud inicial de evento

El sistema SHALL admitir información horaria parcial al registrar una solicitud inicial de salón o recreo con fecha, cantidad de personas y servicios requeridos conforme a RF07. SHALL permitir que el horario se complete durante la coordinación. La falta de un horario completo no SHALL impedir por sí sola ese registro inicial. El registro conserva N01 y N02, sin atribuir por ese hecho retención, exclusividad, contratación diaria o confirmación. El sistema SHALL aplicar esta admisión de horario parcial únicamente al registro inicial de solicitudes de salón o recreo. Para la reserva directa, el sistema SHALL conservar los datos exigibles de cada modalidad conforme a N01: recurso, fecha y bloque configurado en cancha, y sala, fecha e intervalo en karaoke.

#### Scenario: Registro inicial de evento sin horario completo

- **WHEN** el cliente solicita un salón o un ambiente definido de recreo con fecha, cantidad de personas y servicios requeridos, y todavía faltan las horas de inicio y fin
- **THEN** la falta de las horas restantes no impide el registro inicial y el periodo queda por completar durante la coordinación

### Requirement: Correspondencia del periodo de evento con las condiciones aceptadas

Antes de iniciar la evaluación destinada a determinar si procede confirmar una reserva de salón o recreo, el sistema SHALL exigir un periodo completo, explícito, comparable y válido que corresponda al periodo comprendido en las condiciones aceptadas por el cliente dentro de UrbanPulse. Durante la coordinación pueden realizarse consultas preliminares de disponibilidad conforme a N02. El sistema SHALL mantener la aceptación sin acreditar cuando solo conste la completitud del periodo. Si el periodo evaluado difiere del aceptado, el sistema SHALL limitar la aceptación anterior al periodo que esta comprende. La confirmación SHALL conservar las guardas de N03 y N04.

#### Scenario: Completitud durante la coordinación sin aceptación implícita

- **WHEN** durante la coordinación se completan las fechas y horas de una solicitud inicial parcial con extremos explícitos, comparables y en orden válido, y el cliente aún no ha aceptado dentro de UrbanPulse las condiciones que incluyen ese periodo
- **THEN** el periodo satisface la condición de validez temporal, la aceptación correspondiente sigue sin acreditarse y falta esa precondición si se pretende evaluar la confirmación

#### Scenario: Periodo evaluado distinto del aceptado

- **WHEN** el cliente aceptó dentro de UrbanPulse condiciones para un periodo de 18:00 a 22:00 y se pretende evaluar la confirmación para esa misma fecha de 18:00 a 23:00
- **THEN** la aceptación del primer periodo no acredita el segundo y falta la precondición para evaluar su confirmación

### Requirement: Fundamento interno de selección de bloques de gras

En el ensayo interno de gras sintético el sistema SHALL comprobar bloques indivisibles de 60 minutos, ordenados en una secuencia continua de un mismo recurso y obtenidos de una programación aplicable bajo un corte acreditado. Los extremos civiles explícitos SHALL compararse en America/Lima. La selección SHALL conservar todos los bloques o rechazar el conjunto completo.

#### Scenario: Selección continua de una, cinco o más horas
- **WHEN** la programación del fixture admite uno, cinco o más bloques consecutivos de la misma cancha
- **THEN** el ensayo reconoce el periodo completo y no introduce un máximo general de cinco horas

#### Scenario: Discontinuidad, duplicación o identidad incorrecta
- **WHEN** la selección contiene un hueco, un duplicado, mezcla recursos o no concuerda con la programación reevaluada
- **THEN** el ensayo rechaza el conjunto sin persistir adquisición

#### Scenario: Cruce de medianoche y adyacencia
- **WHEN** la selección cruza medianoche bajo programación continua y las fechas civiles de ambos extremos están acreditadas
- **THEN** el ensayo conserva un solo periodo semiabierto y permite adyacencia sin solapamiento

#### Scenario: Vigencia insuficiente durante un cruce
- **WHEN** un cambio de revisión deja una parte del periodo sin cobertura verificable
- **THEN** el ensayo rechaza el conjunto sin tratar el hueco como disponibilidad libre

### Requirement: Exclusión experimental por periodo y espacio

El ensayo SHALL adquirir indivisiblemente las unidades físicas acreditadas para el periodo e impedir adquisiciones incompatibles aun entre conexiones o procesos. Con evidencia suficiente, base saludable y presupuesto adecuado, SHALL comprometer una sola adquisición íntegra y rechazar la competidora incompatible. Si ambas son compatibles y cumplen las guardas, SHALL comprometer ambas. SHALL resolver horario, espacio y revisiones en la misma frontera de consistencia.

#### Scenario: Competidores sobre la misma cancha
- **WHEN** dos escritores intentan adquirir a la vez periodos solapados del mismo espacio
- **THEN** con evidencia suficiente, base saludable y presupuesto adecuado, queda exactamente una adquisición íntegra comprometida, el otro intento se rechaza por incompatibilidad y ninguna ocupación parcial persiste

#### Scenario: Cancha completa y mitad compartida
- **WHEN** escritores independientes compiten por una superficie compuesta y una de sus unidades en periodos solapados
- **THEN** bajo esas condiciones, se compromete exactamente una adquisición íntegra y la otra se rechaza por incompatibilidad aun con identificadores distintos de recurso

#### Scenario: Recursos independientes o periodos adyacentes
- **WHEN** ambas selecciones están acreditadas y tienen unidades disjuntas o periodos adyacentes
- **THEN** con base saludable y presupuesto adecuado, ambas adquisiciones quedan comprometidas íntegramente si cumplen las demás guardas

#### Scenario: Configuración espacial desconocida
- **WHEN** la autoridad no acredita el recurso, la composición completa, sus unidades, el ámbito, una revisión aplicable única o su cobertura
- **THEN** se rechaza la adquisición y no se comunica una conclusión positiva

### Requirement: Integridad y recuperación del ensayo de adquisición

SHALL validar formato, ámbito e identidad experimental, abrir transacción y cotejar petición canónica por actor/clave antes de guardas mutables. Solo para nuevas, SHALL evaluar autoridades vigentes y persistir adquisición, idempotencia y ocupaciones atómicamente. Éxito exige persistencia íntegra. SHALL distinguir colisión de clave, conflicto de negocio e indisponibilidad técnica. Mismo actor/clave/petición equivalente: un resultado comprometido. Actores distintos: claves aisladas y exclusión.

#### Scenario: Fallo en el conjunto antes de commit
- **WHEN** un fallo ocurre después de insertar una parte del conjunto
- **THEN** la transacción revierte operación, idempotencia y ocupaciones. Un fallo que impide comprometer la operación permite cero adquisiciones en el caso inducido, sin filas parciales ni éxitos falsos

#### Scenario: Respuesta perdida y reinicio
- **WHEN** se pierde la respuesta tras el commit y, después de reiniciar, el mismo actor reintenta con la misma clave y petición equivalente, incluso tras un cambio de versión vigente del fixture
- **THEN** el ensayo recupera el resultado histórico sin crear otra adquisición ni afirmar disponibilidad actual

#### Scenario: Clave repetida con selección diferente
- **WHEN** el mismo actor reutiliza una clave para un conjunto distinto
- **THEN** se rechaza la reutilización sin alterar la adquisición anterior.

#### Scenario: Base no disponible
- **WHEN** el presupuesto de reintento ante contención se agota o la base no presenta un estado verificable
- **THEN** el intento afectado comunica indisponibilidad técnica y puede terminar sin adquisición, sin afirmar éxito ni conflicto de negocio

### Requirement: Aislamiento del fundamento de reservas

El comportamiento experimental SHALL permanecer fuera de la composición piloto y la demo. SHALL inicializar exclusivamente archivos propios temporales y verificar familia e identidad del ensayo al reabrirlos. SHALL rechazar bases operativas, demo, de origen desconocido y archivos ajenos sin cambios. SHALL preservar el contrato informativo y las guardas existentes.

#### Scenario: Consulta de la agenda existente
- **WHEN** el perfil HTTPS de la base consulta la agenda de un recurso válido
- **THEN** la composición existente mantiene su respuesta conservadora y no expone el registro experimental como reserva, retención ni estado positivo

#### Scenario: Aplicación aislada del ensayo
- **WHEN** se ejecuta el arnés con las fixtures temporales
- **THEN** solo se abren para escritura archivos acreditados del ensayo. El esquema, sus migraciones y su activación quedan fuera de los entrypoints. SQLite operativo v4, OpenAPI 22/23 y demo se preservan

### Requirement: Inicio deliberado de gras, cota comercial y retención compatible

M05 SHALL requerir un comando explícito de cliente autenticado, selección canónica de **1 a 24 bloques consecutivos** para nuevas adquisiciones (garantizada por backend sin depender de la interfaz; permitiendo cruce de medianoche cuando sea compatible), opción efectiva y `condicionesVersion` esperada. En `POST /operaciones-gras`, el esquema base del DTO mantiene `minItems: 1`, unicidad, patrones y estructura cerrada ≤ `16 384` bytes **sin** `maxItems: 24` incondicional en el esquema estructural, y SHALL aplicar estrictamente la precedencia: (1) seguridad y límites técnicos de transporte (`415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` > `16 384` bytes, JSON UTF-8, `Idempotency-Key`), (2) validación estructural imprescindible del DTO base (campos obligatorios, patrones, `clavesDeBloque` no vacío y único), (3) autenticación y revalidación concreta M01 (`401`/`403` antes de acceder a idempotencia), (4) resolución idempotente autorizada (`200` preservando operaciones consolidadas sin revalidar cota comercial, o `409 CLAVE_IDEMPOTENTE_INCONGRUENTE` si difiere el comando), y (5) validación comercial de nuevas adquisiciones (`1..24` bloques: `400 ENTRADA_INVALIDA` para nuevas adquisiciones >24 bloques o `409 SELECCION_INCOMPATIBLE` en validaciones de dominio). `GET /operaciones-gras/{procesoId}` preserva operaciones históricas sin cota comercial.

#### Scenario: Cota comercial, replay histórico superior a 24 bloques y no duplicación

- **WHEN** se ejecutan: (1) nueva adquisición de 24 bloques, (2) nueva adquisición de 25 bloques, (3) replay equivalente superior a 24 bloques sobre fixture histórico aislado, (4) replay divergente, (5) replay con sesión revocada, (6) GET histórico autorizado y (7) verificación de efectos durante replay
- **THEN** (1) adquiere `201`, (2) rechaza con `400 ENTRADA_INVALIDA` (o `409 SELECCION_INCOMPATIBLE` en dominio), (3) devuelve `200` preservando la operación histórica, (4) devuelve `409 CLAVE_IDEMPOTENTE_INCONGRUENTE`, (5) devuelve `401` antes de consultar idempotencia, (6) devuelve `200` sin cota comercial y (7) produce cero nuevas retenciones, obligaciones o renovaciones durante el replay.

M05 SHALL revalidar cobertura, autoridades, titulares y compatibilidad física y temporal dentro de la frontera transaccional serializada única (`I4`). El compromiso SHALL fijar proceso, retención (600 s), instantánea comercial inmutable (`I2`), obligación M08 (`I5`), auditoría pertinente y resultado idempotente como un solo efecto atómico. La operación SHALL NOT representar una reserva confirmada. Fuentes DF-M05, D04–D05, D2, D6 (I1–I5), D9 y N07.

#### Scenario: Adquisición íntegra de 1 a 24 bloques y rechazo de 25 bloques

- **WHEN** un cliente autorizado elige 1, 6, 23 o 24 bloques consecutivos válidos (incluso cruzando medianoche e identificadores de longitud máxima), frente a una solicitud de 25 bloques, discontinuos o duplicados
- **THEN** las selecciones de 1 a 24 bloques adquieren retención de 600 s y obligación pendiente conservando todas las identidades, mientras que 25 bloques, discontinuos o duplicados son rechazados sin efectos parciales.

#### Scenario: Competidores incompatibles, compatibles y carrera contra M02/M03/CF01

- **WHEN** dos procesos compiten o un escritor concurrente cambia M02, M03, horario, espacio, titularidad o una ocupación CF01 sobre la frontera serializada (`I4`)
- **THEN** se observa un corte serializable válido, exactamente uno compromete ante intersección o cambio de versión (`409`), y no quedan filas parciales ante fallo previo al commit.

#### Scenario: Paridad de transporte 413, 415 y validación GET 400

- **WHEN** se envía a `POST /operaciones-gras` un `Content-Type` no admitido o un cuerpo > 16 384 bytes, o a `GET /operaciones-gras/{procesoId}` una query no vacía, escape inválido o `procesoId` fuera de patrón
- **THEN** M05 responde `415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` o `400 ENTRADA_INVALIDA`, respectivamente.

### Requirement: Revalidación M01 por petición, vencimiento efectivo y recuperación histórica

M05 SHALL usar reloj backend y conservar `adquiridaEn` y `venceEn` originales, con inactividad a partir de `ahora >= venceEn`. SHALL revalidar la sesión concreta mediante M01 por cada petición sobre la conexión y reloj del `Corte`/`Escritura` (vínculo privado `WeakMap<Actor, string>` obligatorio en fábrica operativa A4, sin exponer token ni huella en DTOs/logs y sin aceptar `actor.id` aislado), bloqueando `replay` y `GET` **antes** de consultar idempotencia o recuperar la operación cuando la sesión sea revocada, expirada, deshabilitada, carezca de rol `cliente` o falte el contexto privado.

M05 SHALL recuperar un resultado comprometido equivalente por actor, perfil, comando y clave sin recalcular condiciones ni revalidar la cota comercial de 24 bloques contra operaciones históricas ya consolidadas (`I3`), y devolver conflicto `409` con contenido distinto. `GET`, recarga, reinicio y replay SHALL NOT renovar la retención. Fuentes DF-M05, D06, D2 y BLQ-A4-01.

#### Scenario: Sesión A revocada con sesión B vigente, expiración exacta, rol y aislamiento

- **WHEN** se revoca la sesión A mientras la sesión B de la misma cuenta sigue vigente, o `ahoraMs === vence_en`, o se retira el rol `cliente`, o falta/se copia el `Actor` sin vínculo privado
- **THEN** M05 rechaza con `401` (`WWW-Authenticate`) o `403` antes de consultar idempotencia o leer la operación, mientras la sesión B vigente opera normalmente.

#### Scenario: Umbral de expiración, respuesta perdida y recuperación histórica sin recálculo

- **WHEN** el commit tuvo éxito, se pierde la respuesta y el mismo actor autorizado reintenta o consulta a los 599 s, a los 600 s o tras un cambio comercial/cota posterior
- **THEN** se recuperan `procesoId`, `retencionId`, `obligacionId`, `operacionId`, `adquiridaEn` y `venceEn` originales con estado `retenida`/`expirada` sin recalcular importes ni renovar el plazo (`I3`).

#### Scenario: Clave incompatible o consulta ajena neutral

- **WHEN** se repite `Idempotency-Key` con contenido distinto o se consulta una operación de otro cliente o inexistente
- **THEN** se devuelve `409 CLAVE_IDEMPOTENTE_INCONGRUENTE` en el primer caso y `404 NO_ENCONTRADO` indistinguible en el segundo, sin renovar, duplicar ni filtrar datos.

### Requirement: Una operación pendiente por cliente; la Reserva confirmada no cuenta

`POST /operaciones-gras` SHALL admitir como máximo una **operación pendiente** por cliente. Una operación es pendiente cuando su retención está vigente (`ahora < venceEn`) y su proceso no tiene una Reserva confirmada y persistida por M05. Con una operación pendiente, una nueva adquisición SHALL responder `409 RETENCION_ACTIVA_EXISTENTE`, sin retención, obligación ni otro efecto.

La retención de un proceso con Reserva confirmada SHALL NOT contar en ese límite. El cliente SHALL poder iniciar otra reserva compatible en cuanto M05 confirma la anterior, sin esperar el vencimiento de su retención de 600 s.

La exclusión SHALL depender exclusivamente de la Reserva `confirmada` persistida en M05-B. SHALL NOT excluir:

- un pago aprobado, verificado o aplicado que aún no tiene Reserva;
- un pago pendiente, en proceso o incierto;
- una retención expirada, que deja de contar como antes al alcanzar `venceEn`.

La decisión SHALL leerse en el mismo ámbito transaccional serializado que la nueva adquisición (`I4`). Dos inicios concurrentes del mismo cliente SHALL dejar como máximo una operación pendiente.

Esta regla afecta solo al cómputo de operaciones pendientes por cliente. SHALL NOT alterar:

- la retención ni su vigencia, ni su historial;
- la ocupación de la Reserva, que sigue impidiendo selecciones incompatibles de la misma cancha, de su cancha completa o de sus divisiones (`409 COBERTURA_INSUFICIENTE`);
- los importes históricos y la confirmación única;
- la idempotencia del inicio y de la confirmación;
- la cuota de cinco adquisiciones por cliente en 60 s (`429 LIMITE_INICIOS_EXCEDIDO`).

**Trazabilidad.** Sustituye la formulación «Una retención activa por cliente» de DF-A02 (`changes/archive/2026-12-06-operar-inicio-comercial-reservas-gras/anexos/decisiones-pendientes.md`), según la cual la retención de una Reserva confirmada seguía contando hasta su vencimiento original. El resto de DF-A02 no cambia. Fuente: decisión del responsable en `URBANPULSE — SPRINT03 — UX02 — FINAL-REMEDIATION-M05-01` (OBS-VP-03/04).

#### Scenario: Reserva consecutiva inmediata tras la confirmación

- **WHEN** un cliente tiene una retención pendiente, intenta otra operación, paga, obtiene la Reserva confirmada y, sin esperar 600 s, inicia una reserva compatible
- **THEN** la segunda operación responde `409 RETENCION_ACTIVA_EXISTENTE` y la de después de la confirmación responde `201`
- **AND** la primera Reserva sigue `confirmada`, con los mismos importes, y su retención se conserva sin cambios

#### Scenario: La protección espacial no cambia

- **WHEN** tras confirmar una Reserva de la cancha completa, el mismo u otro cliente intenta el mismo horario en esa cancha o en una de sus divisiones
- **THEN** M05 responde `409 COBERTURA_INSUFICIENTE`, y una división u otra cancha en un horario compatible se admite

#### Scenario: Un pago sin Reserva sigue contando

- **WHEN** la operación pendiente tiene el pago en proceso, incierto o aprobado y verificado sin confirmación
- **THEN** un nuevo inicio del mismo cliente responde `409 RETENCION_ACTIVA_EXISTENTE`, sin liberar la retención ni reintentar el pago, y solo tras la confirmación de M05 se admite el siguiente

#### Scenario: Vencimiento de una operación pendiente

- **WHEN** la operación pendiente no se confirma
- **THEN** cuenta hasta `venceEn` (600 s exactos) y deja de contar al alcanzarlo, como antes
- **AND** una Reserva confirmada sigue `confirmada` y ocupando su horario después de que venza su retención

#### Scenario: Concurrencia, reintentos y reapertura

- **WHEN** el mismo cliente lanza dos inicios simultáneos, repite un inicio o una confirmación con la misma clave, o el backend se reinicia sobre la misma base
- **THEN** como máximo un inicio crea una operación pendiente y el otro responde `409 RETENCION_ACTIVA_EXISTENTE`
- **AND** las repeticiones devuelven el mismo resultado sin otra retención, Reserva ni aplicación
- **AND** tras reabrir la base, la decisión es la misma porque depende solo del estado persistido
