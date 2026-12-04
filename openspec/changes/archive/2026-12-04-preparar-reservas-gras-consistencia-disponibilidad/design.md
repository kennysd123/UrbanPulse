# Design

## Context

Base `c9b8dae15a0b388fec9a60a8f481b75a005c8182`, tree `d05780762813a7949d34c1d4874788a031fd9b4c`. La [nota integrada](../../../Doc/05-planificacion/01-sprint-03/NOTA-INTEGRACION-M04-R1-R2.md) y el handoff local de M04 acreditan M01–M04 y OpenAPI 22/23. El cierre frontend M04-R2 `fd8d52f1` añade ficha/agenda de lectura y su contrato web. Es una referencia separada. Antes de Apply se compararán backend, specs, plan, rutas y proxy de la nueva base común. UI-C04 V4 y el paquete visual M05 siguen en preparación.

- La [spec de confirmación](../../specs/confirmacion-consistente/spec.md) conserva N01–N10 y cinco requisitos temporales. N04 exige exclusión y revalidación con efecto final. Su escenario S08 prueba competencia incompatible y S09 pérdida de disponibilidad. Los S01–S35 de este encargo son identificadores de matriz local, por lo que el S09 espacial complementa y no reemplaza el S09 normativo de N04. Los changes [histórico de confirmación](../formalizar-contratos-confirmacion-mvp/approval.md) y [PC-04 temporal](../precisar-periodos-temporales-pc-04/approval.md) siguen con expedientes abiertos y respaldos de aprobación distintos. Se reutilizan sus criterios, sin sincronizarlos ni duplicarlos. La resolución temporal acreditada y la acreditación espacial tienen alcance distinto.
- `backend/src/reservas/aplicacion/evaluar-precondicion-temporal-evento.ts` aporta precondición temporal de eventos, no ciclo de gras. `backend/src/disponibilidad/dominio/periodo-temporal.ts` y `horarios-https.ts` son antecedentes para comparar extremos y generar bloques. `consultar-agenda-gras-https.ts` fija una instantánea de horario/procedencia y proyecta indeterminado. Los repositorios de evidencias y ocupaciones sintéticas de M04 son precedentes de prueba y no autoridades productivas.
- `backend/src/piloto/infraestructura/base-https.ts` verifica familia, usa un coordinador relacional y aplica cuatro migraciones. `autoridad-piloto-m04.ts` comprueba versión 4, huella de esquema, instancia, entorno, composición, lista de escritores, procedencia y fuentes conciliadas/excluidas. Su protección de escrituras de horario no certifica una agenda libre. Los cierres de [M01](../archive/2026-12-02-completar-identidad-acceso-usuarios/approval.md), [M02](../archive/2026-12-02-operar-establecimientos-en-perfil-https/approval.md), [M03](../archive/2026-12-03-operar-recursos-en-perfil-https/approval.md), [M04-R1](../archive/2026-12-03-operar-disponibilidad-en-perfil-https/approval.md) y [M04-R2](../archive/2026-12-03-consultar-agenda-publica-gras-https/approval.md) acotan las garantías heredadas.
- [ADR del proyecto](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md), [ADR-012](../../../Doc/01-analisis-de-sistema/adr/ADR-012-modelo-pagos-mvp.md) y [ADR-014](../../../Doc/01-analisis-de-sistema/adr/ADR-014-arquitectura-frontend-modular.md). M01–M08 conservan fronteras en un monolito. Persistencia relacional adoptada y SQLite limitado al piloto. No se adopta un proveedor ni se extienden Redis, RabbitMQ o Socket.IO.

## Goals / Non-Goals

**Goals:** núcleo interno de selección y adquisición experimental de un conjunto de unidades por periodo. Demostrar exclusión real en un archivo SQLite temporal con múltiples conexiones/procesos. Medir contención y comprobar recuperación. Dejar explícita la frontera que tendrán que compartir los futuros escritores.

**Non-Goals:** cambios de esquema del piloto, configuración espacial o comercial operativa, escritor externo, retenciones, endpoints, estados públicos nuevos, UI, cobro, confirmación, consulta de reservas, cancelación, otros deportes o tiempo real. Tampoco se altera OBS01 para aceptar nuevos escritores.

## Decisions

### Estrategias de secuencia

| Estrategia | Qué permite | Coste o riesgo | Decisión propuesta |
| --- | --- | --- | --- |
| A. Formalizar todo antes de código | Alinea RF y reglas; permite revisión independiente | Esperar política monetaria y diseño visual impide obtener evidencia de concurrencia ya evaluable | Formalización acotada en paralelo, aprobación conjunta del corte R1 |
| B. Espacio y todas las fuentes primero | Da fuentes reales a M04 | Habilitar escritores antes del protocolo deja conflictos o cobertura falsa | Modelar espacio con fixtures en R1; productores operativos después |
| C. Dominio y consistencia primero | Valida la condición más riesgosa con SQLite real y sin API | La prueba de fundamento sigue siendo parcial frente a la confirmación | Recomendada para R1 con el orden de la hoja de ruta |
| D. Comercio primero | Permite alinear precios y adelantos con diseño y M08 | Un precio calculado no resuelve ocupación y puede fijar reglas sin autoridad | Diseño paralelo, Apply separado tras aprobar moneda y transiciones |
| E. Integración vertical inmediata | Feedback de interfaz y flujo completo | Mezcla fuentes, pagos sin validar, agenda y concurrencia en un solo corte | Diferir hasta poder verificar cada autoridad |

### PC-04 y selección

La selección cliente propone IDs de bloques y recursos. El backend reconstruye los bloques desde una autoridad de horario bajo el mismo corte que la adquisición. Canonicaliza a intervalo semiabierto con extremos civiles completos en America/Lima. El criterio de intersección es `inicioA < finB && inicioB < finA`. Cada bloque indivisible dura 60 minutos, a hora exacta. Ordenar los bloques por inicio, rechazar duplicados, huecos, mezclas de cancha, referencias ambiguas, extremos inválidos y tramos sin vigencia compatible. Ejemplo válido `23:00 del día X → 01:00 de X+1` con dos bloques vigentes. Si el arrastre de la revisión anterior y el nuevo selector generan un hueco, traslape o cobertura no acreditada, la selección falla cerrada. Un bloque visible es información de programación. Un bloque revalidado aporta solo la parte temporal de la decisión.

Conservar claves de bloque M04 para correlación de interfaz, jamás como llave exclusiva de ocupación. La llave física usa unidad y extremos canónicos comparables. Separar límites técnicos de cantidad de datos/memoria de mínimos y máximos del propietario por ratificar. R1 debe incluir casos 1, 5 y más de 5 sin inventar un máximo comercial. Horizonte, política de revalidación de versión entre cotización e inicio y reglas de incompatibilidad al cambiar una revisión quedan pendientes para escritores reales.

### PC-04 espacial

| Alternativa | Expresión, consultas e integridad | Evolución y portabilidad |
| --- | --- | --- |
| Matriz simétrica de incompatibilidades | Flexible y directa para excepciones. Requiere simetría, autorrelación y completar pares. Ausencia de par es desconocida sin evidencia | Sencilla en SQL, mantenimiento cuadrático y difícil explicar unidades afectadas |
| Unidades físicas elementales | Recurso = conjunto explícito de superficies de ocupación indivisible. Conflicto por intersección de conjuntos. Índices relacionales simples | Versionable, portable y trazable sin geometría. Requiere inventario comprobado de unidades y relaciones |
| Jerarquía padre/hijo | Expresa cancha completa y mitades con claridad | Relaciones mixtas o varios padres requieren cierre transitivo, validación de ciclos y mantenimiento de DAG |
| Modelo geométrico | Intersección detallada cuando los polígonos son autoridad | Sobrecoste operativo y de dependencias. No hay necesidad ratificada de GIS/CAD |

Candidato de unidades elementales por ámbito físico acreditado. A={a}, B={b}, C={a,b}, D={d}. A–B y C–D pueden coexistir en el mismo periodo. A–C y B–C son incompatibles. Un recurso desconocido tiene cobertura insuficiente aunque disponga de horario y otro ID. R1 usa una configuración en fixtures, con tipo de revisión y autoridad en el puerto. Futuro M03 versiona la relación de recursos con espacio físico, M04 evalúa cobertura e intersección. Duplicados, vacío sin justificar, unidades ajenas y versiones ambiguas se rechazan. Versionar sin reciclar identidad física. Cualquier reasignación que pueda ocultar un compromiso conserva la revisión y la ocupación histórica, se bloquea hasta demostrar compatibilidad en la misma transacción o se difiere fuera de su vigencia. Sin inferir independencia entre establecimientos que comparten espacio, ni abrir ese contrato antes de definir el ámbito común.

### PC-05 y alternativas transaccionales

| Mecanismo | Adquisición, expiración y confirmación | Recuperación, coste y portabilidad |
| --- | --- | --- |
| A. Transacción serializada y búsqueda de intersección | `BEGIN IMMEDIATE` antes de leer guardas, resolver unidades y buscar ocupaciones; funciona con intervalos genéricos, varias unidades y varios bloques | Una sola cola de escritura SQLite. Invariante depende de cubrir todos los escritores y del SQL correcto. Portable con exclusión/aislamiento adecuado en otro motor |
| B. Materializar unidad × bloque con unicidad | Detección rápida de igualdad de slots. Adyacencias válidas si cuadrícula compartida. No basta para restricciones externas arbitrarias ni para períodos no alineados. Expiración y convertir retención siguen siendo multi-fila | Más filas, limpieza y migración, restricciones portables pero semántica depende de la cuadrícula |
| C. Intervalos persistidos + transacción serializada + integridad local | Todos los intervalos y unidades del conjunto se validan y persisten en una transacción. Unicidad idempotente y constraints estructurales complementan el chequeo de intersección. Expiración lógica y cambio de estado futuro comparten la frontera | Recomendado. Conservar un modelo relacional explícito con índices y base aislada en R1. No promueve una estrategia productiva antes de medir y validar |
| D. Exclusión nativa de intervalos o protocolo recuperable | Otro motor puede respaldar exclusión por unidad e intervalo o coordinar recursos distribuidos con persistencia | Evaluar después con evidencia. Introduce dependencias y riesgos ajenos al piloto actual |

#### Seguridad, progreso y recuperación · OBS-M05-R1-02

- **Seguridad.** En cualquier ejecución, como máximo una adquisición incompatible comprometida. Cada adquisición que conteste éxito tiene un commit y todas sus unidades y bloques. Un fallo inducido puede producir cero commits si aborta antes del efecto y no queda un competidor que cumpla las condiciones. La base final debe carecer de filas parciales o huérfanas.
- **Progreso normal.** Con evidencia suficiente, base saludable y presupuesto adecuado, dos adquisiciones incompatibles con claves distintas producen exactamente un commit íntegro y un rechazo de negocio por incompatibilidad después de reevaluar. Para unidades disjuntas o periodos adyacentes, ambas deben comprometerse si cumplen las guardas.
- **Contención técnica.** Agotar el presupuesto de espera permite que el intento afectado acabe sin adquisición. El resultado es indisponibilidad técnica. Un rechazo técnico no satisface el caso normal de progreso.
- **Recuperación.** Tras rollback se comprueba la ausencia de efectos parciales. Si se pierde la respuesta después del commit, la misma clave permite recuperar el resultado histórico sin recrear la adquisición.

La unidad de trabajo propuesta abre la escritura con `BEGIN IMMEDIATE`. Consulta idempotencia antes de resolver guardas de una operación nueva. Comprueba intersecciones en todas las unidades, persiste el conjunto y devuelve éxito después del commit. El índice por unidad e inicio ayuda a buscar candidatos y el predicado de fin completa la intersección. Unicidad de tuplas exactas complementa las restricciones estructurales. Todos los escritores relevantes del ensayo, incluidos los cambios de fixtures mutables, comparten la frontera. La lectura pública sigue siendo informativa. Evitar I/O externo. Si aparece `SQLITE_BUSY`, reintentar de forma acotada con la misma clave desde una unidad de trabajo y lectura nuevas, tras cerrar o revertir la anterior cuando corresponda. [Transacciones SQLite](https://www.sqlite.org/lang_transaction.html) · [Aislamiento SQLite](https://www.sqlite.org/isolation.html).

La revisión futura revalida reloj, retención, estado de recurso y ficha, versiones comerciales y espaciales, horario, cobertura, intersecciones, propiedad de la operación, pago requerido y aplicación única al confirmar. La expiración y la confirmación observan un reloj de backend y compiten en el mismo límite. Con candidato `ahora >= venceEn` se trata la retención como vencida. Si vence o falla una guarda, no se toma de nuevo ni confirma automáticamente; el pago tardío o aprobado sin confirmación conserva evidencia para M08. S08/S09 normativos se vuelven a probar cuando exista confirmación real.

### Dominio, puertos y estados

- R1 propone objetos valor `PeriodoGras`, `SeleccionBloques`, `HuellaSolicitud` y `AmbitoOcupacion`. El servicio interno `AdquirirConjuntoEnsayo` recibe un actor de fixture, una clave, referencias de selección y contexto de revisiones. Los puertos `HorarioYBloques`, `AmbitoEspacial`, `UnidadDeTrabajoOcupacion` y almacén de adquisición comparten transacción donde corresponda. Reutilizar semántica temporal existente por frontera de aplicación, sin importar infraestructura ajena.
- M05 futuro posee `OperacionReserva` como agregado con selección, cliente, receptor, condiciones fijadas, versión y referencia de retención. `Reserva` nace confirmada con referencia única a la operación. `Retencion` tiene ciclo propio y ocupaciones vinculadas. `CondicionesFijadas` e `ImportePEN` son objetos valor. Una fila materializada de ocupación es representación relacional, no un agregado por bloque. M08 posee transacción financiera y evidencia.
- Máquina candidata: operación evaluada sin efectos → iniciada con condiciones y retención única → confirmada o no confirmada. No confirmada preserva motivo y referencia para conciliación si hay evidencia financiera. Retención vigente → consumida por confirmación, vencida por reloj o liberada mediante acción autorizada por definir. Pago iniciado → reportado → verificado → aplicado según autoridad M08. Resultado aprobado sin confirmación o incierto va a conciliación y conserva trazabilidad. Los relojes y estados no cruzan responsabilidades de forma implícita. RF13 sigue abierto.
- Eventos internos futuros `RetencionAdquirida`, `RetencionConsumida`, `ReservaConfirmada`, `ConciliacionRequerida` describen hechos comprometidos. R1 no incorpora publicación ni infraestructura de eventos. Emisiones futuras después de commit y recuperación idempotente por diseñar. M04 consulta por puertos, no observa repositorios privados.

### Esquema y recuperación

R1 introduce solo esquema experimental de pruebas. Tablas candidatas `ensayo_adquisicion` (ID, actor, ámbito de clave, representación canónica y huella, resultado recuperable, periodo y versiones resueltas), `ensayo_ocupacion` (FK a adquisición, unidad, inicio y fin) y fixtures de recursos y unidades. CHECK para extremos ordenados y estados cerrados, FK activas, unicidad por actor/clave dentro del ámbito experimental y por unidad dentro de cada adquisición, índice por unidad e inicio. Sin credenciales ni PII.

#### Idempotencia · OBS-M05-R1-04

1. Validar formato, ámbito experimental e identidad del actor derivada del arnés. Esta validación antecede al acceso a guardas mutables de negocio.
2. Abrir la frontera transaccional.
3. Leer por actor y clave dentro del ámbito del ensayo.
4. Comparar la representación canónica de la petición con la persistida.
5. Si hay coincidencia, recuperar el resultado comprometido. Si la clave coincide y la petición difiere, devolver colisión. Ninguno adquiere de nuevo ni reevalúa disponibilidad actual.
6. Para una operación nueva, releer en la unidad de trabajo la autoridad de horario, espacio y versiones aplicables, y evaluar todas las guardas.
7. Persistir en la misma transacción identidad, resultado y conjunto completo o revertir todos los efectos.

Identidad canónica versionada: incluir ámbito, recurso, referencias de bloques y extremos fechados en formato civil validado para America/Lima, más las precondiciones de revisión expresamente aportadas si existen. Los identificadores se comparan de forma exacta. Rechazar duplicados antes de ordenar. Ordenar referencias por inicio y, como desempate determinista, por ID, usar un orden fijo de campos y representar de forma única la ausencia de precondiciones. El orden de entrada, espacios de serialización y cambios de revisiones vigentes resueltas por el backend no alteran la identidad de la petición. Comparar el valor canónico conservado y su huella según la versión; persistir las revisiones efectivamente utilizadas con el resultado. Actores distintos con la misma clave no se deduplican entre sí y aún compiten si piden espacios incompatibles. Dos procesos del mismo actor y clave equivalente producen una sola adquisición y un replay.

Probar pérdida de respuesta ya comprometida, apagado y arranque reales de otro proceso, y replay tras modificar la revisión vigente del fixture. La modificación conserva el registro histórico, aunque un intento nuevo con la misma selección deba reevaluar o rechazar la petición.

#### Autoridades bajo una frontera · OBS-M05-R1-05

Los puertos derivan el horario, espacio y revisiones en la misma unidad de trabajo de la adquisición. La opción recomendada para fixtures persistidos es leerlos desde la misma conexión después de abrir la escritura. Si se usan fixtures inmutables, fijar sus datos y versiones por contenido antes de lanzar los procesos, distribuir el mismo contenido verificado, congelar la estructura completa y evitar I/O o fuentes mutables durante la operación. Resolverlos dentro de la unidad de trabajo con la identidad fijada. Un cambio de versión entre intentos se ensaya con otro corte y preserva las adquisiciones previas.

Acreditar recurso y unidades conocidos, composición completa sin duplicados ni mezclas de ámbito, revisión única y aplicable, y cobertura correspondiente a los extremos solicitados. Rechazar versiones ambiguas, recursos o unidades ajenos y cobertura desconocida. El actor entrega referencias de selección. Los puertos resuelven las unidades físicas estables con identidad independiente del nombre comercial y de la revisión.

#### Aislamiento del adaptador · OBS-M05-R1-06

Ubicar adaptador, esquema, inicialización y arnés en `backend/test/reservas/fixtures/`. Dominio y aplicación reutilizables se mantienen en M05. El arnés crea un directorio temporal exclusivo, genera un archivo nuevo mediante creación exclusiva y valida destino canónico y confinamiento al directorio emitido para el ensayo. Prohibir paths arbitrarios, rutas operativas y enlaces o desvíos fuera del directorio. Para reaperturas del mismo ensayo, exigir identidad de ejecución, marcador explícito de familia experimental y versión o forma de esquema esperada antes de permitir mutaciones. Separar la inicialización del archivo recién creado de la reapertura. Una base HTTPS, demo, de familia desconocida o archivo ajeno se rechaza sin reetiquetarlo ni modificarlo. Probar esos rechazos con copias o fixtures desechables.

El esquema no usa el coordinador de migraciones operativas ni modifica `application_id` o `user_version` del piloto. Los entrypoints productivos carecen de importaciones, opciones de entorno y montaje del arnés. Verificar esa frontera antes de considerar el ensayo acreditado.

Una migración posterior aditiva podría ser v5 si entonces v4 sigue siendo la última. Candidato de tablas de unidades/revisiones, cobertura, restricciones y compromisos auditables, operaciones/retenciones, ocupaciones e idempotencia según el incremento que necesite cada tabla. Antes de una migración, revisar `application_id`, `user_version`, huellas, claves foráneas, integridad, origen y respaldo consistente. Rechazar versiones desconocidas y evitar poblar autoridad sobre legado. OBS01 codifica v4 y esquema exacto, por lo que cualquier cambio operativo requiere diseño explícito de transición, renovación de evidencias y prueba de compatibilidad. Tras restaurar, conservar compromisos, suspender atribución positiva y mutaciones afectadas hasta reconciliar fuentes/corte y ratificar la instancia. No restaurar sobre un escritor activo.

### Disponibilidad, cobertura y OBS01

Una futura lectura M04 reúne hechos de M02, M03, M04 y M05 en un corte consistente. El ámbito exige emisor autorizado, entorno/instancia, recurso y unidades físicas, periodo, revisiones, corte verificable, vencimiento y fuente inventariada. Los escritores deben quedar registrados y sujetos al mismo protocolo. Pérdida o contradicción de cobertura, revocación, cambios de horarios/espacio/recursos, importación y restauración invalidan el ámbito afectado y requieren conciliación y nueva evidencia. Fuentes externas pueden acreditarse solo en un corte y ámbito operativamente verificables, mediante conciliación o exclusión demostrada, sin pretender observar canales no administrados.

Candidatos públicos: reservado con reserva confirmada atribuible según el contrato, bloqueado con restricción acreditada, impedido ante conflicto suficiente sin atribución publicable y, para retenciones y externos, preferir impedido si el contrato aprobado admite esa atribución genérica. En ambigüedad o evidencia insuficiente la respuesta es indeterminada; libre exige cobertura completa y ausencia acreditada de incompatibilidades. No sumar estados ni detalles privados. Fallo de base/corrupción que impide leer se trata como fallo técnico, distinto de un 200 con una conclusión indeterminada. Lo anterior requiere ratificación y no modifica el R2 actual. El detalle de fuentes y fallos figura en la matriz de responsabilidades local.

### Condiciones, retención y frontera financiera posterior

M03 poseería configuración comercial versionada por recurso, con titular desde M02. M05 calcula y fija total, desglose por bloque, PEN, receptor y modalidad elegida. Candidato de cálculo en céntimos enteros y franja según hora civil de inicio del bloque, con transiciones alineadas, cobertura total y regla explícita al cruzar medianoche. Pendiente ratificar las transiciones, límites, redondeo y adelantos mayores, iguales o cero. Sumar cargos exactos. El snapshot se fija al inicio autorizado y no se recalcula al confirmar. Si cambia antes de adquirir, exigir nuevo resumen y consentimiento; preservar los snapshots ya adquiridos. `tarifaReferencial` no autoriza cobro. Ningún límite técnico fija una restricción comercial.

La retención propuesta inicia al commit de adquisición, dura 600 s, no se renueva en recarga/reintento y sobrevive a reinicio mediante tiempos persistidos. Limpieza física posterior preserva idempotencia y auditoría. Cuotas por principal y ámbito, horizonte y recuperación requieren aprobación. Retención vencida solo deja de obstaculizar por esa causa. Una reserva, restricción, compromiso externo o cobertura insuficiente puede seguir impidiendo el uso.

M08 debe verificar proveedor, autenticidad, operación, receptor, moneda, requerido y verificado. Ofrece evidencia correlacionada, identificador único para aplicación, importe aplicado y situación de conciliación. M05 coordina revalidación y efecto local al confirmar. Duplicado o evento repetido recupera estado; eventos fuera de orden exigen reconciliar con la autoridad. Respuesta perdida se recupera por idempotencia. Fallo tras verificación preserva evidencia. Fallo en aplicación local/confirmación revierte ambos efectos cuando compartan unidad de trabajo, o exige un protocolo recuperable ratificado que no permita aplicación duplicada. Nunca se ejecuta una segunda intención por timeout incierto. Pago tardío o guarda incumplida no confirma y entra a conciliación. RF20 conserva saldo completo positivo y recepción declarada separada del resultado electrónico y la reserva. Sin proveedor, devoluciones automáticas o aceptación de pago simulada en R1.

## Risks / Trade-offs

| Riesgo | Mitigación y evidencia futura |
| --- | --- |
| Escritor fuera de la frontera | Inventario de escritores, pruebas de arquitectura y de ventanas competitivas. No habilitar producción sin esa cobertura |
| Contención SQLite y bloqueo del proceso | Transacciones breves, reintento acotado y dispositivo local soportado. Medir tiempos y probar conexiones y procesos reales, incluido conflicto distinto de BUSY |
| Adquisición parcial, respuesta perdida o duplicado | Fallos inducidos antes y después del commit, inspeccionar filas persistidas y replay con misma clave |
| Horarios, espacio, restauración o cobertura obsoletos | Versiones, revalidación y conciliación documentadas. Ante evidencia incierta, suspender el efecto positivo |
| Exposición de PII y falsas promesas públicas | Proyección mínima, autenticación y titularidad cuando existan endpoints, separación de escenarios HTTP de fixtures y preservación del contrato conservador |
| Redondeo o plazo asumidos por interfaces | Aislar diseño comercial y temporal del R1. Resolver decisiones antes de publicar contratos |

## Plan de verificación e inventario candidato

- Dominio en `backend/src/reservas/dominio/`, coordinación y puertos en `backend/src/reservas/aplicacion/`, adaptador y esquema experimental en `backend/test/reservas/fixtures/` y suites en `backend/test/reservas/`. Revisar inclusión mínima en el runner y la compilación. Dependencias y migraciones operativas quedan fuera del corte.
- **UNIT_TEST** de selección y autoridad espacial. **INTEGRATION_SQLITE_REAL** según el protocolo multiproceso siguiente. **Inyección de fallos** antes de adquirir, tras inserción parcial y después de commit antes de responder. Reinicio real con replay. **MOCK_CONTROLADO** limitado a datos de puertos o reloj. La preservación de HTTPS y de OpenAPI se comprueba aparte. R1 carece de rutas nuevas.

### Protocolo multiproceso · OBS-M05-R1-03

1. Crear un archivo SQLite temporal nuevo por repetición y documentar versión/configuración. Dos procesos reales abren conexiones separadas al mismo archivo, validan su identidad, notifican que están listos por IPC y esperan la barrera del coordinador.
2. Liberar ambos intentos mediante la barrera. En la variante controlada, una señal posterior al comienzo de la escritura confirma quién tiene la transacción. Mantenerla abierta mediante un punto de control del arnés hasta que el otro proceso notifique contención, y entonces liberar el commit. El competidor debe reintentar y releer guardas en una transacción nueva. Para agotar el presupuesto técnico, mantener la escritura hasta recibir el resultado de indisponibilidad del competidor y liberar luego. Usar señales y confirmaciones explícitas para ordenar acciones. Las esperas temporizadas solo acotan el ensayo o aplican el reintento.
3. Cruzar la misma cancha, A/C y B/C con solapamiento parcial, contenido e idéntico. Probar A/B, C/D y periodos adyacentes como controles positivos. Añadir carrera con la misma clave y la misma petición, y con actores distintos. Distinguir las ejecuciones normales de las de presupuesto agotado o fallo inducido.
4. Abrir una tercera conexión independiente después de la terminación de los procesos. Cotejar identidad y resultados reportados con operaciones, claves y todas las ocupaciones persistidas. Esperar exactamente una adquisición íntegra y un conflicto en los casos normales incompatibles, ambas adquisiciones en los controles compatibles y cero duplicados, parciales, huérfanas o éxitos falsos. Comprobar por separado los resultados permitidos tras un fallo.
5. Proponer diez repeticiones por combinación normal del ensayo, alternando el primer escritor en la variante controlada para cubrir ambos órdenes. Candidatos iniciales: 2 s para reintentos del competidor en la ventana normal, margen menor explícito para el caso agotado, hasta 10 s para cada hito IPC y 30 s por ejecución antes de interrumpir el arnés. Calibrar con una corrida de diagnóstico local para que arranque, trazas y carga incidental queden fuera de la ventana medida. Documentar ajustes y presupuesto real. Un timeout del arnés es una ejecución fallida, con diagnóstico y cierre, nunca conflicto ni evidencia de seguridad.
6. Registrar caso, repetición, procesos y conexiones, señal de barrera, intentos, códigos/resultados, duración y episodios de contención, reintentos, estado final, filas parciales o huérfanas y errores técnicos. Las cifras caracterizan únicamente el arnés y el entorno de prueba.

### Revisión de evidencia

- Verify coteja diff, fronteras, restauración aislada de fixture, esquema operativo y OpenAPI 22/23. Clasificar cobertura en la matriz S01–S35. Una suite verde del ensayo no acredita disponibilidad, confirmación N04 real ni el alcance completo de M05.

## Compatibilidad con el antecedente conceptual

El worktree histórico de `codex/modelo-reservas-confirmacion-consistente` conserva el expediente local `modelo-reservas-confirmacion-consistente` sin incorporar a esta base. Su registro R2.1 aprueba la línea conceptual de intento durable, reserva nacida al confirmar, confirmación local atómica y recuperación financiera. El supuesto original de recursos físicamente independientes deja de ser suficiente para DF-M05-05. Se preserva el caso independiente y se añade, como candidato acotado al nuevo R1, la incompatibilidad por unidades compartidas. Se mantiene el expediente histórico íntegro. Tampoco se absorben los changes generales de formalización de confirmación y PC-04 temporal, cuyo alcance transversal excede este ensayo.
