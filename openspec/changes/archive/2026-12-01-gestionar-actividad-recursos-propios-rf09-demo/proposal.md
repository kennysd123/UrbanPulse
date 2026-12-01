# Proposal

## Why

RF09-A permite al propietario dar de alta recursos inactivos y editar sus datos referenciales. La activación necesita una operación explícita. La desactivación de un recurso activo necesita evidencia de compromisos que la demo actual no puede acreditar con alcance completo.

## What Changes

- Proponer una acción de activación para recursos propios compatibles en establecimientos en borrador o publicados. La acción modifica únicamente el indicador de actividad del recurso.
- Proponer una acción de desactivación que devuelve el estado actual si el recurso ya está inactivo y rechaza toda transición de activo a inactivo en R1. El resultado no atribuye presencia ni ausencia de compromisos a un recurso concreto.
- Reutilizar identidad por bearer, titularidad persistida y SQLite de demostración. Documentar las dos acciones y sus efectos en Swagger/OpenAPI y cubrirlas con `node:test`.
- Preservar publicación del establecimiento, asociaciones, evidencia de disponibilidad y compromisos existentes. Horarios, retenciones, cierre de compromisos, confirmaciones y pagos quedan fuera del incremento.

## Capabilities

### New Capabilities

- `actividad-privada-recursos-rf09-demo` — Activación explícita con autorización y desactivación protegida ante evidencia insuficiente.

### Modified Capabilities

## Impact

- Cobertura parcial de HU07/RF09 y alcance de titularidad de RN-19. RN-12/RN-13 y ADR-004 conservan la separación entre actividad, evaluación de disponibilidad y confirmación. RF13, PC-04/05/06/11 y P04-05 siguen pendientes. [HU](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RF](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [RN](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md)
- La distinción entre el indicador del recurso y la publicación de la ficha se apoya en GR-02/03 y C02. Activar puede incorporar el recurso a una ficha ya publicada conforme a las reglas de proyección existentes. Las solicitudes iniciales de Panel R1 mantienen sus referencias y su propio contrato de elegibilidad. [RF09-A](../../../specs/gestion-privada-recursos-rf09-demo/spec.md) · [Disponibilidad pública](../../../specs/consulta-publica-disponibilidad-cancha/spec.md) · [Solicitudes contextuales](../../../specs/solicitudes-evento-contextuales-demo/spec.md)
- Los contratos, la matriz de estados y el rechazo conservador de la desactivación son candidatos. ADR-001/002/003/005/007/008 se conservan. La demo continúa leyendo SQLite y los mecanismos operativos de ADR-010/011 siguen pendientes. [ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
