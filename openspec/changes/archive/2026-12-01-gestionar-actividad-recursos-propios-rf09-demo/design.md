# Design

## Context

RF09-A separa inventario y edición referencial de la visibilidad pública del recurso. Hoy la ficha, el catálogo, la disponibilidad de cancha y la selección contextual de una unidad aplican sus filtros existentes sobre actividad y publicación. La demo carece de una fuente que acredite exhaustivamente los compromisos de las cuatro modalidades. La evidencia de ocupación de cancha es sintética, acotada a su contrato y con cobertura potencialmente incompleta. Las solicitudes contextuales son registros iniciales y tampoco forman un inventario de compromisos.

## Goals / Non-Goals

**Goals:** Activar recursos propios con precondiciones explícitas. Proteger la desactivación mientras la evidencia no permita decidirla y documentar ambas respuestas.

**Non-Goals:** Publicación de establecimientos, cambios de disponibilidad material, horarios, bloques, retenciones, gestión de compromisos o cancelaciones, reasignaciones, eliminación, confirmaciones y pagos.

## Decisions

### Matriz propuesta

Precondiciones para todas las filas. Bearer vigente, rol propietario, vínculo de titularidad persistido, par ficha/recurso exacto y modalidad compatible con la categoría. La correspondencia de RF09-A se reutiliza: cancha → `gras_sintetico`, karaoke → `karaoke_box`, salón → `salon`, recreo → `recreo`. Retirado o incompatibilidad bloquean ambas acciones incluso en una repetición.

| Establecimiento | Recurso | Activar | Desactivar |
| --- | --- | --- | --- |
| Borrador o publicado | Inactivo | 200, activo y `cambioAplicado: true` | 200, inactivo y `cambioAplicado: false` |
| Borrador o publicado | Activo | 200, activo y `cambioAplicado: false` | 409 `compromisos_no_acreditados` |
| Retirado | Cualquiera | 409 `establecimiento_retirado` | 409 `establecimiento_retirado` |
| Borrador o publicado con modalidad incompatible | Cualquiera | 409 `modalidad_incompatible` | 409 `modalidad_incompatible` |

El rechazo de la transición activo → inactivo vale también en borrador. Su estado actual no acredita su historial ni la ausencia de compromisos. Los no-ops devuelven el estado persistido y no acreditan compromisos. Una política futura de desactivación requiere evidencia completa, tratamiento de compromisos y coordinación con su alta concurrente.

### Contratos candidatos

Base `/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}`. Las rutas `POST …/activar` y `POST …/desactivar` requieren bearer de propietario y carecen de cuerpo y query. `200 {recurso: RecursoPrivado, cambioAplicado: boolean}` reutiliza el DTO privado de RF09-A.

- 400 `entrada_invalida` ante ruta, identificador, parámetros o cuerpo inválidos. 401 `credencial_invalida` con desafío Bearer y 403 `operacion_denegada` por rol. 404 `recurso_no_encontrado` es neutral para inexistencia, par cruzado o alcance ajeno.
- 405 `metodo_no_permitido` con `Allow: POST`. 409 usa los códigos de la matriz. 500 `error_fatal` y 503 `servicio_no_disponible` para fallo inesperado o identidad/persistencia no acreditadas, respectivamente.
- Los errores usan `{error,mensaje}` y las respuestas `Cache-Control: no-store`. Swagger/OpenAPI documenta operaciones, estados, seguridad y ejemplos sin credenciales en el perfil privado. El PATCH referencial conserva su contrato y sigue rechazando `activo`.

### Persistencia y proyecciones

- La capa de Aplicación de Recursos decide la acción con identidad, titularidad, categoría, publicación y actividad de la misma unidad de trabajo. Infraestructura usa una transacción de escritura SQLite sobre la conexión acreditada para resolver guardas y actualizar condicionalmente la fila por par e indicador previo. Devuelve el recurso confirmado. Los conflictos y no-ops quedan sin escritura. Ante fallo se revierte la operación.
- Se conserva el indicador existente y las FK simple y compuesta. La única mutación aprobable en esta propuesta es actualizar `activo` de 0 a 1. Se preservan IDs, datos del establecimiento, historial, solicitudes y evidencias sin agregar registros de confirmación.
- En borrador la ficha sigue fuera de las proyecciones públicas. Si la ficha ya era pública, el recurso pasa su filtro de actividad y el catálogo aplica su cálculo referencial existente. Para una unidad de evento, el alta inicial queda sujeta a las guardas de Panel R1. Para una cancha, se habilita el paso por la puerta de publicación de C02 y siguen aplicándose C03–C05. La activación no añade ni revalida evidencia. Con evidencia insuficiente el resultado permanece indeterminado.
- Mantener Monolito Modular, Clean Architecture y SQLite de demostración. Se reutilizan los módulos y puertos vigentes. Las consultas demo se alimentan de persistencia relacional. Se preservan los alcances de Redis y RabbitMQ y sus decisiones operativas pendientes.

## Risks / Trade-offs

La demo no puede habilitar desactivación efectiva de un activo sin una nueva decisión sobre cobertura y coordinación de compromisos. Se propone mantener la guarda general, incluso cuando no existan solicitudes visibles. PC-04, PC-05, PC-06, PC-11, P04-05 y RF13 siguen pendientes sin verse resueltos por estas acciones.
