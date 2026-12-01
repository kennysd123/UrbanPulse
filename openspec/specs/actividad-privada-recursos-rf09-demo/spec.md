# actividad-privada-recursos-rf09-demo Specification

## Purpose

Permitir la activación explícita del recurso propio y proteger su estado frente a solicitudes de desactivación que la demo carece de evidencia para decidir.

## Requirements

### Requirement: AR-01 — Autorización y alcance de las acciones privadas

La demo SHALL verificar bearer vigente, rol propietario, titularidad persistida y pertenencia del recurso al establecimiento en una unidad de trabajo SQLite. SHALL rechazar recursos de modalidad incompatible y establecimientos retirados antes de decidir un cambio o una repetición. Fuentes HU07/RF09, RN-19 y ADR-007/008.

#### Scenario: Credencial, rol o pertenencia insuficientes

- **WHEN** falta bearer válido, está vencido o revocado, el rol es incorrecto o el par recurso/ficha es ajeno, cruzado o inexistente
- **THEN** responde 401, 403 o 404 neutral según corresponda y conserva el estado.

#### Scenario: Establecimiento retirado o modalidad incompatible

- **WHEN** el titular solicita cualquier acción sobre un recurso de un establecimiento retirado o con modalidad incompatible con la categoría persistida
- **THEN** responde 409 con el código de conflicto correspondiente y conserva el estado, aunque el valor solicitado coincida con el actual.

### Requirement: AR-02 — Activación limitada e idempotencia por estado

En un establecimiento propio en borrador o publicado y con modalidad compatible, la operación de activación SHALL cambiar únicamente `activo` de falso a verdadero. SHALL responder 200 con la proyección del recurso y `cambioAplicado`. Una repetición sobre un recurso activo SHALL responder 200 con `cambioAplicado: false`, sin escritura.

#### Scenario: Activación de un recurso inactivo

- **WHEN** se activa un recurso inactivo cuyo establecimiento se encuentra en borrador o publicado
- **THEN** se persiste solo `activo: true`, se responde 200 con `cambioAplicado: true` y se conserva la publicación del establecimiento.

#### Scenario: Repetición o fallo de escritura

- **WHEN** se repite la activación o falla la transacción de una activación nueva
- **THEN** la repetición devuelve 200 sin escritura y el fallo devuelve 503 con rollback, respectivamente.

### Requirement: AR-03 — Desactivación protegida en ausencia de evidencia suficiente

R1 SHALL rechazar toda transición de activo a inactivo con 409 `compromisos_no_acreditados`. SHALL responder 200 con `cambioAplicado: false` si un recurso elegible ya está inactivo. SHALL omitir escrituras, cambios de estado de solicitudes o reservas, eliminación y reasignación. La ausencia de registros locales SHALL NOT acreditarse como ausencia de compromisos.

#### Scenario: Desactivación en la demo sin fuente completa

- **WHEN** el titular solicita desactivar un recurso activo, aunque las tablas de demo estén vacías, o solicita desactivar uno ya inactivo que cumple las demás precondiciones
- **THEN** el activo recibe 409 y el inactivo 200 sin cambio. Se conservan los vínculos y evidencias en ambos casos.

### Requirement: AR-04 — Proyecciones y contrato de la demo

Las acciones SHALL documentarse en Swagger/OpenAPI con sus precondiciones, 200, errores y ejemplos. SHALL conservar las operaciones existentes y sus reglas de proyección. La actividad SHALL NOT producir evidencia temporal o espacial, disponibilidad favorable por sí sola, garantía de reserva, confirmación ni autorización de pago.

#### Scenario: Ficha, disponibilidad y relaciones al activar

- **WHEN** se activa un recurso de una ficha publicada o de una ficha en borrador y se vuelven a consultar las proyecciones públicas
- **THEN** solo la ficha publicada incorpora el recurso conforme a las reglas vigentes, el catálogo conserva su criterio de tarifas referenciales y una cancha sin evidencia suficiente permanece indeterminada. Las solicitudes y asociaciones previas conservan su contenido y estado.
