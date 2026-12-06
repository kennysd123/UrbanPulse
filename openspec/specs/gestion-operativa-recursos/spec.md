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

El sistema SHALL ofrecer consulta privada y nuevas revisiones prospectivas al propietario autorizado en HTTPS, condicionar la escritura a la revisión esperada y preservar la representación de las ocupaciones previamente acreditadas. La titularidad y el permiso SHALL verificarse dentro de la frontera que decide la escritura.

#### Scenario: Cambio de titularidad o revisión concurrente

- **WHEN** caduca la sesión, cambia el permiso o el titular, o dos escritores presentan la misma revisión esperada
- **THEN** solo una escritura autorizada con revisión vigente puede surtir efecto; los intentos denegados o desactualizados no alteran el historial.

#### Scenario: Revisión incompatible con un compromiso

- **WHEN** se intenta cambiar la vigencia o las unidades efectivas de un compromiso vigente o futuro, o se desconoce la cobertura afectada
- **THEN** se rechaza la mutación y se preserva la revisión referenciada por el compromiso y su auditoría.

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
