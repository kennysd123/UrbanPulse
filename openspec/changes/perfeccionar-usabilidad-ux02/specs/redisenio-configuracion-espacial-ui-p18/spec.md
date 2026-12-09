## MODIFIED Requirements

### Requirement: Cabecera, estado de cobertura y consulta por instante en UI-P18

La interfaz UI-P18 SHALL aprovechar el ancho del panel de contenido. En la cabecera SHALL mostrar:

- el nombre real del establecimiento;
- el resumen de cobertura (`acreditada` o `indeterminada`);
- la revisión aplicable en el instante consultado;
- la última revisión registrada;
- la vigencia en la zona horaria `America/Lima`.

SHALL distinguir explícitamente la revisión vigente, la revisión futura programada y la ausencia de revisión.

La consulta por instante SHALL conservar el selector amigable de fecha y hora con precisión de segundos (`YYYY-MM-DDTHH:mm:ss`) y la opción de limpiar el instante.

Cuando la cobertura sea `indeterminada`, la interfaz SHALL ofrecer al propietario titular la declaración trazable sobre compromisos externos (DH-UX02-01). SHALL distinguirla de la validación técnica del entorno (OBS01), que solo emite el operador y que la interfaz no puede emitir ni simular.

#### Scenario: Cobertura indeterminada y revisión futura registrada

- **WHEN** el backend responde con `cobertura: "indeterminada"`, `revision: null`, `revisionUltima: 1` y `vigenteDesde` en una fecha futura respecto al instante consultado
- **THEN** la interfaz:
  - muestra la insignia de cobertura `indeterminada`, con etiqueta textual e icono;
  - indica `Sin revisión vigente en el instante consultado`;
  - muestra la última revisión registrada `1` y su fecha de vigencia futura en `America/Lima`;
  - ofrece la declaración del propietario sobre compromisos externos, sin presentar la cancha como disponible mientras falte la cobertura o la validación técnica OBS01.

#### Scenario: Consulta por instante con precisión de segundos

- **WHEN** el propietario selecciona una fecha y hora (incluyendo segundos) mediante el selector de instante y ejecuta la consulta
- **THEN** la interfaz invoca `GET /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-espacial` con `fechaHora` en formato `YYYY-MM-DDTHH:mm:ss` (`America/Lima`) y actualiza el resumen y el diagrama según la respuesta del servidor.

### Requirement: Asistente de tres pasos, lenguaje comercial y detalles técnicos secundarios (R2)

UI-P18 SHALL presentar la configuración de canchas como un asistente guiado con tres pasos:

1. añadir o elegir canchas, independientes por defecto;
2. dividir opcionalmente una cancha en dos;
3. revisar, declarar los compromisos externos y confirmar.

Cuando exista una configuración registrada, SHALL mostrar directamente el diagrama esquemático. SHALL usar lenguaje comercial comprensible para propietarios sin conocimientos técnicos. La confirmación SHALL usar la operación compuesta `configuracion-canchas`.

SHALL ocultar en una sección secundaria colapsable los identificadores internos (UUID), `revisionEsperada`, `null`, los alias técnicos y las referencias CF01. SHALL explicar claramente qué falta para habilitar una operación.

La declaración del propietario SHALL presentarse como una manifestación trazable propia. No SHALL presentarse como una validación técnica. SHALL NOT permitir declarar sobre establecimientos ajenos ni eliminar o simular controles OBS01.

#### Scenario: Flujo guiado en tres pasos sin jerga técnica en la vista principal

- **WHEN** el propietario abre UI-P18 para configurar o actualizar sus canchas
- **THEN** recorre los tres pasos del asistente con etiquetas comerciales comprensibles («Cancha 1», «Cancha A»…), visualiza directamente el diagrama si ya existe una configuración registrada y encuentra los UUID y los parámetros CF01 únicamente en la sección secundaria colapsable.
