# Proposal

## Why

La ficha pública proyecta recursos activos de un establecimiento publicado. Las fichas de salón y recreo sembradas carecen de esos recursos. El registro autónomo admite `unidadId` como texto y la colección demo carece de filtro por titular. El panel necesita recibir solicitudes sobre espacios concretos con una asociación persistida y un acceso verificado.

## What Changes

- Sembrar unidades sintéticas activas de salón y recreo en sus fichas existentes, con titularidad acreditada por el mecanismo de operador local.
- Registrar una solicitud inicial desde la ficha con una credencial de cliente. El backend resuelve la unidad de evento activa dentro del establecimiento publicado y fija la asociación al guardar.
- Dar al propietario una bandeja paginada de solicitudes contextualizadas de sus establecimientos, con bearer, rol y titularidad comprobados.
- Mantener el formulario autónomo histórico con `ambiente-demo`. Sus solicitudes quedan fuera de la bandeja y de la nueva persistencia. La colección histórica tampoco expone solicitudes contextualizadas.
- Limitar este incremento al alta y la lectura. La administración de recursos y horarios, la aceptación, la cotización, la confirmación, las reservas y los pagos quedan para cambios posteriores sujetos a sus decisiones.

## Capabilities

### New Capabilities

- `solicitudes-evento-contextuales-demo` — Alta sobre una unidad real de la ficha y bandeja privada del titular en la demo.

### Modified Capabilities

## Impact

- HU02/RF02 proporciona la ficha y sus recursos. HU05/RF07 aporta el alta inicial. HU08/RF10 se cubre parcialmente con lectura de bandeja. DF-01 y RN-06 delimitan el recreo al espacio definido. HU07/RF09 es contexto de la gestión futura de recursos y horarios. [HU](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RF](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [RN](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md)
- Se reutilizan la ficha y los puertos de identidad/titularidad vigentes. El contrato HTTP, la tabla de demo y la proyección de bandeja son propuestas de este change. PC-01, PC-02, PC-03 y PC-11 mantienen sus decisiones pendientes, incluida la autenticación de producción. DF-02 sigue pendiente de formalización detallada y RF13 continúa pendiente. [Restricciones](../../../../Doc/01-analisis-de-sistema/05-restricciones.md) · [Identidad y titularidad demo](../../../specs/identidad-autorizacion-propietario-rf08/spec.md)
- El alcance toca Solicitudes, composición de la demo, datos sintéticos, OpenAPI y pruebas. Se conservan ADR-001, ADR-002, ADR-005, ADR-007 y ADR-008. El backend usa SQLite para esta demo. [Catálogo ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
