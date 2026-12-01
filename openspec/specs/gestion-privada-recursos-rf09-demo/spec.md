# gestion-privada-recursos-rf09-demo Specification

## Purpose

Permitir al propietario administrar el inventario de recursos de sus establecimientos y los datos referenciales de cada recurso.

## Requirements

### Requirement: GR-01 — Consulta autenticada de inventario propio

La demo SHALL ofrecer listado paginado y consulta individual de recursos por establecimiento. SHALL verificar bearer, rol propietario, titularidad acreditada y pertenencia del recurso al establecimiento solicitado. SHALL incluir en la vista privada los recursos activos e inactivos. Fuentes HU07/RF09, RN-19 y ADR-007.

#### Scenario: Inventario propio y paginación

- **WHEN** el titular consulta un establecimiento propio con recursos de distintos estados
- **THEN** recibe 200 con ambos estados, orden binario por `recursoId` y navegación acotada. Un inventario sin filas devuelve 200 con lista vacía. Un detalle propio devuelve 200.

#### Scenario: Credencial, rol o pertenencia insuficientes

- **WHEN** falta una credencial válida, el rol es incorrecto, el establecimiento no existe o es ajeno, o el recurso pertenece a otra ficha
- **THEN** responde respectivamente 401, 403 o 404 neutral, en las cuatro operaciones según corresponda.

### Requirement: GR-02 — Alta privada de un recurso por categoría

El alta SHALL derivar la modalidad de la categoría persistida, generar el ID en backend y guardar el vínculo con el establecimiento propio. SHALL crear la fila con `activo: false` y devolver 201 con su representación. El alta SHALL admitir establecimientos propios en borrador o publicados. Fuentes HU07/RF09, RN-01/02/03/06 y ADR-003.

#### Scenario: Alta privada en las cuatro categorías

- **WHEN** el titular registra un recurso válido en un establecimiento propio en borrador o publicado
- **THEN** se crea un recurso inactivo con modalidad correspondiente a la categoría. Aparece en su inventario privado. La ficha pública y las consultas públicas de disponibilidad y de unidad de evento conservan su criterio de activo y publicado.

### Requirement: GR-03 — Edición acotada y estados preservados

La edición SHALL admitir únicamente nombre, capacidad y tarifa referenciales. SHALL conservar ID, establecimiento, modalidad y actividad. La capacidad presente SHALL ser un entero seguro positivo. La tarifa presente SHALL contener concepto, criterio vigente de la demo, moneda PEN e importe entero seguro no negativo. El campo omitido conserva el valor y `null` limpia capacidad o tarifa.

#### Scenario: Edición privada y efectos observables

- **WHEN** el propietario edita datos válidos de un recurso propio en un establecimiento en borrador o publicado
- **THEN** recibe 200 con la proyección actualizada. Si el recurso ya era público, una nueva lectura refleja solo sus datos referenciales. Las solicitudes persistidas conservan la asociación, los datos del evento y su estado.

#### Scenario: Alteraciones y datos rechazados

- **WHEN** se envían campos protegidos, un parche vacío, una capacidad o tarifa inválidas, o se intenta escribir sobre un establecimiento retirado o editar un recurso con modalidad incompatible
- **THEN** responde 400 para entrada inválida o 409 para conflicto con el estado persistido, sin escritura parcial.

### Requirement: GR-04 — Persistencia y contrato de la demo

La implementación SHALL verificar identidad, titularidad, categoría y pertenencia dentro de la unidad de trabajo de SQLite de la operación. SHALL conservar la FK del recurso y la FK compuesta de solicitudes contextuales. Swagger/OpenAPI SHALL documentar las cuatro operaciones, los campos protegidos y las variantes HTTP con la capacidad habilitada. Los contratos anteriores SHALL conservarse.

#### Scenario: Persistencia aislada y correspondencia HTTP

- **WHEN** se prueba la capacidad con dos titulares, operaciones inválidas y un fallo de escritura, junto con ficha pública, RF08, disponibilidad y Panel R1
- **THEN** las operaciones privadas permanecen aisladas por titular, un fallo revierte la escritura, las respuestas coinciden con Swagger/OpenAPI y los recorridos existentes mantienen sus contratos.
