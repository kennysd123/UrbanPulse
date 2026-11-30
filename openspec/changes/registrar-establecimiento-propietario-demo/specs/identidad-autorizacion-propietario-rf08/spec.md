# Delta — Titularidad del registro

## MODIFIED Requirements

### Requirement: Asignación inicial de titularidad

Establecimientos SHALL mantener un titular por establecimiento y permitir varios establecimientos por propietario. La asignación inicial de datos sintéticos mediante la operación interna de R2 SHALL ejecutarse sin ruta HTTP por el operador local designado, con autoridad independiente de los roles HTTP. SHALL comprobar elegibilidad mediante el puerto público de Usuarios dentro del mismo límite atómico que registra el vínculo. SHALL exigir identificadores de establecimiento y titular, referencia de evidencia, origen, autor acreditado y fecha. Los registros existentes sin evidencia conservan su visibilidad pública vigente y quedan fuera de la gestión privada.

Para un alta privada habilitada, el caso de uso de Establecimientos SHALL acreditar el vínculo inicial únicamente con el propietario autenticado que tiene permiso de registro. La evidencia SHALL derivarse en el backend y confirmarse de forma atómica con el nuevo borrador. El POST de alta SHALL limitar esa autoridad a su nuevo registro, sin habilitar la operación interna de R2 o una asignación independiente.

#### Scenario: T01 — Asignación inicial respaldada

- **WHEN** la operación interna autorizada asigna dos registros de prueba a una cuenta propietaria habilitada con respaldo explícito
- **THEN** se conserva una asignación por establecimiento con los identificadores, referencia de evidencia, origen, autor autenticado por el contexto interno y fecha. La asignación y la evidencia se guardan juntas y se preserva la proyección pública.

#### Scenario: T02 — Segunda asignación o titular inválido

- **WHEN** se intenta una segunda asignación, se aporta evidencia insuficiente o contradictoria, o el destinatario es inexistente, deshabilitado o carece de rol propietario
- **THEN** la operación interna deniega o informa el conflicto sin sobrescribir ninguna asignación ni crear una huérfana.

#### Scenario: Alta privada con vínculo acreditado por el backend

- **WHEN** un propietario autenticado con permiso registra un nuevo borrador en la demo habilitada
- **THEN** Establecimientos deriva la evidencia del registro y confirma exactamente su vínculo junto con el borrador. La operación no admite asignar un titular a un establecimiento existente.
