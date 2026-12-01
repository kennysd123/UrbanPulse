# panel-operativo-propietario-web-demo Specification

## Purpose
Permitir al propietario gestionar recursos propios y consultar solicitudes contextualizadas desde la web demo, con consulta temporal privada condicionada a la aprobación visual de P12.

## Requirements

### Requirement: Inventario y actividad de recursos propios

La interfaz SHALL listar y paginar recursos propios por establecimiento, mostrar el detalle y ofrecer alta, edición y activación según RF09-A/B. El backend SHALL decidir titularidad, modalidad derivada, estado y resultado. La interfaz SHALL distinguir estado activo de disponibilidad y registrar el alta como inactiva.

#### Scenario: Alta, edición y activación confirmadas

- **WHEN** el titular registra un recurso en un establecimiento elegible, modifica un campo permitido y activa el recurso
- **THEN** la UI presenta la proyección del 201 con estado inactivo y actualiza los campos y el estado únicamente tras confirmar cada respuesta del backend.

#### Scenario: Denegación o conflicto

- **WHEN** el contrato rechaza la titularidad, la pertenencia o el cambio de actividad
- **THEN** la interfaz muestra el error contractual con 404 neutral cuando corresponda y omite cualquier cambio local no confirmado. Para recursos activos, el recorrido carece de desactivación efectiva.

### Requirement: Bandeja privada y detalle de solicitud

La interfaz SHALL consultar la bandeja por titular con su paginación y abrir el detalle de solo lectura desde el registro seleccionado. La proyección inicial SHALL conservar el estado Registrada y la separación entre solicitud y reserva confirmada.

#### Scenario: Seleccionar una solicitud propia

- **WHEN** el propietario abre un elemento de una página autorizada de la bandeja
- **THEN** se muestran solo los campos proyectados de esa solicitud. Si se pierde el registro de la sesión, volver a la bandeja autenticada para seleccionarlo.

### Requirement: Consulta temporal privada condicionada

Tras la aprobación explícita de la referencia visual de P12, el calendario SHALL ofrecer solo la lectura de horarios del establecimiento y bloques de una cancha propia por fecha civil de inicio en America/Lima. Deberá distinguir configuración registrada y configuración indeterminada.

#### Scenario: Bloque nocturno y configuraciones vacías

- **WHEN** se consultan una fecha con bloque nocturno, otra con una revisión registrada vacía y otra indeterminada
- **THEN** la interfaz conserva el día de fin devuelto, diferencia una revisión sin bloques de una configuración indeterminada y presenta la respuesta como configuración privada.
