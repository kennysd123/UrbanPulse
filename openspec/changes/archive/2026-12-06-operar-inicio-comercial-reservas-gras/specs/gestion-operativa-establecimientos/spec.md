# Delta de gestion-operativa-establecimientos

## ADDED Requirements

### Requirement: Política comercial general de gras bajo titularidad

M02 SHALL autorizar al titular vigente para consultar y cambiar su política general de gras con revisión esperada. SHALL distinguir predeterminados heredables y restricciones obligatorias versionadas, con vigencia verificable y trazabilidad del escritor mediante historial inmutable de solo anexión (`I1`: `desde >= ahora`, `desde > último desde`, `revisionEsperada` exacta), sin edición ni borrado de revisiones previas. La política general SHALL NOT crear horarios ni administrar la revisión específica M03. Fuente RF08, D01–D02, D6 (I1/I4), D9 y fe de erratas O13.

En el borde HTTP, M02 SHALL validar el patrón de `establecimientoId` devolviendo `400` ante entrada inválida (O13), y en `PUT` SHALL distinguir `400` (entrada inválida), `413` (`solicitud_demasiado_grande` sobre 16 384 bytes) y `415` (`tipo_contenido_no_admitido` cuando no es JSON UTF-8), ejecutando la escritura bajo la frontera transaccional serializada única (`I4`).

#### Scenario: Titular y revisión vigente

- **WHEN** el titular actual presenta un cambio válido en la revisión esperada con `desde` posterior y no retroactivo
- **THEN** M02 registra una única revisión vigente por anexión según su intervalo y conserva el historial inmutable.

#### Scenario: Solicitante ajeno o edición concurrente

- **WHEN** falta titularidad vigente o la revisión esperada ya no coincide en la frontera serializada
- **THEN** M02 rechaza el cambio (`401`/`403`/`404`/`409` según corresponda) sin modificar la política ni revelar información a terceros.

#### Scenario: Paridad de transporte 413, 415 y validación de identificador

- **WHEN** se envía a `PUT` un tipo de contenido no admitido, un cuerpo superior a 16 384 bytes, o un `establecimientoId` fuera de patrón en `GET`/`PUT`
- **THEN** M02 responde `415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` o `400`, respectivamente, sin ejecutar escritura.

#### Scenario: Revisión M02 concurrente con adquisición o compromiso vivo

- **WHEN** una revisión M02 no retroactiva compite con un inicio comercial M05 sobre la frontera serializada (`I4`)
- **THEN** la operación que entra primero se compromete y el inicio posterior con `condicionesVersion` obsoleta es rechazado con `409`, preservando intactas las instantáneas ya comprometidas (`I2`/`I5`).
