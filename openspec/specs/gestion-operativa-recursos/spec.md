# Gestión operativa de Recursos

## Purpose

Permitir al propietario autorizado gestionar inventario y actividad de sus recursos en el piloto HTTPS con titularidad acreditada, datos referenciales y compatibilidad con los perfiles existentes.

## Requirements

### Requirement: Sesión, permiso y titularidad del recurso

Recursos SHALL autorizar las seis operaciones con sesión HTTPS vigente de Usuarios, rol efectivo propietario y permiso de la operación, y SHALL utilizar Establecimientos para acreditar titularidad, categoría y estado. SHALL verificar la relación recurso–establecimiento. El administrador sin rol propietario y permiso aplicable SHALL recibir 403. Bearer demo, cabeceras y campos declarados SHALL NOT acreditar identidad ni titularidad. Fuente HU07/RF09, guardas RF08 y ADR-007.

#### Scenario: Sesión y alcance de la autoridad

- **WHEN** falta sesión válida, falta rol o permiso, o el establecimiento o el par de IDs no es accesible
- **THEN** el piloto responde respectivamente 401 con desafío de sesión, 403 o 404 neutral y conserva los datos.

#### Scenario: Credencial de otro perfil u origen incorrecto

- **WHEN** se presenta solo Bearer demo, o una sesión válida intenta escribir desde un origen ajeno
- **THEN** se deniega respectivamente con 401 o 403, sin efecto.

#### Scenario: Revocación o pérdida de permiso antes de escribir

- **WHEN** se revoca la sesión o se pierde el permiso antes de adquirir la transacción de escritura
- **THEN** la comprobación interna devuelve 401 o 403 y no persiste cambios.

### Requirement: Inventario propio con paginación estable

El piloto SHALL listar activos e inactivos del establecimiento acreditado y permitir su consulta individual. El listado SHALL ordenar binariamente por recursoId, paginar por límite 1–50 y desplazamiento 0–10000, con valores por defecto 20 y 0 y navegación RF09-A. Solo el listado acepta esos parámetros. Fuente RF09-A GR-01.

#### Scenario: Listado, detalle y vacío

- **WHEN** el titular consulta una página, un detalle propio o un establecimiento sin recursos
- **THEN** se devuelven 200 y las filas propias ordenadas con navegación, el recurso solicitado o lista vacía, respectivamente.

#### Scenario: Ficha de otro propietario o asociación cruzada

- **WHEN** otro propietario consulta una ficha ajena o se usa el ID de un recurso fuera de su establecimiento
- **THEN** la respuesta es el mismo 404 que para una ausencia, incluso cuando el establecimiento consultado sea propio.

### Requirement: Alta inactiva y modalidad derivada

El alta SHALL aceptar únicamente nombre obligatorio, capacidad y tarifa referenciales opcionales, generando ID en servidor y persistiendo el vínculo acreditado con `activo: false`. La modalidad SHALL derivarse de categoría persistida: cancha a gras_sintetico, karaoke a karaoke_box, salon a salon y recreo a recreo. El alta SHALL emitir 201 con Location de detalle. Fuente RF09-A GR-02 y ADR-003.

#### Scenario: Alta en las cuatro categorías

- **WHEN** el propietario registra un recurso válido en un establecimiento propio en borrador o publicado
- **THEN** recibe 201 con la modalidad derivada y el recurso inactivo, visible en el inventario privado.

#### Scenario: Identidad o modalidad declaradas

- **WHEN** la entrada contiene un ID, titular, modalidad o actividad protegidos, incluso si la modalidad declarada coincide
- **THEN** el backend devuelve 400 sin crear una fila.

### Requirement: Edición referencial e integridad de la representación

PATCH SHALL aceptar un objeto cerrado no vacío con nombre, capacidad o tarifa referenciales. El nombre SHALL ser texto no vacío, la capacidad presente SHALL ser entero seguro positivo y la tarifa presente SHALL respetar concepto, montoCentimos entero seguro no negativo, moneda PEN y criterio vigente: por_hora, por_evento o por_persona. La omisión SHALL conservar el valor y null SHALL limpiar solo capacidad o tarifa en PATCH. SHALL conservar ID, vínculo, modalidad y actividad. La tarifa SHALL NOT definir condiciones financieras. Fuente RF09-A GR-03.

#### Scenario: Opcionales, omisión y eliminación

- **WHEN** se edita un recurso propio activo o inactivo con un parche válido
- **THEN** se conservan campos omitidos y actividad, se limpian opcionales con null y la representación omite valores ausentes.

#### Scenario: Entrada inválida o modalidad persistida incompatible

- **WHEN** el objeto es vacío, contiene claves no admitidas o valores inválidos, o la modalidad persistida es incompatible en una escritura
- **THEN** devuelve 400 para entrada inválida o 409 para conflicto de modalidad según la precedencia del contrato, sin escritura parcial.

### Requirement: Actividad explícita y protección de compromisos

Con establecimiento propio en borrador o publicado y modalidad compatible, activar SHALL modificar solo activo, y SHALL responder 200 con cambioAplicado true en la primera transición y false en repetición. En R1 desactivar un activo SHALL devolver 409 compromisos_no_acreditados, porque falta evidencia autoritativa completa. Desactivar inactivo elegible SHALL devolver 200 sin escritura. El establecimiento retirado SHALL permitir únicamente lecturas privadas autorizadas. Fuente RF09-B AR-01 a AR-04.

#### Scenario: Activación y repetición

- **WHEN** se activa un inactivo elegible y se repite la acción
- **THEN** la primera solicitud aplica solo la actividad y la segunda devuelve 200 sin escribir, conservando la publicación.

#### Scenario: Compromisos indeterminables

- **WHEN** el titular intenta desactivar un activo, incluso en borrador o sin filas de reservas o solicitudes
- **THEN** recibe 409 compromisos_no_acreditados, y se conservan actividad y vínculos.

#### Scenario: Desactivación ya satisfecha

- **WHEN** se desactiva un inactivo elegible
- **THEN** recibe 200 con cambioAplicado false sin acreditar ausencia de compromisos.

#### Scenario: Retirada y competencia

- **WHEN** la retirada M02 confirma antes de una mutación M03, o se solicitan dos activaciones del mismo inactivo
- **THEN** en el primer caso las lecturas propias siguen permitidas y las mutaciones devuelven 409. En el segundo, solo una activación aplica cambio y el estado final es activo.

### Requirement: Persistencia del piloto y efectos atómicos

M03 SHALL reutilizar el coordinador HTTPS y añadir una migración v3 transaccional que conserve las tablas de Usuarios y Establecimientos, sesiones, credenciales y titularidad. Las mutaciones SHALL revalidar sesión, permiso, vínculo, asociación, estado y modalidad junto con su efecto. La persistencia SHALL proteger integridad referencial y separar las bases demo. Fuente RF09-A GR-04, ADR-008 y migraciones v1/v2 del piloto.

#### Scenario: Creación y actualización

- **WHEN** se crea el piloto desde cero o se actualiza una SQLite v2 válida
- **THEN** se obtiene v3 apta para inventario con integridad referencial, cuentas y sesiones conservadas en la actualización, sin importar datos demo.

#### Scenario: Fallo y base incompatible

- **WHEN** falla una mutación o la migración, o se intenta abrir una base ajena o incompatible
- **THEN** la mutación no deja cambios parciales, la v2 fallida conserva versión y datos y la base ajena se rechaza sin escribir.

### Requirement: Contrato HTTPS y separación de perfiles

OpenAPI combinado SHALL documentar seis operaciones privadas: DTO cerrados, cookie, paginación, Location, errores, Allow, desafío de sesión y Cache-Control no-store en respuestas privadas. SHALL preservar contratos M01/M02, política 8–128 y autorregistro deshabilitado por defecto. Piloto SHALL excluir rutas demo. Estado activo SHALL NOT generar disponibilidad, reservas ni publicación de ficha. R1 SHALL conservar la proyección informativa M02 vigente. Fuentes RF09-A/B, M01 R2 y M02 R1.

#### Scenario: Contrato real y Swagger

- **WHEN** se cotejan las respuestas reales y el OpenAPI habilitado con los perfiles de autorregistro
- **THEN** aparecen las seis operaciones, esquemas, códigos y cabeceras de M03 con ejemplos de las cuatro modalidades, y se conserva M01/M02.

#### Scenario: Composición, ficha informativa y demo preservadas

- **WHEN** se consultan una ficha pública M02 y una demo aislada tras activar un recurso en el piloto
- **THEN** M02 conserva su proyección informativa, el estado no acredita disponibilidad y la demo conserva sus operaciones y credenciales separadas.

### Requirement: Composición física acreditada de un recurso

El sistema SHALL resolver cada recurso mediante referencias a unidades físicas elementales estables, únicas en el ámbito acreditado, y a una composición completa, versionada y aplicable al periodo. La resolución SHALL distinguir configuración conocida de cobertura incompleta o ambigua.

#### Scenario: Composiciones independientes y compartidas

- **WHEN** un ámbito contiene A={a}, B={b}, C={a,b} y D={d}
- **THEN** A y B son compatibles entre sí y cada uno comparte unidades con C, mientras D es independiente.

#### Scenario: Referencias inválidas o ámbito sin acreditar

- **WHEN** una composición incluye unidades desconocidas, duplicadas, ajenas o ambiguas, o no hay evidencia de separación entre ámbitos físicos
- **THEN** la escritura se rechaza y el sistema no deriva garantías positivas de esa configuración.

#### Scenario: Resolución de todo el periodo

- **WHEN** un intervalo cruza medianoche dentro de una misma vigencia, o cruza un límite sin una única composición aplicable
- **THEN** el primer intervalo conserva sus extremos y composición; el segundo se considera sin cobertura suficiente para adquirir ocupación.

### Requirement: Revisión espacial protegida e histórica

El sistema SHALL ofrecer consulta privada y nuevas revisiones prospectivas al propietario autorizado en HTTPS, condicionar la escritura a la revisión esperada y preservar la representación de las ocupaciones previamente acreditadas. La titularidad y el permiso SHALL verificarse dentro de la frontera que decide la escritura. Una nueva revisión SHALL rechazarse cuando cambie la composición física de un recurso con un compromiso vigente o futuro (ocupación CF01 vigente, Reserva confirmada o retención activa) que termine después del inicio de la nueva vigencia, o cuando cualquier compromiso del ámbito abarque ese inicio. Los compromisos de recursos cuya composición no cambia SHALL NOT impedir la revisión. Fuentes: RF09, RN-12/13, DH-B06, DH-B07 y DH-UX02-02.

#### Scenario: Cambio de titularidad o revisión concurrente

- **WHEN** caduca la sesión, cambia el permiso o el titular, o dos escritores presentan la misma revisión esperada
- **THEN** solo una escritura autorizada con revisión vigente puede surtir efecto; los intentos denegados o desactualizados no alteran el historial.

#### Scenario: Revisión incompatible con un compromiso

- **WHEN** se intenta cambiar la vigencia o las unidades efectivas de un recurso con un compromiso vigente o futuro, un compromiso del ámbito abarca el inicio de la nueva vigencia, o se desconoce la cobertura afectada
- **THEN** se rechaza la mutación con `409 ocupacion_incompatible` o `409 compromisos_no_acreditados` y se preservan la revisión referenciada por el compromiso y su auditoría.

#### Scenario: Recurso independiente no afectado

- **WHEN** la Cancha 1 tiene una Reserva confirmada para la semana siguiente y el propietario añade una Cancha 2 independiente sin cambiar la composición de la Cancha 1
- **THEN** la nueva revisión se registra, la Cancha 1 conserva sus unidades y la Reserva conserva su ocupación sin reasignación.

#### Scenario: Lectura de un establecimiento retirado

- **WHEN** el titular autorizado consulta un establecimiento retirado o intenta revisar su composición
- **THEN** conserva acceso al historial privado permitido y la escritura se rechaza.

### Requirement: Configuración comercial versionada por recurso de gras

M03 SHALL registrar por un único escritor autorizado la configuración específica del recurso propio, con vigencias inequívocas y edición condicionada a revisión mediante historial inmutable de solo anexión (`I1`: `desde >= ahora`, `desde > último desde`, `revisionEsperada` exacta). SHALL distinguir omisión heredable de valor explícito. SHALL validar las restricciones obligatorias de M02 y preservar revisiones anteriores sin edición ni borrado. Fuente RF09, D01–D02, D6 (I1/I4), D9 y fe de erratas O13.

En el borde HTTP, M03 SHALL validar el patrón de `recursoId` devolviendo `400` ante entrada inválida (O13), y en `PUT` SHALL distinguir `400` (entrada inválida), `413` (`solicitud_demasiado_grande` sobre 16 384 bytes) y `415` (`tipo_contenido_no_admitido` cuando no es JSON UTF-8), ejecutando la escritura bajo la frontera transaccional serializada única (`I4`).

#### Scenario: Configuración propia y cumplimiento de restricciones

- **WHEN** el titular fija tarifa y forma de pago específicas compatibles con la política obligatoria
- **THEN** M03 conserva la revisión por anexión y los campos específicos son resolubles por CF02.

#### Scenario: Restricción, vigencia ambigua o pérdida de titularidad

- **WHEN** una edición elude una restricción, solapa otra vigencia o el actor perdió titularidad
- **THEN** M03 rechaza el cambio sin sustituir la última revisión íntegra.

#### Scenario: Paridad de transporte 413, 415 y validación de identificador

- **WHEN** se envía a `PUT` un tipo de contenido no admitido, un cuerpo superior a 16 384 bytes, o un `recursoId` fuera de patrón en `GET`/`PUT`
- **THEN** M03 responde `415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` o `400`, respectivamente, sin ejecutar escritura.

#### Scenario: Revisión M03 concurrente con adquisición o compromiso vivo

- **WHEN** una revisión M03 no retroactiva compite con un inicio comercial M05 sobre la frontera serializada (`I4`)
- **THEN** la operación que entra primero se compromete y el inicio posterior con `condicionesVersion` obsoleta es rechazado con `409`, preservando intactas las instantáneas ya comprometidas (`I2`/`I5`).

### Requirement: Configuración compuesta de canchas independientes y divisibles

El sistema SHALL ofrecer al propietario titular, en HTTPS, una operación compuesta `POST /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas` que, con `Origin` exacto, sesión, `Idempotency-Key` y `revisionEsperada`, ejecute en una única transacción SQLite, o no ejecute en absoluto:

- la revalidación de identidad y titularidad;
- la comprobación de revisión e idempotencia;
- el alta de canchas nuevas inactivas;
- la reutilización de recursos y unidades existentes;
- la composición de asignaciones, incluidas las combinaciones, separaciones y retiros del requisito «Reorganización y retirada de canchas en la operación compuesta»;
- la verificación de ocupaciones, Reservas y retenciones;
- el registro de los compromisos externos declarados;
- el registro de la revisión espacial y de la declaración del propietario;
- la activación de las canchas solicitadas que cumplan los requisitos comerciales.

Una cancha nueva SHALL configurarse por defecto como independiente, con una unidad física propia generada por el sistema. Una cancha divisible SHALL componerse con exactamente dos divisiones, existentes o nuevas, y la cancha completa SHALL ocupar la unión de sus unidades. El propietario SHALL NOT tener que crear unidades físicas, comprender matrices de asignaciones, usar el editor espacial de bajo nivel ni herramientas de terminal.

El sistema SHALL rechazar estas solicitudes:

- con `409 nombre_duplicado`, nombres de cancha duplicados;
- con `409 division_invalida`, divisiones que reutilicen un recurso en dos papeles, que usen como parte una cancha que no es independiente o que dividan una cancha que ya es divisible o división; para reorganizar una cancha dividida se usa primero una separación;
- con `409 revision_desactualizada`, revisiones desactualizadas;
- con `409 vigencia_invalida`, vigencias anteriores al instante actual o a la última revisión.

Los reintentos con la misma clave y el mismo cuerpo SHALL devolver el resultado comprometido sin duplicar recursos, y la misma clave con un cuerpo distinto SHALL devolver `409 clave_idempotencia_reutilizada`.

La operación SHALL NOT crear una segunda autoridad de disponibilidad: CF01, M04, CF02 y M05 siguen siendo las autoridades. Una cancha sin horario o sin política comercial SHALL permanecer inactiva y fuera de la oferta pública. Fuentes: RF09, RN-12/13, DH-UX02-01, DH-UX02-02 y D-08 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Una cancha independiente

- **WHEN** un establecimiento sin canchas configuradas solicita el alta de «Cancha 1» con la declaración (A) y la activación
- **THEN** se crea el recurso con una unidad propia, se registra la revisión 1 y la declaración, y la cancha se activa si existen horario y política comercial; en caso contrario queda inactiva con sus pendientes.

#### Scenario: Varias canchas independientes reservables simultáneamente

- **WHEN** el propietario configura «Cancha 1», «Cancha 2» y «Cancha 3» independientes y dos clientes reservan Cancha 1 y Cancha 2 en el mismo intervalo
- **THEN** cada cancha resuelve una unidad distinta y ambas retenciones se aceptan sin incompatibilidad.

#### Scenario: Cancha divisible

- **WHEN** el propietario divide «Cancha Principal» en «Cancha A» y «Cancha B»
- **THEN** la principal ocupa A+B y cada división su unidad. En un mismo intervalo:
  - reservar la principal impide A y B;
  - reservar A impide la principal pero permite B;
  - reservar B impide la principal pero permite A;
  - reservar A y B impide la principal.

  Las retenciones vigentes, las Reservas confirmadas, los compromisos externos y los bloqueos operativos siguen estas mismas reglas.

#### Scenario: Establecimiento mixto y recursos existentes

- **WHEN** un establecimiento con «Cancha 1» independiente con Reservas futuras añade una cancha divisible nueva en dos divisiones nuevas
- **THEN** «Cancha 1» conserva su unidad y sus Reservas, y la cancha divisible y sus divisiones se registran sin duplicar recursos existentes.

#### Scenario: Fallo en una etapa

- **WHEN** falla una etapa después del alta de recursos: un compromiso declarado incompatible, una cobertura no acreditable o un fallo técnico inducido
- **THEN** no persiste ningún recurso, unidad, revisión, declaración, compromiso ni activación; la respuesta informa el conflicto o el fallo técnico sin éxito falso.

#### Scenario: Concurrencia con la creación de reservas

- **WHEN** una retención o una Reserva sobre una cancha cuya composición cambia se registra antes de que la operación compuesta decida, o la operación compite por la frontera de escritura
- **THEN** la operación observa el compromiso y responde `409 ocupacion_incompatible`, o termina con contención técnica sin efectos parciales.

### Requirement: Estado de configuración de canchas y orientación del siguiente paso

El sistema SHALL ofrecer al propietario titular `GET /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-canchas` con la información de cada cancha, el estado del establecimiento y el siguiente paso sugerido.

Por cada cancha SHALL informar:

- el nombre, la actividad y el tipo (`independiente`, `divisible` o `division`), con su principal o sus divisiones;
- el origen de la configuración comercial: heredada, específica o ausente;
- si es publicable;
- los pendientes, entre: asignación espacial, horario, política comercial, activación, declaración del propietario, validación técnica del entorno y vigencia programada;
- su papel en la revisión en vigor, que es nulo si la cancha solo figura en una revisión programada.

Del establecimiento SHALL informar el estado del horario, la política comercial, la declaración del propietario y la validación técnica OBS01, distinguidos entre sí.

El sistema SHALL distinguir de forma explícita la configuración en vigor de la programada, sin que el cliente compare instantes. SHALL informar:

- el estado (`vigente` o `programada`) de la última revisión registrada y su fecha de entrada en vigor;
- la revisión en vigor en el instante de la consulta.

La disponibilidad actual SHALL resolverse con la revisión en vigor en cada bloque y SHALL NOT anticipar una revisión programada. Fuente: OBS-UX02-BE-01.

La consulta SHALL NOT exponer datos de clientes ni afirmar disponibilidad.

#### Scenario: Cancha pendiente de requisitos comerciales

- **WHEN** una cancha nueva está asignada pero el establecimiento carece de política comercial
- **THEN** la cancha figura inactiva y no publicable, con el pendiente `politica_comercial`, y el siguiente paso orienta a registrar la política.

#### Scenario: Revisión programada

- **WHEN** el titular añade una cancha con una vigencia desplazada tras un compromiso que abarca el instante actual
- **THEN**:
  - la consulta informa `estadoRevision: "programada"`, la fecha de entrada en vigor y la revisión en vigor;
  - la cancha nueva figura con papel en vigor nulo, el pendiente `vigencia_programada` y no publicable;
  - sus bloques anteriores a la entrada en vigor no figuran libres;
  - al llegar la fecha, la revisión pasa a `vigente`.

#### Scenario: Acceso ajeno

- **WHEN** un actor sin sesión, sin rol de propietario o sin titularidad consulta el estado
- **THEN** recibe `401`, `403` o `404` neutral, respectivamente, sin divulgar datos del establecimiento.

### Requirement: Reorganización y retirada de canchas en la operación compuesta

La operación compuesta de configuración de canchas SHALL admitir, además de las altas, divisiones y activaciones:

- **combinar** canchas independientes existentes como divisiones de una cancha completa, nueva o independiente existente;
- **separar** una cancha divisible conservando la cancha completa (sus divisiones salen de la distribución) o conservando las partes (la completa sale y las partes pasan a independientes);
- **retirar** canchas independientes de la distribución; para retirar una división se separa primero.

Las canchas independientes siguen siendo el escenario predeterminado. Cada operación SHALL producir una revisión espacial nueva, conservar las revisiones anteriores y registrar la declaración del propietario para la revisión nueva, y SHALL NOT borrar recursos, unidades, nombres ni relaciones históricas. Para cada recurso que sale de la distribución o cambia su composición, SHALL comprobar en la misma transacción las Reservas confirmadas, las retenciones vigentes y las ocupaciones CF01 de ese recurso cuyo fin es posterior a la vigencia. Con vigencia explícita incompatible SHALL responder `409 ocupacion_incompatible` con los conflictos (fecha, inicio, fin, cancha y tipo, sin datos de clientes) y una vigencia sugerida; con vigencia automática SHALL desplazarla al fin del último compromiso e informarla.

La disponibilidad SHALL resolverse conforme a la revisión espacial aplicable al periodo de uso, no conforme a la vigente al consultar: desde la vigencia de una salida, el recurso SHALL resolverse como «No disponible», excluirse del inventario público y rechazar retenciones y Reservas nuevas, aunque antes de esa fecha siga activo. La misma garantía SHALL aplicarse a separaciones, combinaciones y retiros programados, y SHALL decidirse en la misma transacción que la escritura de M05, de modo que la programación y una reserva nueva se serializan sin una segunda autoridad de disponibilidad.

El recurso que sale SHALL desactivarse en M03 cuando su salida es vigente, mediante una materialización idempotente que no depende de una sesión del propietario y que se ejecuta al arrancar el backend, periódicamente y antes de leer la configuración. Las Reservas históricas SHALL conservar su recurso, su periodo, su nombre visible e importes según el modelo existente. La consulta `GET …/configuracion-canchas` SHALL informar las salidas programadas con su fecha. Esta operación SHALL ser la vía del propietario para retirar canchas; la desactivación aislada de M03 conserva su comportamiento. El editor espacial de bajo nivel SHALL quedar como vía técnica del operador. Fuente: D-08 de ADM01 (aprobada el 11/12/2026), con la tarea 7.3 pendiente de UX02.

#### Scenario: Combinar dos canchas independientes

- **WHEN** el titular tiene «Cancha A» y «Cancha B» independientes y crea «Cancha completa» dividida en A y B
- **THEN** A y B conservan sus unidades y sus reservas, la completa ocupa su unión, y una reserva de la completa es incompatible con reservas de A o B en el mismo periodo.

#### Scenario: Separar conservando las partes

- **WHEN** el titular separa una cancha divisible conservando las partes y la completa tiene una Reserva confirmada dentro de cinco días, con vigencia automática
- **THEN** la vigencia se desplaza al final de esa Reserva, la respuesta la informa y, desde entonces, la completa queda fuera de la distribución, desactivada y no disponible.

#### Scenario: Retiro incompatible con vigencia explícita

- **WHEN** el titular retira una cancha con una retención vigente posterior a la vigencia solicitada
- **THEN** recibe `409 ocupacion_incompatible` con el conflicto, sin revisión nueva ni cambios en el recurso.

#### Scenario: Reserva posterior a un retiro programado

- **WHEN** una cancha tiene un retiro programado para el sábado y un cliente intenta reservarla para el domingo el viernes, cuando todavía figura activa
- **THEN** el bloque del domingo se resuelve «No disponible» y el inicio de la operación se rechaza sin retención ni obligación, mientras el bloque del viernes sigue disponible.

#### Scenario: Materialización tras reiniciar

- **WHEN** la vigencia de un retiro programado transcurre con el backend detenido
- **THEN** al arrancar, el recurso queda desactivado una sola vez y sus Reservas anteriores se conservan.

#### Scenario: Historial preservado

- **WHEN** se consulta una Reserva confirmada de un recurso ya retirado
- **THEN** la Reserva conserva su recurso, su periodo, sus importes y su estado.

### Requirement: Galería de fotografías del recurso

El titular autorizado SHALL poder gestionar una galería propia de hasta **5** fotografías por recurso de su establecimiento, con las mismas reglas de contenido, portada, orden, reemplazo, idempotencia y consistencia que la galería del establecimiento. La galería SHALL ser independiente de la del establecimiento y de la de otros recursos. Un recurso inactivo SHALL admitir la gestión pero su contenido SHALL NOT ser público. Cargar fotografías SHALL NOT activar el recurso ni alterar su configuración. En la operación compuesta de canchas, las fotografías SHALL asociarse después, con los identificadores `recursosCreados[].ref → recursoId` devueltos por el backend, sin llamadas al almacenamiento dentro de la transacción SQLite. Fuentes HU17/RF23, ADR-015 y D-13/D-18 de ADM01-E.

#### Scenario: Recurso inactivo

- **WHEN** el titular carga una fotografía en un recurso inactivo de un establecimiento publicado
- **THEN** la carga se confirma, el recurso sigue inactivo y su contenido responde 404 a visitantes y 200 al titular.
