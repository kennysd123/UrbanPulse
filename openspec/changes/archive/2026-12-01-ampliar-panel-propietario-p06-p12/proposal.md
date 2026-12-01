# Proposal

## Why

Extender el panel del propietario con los flujos P06–P12 permite usar desde la web capacidades privadas ya publicadas en OpenAPI. Las referencias nuevas muestran interacciones adicionales y el alcance de la demo se determina por los contratos aprobados.

## What Changes

- P06–P09, primera prioridad. Inventario privado por establecimiento, alta inactiva, lectura, edición de campos referenciales y activación protegida de recursos propios según RF09-A/B.
- P10–P11, segunda prioridad. Bandeja privada paginada por titular y detalle de solo lectura a partir del registro seleccionado de esa bandeja.
- P12, tercera prioridad. Propuesta visual pendiente de aprobación explícita. Tras esa aprobación, consulta privada de horarios y bloques de cancha de solo lectura según RF09-C.
- Reutilizar sidebar Glass, marca V1, navegación y sesión del propietario. Usar las siete láminas locales como referencias desktop y móvil. Los campos, acciones y estados ilustrados requieren respaldo contractual para entrar en el alcance.

## Capabilities

### New Capabilities

- `panel-operativo-propietario-web-demo` — Recursos propios, bandeja por titular y consulta temporal condicionada de configuración privada.

### Modified Capabilities

Ninguna.

## Impact

- Base independiente sobre el Sprint 02 integrado `0690bbd3035717886c7e77b559678465b7e461b6`. OpenAPI publicado en 30210 consultado en solo lectura. El proxy de desarrollo apuntará a una instancia independiente con SQLite sintética propia para pruebas de escritura.
- Reutilizar la implementación de `frontend/`. El navegador consume REST y la titularidad permanece en backend conforme a RC03 y ADR-005/007. [ADR del proyecto](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- RF09-A/B/C apoyan alcance parcial de HU07/RF09. La bandeja contextual respalda la lectura inicial de HU08/RF10. Las referencias visuales no cierran requisitos pendientes. [Recursos](../../specs/gestion-privada-recursos-rf09-demo/spec.md) · [Actividad](../../specs/actividad-privada-recursos-rf09-demo/spec.md) · [Solicitudes](../../specs/solicitudes-evento-contextuales-demo/spec.md) · [Configuración](../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md)
