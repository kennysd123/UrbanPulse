# Proposal

## Why

G7-F10-DEFINE-01 cubre la lectura de bloques registrados en la demo local. Hoy el catálogo proyecta horarios comerciales y el evaluador de G7-F9 recibe evidencia sintética. Hace falta una operación interna que recupere la configuración explícita por cancha y fecha civil.

## What Changes

- Consultar identidad y modalidad del recurso y leer únicamente su configuración explícita para la fecha de inicio consultada.
- Distinguir configuración ausente, una revisión con lista posiblemente vacía y varias revisiones sin selección. Conservar los bloques tal como se registraron y rechazar duplicados y datos inválidos.
- Proponer un repositorio de solo lectura con dos tablas aditivas en SQLite para la demo existente.
- Dejar fuera HTTP y OpenAPI, filtros por disponibilidad, edición de bloques, administración por propietarios, otras modalidades, evaluación de disponibilidad, retenciones, reservas, cancelación, pagos y confirmación concurrente.

## Capabilities

### New Capabilities

- `consulta-interna-bloques-configurados-cancha` describe la lectura de configuración registrada en la demo.

### Modified Capabilities

Ninguna.

## Impact

- **Fuente funcional.** HU03/RF03 y HU07/RF09 dan contexto a la consulta y la configuración. RN-02 conserva la duración variable. La operación propuesta entrega configuración y deja pendiente la consulta operativa de RF03 y la gestión de RF09. [RF](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [RN y PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md)
- **Base aprobada.** ADR-001/002/003/004/008/009 mantienen la separación modular, de capas y modalidades, y la lectura mediante repositorio. El núcleo civil y el intervalo semiabierto se reutilizan. La lectura única de configuración carece de garantías sobre una confirmación futura. [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) · [Confirmación consistente](../../specs/confirmacion-consistente/spec.md)
- **Propuesta de demo.** El contrato de lectura, el resultado ante varias revisiones y el esquema relacional pertenecen a este change. SQLite se limita al backend local existente. El evaluador, su puerto y los alcances de L1–L6 se conservan dentro de G7-F9. [Spec de G7-F9](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) · [Cierre de G7-F9](../archive/2026-11-26-definir-evaluador-interno-disponibilidad-cancha/approval.md#limitaciones-y-pendientes-conservados)
- **Pendientes.** La selección de una revisión vigente, las reglas operativas de afectación temporal y espacial, la autorización y la concurrencia conservan su alcance pendiente. PC-04, P04-05, PC-05 y PC-11 siguen abiertos, RF13 pendiente y ADR-012 propuesta. Redis y RabbitMQ conservan sus alcances de fichas públicas e invalidaciones técnicas.
