# Identidad y autorización del propietario para RF08

## Purpose

Establecer las condiciones verificables para que el backend acredite identidad, rol y titularidad antes de habilitar gestión privada de establecimientos conforme a HU06/RF08.

## Requirements

### Requirement: Principal y roles de fuente autorizada

Usuarios SHALL resolver en cada nueva solicitud la credencial, la cuenta habilitada y sus roles efectivos. La credencial opaca de demo SHALL emitirse internamente para una identidad sintética existente y habilitada. SHALL generarse con 32 bytes aleatorios criptográficamente seguros y persistirse solo su huella SHA-256 y metadatos necesarios. La duración inicial SHALL ser configurable con 60 minutos por defecto. Caduca cuando `ahora >= vencimiento` y su revocación rige nuevas solicitudes. El valor original SHALL entregarse una sola vez al consumidor autorizado tras persistir la huella.

El sistema SHALL rechazar la emisión con huella duplicada preservando la credencial existente. Una falla técnica SHALL cerrar la operación con un error genérico. La demo excluye endpoints públicos de registro, emisión y renovación. El backend SHALL ignorar identificadores, roles, privilegios y marcas de titularidad declarados por el cliente como evidencia de identidad y permisos.

#### Scenario: I01 — Principal ausente

- **WHEN** una solicitud a una operación privada carece de credencial
- **THEN** la frontera HTTP devuelve 401 con desafío de autenticación, sin consultar titularidad ni realizar la operación.

#### Scenario: I02 — Principal inválido

- **WHEN** la credencial es malformada, desconocida, vence en el instante evaluado o ya venció, fue revocada antes de la solicitud nueva, o su cuenta está deshabilitada
- **THEN** la frontera devuelve el mismo 401 genérico con desafío. Ante formato malformado, deniega antes de consultar persistencia. Ninguna variante ejecuta la operación.

#### Scenario: I03 — Cambio de permisos efectivo

- **WHEN** Usuarios retira el rol propietario y una cuenta habilitada presenta una credencial aún válida en su siguiente solicitud
- **THEN** se reconoce la identidad y se deniega con 403 antes de consultar el establecimiento.

### Requirement: Autorización por rol, recurso y operación

Para una operación privada reconocida la frontera SHALL comprobar en orden credencial (401 con desafío), rol propietario y permiso específico (403), interpretación del identificador cuando corresponda (400), titularidad (404), contenido autorizado (400) y ejecución. Establecimientos SHALL resolver la titularidad en su fuente autorizada. El 404 por recurso ajeno, ausente o sin titular verificable SHALL ser uniforme en estado, cuerpo y cabeceras funcionales. El fallo técnico de identidad, autorización o titularidad SHALL bloquear la operación y producir un error genérico de servicio.

#### Scenario: A01 — Usuario autenticado sin permiso

- **WHEN** un cliente o administrador sin rol propietario solicita una operación privada de propietario
- **THEN** recibe 403 sin consulta del recurso, incluso si el identificador es ininterpretable. Una operación reservada también devuelve 403 al propietario si su permiso no cubre esa operación.

#### Scenario: A02 — Propietario con establecimientos propios

- **WHEN** A tiene rol propietario, titularidad acreditada sobre dos registros y permiso de lectura privada
- **THEN** el control interno permite leer ambos mediante la proyección autorizada. Una futura colección privada incluirá exclusivamente los registros de A.

#### Scenario: A03 — Establecimiento ajeno, inexistente o sin titular verificable

- **WHEN** A solicita el registro de B, un identificador inexistente, o un registro legado cuya titularidad está ausente o no es verificable
- **THEN** recibe el mismo 404 en estado, cuerpo y cabeceras funcionales, incluso si alguno es visible en el catálogo público o el contenido enviado es inválido. Para un identificador ininterpretable con rol y permiso validados, la respuesta es 400 sin consultar el recurso. Un fallo técnico se traduce en error genérico de servicio.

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

### Requirement: Integridad de operaciones privadas

La frontera SHALL rechazar campos o cabeceras de identidad, rol o titularidad fuera del contrato de operación. Las futuras escrituras privadas SHALL comprobar la titularidad en el mismo límite atómico que su efecto. Una denegación SHALL preservar los registros, roles y titularidades y SHALL dejar intactos caché, mensajería y operaciones públicas.

#### Scenario: P01 — Identificador de propietario manipulado

- **WHEN** A invoca una operación admitida enviando un identificador de propietario de B en el cuerpo, consulta o cabecera de identidad
- **THEN** tal dato no otorga autoridad. Si supera los controles de credencial, rol y acceso al recurso, la petición no conforme recibe 400 genérico sin reflejar el valor propagado.

#### Scenario: P02 — Asignación de roles o titularidad por petición

- **WHEN** A envía un campo de rol, intenta reasignar su establecimiento o invoca la operación interna a través de la API
- **THEN** no cambia ningún rol, dato del recurso, vínculo ni estado público. Los campos no admitidos se rechazan según la precedencia definida y la operación interna carece de ruta HTTP.

#### Scenario: P03 — Titularidad deja de ser demostrable antes del efecto

- **WHEN** dos conexiones al almacenamiento temporal de prueba intercalan la autorización preliminar y una alteración de la evidencia en el fixture, y el control candidato revalida dentro del mismo límite que el efecto auxiliar
- **THEN** ningún cambio se confirma con evidencia obsoleta. El control positivo confirma exactamente un efecto auxiliar y un fallo tras prepararlo lo revierte. Bajo contención se preserva el estado y cualquier nuevo intento revalida evidencia. La prueba no ejecuta una mutación de negocio.

### Requirement: Catálogo público y diagnósticos separados

El catálogo y la ficha públicos SHALL conservar sus filtros, contrato y alcance actuales. Respuestas, logs, errores, diagnósticos, ejemplos y archivos del repositorio SHALL excluir tokens, huellas, cabeceras de autenticación y contenido privado. El servidor de verificación SHALL usar identidades sintéticas habilitadas, loopback y puerto efímero. SHALL existir solo dentro de la suite, con cierre al terminar.

#### Scenario: S01 — Regresión pública y borrador

- **WHEN** se consulta catálogo y ficha sin autenticación con publicados, borradores y retirados en los datos
- **THEN** se conserva la visibilidad de la base, incluido el filtro de ubicación. El borrador privado no aparece y las proyecciones públicas excluyen titularidades y roles.

#### Scenario: S02 — Diagnóstico saneado

- **WHEN** se capturan respuesta, salida y registros durante solicitudes válidas, denegadas y fallidas, incluidas credenciales malformadas
- **THEN** no aparece ningún token de prueba, huella, cabecera de autenticación ni contenido privado en esas salidas ni en ejemplos o archivos del repositorio. El diagnóstico puede incluir resultado y correlación generada por el servidor.

### Requirement: Correspondencia de futuros endpoints privados

Cada endpoint privado que se apruebe después SHALL documentar en OpenAPI su método, ruta, seguridad, entradas, resultados y ejemplos. Su documentación SHALL corresponder a la composición habilitada de HTTP y se SHALL verificar en Swagger UI. Los contratos públicos actuales conservan su compatibilidad.

#### Scenario: O01 — Contrato y ejecución de un futuro incremento

- **WHEN** se habilita un endpoint privado autorizado y se ejecutan por HTTP y por Swagger UI sus casos válido, inválido y de acceso denegado
- **THEN** los resultados y esquemas coinciden con OpenAPI, incluido 401, 403 y 404 cuando corresponda. La documentación no incluye una operación ausente de su instancia ni expone credenciales. El servidor exclusivo de la suite de este change no acredita O01.
