# Delta de gestion-operativa-recursos

## ADDED Requirements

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
