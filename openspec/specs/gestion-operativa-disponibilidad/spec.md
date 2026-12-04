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

Disponibilidad SHALL derivar todos los bloques de 60 minutos de una cancha `gras_sintetico` a partir del horario aplicable, con inicios y fines en horas exactas, extremos semiabiertos y referencia `America/Lima`. SHALL devolver solo tramos completos dentro de ese horario, con fecha de inicio consultada y fechas explícitas en ambos extremos. SHALL recuperar arrastres aplicables de la víspera y SHALL omitir la captura manual diaria. Fuente ratificación funcional de gras sintético y alcance mínimo PC-04.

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

Antes de una escritura con efecto, el sistema SHALL revalidar bajo la unidad transaccional autoridad, vigencia y cobertura autoritativa del ámbito, recursos, periodos, arrastres, dependencias espaciales y referencias afectados. SHALL exigir acreditación de aislamiento persistente y trazable, vinculada a la instancia y al alcance, vigente y revocable. SHALL rechazar 409 ante acreditación ausente o invalidada, fuente no conciliada, compromiso que quedaría invalidado o cobertura insuficiente. SHALL conservar la protección de RF09-D demo y SHALL NOT cancelar ni alterar una reserva existente. Fuentes RF09-D, RN-12/13 y ratificación operativa M04-OBS01.

#### Scenario: Fuente insuficiente o compromiso incompatible

- **WHEN** un cambio quitaría un bloque comprometido, o no se puede acreditar ausencia en el universo afectado
- **THEN** devuelve 409 compromisos_no_acreditados sin mutar horarios ni referencias. La mera falta de tablas o filas no acredita ausencia.

#### Scenario: Sesión o revisión cambia antes del efecto

- **WHEN** se revoca sesión o permiso, se retira la ficha o cambia la revisión esperada antes del efecto transaccional
- **THEN** la escritura se deniega y el registro histórico previo se mantiene.

### Requirement: Autoridad operativa de acreditación del piloto HTTPS

El piloto SHALL autorizar emitir, consultar y revocar solo al operador técnico reconocido por el principal efectivo del sistema en el registro operativo controlado, mediante CLI independiente de M01. SHALL vincular instancia v4, entorno, huellas de esquema y composición, inventario de escritores, procedencia, evidencia de importaciones y fuentes, alcance temporal y espacial, operador y referencia, emisión, vigencia y huella de integridad. SHALL conservar historial y registrar revocaciones y sustituciones con motivo. SHALL comprobar evidencia técnica y exigir evidencia externa documentada por el operador. SHALL NOT aceptar una bandera global, roles web ni identidades declaradas como autoridad.

#### Scenario: Emisión e inclusión acotada

- **WHEN** un operador autorizado presenta el manifiesto completo para la instancia y la ficha de procedencia acreditada, sin compromisos externos pendientes ni escritores o importaciones no cubiertos
- **THEN** se registra la acreditación íntegra y se admiten recursos nuevos solo bajo inclusión explícita, de modalidad y procedencia verificadas, dentro de esa ficha.

#### Scenario: Frontera y evidencia insuficiente

- **WHEN** el operador no está inscrito, la base o procedencia no corresponde, se omite evidencia de importación o hay una fuente no conciliada
- **THEN** la CLI deniega la emisión y una escritura sin cobertura vigente devuelve 409 compromisos_no_acreditados.

#### Scenario: Vencimiento, cambio o revocación antes del efecto

- **WHEN** vence o se revoca la acreditación, cambian fuentes o alcance, o falla una comprobación técnica antes del efecto
- **THEN** se rechaza la mutación con 409 compromisos_no_acreditados y se conservan horario, historia y selector. El no-op autorizado conserva su semántica.

### Requirement: Contrato privado y separación de disponibilidad pública

R1 SHALL documentar GET y PUT de horario y GET de vista previa en Swagger/OpenAPI, incluyendo DTO, errores y motivos cerrados, precondición de revisión, límite de 64 KiB para PUT, Security de sesión y Cache-Control no-store. El GET SHALL distinguir última programación registrada y revisión aplicable hoy. Corrupción estructural SHALL devolver 503. SHALL preservar las operaciones M01–M03 y los perfiles demo. La vista privada SHALL representar configuración y procedencia, y SHALL NOT afirmar disponibilidad favorable, publicar agenda o generar retenciones. Fuentes ADR-005, RF03/RF09 y RN-12.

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
