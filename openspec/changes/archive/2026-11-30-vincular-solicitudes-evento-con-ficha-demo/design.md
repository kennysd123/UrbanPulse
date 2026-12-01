# Design

## Context

El recorrido autónomo sigue vigente. La ficha pública ya devuelve `recursos[].recursoId`, `nombre` y `modalidad`. El listado histórico de solicitudes es una colección demo sin alcance de titularidad. El servidor dispone de credenciales revocables y vínculos de titularidad persistidos en SQLite.

## Goals / Non-Goals

**Goals:** Reutilizar la ficha para elegir un espacio, registrar la solicitud como cliente y leerla desde la bandeja del titular. Habilitar ambos contratos en la variante de demo con identidad local.

**Non-Goals:** Catálogo de gestión privada de recursos, escritura de horarios, cambio de estado de solicitudes, cotización, aceptación, reserva, pagos y publicación de establecimientos.

## Decisions

### Contratos REST propuestos

| Método y ruta | Entrada | Salida |
| --- | --- | --- |
| `POST /api/v1/demo/solicitudes-evento/contextuales` | Bearer de cliente, JSON cerrado `{solicitudId, establecimientoId, unidadId, fechaEvento:{anio,mes,dia}, cantidadPersonas, serviciosSolicitados:string[]}`. `unidadId` se toma de `recursos[].recursoId`. | 201 `{estado:"registrada", solicitud:SolicitudContextual}`. 400 entrada inválida, 401 credencial inválida, 403 rol insuficiente, 404 par no elegible, 409 ID contextual duplicado y 503 persistencia o identidad no disponible. |
| `GET /api/v1/propietario/solicitudes-evento` | Bearer de propietario. Query opcional `limite` de 1 a 50, por defecto 20, y `desplazamiento` de 0 a 10000, por defecto 0. | 200 `{solicitudes:SolicitudContextual[], navegacion:{limite,desplazamiento,hayMas,siguienteDesplazamiento,limiteNavegacionAlcanzado}}`. 400 filtros inválidos, 401 credencial inválida, 403 rol insuficiente y 503 lectura o identidad no disponible. |

`SolicitudContextual` contiene `solicitudId`, `establecimientoId`, `unidadId`, `modalidad` (`salon` o `recreo`), `fechaEvento`, `cantidadPersonas`, `serviciosSolicitados` y `estado: "registrada"`. La fecha civil usa las validaciones de la solicitud inicial. El DTO excluye el ID privado de cliente. Los errores JSON tienen `{error,mensaje}`. Usar `Cache-Control: no-store`, `405` con `Allow` y `500` genérico si falla el despachador. La bandeja usa orden binario por ID, sin prometer instantánea entre páginas.

### Casos de uso y persistencia

- **Registrar solicitud contextual.** La capa de Aplicación valida los datos con la lógica común de la solicitud inicial, exige un principal de rol cliente y deriva el usuario de la credencial. Infraestructura confirma en la misma transacción la existencia del par recurso/establecimiento, la modalidad de evento coincidente y los estados activo/publicado. Guarda en una tabla contextual separada con PK de solicitud y FK SQLite sobre el par recurso/establecimiento, respaldada por índice único. La clave externa impide reasignar o borrar una unidad vinculada por esta vía. El ID contextual pertenece a su propia colección.
- **Consultar bandeja del propietario.** Aplicación exige un principal de rol propietario. Infraestructura filtra mediante el vínculo real de titularidad con el establecimiento en la misma consulta que pagina. La identidad y la lectura del alcance usan la misma instantánea. El cuerpo y la query carecen de campos para elegir otro propietario.
- **Composición demo.** Reutilizar el emisor local, la verificación de bearer y los vínculos de titularidad. Sembrar dos unidades de evento y vincular sus establecimientos a una cuenta demo elegible mediante el operador de asignación inicial, con evidencia sintética registrada. Las pruebas deben incluir un segundo titular real en SQLite. La demo toma el mismo origen del backend a través del proxy local.
- **Arquitectura.** Presentación traduce HTTP y compone OpenAPI. Aplicación coordina los dos casos mediante puertos y reutiliza las validaciones de la solicitud inicial. Dominio aporta las reglas de fecha civil. SQLite y el cruce con Recursos y Titularidad viven en Infraestructura. Se preservan los ADR adoptados y los alcances acotados de Redis y RabbitMQ.

### Matriz de coordinación del panel

| Funcionalidad | Método y endpoint | Entrada → salida | Estado real |
| --- | --- | --- | --- |
| Identidad y rol | Emisión/revocación por consola local | Cuenta sintética → bearer revocable, validado en backend | Demo operativa. Login web y autenticación de producción pendientes. |
| RF08 | `GET/POST /api/v1/propietario/establecimientos`, `GET/PATCH …/{establecimientoId}` | Bearer, ID y/o datos de borrador → alta, listado, ficha y edición propios | Demo operativa. Publicación y vinculación financiera pendientes. |
| Recursos de ficha | `GET /api/v1/demo/establecimientos/{establecimientoId}` | ID público → ficha y recursos activos | Operativo. Unidades sintéticas de salón y recreo propuestas. Gestión privada de recursos sin endpoint. |
| Horarios y bloques de propietario | — | — | Bloques internos SQLite y horarios informativos en ficha. Edición privada pendiente. |
| Disponibilidad | `GET /api/v1/demo/canchas/{recursoId}/disponibilidad` | Recurso y fecha → dictámenes informativos sintéticos | R2 operativo y aceptado. Karaoke y eventos pendientes. |
| Solicitud autónoma | `POST /api/v1/solicitudes-evento`, `GET …/{solicitudId}` y `GET /api/v1/demo/solicitudes-evento` | Datos sintéticos o ID → alta, ficha o colección de demo | Operativo. Identidad, unidad y titularidad carecen de acreditación en este contrato. |
| Solicitar desde ficha | `POST /api/v1/demo/solicitudes-evento/contextuales` | Bearer de cliente, par ficha/unidad y datos del evento → solicitud registrada | Propuesto. |
| Bandeja del titular | `GET /api/v1/propietario/solicitudes-evento` | Bearer de propietario y paginación → solicitudes propias | Propuesto. |
| Cotización y aceptación | — | — | Pendientes de contrato PC-01 y formalización DF-02. |
| Reservas y confirmación | — | — | Evaluación temporal interna disponible. Contratos, concurrencia y pagos siguen pendientes. |

## Risks / Trade-offs

- Separar datos contextualizados de la colección histórica evita ampliar una proyección sin autorización por titular. La migración de solicitudes anteriores queda pendiente de evidencia verificable de asociación.
- Solo se pueden mostrar controles respaldados por las operaciones. Una bandeja operativa no presupone autorización para aceptar solicitudes o emitir cotizaciones. Las reglas de transferencia de titularidad, aprobación de condiciones y confirmación conservan sus decisiones pendientes.
