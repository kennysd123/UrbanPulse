# solicitudes-evento-contextuales-demo Specification

## Purpose

Vincular una solicitud inicial de evento con una unidad activa de la ficha y permitir que el titular autorizado la encuentre en su bandeja privada.

## Requirements

### Requirement: SEC-01 — Alta contextual desde una ficha pública

La demo SHALL permitir `POST /api/v1/demo/solicitudes-evento/contextuales` a un cliente autenticado. SHALL derivar el cliente del bearer y la modalidad del recurso correspondiente al establecimiento publicado, cuyo tipo sea salón o recreo. SHALL validar la unidad activa y guardar atómicamente los datos del evento y su asociación con la ficha. La respuesta `201` SHALL indicar registro inicial. Fuentes funcionales HU02/RF02, HU05/RF07 y DF-01.

#### Scenario: Solicitud sobre una unidad ofrecida en la ficha

- **WHEN** un cliente autenticado envía el identificador de solicitud, fecha, asistentes, servicios y el par de establecimiento y recurso mostrado en la ficha de evento
- **THEN** recibe 201 con ambos identificadores, modalidad derivada y `estado: "registrada"`, y la asociación queda persistida con la solicitud.

#### Scenario: Recurso inválido o registro duplicado

- **WHEN** el par no existe, la unidad está inactiva, pertenece a otro establecimiento, su ficha no está publicada o su modalidad está fuera del alcance
- **THEN** el servidor responde 404 neutral y no inserta una solicitud contextual.

#### Scenario: Identidad suministrada o identificador repetido

- **WHEN** se suministra en el cuerpo un cliente, titular, modalidad o estado, o se repite un identificador contextual ya registrado sobre una unidad válida
- **THEN** el servidor responde 400 por campo protegido o 409 por identificador repetido, respectivamente, sin modificar la solicitud existente.

### Requirement: SEC-02 — Bandeja privada con titularidad comprobada

La demo SHALL permitir `GET /api/v1/propietario/solicitudes-evento` con el rol propietario verificado. SHALL proyectar únicamente solicitudes contextualizadas de establecimientos vinculados al titular autenticado, con paginación determinista. La respuesta SHALL excluir el identificador del cliente, credenciales y datos internos de titularidad. Cobertura parcial de HU08/RF10.

#### Scenario: El titular encuentra las solicitudes de sus establecimientos

- **WHEN** un propietario autenticado tiene solicitudes contextualizadas en un establecimiento propio y existen también solicitudes de otro titular o solicitudes autónomas
- **THEN** recibe 200 con solo las contextualizadas propias, su estado inicial y datos del evento y de la unidad. Una bandeja sin coincidencias devuelve 200 con una colección vacía.

#### Scenario: Acceso denegado antes de consultar la bandeja o registrar

- **WHEN** falta una credencial válida, está vencida o revocada, o el principal autenticado carece del rol que requiere la ruta
- **THEN** se responde 401 para credencial no válida y 403 para rol insuficiente, sin devolver solicitudes ni registrar datos.

### Requirement: SEC-03 — Contrato demo y compatibilidad

La variante de demo habilitada SHALL documentar las dos operaciones y sus DTO en Swagger/OpenAPI. SHALL conservar los contratos existentes de ficha, RF08, disponibilidad y solicitudes autónomas. El alta contextual SHALL permanecer fuera de las lecturas históricas por ID y de colección. El alcance se limita al registro inicial y su lectura por titular.

#### Scenario: Coexisten el recorrido autónomo y el contextual

- **WHEN** se registran solicitudes por ambos recorridos y se consulta la ficha, las colecciones y `/openapi.json`
- **THEN** la ficha ofrece la unidad activa, la bandeja privada contiene solo las contextualizadas propias, las lecturas históricas contienen solo sus registros autónomos y OpenAPI refleja las operaciones habilitadas y las respuestas reales.
