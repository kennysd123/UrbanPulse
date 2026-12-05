# redisenio-configuracion-espacial-ui-p18 Specification

## Purpose
Rediseñar la interfaz funcional UI-P18 (Configuración espacial) del propietario en perfil HTTPS para ofrecer un editor visual comprensible, cabecera de estado/cobertura/vigencia en `America/Lima` y diagrama esquemático interactivo basado estrictamente en los datos reales del backend CF01.

## Requirements

### Requirement: Cabecera, estado de cobertura y consulta por instante en UI-P18
La interfaz UI-P18 SHALL aprovechar el ancho del panel de contenido y mostrar en cabecera el nombre real del establecimiento junto con el resumen de cobertura (`acreditada` o `indeterminada`), revisión aplicable en el instante consultado, última revisión registrada y vigencia en zona horaria `America/Lima`, diferenciando explícitamente revisión vigente, revisión futura programada y ausencia de revisión. La consulta por instante SHALL conservar selector amigable de fecha y hora con precisión de segundos (`YYYY-MM-DDTHH:mm:ss`) y opción de limpiar instante.

#### Scenario: Cobertura indeterminada y revisión futura registrada
- **WHEN** el backend responde con `cobertura: "indeterminada"`, `revision: null`, `revisionUltima: 1` y `vigenteDesde` en una fecha futura respecto al instante consultado
- **THEN** la interfaz muestra la insignia de cobertura `indeterminada` (con etiqueta textual e icono), indica `Sin revisión vigente en el instante consultado`, muestra la última revisión registrada `1` y su fecha de vigencia futura en `America/Lima`, y muestra un aviso explícito de que el propietario no puede autoacreditarse ni emitir escrituras hasta que un operador autorizado acredite la cobertura CF01.

#### Scenario: Consulta por instante con precisión de segundos
- **WHEN** el propietario selecciona una fecha y hora (incluyendo segundos) mediante el selector de instante y ejecuta la consulta
- **THEN** la interfaz invoca `GET /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-espacial` con `fechaHora` en formato `YYYY-MM-DDTHH:mm:ss` (`America/Lima`) y actualiza el resumen y el diagrama según la respuesta del servidor.

### Requirement: Diagrama esquemático interactivo basado en datos reales
El componente `SpatialLayoutDiagram` SHALL construir el diagrama esquemático exclusivamente a partir de las unidades físicas (`unidades` + `altasUnidades` en borrador) y asignaciones reales (`asignaciones`) junto con los nombres de recursos (`resourceNames`), sin inventar recursos ficticios (como `Cancha A`/`Cancha B` o cancha completa cuando no existan) ni inferir dimensiones físicas. Para establecimientos de categoría `cancha`, cuando existan unidades/asignaciones reales, SHALL renderizar una representación esquemática de césped con divisiones y agrupaciones de recursos simples y compuestos; para otras categorías (`karaoke`, `salon`, `recreo`) SHALL renderizar una representación esquemática neutral apropiada. El diagrama SHALL permitir seleccionar una unidad o recurso para inspeccionar relaciones independientes, compartidas y compuestas (compatibilidad e incompatibilidad espacial), manteniendo la nota explícita de que es una ayuda visual no autoritativa.

#### Scenario: Establecimiento tipo cancha con recursos independientes, compartidos y compuestos
- **WHEN** un establecimiento con categoría `cancha` tiene unidades físicas reales asignadas a recursos simples y a un recurso compuesto que comparte dichas unidades
- **THEN** el diagrama muestra el esquema de césped con las divisiones correspondientes a las unidades reales, etiqueta cada recurso por su nombre comprensible, distingue unidades exclusivas y compartidas y al seleccionar un recurso resalta sus unidades e informa con qué recursos es compatible o incompatible espacialmente.

#### Scenario: Establecimiento sin asignaciones o categoría distinta de cancha
- **WHEN** el establecimiento pertenece a `karaoke`, `salon` o `recreo`, o aún no tiene asignaciones registradas
- **THEN** el diagrama utiliza una representación neutral sin estética de cancha de fútbol y, si no hay asignaciones, muestra el estado vacío explícito sin dibujar bloques ficticios.

### Requirement: Formulario de propuesta espacial, historial y seguridad operativa
UI-P18 SHALL presentar en el panel derecho el resumen de relaciones espaciales y el formulario de nueva propuesta espacial con selector amigable de fecha y hora para `vigenciaDesde` (con precisión de segundos en `America/Lima`), alta de unidad física por alias local (`altasUnidades`) y asignación explícita de unidades por cada recurso con etiquetas comprensibles (sin exponer UUIDs crudos como única etiqueta). La interfaz SHALL conservar `revisionEsperada`, bloqueo de doble envío, manejo de conflicto `409` con recarga, idempotencia (`Idempotency-Key`) y recuperación ante resultado incierto, e incluir el botón de edición de distribución conectado únicamente a interacciones reales soportadas. El historial de revisiones y los detalles técnicos (incluidos UUIDs cuando sean necesarios) SHALL ubicarse en una sección secundaria ordenada.

#### Scenario: Asignación explícita de unidades con nombres comprensibles y envío idempotente
- **WHEN** el propietario añade un alias local válido, selecciona las unidades por su etiqueta comprensible para cada recurso y guarda la propuesta espacial
- **THEN** la interfaz envía `PUT /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-espacial` con `revisionEsperada`, `vigenciaDesde`, `altasUnidades` y `asignaciones` exactas, deshabilita el botón mientras dura la petición y conserva la clave de idempotencia ante resultado incierto.

### Requirement: Asistente de tres pasos, lenguaje comercial y detalles técnicos secundarios (R2)
UI-P18 SHALL presentar la propuesta de configuración espacial como un asistente guiado de tres pasos: (1) Añadir espacios físicos, (2) Relacionar espacios con recursos comercializables y (3) Revisar y confirmar la configuración, mostrando directamente el diagrama esquemático cuando exista una configuración registrada y utilizando lenguaje comercial comprensible para propietarios sin conocimientos técnicos. Los identificadores internos (UUIDs), `revisionEsperada`, `null`, alias técnicos y referencias CF01 SHALL ocultarse en una sección secundaria colapsable, explicando claramente qué falta para habilitar una operación sin permitir autoacreditación ni eliminar controles OBS01.

#### Scenario: Flujo guiado en tres pasos sin jerga técnica en la vista principal
- **WHEN** el propietario abre UI-P18 para configurar o actualizar sus espacios
- **THEN** navega por los tres pasos del asistente con etiquetas comerciales comprensibles (`Espacio 1`, `Espacio 2`, etc.), visualiza directamente el diagrama cuando ya existe configuración registrada y encuentra los UUIDs y parámetros CF01 únicamente dentro de la sección secundaria colapsable.
