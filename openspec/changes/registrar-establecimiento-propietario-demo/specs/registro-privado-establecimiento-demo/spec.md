# Delta — Registro privado de establecimientos en la demo

## Purpose

En el marco de HU06 y RF08, permitir que un propietario autenticado registre un borrador propio y reciba su proyección privada en la demo local.

## ADDED Requirements

### Requirement: Autorización del registro privado

La composición habilitada SHALL exponer POST `/api/v1/propietario/establecimientos` en loopback. El backend SHALL resolver la credencial y los roles efectivos con Usuarios y comprobar rol propietario y permiso específico antes de validar el contenido. La credencial inválida SHALL producir 401 con desafío y el permiso insuficiente SHALL producir 403. El fallo técnico SHALL denegar la operación mediante error genérico.

#### Scenario: R01 — Autenticación antes de validar el cuerpo

- **WHEN** llega a la ruta habilitada un POST con credencial ausente, inválida, vencida o revocada, incluso si el cuerpo es inválido
- **THEN** responde 401 con desafío Bearer. No valida el contenido como alta ni escribe establecimiento o vínculo.

#### Scenario: R02 — Permiso de operación insuficiente

- **WHEN** una identidad válida carece del rol propietario o del permiso de registrar
- **THEN** responde 403 antes de validar el contenido y conserva el estado persistido.

### Requirement: Datos iniciales y resultado del registro

La entrada JSON SHALL admitir `nombrePublico`, `categoria` y `ubicacion` con `distrito` y `direccionCivil` obligatorios. `descripcionPublica`, `ubicacion.referencia` y el par completo `ubicacion.coordenadas` son opcionales. El backend SHALL validar tipos, enumeraciones y rangos vigentes y rechazar claves ajenas a la lista permitida. El backend SHALL generar el identificador, fijar el estado borrador y devolver 201 con la representación privada tras confirmar.

#### Scenario: R03 — Crea y devuelve un borrador propio

- **WHEN** un propietario habilitado con permiso envía los campos obligatorios válidos, con o sin opcionales válidos
- **THEN** el servidor genera el ID, devuelve 201 con estado borrador y la proyección privada de los datos normalizados, y el vínculo confirmado corresponde al usuario acreditado. Los opcionales omitidos se conservan como ausentes en la respuesta.

#### Scenario: R04 — Protección del cuerpo y de los campos de sistema

- **WHEN** una solicitud autorizada trae JSON malformado, falta un campo obligatorio, presenta categoría o distrito inválidos, coordenadas parciales, o envía propietario, identificador, estado u otro campo protegido
- **THEN** devuelve 400 genérico sin reflejar datos sensibles y sin filas nuevas. Media type inadecuado y cuerpo sobre el límite se rechazan con 415 y 413, respectivamente, tras el control de permiso.

#### Scenario: R05 — Colisión de la clave generada

- **WHEN** el generador entrega un identificador que ya existe
- **THEN** responde 409 genérico. Preserva el registro y su vínculo y deja cero efectos nuevos.

#### Scenario: R06 — Visibilidad de un borrador registrado

- **WHEN** se consulta el catálogo y la ficha públicos tras crear un borrador
- **THEN** el borrador queda fuera del catálogo y su ficha pública devuelve el 404 neutral. Se conservan filtros y proyecciones de los registros publicados.

### Requirement: Titularidad y alta dentro de la misma unidad de trabajo

Establecimientos SHALL crear el borrador y vincularlo al principal propietario dentro de una sola unidad de trabajo. El backend SHALL fijar la referencia de evidencia, origen, autor e instante. La elegibilidad SHALL acreditarse por Usuarios dentro del límite y los puertos de escritura SHALL estar vinculados a la unidad activa. Ante fallo SHALL conservarse el estado anterior. Si la reversión falla, la conexión afectada SHALL quedar inutilizable para sus consumidores.

#### Scenario: R07 — Falla el vínculo o la confirmación

- **WHEN** se escribe el borrador y falla asignar la titularidad o confirmar
- **THEN** devuelve 503 genérico y una conexión independiente observa cero borradores y cero vínculos nuevos.

#### Scenario: R08 — Participante externo o inactivo

- **WHEN** un participante usa otra conexión o carece de la unidad activa
- **THEN** el límite rechaza la operación antes de escribir. La respuesta es 503 genérico y el estado se conserva.

#### Scenario: R09 — Falla la reversión

- **WHEN** falla el rollback tras preparar el borrador en la transacción de una base de prueba
- **THEN** se cierra la conexión compartida y se deniega su reutilización. Una conexión independiente observa cero borradores y cero vínculos nuevos y sigue operativa.

### Requirement: Correspondencia privada de OpenAPI y Swagger

Cuando la demo habilite el POST, OpenAPI SHALL declarar su método, ruta, esquema bearer, entrada, respuestas y ejemplos saneados. Swagger UI SHALL permitir ejecutar la operación contra HTTP local sin guardar, exponer en fragmentos ni registrar credenciales. La documentación y la ruta SHALL mantener su correspondencia por instancia.

#### Scenario: R10 — Swagger y HTTP real en instancia habilitada

- **WHEN** el operador emite internamente credenciales sintéticas de prueba y ejecuta el POST en Swagger UI con credencial válida, inválida y rol insuficiente
- **THEN** se observan 201, 401 y 403 reales conforme a OpenAPI. La evidencia omite secretos y los ejemplos corresponden al contrato. Las pruebas HTTP comprueban además cuerpo protegido, colisión y fallo de servicio.

#### Scenario: R11 — Instancia con registro deshabilitado

- **WHEN** se solicita OpenAPI o se intenta el POST en una variante local sin registro
- **THEN** la operación privada no aparece en OpenAPI ni en las rutas habilitadas. Catálogo, ficha y Swagger para las demás operaciones conservan sus contratos.
