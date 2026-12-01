# Proposal

## Why

HU07 y RF09 cubren la gestión de recursos y horarios por el propietario autorizado. RF09-C permite leer la configuración y R3 consulta la agenda pública. Falta una operación acotada para registrar una revisión de bloques de una cancha cuya configuración pueda cambiarse sin afectar compromisos.

## What Changes

- Proponer una operación privada por cancha y fecha de inicio. Registra un conjunto completo de bloques de duración variable con extremos civiles explícitos en `America/Lima`, bajo una revisión esperada.
- Delimitar el piloto a una SQLite sintética aislada, a canchas activas de fichas propias publicadas y a días con una revisión vigente única. Se reemplaza la selección vigente de forma atómica, con historial inmutable y precondición `revisionEsperada`.
- Rechazar solapamientos del conjunto propuesto, incluidos arrastres pertinentes. Admitir bloques adyacentes y de duración variable, con extremos semiabiertos y fecha final nocturna explícita. Esta restricción del piloto deja abiertas las políticas generales.
- Condicionar cualquier escritura a identidad, titularidad y cobertura de una fuente sintética delimitada, vigente y consistente en la misma unidad de trabajo. Un conflicto o cobertura insuficiente impide cambiar la revisión.
- Hacer observable el cambio por los GET existentes del perfil piloto. RF09-C expone la revisión registrada. R3 puede acreditarla con un corte de configuración coherente y conserva sus guardas independientes de disponibilidad. Los contratos R2, RF09-C y R3 se preservan.

## Capabilities

### New Capabilities

- `configuracion-operativa-bloques-cancha-rf09-demo` — Registro privado y protegido de revisiones diarias en la demo.

### Modified Capabilities

Se preservan los requisitos y contratos de lectura vigentes.

## Impact

- Fuentes adoptadas y aprobadas. [HU07](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md), [RF09](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [RN-01/02, RN-12/13, RN-19 y catálogo PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) y [ADR-002/004/005/007/008](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md).
- Contratos cerrados relevantes. [RF09-C](../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md), [G7-F10](../../specs/consulta-interna-bloques-configurados-cancha/spec.md), [G7-F13](../../specs/acreditacion-sintetica-ocupaciones-cancha/spec.md) y [agenda R3](../../specs/agenda-publica-cancha-r3/spec.md). G7-F13 acredita escenarios sintéticos. La fuente operativa de compromisos aún requiere decisión.
- R2 formaliza las reglas acotadas y el contrato candidato para P12. Deben aprobarse esta revisión exacta y el alcance de la fuente sintética antes de Apply. PC-04, P04-05, PC-05 y PC-11 siguen abiertos en sus alcances.
- Quedan fuera el alta inicial, el vaciado completo, borradores, establecimientos retirados, recursos inactivos, otras modalidades, horarios comerciales, adelantos, reservas reales, pagos y comunicación en tiempo real.
