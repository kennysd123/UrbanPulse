# Delta de gestion-operativa-pagos

## ADDED Requirements

### Requirement: Identidad financiera interna del receptor para obligaciones de gras

M08 SHALL emitir un receptorId interno estable sustentado por titularidad M02 verificada. SHALL correlacionar por separado propietario local, identidad interna y vínculos externos por proveedor y ambiente. SHALL conservar el receptor y titular históricos de la obligación. Un vínculo externo ausente SHALL NOT impedir una obligación interna válida de A ni habilitar despacho. Esta regla complementa la elegibilidad del vínculo de receptor en R2A, que sigue vigente para su alcance.

#### Scenario: Propietario acreditado sin vínculo externo

- **WHEN** hay titularidad válida y no existe un receptor habilitado en un PSP
- **THEN** puede fijarse la obligación interna con identidad M08 y no se habilita despacho ni se genera un ID PSP.

#### Scenario: Cambio de titular después del compromiso

- **WHEN** cambia la titularidad o una asociación externa posterior
- **THEN** se conserva el receptor interno y titular de la obligación histórica. Un inicio nuevo se somete a la titularidad actual.

### Requirement: Fijación participante de obligación de inicio de gras

M08 SHALL verificar el sujeto M05 y su instantánea de autoridad, aplicar DF-M08, mantener la unicidad por sujeto y fijar una obligación interna pendiente junto al inicio y su retención. SHALL preservar la separación entre obligación, intento, verificación, aplicación y confirmación. SHALL ofrecer los identificadores originales en recuperación autorizada.

#### Scenario: Obligación con opción e importe acreditados

- **WHEN** M05 aporta la selección, versión, total y opción efectiva válidos
- **THEN** M08 compromete una sola obligación pendiente, con PEN exacto y adelanto válido cuando corresponda, sin intentos de pago.

#### Scenario: Duplicación concurrente o contexto inválido

- **WHEN** dos procesos repiten la fijación de un sujeto o la instantánea no tiene autoridad válida
- **THEN** se recupera la obligación comprometida equivalente o se rechaza la petición, sin segundo efecto ni obligación parcial.
