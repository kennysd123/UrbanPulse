# Proposal

## Why

Los incrementos cerrados de frontend y backend se demuestran con distintos orígenes y SQLite. Para recorrer el catálogo, las agendas, el panel y las solicitudes desde un solo portal se necesita componer los contratos y sembrar los datos compatibles en una única base sintética.

## What Changes

- Preparar la futura integración de las dos referencias cerradas desde su ancestro publicado, en un worktree independiente, con verificación de ambos árboles fuente.
- Proponer un sembrador reproducible sobre una SQLite externa nueva. Usar un corte activo y separar una agenda pública con cinco estados de una revisión editable mediante RF09-D.
- Proponer una instancia backend y un frontend con proxy de mismo origen. Verificar por HTTP o Swagger las operaciones que carecen de interfaz en el frontend cerrado.

## Capabilities

### New Capabilities

Ninguna. Esta propuesta abarca composición del entorno, datos sintéticos, arranque local y verificación de contratos existentes. El marcador `skip_specs: true` documenta el alcance de infraestructura de demostración.

### Modified Capabilities

Ninguna. Se conservan los contratos R2, R3, RF09-C, RF09-D y los del frontend cerrado. Quedan fuera el editor P12, rutas frontend nuevas, tiempo real, reservas reales y pagos.

## Impact

- Las capacidades backend se sostienen en las especificaciones sincronizadas de [R2](../../specs/consulta-publica-disponibilidad-cancha/spec.md), [R3](../../specs/agenda-publica-cancha-r3/spec.md), [RF09-C](../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md), [RF09-D](../../specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md) y [solicitudes contextuales](../../specs/solicitudes-evento-contextuales-demo/spec.md). La integración conserva ADR-002/004/005/007/008 y la separación de evidencias. [Catálogo ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- El frontend autorizado como referencia es `74dd9e6cacf4c7dad3f7af3843413a0f7e6aedb9`. El backend cerrado es `cd95f0e9bdd0800b6941f7534741018873d11cd7`. La referencia publicada Sprint 02 se preserva.
- La autorización de Propose permite planificar el merge y la siembra. La ejecución requiere autorización posterior sobre las referencias y los artefactos de esta revisión. PC-05 permanece abierto y ADR-013 sigue pendiente de adopción.
