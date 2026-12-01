# Proposal

## Why

HU07 y RF09 prevén el acceso del propietario a la configuración temporal. El calendario del panel necesita consultar qué horario comercial consta para su establecimiento y qué bloques constan para una cancha propia en una fecha civil. La demo ya almacena ambos datos y distingue la configuración registrada de la disponibilidad acreditada.

## What Changes

- Proponer una consulta privada de horarios informativos por establecimiento y una consulta privada de bloques configurados de cancha por fecha de inicio. Ambas comprueban identidad, rol y titularidad en SQLite.
- Reutilizar el DTO de horarios de la ficha y los contratos y tablas existentes de G7-F10. Separar revisión registrada, revisión registrada vacía y configuración indeterminada. La acreditación de disponibilidad conserva su contrato independiente.
- Evaluar el POST de bloques como candidato diferido. SQLite carece de una fuente completa de compromisos. Los estados borrador o inactivo y la ausencia de filas tampoco acreditan que sea seguro registrar o cambiar una configuración. Este R1 propone un incremento de lectura con dos GET.

## Capabilities

### New Capabilities

- `consulta-privada-configuracion-temporal-rf09-demo` — Lectura autorizada de horarios comerciales y bloques registrados de cancha para el panel.

### Modified Capabilities

## Impact

- HU07/RF09, RN-01, RN-02 y RN-19 respaldan el alcance funcional. RN-12/13 y ADR-004 mantienen separadas la consulta y la confirmación. ADR-001/002/003/005/007/008 respaldan el diseño modular, REST, control de rol y persistencia. SQLite sigue siendo la base demo. [HU](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RF](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [RN](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md) · [ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- Los contratos privados son candidatos. El horario actual pertenece al registro de establecimiento y tiene forma informativa. Sus reglas operativas de edición y publicación siguen pendientes. G7-F10 respalda el detalle registrado, mientras que la acreditación sintética y la consulta pública de disponibilidad conservan sus propios requisitos. [Diseño D2](../../../../Doc/03-diseño-software/diseño-interno/diseno-tecnico-fichas-publicas-redis.md) · [G7-F10](../../../specs/consulta-interna-bloques-configurados-cancha/spec.md) · [Acreditación](../../../specs/acreditacion-sintetica-identidad-configuracion-cancha/spec.md) · [Disponibilidad pública](../../../specs/consulta-publica-disponibilidad-cancha/spec.md)
- Karaoke usa sala e intervalo y requiere una propuesta propia para configuración operativa. Salón y recreo requieren propuestas posteriores sobre eventos y, para recreo, ambientes y espacios compartidos. PC-04, PC-05, PC-06, PC-11 y P04-05 siguen abiertos. Se preservan las decisiones pendientes de Redis y RabbitMQ y los contratos existentes.
