## MODIFIED Requirements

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

## ADDED Requirements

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
