# Design

## Context

El frontend integrado ya proporciona sidebar Glass, ruta privada con bearer en memoria, estados de lectura y manejo de errores. Las siete láminas desktop/móvil del complemento local se revisaron junto con `LEEME-COMPLEMENTO.md` y el OpenAPI 3.0.3 servido por 30210. [Propuesta](proposal.md)

## Goals / Non-Goals

Ampliar el panel usando `OwnerPanel`, `OwnerUi`, los estilos y el cliente REST existentes. Los gráficos del complemento orientan la composición. Imágenes, equipos/mobiliario como tipos de alta, exportación, estadísticas, creación manual de reservas, negociación, notas, edición de horarios y bloqueos carecen de contrato para este incremento.

## Decisions

### P06–P09 · Recursos propios

Las rutas web de recursos quedan agrupadas bajo `/propietario/establecimientos/:id/recursos`, con alta en `/nuevo`, detalle en `/:recursoId` y edición en `/:recursoId/editar`. La sidebar accede a una selección de establecimiento y el detalle RF08 ofrece enlace contextual. RF08 solo lista borradores propios. Para operar sobre un establecimiento publicado cuyo identificador ya se conoce, la selección admite un identificador explícito y lo valida mediante la lectura privada RF09. La selección se rotula por su alcance y la titularidad sigue a cargo de backend.

| Pantalla | Contrato bajo `/api/v1/propietario/establecimientos/{establecimientoId}` | Comportamiento |
|---|---|---|
| P06 Inventario | `GET /recursos?limite=&desplazamiento=` | Lista del establecimiento seleccionado, activos e inactivos. Paginación de la respuesta. Búsqueda global, filtros remotos y métricas quedan pendientes. |
| P07 Alta | `POST /recursos` | Enviar nombre y valores referenciales opcionales de capacidad y tarifa. Mostrar ID, modalidad derivada y estado inactivo del HTTP 201. |
| P08 Edición | `GET /recursos/{recursoId}` y `PATCH /recursos/{recursoId}` | Modificar nombre, capacidad y tarifa referenciales. Respeta omisiones y usa `null` solo donde el contrato permita limpiar capacidad o tarifa. Una tarifa incluye sus campos contractuales completos. |
| P09 Detalle | `GET /recursos/{recursoId}` y `POST /recursos/{recursoId}/activar` | Presentar modalidad, estado y campos referenciales. Activación explícita para un inactivo, sin cuerpo ni query. Confirmar el estado devuelto por backend. |

La UI etiqueta «Activo» e «Inactivo» según `activo`. El término «Disponible» de la lámina carece aquí de evidencia de disponibilidad. Una activación repetida devuelve `cambioAplicado: false` según RF09-B. La desactivación efectiva de activos sigue bloqueada por `409 compromisos_no_acreditados`; el toggle ilustrado queda fuera. En 409 o fallo incierto de escritura, mostrar el estado confirmado o solicitar releer, conservando el formulario. [RF09-A](../../specs/gestion-privada-recursos-rf09-demo/spec.md) · [RF09-B](../../specs/actividad-privada-recursos-rf09-demo/spec.md)

### P10–P11 · Solicitudes propias

`/propietario/solicitudes` consume exclusivamente `GET /api/v1/propietario/solicitudes-evento` con paginación contractual. En la misma sesión, la fila seleccionada abre P11 con la proyección de la bandeja: identificadores públicos, modalidad, fecha del evento, asistentes, servicios solicitados y estado inicial «Registrada». OpenAPI carece de GET privado individual. Ante recarga o pérdida de sesión, volver a la bandeja autenticada para volver a seleccionar. Los datos de contacto, importes, cronologías, acciones y filtros de la lámina requieren respaldo adicional. [Contrato de solicitudes](../../specs/solicitudes-evento-contextuales-demo/spec.md)

### P12 · Consulta privada condicionada

La lámina del calendario sigue pendiente de aprobación visual explícita. Después de ella, `/propietario/calendario` podrá reutilizar la selección de establecimiento y recurso. Usará `GET /horarios-atencion` y, para una cancha propia compatible, `GET /recursos/{recursoId}/bloques?fecha=YYYY-MM-DD` bajo la misma base privada por establecimiento. La fecha es el inicio civil en America/Lima. Conservar fechas de inicio y fin y distinguir revisión registrada con bloques, registrada vacía e indeterminada. Si la vista aprobada requiere arrastres, consultar también la fecha anterior pertinente y etiquetar el origen. La configuración privada mantiene el significado de RF09-C y la disponibilidad pública usa un contrato separado. [RF09-C](../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md)

## Risks / Trade-offs

- Verificar disponibilidad y seguridad de cada ruta en el OpenAPI del origen efectivo. El proxy de mismo origen se amplía solo a estas operaciones y el cliente conserva el bearer en memoria. Diferenciar 401, 403, 404 neutral, 409 y fallos técnicos.
- Ejecutar pruebas de escritura con un proceso backend independiente y SQLite sintética externa propia. Usar 30210 como referencia académica de solo lectura. Emitir y revocar credenciales temporales en la instancia de prueba y guardar evidencias saneadas fuera del repositorio.
- Las siete láminas permanecen como referencias externas. Los precios, estados y conteos de las imágenes son ejemplos ficticios.
