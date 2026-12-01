# Proposal

## Why

El propietario puede gestionar borradores de establecimientos por RF08. La ficha pública y Panel R1 ya consumen recursos persistidos, pero su alta y edición dependen del sembrado. El siguiente incremento permite administrar el inventario propio y sus datos referenciales con la identidad y titularidad demo vigentes.

## What Changes

- Listar, registrar, consultar y editar recursos propios mediante dos rutas REST anidadas por establecimiento.
- Derivar la modalidad de la categoría del establecimiento. Registrar el recurso inactivo y conservar su estado cuando se editen el nombre, la capacidad o la tarifa referenciales.
- Reutilizar SQLite, la identidad por bearer y la titularidad persistida. Documentar contratos y errores en Swagger/OpenAPI y verificar el alcance con `node:test`.
- Conservar la ficha, disponibilidad y solicitudes de Panel R1. El alcance se limita al inventario y a datos referenciales. La activación, publicación, desactivación, eliminación, reasignación, horarios, bloques y adelantos quedan para decisiones posteriores.

## Capabilities

### New Capabilities

- `gestion-privada-recursos-rf09-demo` — Inventario privado y edición acotada de recursos de un establecimiento propio.

### Modified Capabilities

## Impact

- Cobertura parcial de [HU07](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md#hu07--administrar-recursos-horarios-y-disponibilidad) y [RF09](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md). RN-01/02/03/06/19 respaldan recurso, modalidad y alcance del propietario. Los adelantos de RN-04/17 y DF-04/DP-02/DP-03 conservan su alcance aprobado y sus decisiones pendientes. [Reglas de negocio](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md)
- Monolito Modular, Clean Architecture y REST conforme a ADR-001/002/003/005/007/008. Se reutilizan Recursos, Establecimientos y Usuarios. SQLite es persistencia de la demo y la autorización emplea el vínculo del titular. [ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) · [Identidad y titularidad demo](../../../specs/identidad-autorizacion-propietario-rf08/spec.md)
- Los contratos HTTP, el alta inactiva y el alcance de edición son candidatos. La tarifa de la ficha sigue siendo informativa. Panel R1 mantiene la FK del par y la asociación histórica. PC-04/05/06/11 y P04-05 siguen pendientes. [Solicitudes contextuales](../../../specs/solicitudes-evento-contextuales-demo/spec.md)
