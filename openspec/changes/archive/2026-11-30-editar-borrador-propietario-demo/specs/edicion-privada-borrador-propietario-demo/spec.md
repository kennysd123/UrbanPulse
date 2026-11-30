# Edición privada de borradores

## Purpose

Permitir que un propietario autorizado modifique parcialmente los datos editables de un borrador propio.

## ADDED Requirements

### Requirement: Alcance y validación de la edición

PATCH `/api/v1/propietario/establecimientos/{establecimientoId}` SHALL exigir bearer, rol propietario y permiso de edición, y luego validar el destino y comprobar el alcance antes de interpretar el cuerpo. SHALL permitir nombrePublico, descripcionPublica y los campos distrito, direccionCivil, referencia y coordenadas de ubicacion. SHALL aplicar las reglas del alta y preservar los campos omitidos. null SHALL eliminar descripción, referencia o coordenadas. Las coordenadas SHALL editarse como par completo. Objetos vacíos, campos ajenos al contrato y valores inválidos SHALL rechazarse.

#### Scenario: E01 — Edición y borrado de opcionales

- **WHEN** un propietario edita parte de un borrador propio, omite campos y usa null en opcionales
- **THEN** HTTP devuelve 200 con la proyección completa confirmada y se conservan los valores omitidos.

#### Scenario: E02 — Precedencia y neutralidad de alcance

- **WHEN** faltan credencial, rol o permiso, el destino es inválido o el recurso queda fuera de alcance
- **THEN** el servidor responde 401 con desafío, 403, 400 o el mismo 404 neutral de la ficha, respectivamente, antes de validar el cuerpo.

#### Scenario: E03 — Entrada no admitida y métodos

- **WHEN** el borrador propio recibe contenido inválido, protegido, demasiado grande o con tipo de contenido no admitido
- **THEN** el servidor responde 400, 413 o 415 según corresponda y no modifica el recurso. La ruta individual admite GET y PATCH, devuelve 405 con Allow GET, PATCH en la composición habilitada y no envía cuerpo en HEAD.

### Requirement: Confirmación transaccional de la edición

El puerto de edición SHALL revalidar elegibilidad, titularidad y estado borrador dentro de la unidad de trabajo que modifica y reconsulta la proyección. SHALL usar SQL parametrizado, devolver 200 solo tras confirmar y responder 503 saneado si la unidad falla. Ante fallo SHALL revertir el efecto o cerrar la conexión si la reversión falla. Las respuestas privadas SHALL llevar Cache-Control no-store.

#### Scenario: E04 — Cambio previo y fallo tras actualizar

- **WHEN** cambia la elegibilidad, titularidad o estado antes de iniciar la escritura, o falla la transacción después de actualizar
- **THEN** la revalidación deniega la edición obsoleta y un fallo de confirmación deja intacta la versión anterior, con un error saneado.
