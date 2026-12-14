# Gestión operativa de Disponibilidad

## Purpose

Permitir al propietario configurar un horario operativo versionado y consultar los bloques de gras sintético derivados de ese horario, protegiendo referencias y compromisos en el piloto HTTPS.

## Requirements

### Requirement: Autoridad de configuración temporal privada

El perfil SHALL exigir sesión M01 vigente, rol efectivo propietario, permiso efectivo `disponibilidad:leer` para GET o `disponibilidad:horarios:escribir` para PUT y titularidad acreditada por M02. Para vista previa SHALL verificar el par ficha–recurso y la modalidad `gras_sintetico` con M03. SHALL exigir origen HTTPS exacto para escritura y revalidar dentro de la transacción. SHALL rechazar Bearer demo y autoridad declarada por el navegador. Fuente RF09/HU07 y ADR-007.

#### Scenario: Denegaciones de autoridad

- **WHEN** la sesión falta o se revocó, el permiso no está vigente, o se intenta consultar un par ajeno o cruzado
- **THEN** devuelve respectivamente 401, 403 o 404 neutro sin cambios.

#### Scenario: Retirado e inactivo

- **WHEN** el titular consulta configuración de una ficha retirada o de una cancha propia inactiva, o intenta cambiar la ficha retirada
- **THEN** la lectura propia se conserva y la escritura del retirado devuelve 409.

### Requirement: Horario semanal operativo y revisión esperada

Para la ficha de cancha, el sistema SHALL distinguir horario ausente, semana registrada y cierre explícito de un día. SHALL admitir varios intervalos no superpuestos con horas exactas y cruce de medianoche explícito, y conservar revisiones inmutables. La primera escritura SHALL exigir ausencia positiva y revisión esperada nula, y admitir fecha civil actual o futura solo bajo aislamiento y ausencia de compromisos acreditados. La modificación de una programación vigente SHALL exigir una fecha futura. SHALL usar un reloj controlable referido a America/Lima, sin conferir elegibilidad de reserva a periodos pasados. La corrección SHALL cotejar la última revisión y preservar la historia. Una programación aún no efectiva SHALL poder sustituirse para la misma fecha mediante una nueva revisión que preserve su antecedente. Fuente RF09/HU07 y propuesta de vigencia R1.

#### Scenario: Semana inicial y día cerrado

- **WHEN** un propietario autorizado configura por primera vez una semana válida y acredita ausencia de configuración y de compromisos afectados
- **THEN** recibe 201 y el GET devuelve la revisión. Un día explícitamente cerrado se distingue del horario ausente. Una primera programación futura se identifica como pendiente y no aparece como actualmente vigente.

#### Scenario: Horario desalineado o cruce inválido

- **WHEN** se envían horas fraccionarias, cierre implícitamente anterior, intervalos superpuestos, días duplicados o solapamiento de arrastre entre semanas o vigencias
- **THEN** el piloto rechaza la escritura y conserva la revisión anterior.

#### Scenario: Competencia y repetición

- **WHEN** compiten altas o cambios con la misma revisión esperada, o se repite el mismo contenido canónico con revisión vigente y guardas
- **THEN** como máximo una modificación aplica, la precondición obsoleta devuelve 409 y el no-op exacto permitido devuelve 200 sin persistir nueva revisión.

#### Scenario: Corrección privada antes de vigencia

- **WHEN** el titular corrige la última programación aún no efectiva con la revisión esperada, la misma fecha futura y las guardas satisfechas
- **THEN** se conserva la revisión inicial como antecedente y solo la sucesora es aplicable en esa fecha.

### Requirement: Generación horaria determinista para gras sintético

Disponibilidad SHALL derivar todos los bloques de 60 minutos de una cancha `gras_sintetico` a partir del horario general aplicable intersectado con la limitación semanal vigente del recurso cuando exista, con inicios y fines en horas exactas, extremos semiabiertos y referencia `America/Lima`. SHALL devolver solo tramos completos dentro de ese horario, con fecha de inicio consultada y fechas explícitas en ambos extremos. SHALL recuperar arrastres aplicables de la víspera y SHALL omitir la captura manual diaria. Fuente ratificación funcional de gras sintético y alcance mínimo PC-04.

#### Scenario: Jornada de dieciséis bloques

- **WHEN** el horario aplicable es 07:00–23:00
- **THEN** genera 16 bloques, incluido 07:00–08:00 y 22:00–23:00, sin generar fuera de horario. Si la apertura cambia a 06:00 se incluye 06:00–07:00.

#### Scenario: Cruce de medianoche y fecha de inicio

- **WHEN** el horario aplicable abre a las 22:00 y cierra a las 02:00 del día siguiente
- **THEN** se generan cuatro bloques. Los de 22:00–23:00 y 23:00–00:00 se listan el primer día, con fecha final explícita para el segundo tramo. Los de 00:00–01:00 y 01:00–02:00 se listan al día siguiente por arrastre.

#### Scenario: Invariantes de alineación y duración

- **WHEN** se cotejan extremos de los bloques generados y las variantes 07:00–09:30, 07:30–08:30 o 07:00–07:45 como bloque individual
- **THEN** solo aparecen bloques alineados de una hora. Esas variantes nunca se aceptan ni se producen como bloques individuales.

### Requirement: Identidad y persistencia de horario aplicable

El piloto SHALL usar una clave de bloque determinista vinculada al recurso y al inicio civil, independiente de la revisión de horario, con codificación `g1.<recursoId>.<YYYY-MM-DD>.<HH>`. SHALL conservar procedencia, revisiones requeridas e integridad de referencias. SHALL calcular la vista bajo demanda desde un snapshot coherente y mantener SQLite v4 aditiva en el coordinador existente. Fuente ADR-008 y propuesta M04-D08.

#### Scenario: Bloque conservado tras una corrección

- **WHEN** la revisión aplicable cambia y una misma cancha conserva un bloque con los mismos extremos
- **THEN** el ID no cambia, el snapshot informa la revisión aplicable y la vista conserva las referencias históricas.

#### Scenario: Migración y rollback

- **WHEN** se crea la base desde cero, se migra una v3 válida, se intenta una base demo o falla una escritura o migración
- **THEN** se obtiene v4 íntegra sin semillas y con datos M01–M03 preservados, se rechaza la base ajena o se conservan filas, selector y versión previos, según corresponda.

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

### Requirement: Contrato privado y separación de disponibilidad pública

R1 SHALL documentar en Swagger/OpenAPI GET/PUT horario y GET vista previa: DTO, errores y motivos cerrados, precondición de revisión, PUT ≤64 KiB, Security de sesión y Cache-Control no-store. GET SHALL distinguir última programación registrada y revisión aplicable hoy. Corrupción estructural: 503. SHALL preservar operaciones M01–M03 y perfiles demo. Vista privada SHALL mostrar configuración y procedencia sin afirmar disponibilidad favorable, publicar agenda ni retener. ADR-005, RF03/RF09, RN-12.

#### Scenario: Configuración frente a disponibilidad

- **WHEN** se consulta una jornada cerrada, una sin horario acreditado o una con bloques generados
- **THEN** se distinguen cerrada, indeterminada y generada. Ningún resultado privado afirma que el bloque sea libre o esté reservado.

#### Scenario: OpenAPI y límites de alcance

- **WHEN** se cotejan el piloto y Swagger con los dos modos de autorregistro
- **THEN** se preservan semánticamente las 18/19 operaciones base, solo se agregan tres privadas (21/22 totales) y quedan excluidos POST diario, rutas demo y M05+.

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

### Requirement: Cobertura efectiva de la selección de gras

CF02 SHALL producir `Libre` solo para ámbito, ventana, revisiones y productores acreditados en un corte coherente. SHALL resolver horario, composición y unidades, restricciones, compromisos externos, retenciones vigentes y reservas confirmadas (o su exclusión explícitamente acreditada en OBS01 para el perfil aislado). SHALL exigir evidencia verificable para excluir un productor; las ocupaciones CF01 y retenciones M05 permanecen como impedimentos pertinentes. SHALL conservar la semántica de consulta sin efectos y bloquear la adquisición cuando falte cobertura. Fuentes RF03, RN-12/13, D04, BLQ-A4-02 y [agenda vigente](../../../../specs/consulta-agenda-publica-gras/spec.md).

#### Scenario: Cobertura completa y ausencia acreditada

- **WHEN** todas las fuentes del ámbito y ventana son compatibles y los productores excluidos tienen prueba vigente en OBS01
- **THEN** la lectura puede ofrecer `Libre` y deja la adquisición sujeta a revalidación.

#### Scenario: Fuente omitida, caducada o contradictoria

- **WHEN** falta cobertura de una fuente pertinente, su revisión difiere o la acreditación OBS01 expiró, fue revocada o no cubre la composición vigente
- **THEN** la selección queda `Por verificar` y no puede adquirir una retención.

#### Scenario: Impedimento verificable

- **WHEN** el corte coherente acredita incompatibilidad de periodo y unidades (incluyendo ocupaciones CF01 o retenciones M05 activas)
- **THEN** la selección no queda `Libre` y no se divulga el detalle privado del impedimento.

### Requirement: Elegibilidad temporal y cota comercial de selección en CF02

CF02 SHALL aplicar la elegibilidad temporal de `DF-A02` tanto en `consultar` como en `reevaluar`, utilizando el reloj del ámbito autorizado: SHALL rechazar cualquier bloque con `inicioMs <= ahoraMs` y exigir que la fecha civil de inicio de todos los bloques en `America/Lima` pertenezca al horizonte `[hoy, hoy+29]`. Toda selección total o parcialmente inadmisible SHALL ser rechazada con `SELECCION_INCOMPATIBLE`, sin generar condiciones `Libre` adquiribles.

Asimismo, CF02 SHALL garantizar en backend una duración comercial de **mínimo 1 bloque válido y máximo 24 bloques consecutivos** por operación comercial Gras (permitiendo cruce de medianoche cuando sea compatible). La agenda informativa M04-R2 SHALL NOT quedar sujeta a esta restricción comercial ni al límite de 24 bloques. En el borde HTTP (`GET`), `clavesDeBloque` con más de 24 elementos falla validación estructural de DTO (`400 ENTRADA_INVALIDA`); si la evaluación de dominio/aplicación detecta >24 bloques, discontinuidad o duplicidad, emite `SELECCION_INCOMPATIBLE` (`400` en CF02). Fuentes DF-A02, DF-A03, D2 y D3.

#### Scenario: Bloque pasado, inicio igual a ahora y selección futura válida

- **WHEN** se consulta o reevalúa un bloque con `inicioMs < ahoraMs`, un bloque con `inicioMs === ahoraMs`, o un bloque futuro dentro de `[hoy, hoy+29]`
- **THEN** los dos primeros se rechazan con `SELECCION_INCOMPATIBLE` sin oferta `Libre`, y el tercero es elegible.

#### Scenario: Horizonte civil Lima, borde de medianoche y selección parcialmente fuera

- **WHEN** se evalúa el último día permitido (`hoy+29`), el primer día fuera del horizonte (`hoy+30`), una selección que cruza `hoy+29 23:00` a `hoy+30 00:00`, o el cambio de fecha civil en `23:59:59`/`00:00` Lima
- **THEN** `hoy+29` es elegible, `hoy+30` y la selección parcialmente fuera se rechazan con `SELECCION_INCOMPATIBLE`, y `consultar` y `reevaluar` mantienen paridad exacta.

#### Scenario: Cota comercial de 1 a 24 bloques consecutivos y rechazo de 25

- **WHEN** se consultan selecciones válidas de 1, 6, 23 y 24 bloques consecutivos (incluso cruzando medianoche y con identificadores de longitud máxima), frente a una selección de 25 bloques, bloques discontinuos o duplicados
- **THEN** las selecciones de 1 a 24 bloques son admisibles y caben en el transporte HTTP vigente, mientras que 25 bloques, discontinuos o duplicados se rechazan (`400 ENTRADA_INVALIDA` en DTO / `SELECCION_INCOMPATIBLE` en dominio).

### Requirement: Condiciones efectivas, revisiones por bloque e importe exacto de una selección

CF02 SHALL aplicar por campo los específicos M03, los predeterminados M02 heredables y las restricciones obligatorias M02 vigentes en el `inicioMs` de cada bloque. SHALL resolver bloques completos consecutivos de 60 minutos en `America/Lima`, con extremos semiabiertos, tarifando cada bloque individualmente según su revisión aplicable sin prorrateo. SHALL exigir que la modalidad (`total`/`adelanto`/`eleccion`) y el par de adelanto (`tipo`, `valor`, o ausencia) sean idénticos en todos los bloques de la selección; las diferencias de número de revisión no producen rechazo por sí mismas, pero condiciones incompatibles emiten `SELECCION_INCOMPATIBLE`.

CF02 SHALL sumar tarifas en céntimos PEN (`BigInt`), calcular el adelanto una sola vez sobre el total preservando `DF-M08` y emitir `condicionesVersion` reproducible mediante canon v2, donde `Revisiones.politica` y `Revisiones.configuracion` representan las revisiones aplicables al último bloque de la selección (`rÚlt`). Esta representación se condiciona a acreditar por etapas: en **Verify modular A1** (antes de aceptar A1) reconstrucción determinista por bloque, vigencias sin ambigüedad, inmutabilidad solo anexión, tarifas por bloque, compatibilidad de modalidad/adelanto, revisiones distintas con contenido idéntico, detección de cambios intermedios y ausencia de equivalencias canónicas indebidas; y en **Verify integrado A4** canon real compartido, 12 vectores v2 exactos, casos multirrevisión, compatibilidad M05–M08, preservación de importes/identidad y concurrencia/replay. Si alguna garantía falla, se registra `BLOQUEO-R4-D4-CANON` sin introducir canon v3 ni alterar los 12 vectores. Una fuente ausente, ambigua o inválida SHALL impedir fijar un total utilizable (`Por verificar`). Fuentes RF04/RF09, D01–D02, DF-A04 y D4 mínima.

#### Scenario: Selección multirrevisión con tarifas distintas o contenido idéntico

- **WHEN** una selección consecutiva cruza `desde` de una nueva revisión M02 o M03 compatible (misma modalidad y adelanto) con tarifas iguales o distintas por bloque
- **THEN** CF02 devuelve `Libre` tarifando cada bloque con su revisión, suma exacta en PEN, adelanto único sobre el total, `Revisiones.politica/configuracion` del último bloque y `condicionesVersion` sensible a `rÚlt`.

#### Scenario: Selección multirrevisión con modalidad o adelanto incompatible

- **WHEN** una selección cruza una revisión M02/M03 que cambia la modalidad efectiva o el par de adelanto respecto a bloques previos de la misma selección
- **THEN** CF02 rechaza la selección con `SELECCION_INCOMPATIBLE`.

#### Scenario: Cambio comercial entre resumen e inicio

- **WHEN** cambia una condición aplicable antes de adquirir (incluso en una revisión intermedia con `desde <= inicio del último bloque`)
- **THEN** `rÚlt` y `condicionesVersion` cambian, la versión anterior deja de autorizar el inicio y se solicita revisión del resumen actualizado.

### Requirement: Reacreditación de composición comercial y escritores

El piloto SHALL exigir OBS01 vigente que corresponda a esquema, composición, escritores, alcance, ventana y revisiones aplicables. Para el perfil aislado del Incremento A, una exclusión explícita de productores de reservas comerciales confirmadas SHALL requerir acreditación verificable de ausencia de productores de confirmación habilitados, inventario completo de escritores, límites de entorno y vigencia, esquema/versión efectivos, huellas de composición, recurso/establecimiento/unidades, ventana temporal y mecanismo de invalidación. SHALL bloquear estados positivos y adquisiciones afectadas (`Por verificar` o conservador) hasta acreditar explícitamente la nueva composición, sin reutilizar automáticamente acreditaciones históricas v4/v5. Fuente BLQ-A4-02.

#### Scenario: Cambio de esquema, escritor, revocación o falta de acreditación

- **WHEN** se reemplaza un escritor, cambia la huella aplicable, falta exclusión acreditada o se revoca o expira OBS01
- **THEN** la evidencia anterior pierde efecto en los ámbitos afectados, CF02 mantiene `Por verificar` y solo una nueva evidencia válida restituye la capacidad.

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

#### Scenario: Renovación ante un cambio de contexto

- **WHEN** el titular registra una revisión espacial nueva
- **THEN** la declaración de la revisión anterior no cubre la nueva y la operación compuesta registra la declaración correspondiente.

#### Scenario: Ausencia de acreditaciones ficticias

- **WHEN** se inspeccionan las acreditaciones tras una declaración
- **THEN** solo existe el registro de origen `declaracion-propietario` con el declarante real, no se crea ninguna acreditación OBS01 ni de operador, y el tipo (C) no concede cobertura.

### Requirement: Agenda operativa centralizada del propietario

`GET /api/v1/propietario/establecimientos/{establecimientoId}/agenda-operativa?desde&hasta[&zona]` SHALL devolver al titular autorizado, en una sola lectura coherente, para un periodo civil de America/Lima de hasta 7 días:

- `canchas`: todas las canchas del establecimiento, incluidas las que no tienen entradas, con su tipo (`independiente`, `completa`, `division`, `sin_espacio`) y, para la cancha completa, sus divisiones;
- `entradas`: Reservas confirmadas de UrbanPulse, retenciones temporales vigentes sin Reserva, restricciones y compromisos externos CF01 vigentes, cada una con su cancha, su periodo civil y `canchasRelacionadas` (las canchas que dejan de estar disponibles por compartir espacio);
- `compromisosFuturos`: total desde el instante de consulta, indicación de completitud y hasta 5 próximos.

La agenda SHALL ser de solo lectura y SHALL NOT crear otra autoridad de reservas: no retiene, confirma ni libera nada. Las relaciones espaciales SHALL calcularse en el backend; el frontend SHALL NOT recalcular la compatibilidad CF01. Las entradas derivadas por espacio compartido SHALL presentarse como relacionadas y SHALL NOT contarse como ocupaciones adicionales.

Las entradas SHALL NOT incluir datos personales de clientes: una Reserva se identifica con `reservaId`. Los importes se consultan con la consulta autorizada de Reservas del propietario.

Respuestas: `400` ante un periodo inválido, mayor de 7 días o que exceda 1000 entradas; `401` sin sesión; `403` sin rol; `404` neutral para establecimientos ajenos o inexistentes; `405` con `Allow: GET` para otros métodos; `503 contencion_temporal` ante contención del almacenamiento.

Las guardas de escritura CF01 SHALL conservarse: un registro incompatible con una Reserva, una retención u otra ocupación de la misma cancha o de una cancha que comparte su espacio SHALL responder `409 ocupacion_incompatible`, y la interfaz SHALL explicar el rechazo con las entradas de la agenda que coinciden, sin códigos internos.

Fuentes: RF de gestión operativa de disponibilidad, OBS-VP-10 y OBS-VP-11, y la extensión contractual compatible (D) autorizada en R3. El registro manual de Reservas (B6) sigue fuera de alcance.

#### Scenario: Calendario con todas las canchas

- **WHEN** el titular consulta un día con una Reserva en la división A, un mantenimiento en Cancha Principal y ninguna entrada en Cancha 2
- **THEN** la agenda incluye las cinco canchas, la Reserva con `canchasRelacionadas` igual a la cancha completa, y el mantenimiento sin relacionadas.

#### Scenario: Retención vencida

- **WHEN** una retención temporal vence sin confirmarse
- **THEN** deja de figurar en la agenda.

#### Scenario: Conflicto explicado

- **WHEN** el titular intenta registrar un mantenimiento de 8:00 AM a 10:00 AM sobre una cancha con una Reserva confirmada de 8:00 AM a 9:00 AM
- **THEN** el backend responde `409 ocupacion_incompatible` y la interfaz informa «No se puede registrar este mantenimiento. La cancha tiene una reserva confirmada entre las 8:00 AM y las 9:00 AM. Selecciona otro horario.»

#### Scenario: Bloqueo del horario de atención explicado

- **WHEN** el cambio del horario de atención se rechaza con `409 compromisos_no_acreditados`
- **THEN** la interfaz distingue los compromisos desde hoy, nombrando el más próximo, de la validación técnica pendiente cuando no hay compromisos.

#### Scenario: Acceso ajeno y periodo excesivo

- **WHEN** se consulta un establecimiento ajeno o un periodo de 8 días
- **THEN** responde `404` neutral o `400` sin efectos.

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

### Requirement: Restricción semanal individual de cancha

M04 SHALL admitir una limitación por cancha propia versionada, o herencia completa, manteniendo D-05 a D-08 y el control de compromisos sobre el horario efectivo. Vista previa, agenda, condiciones e inicio y confirmación SHALL usar el mismo corte. RF09 como contexto, ampliación OBS-ACE-04.

#### Scenario: Restricción y herencia

- **WHEN** dos canchas heredan 08:00–20:00 y una se limita a 10:00–18:00
- **THEN** solo la segunda pierde los extremos al entrar en vigor y ninguna ofrece bloques fuera del general.

#### Scenario: Conflicto futuro

- **WHEN** una reducción excluye un bloque comprometido
- **THEN** se rechaza con horario_incompatible y detalle y se indica vigencia compatible cuando pueda calcularse.

#### Scenario: Ampliación

- **WHEN** aparecen horas fuera de cobertura válida
- **THEN** no se declaran libres ni se extiende la declaración.

#### Scenario: Trasnoche

- **WHEN** el cierre del domingo invade la apertura del lunes
- **THEN** se rechaza el solapamiento semanal sin cambiar la revisión.

#### Scenario: Restricción más amplia que la semana general
- **WHEN** se prepara un intervalo individual fuera del general
- **THEN** se conservan las horas solicitadas y se advierte la intersección efectiva antes de confirmar.
