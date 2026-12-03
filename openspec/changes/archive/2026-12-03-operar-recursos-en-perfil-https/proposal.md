# Propuesta — Operar recursos propios en el perfil HTTPS

## Why

RF09 y HU07 asignan al propietario autorizado la gestión de sus recursos. RF09-A y RF09-B ya acreditaron inventario, datos referenciales y actividad en demo. La base integrada `96e6b0d67ecac7a89e05cf1db444852a93047429` incorpora Autoridad de Usuarios y Establecimientos para trasladar ese recorrido al piloto HTTPS, conservando el perfil demo.

## What Changes

- Integrar seis operaciones privadas de inventario propio con la sesión M01 y titularidad acreditada por M02. Reusar casos, reglas, DTO y pruebas RF09-A/B en sus partes compatibles.
- Derivar modalidad en servidor y crear recursos inactivos. Conservar actividad al editar y hacer explícita la activación.
- Proponer la misma desactivación conservadora de RF09-B para el piloto. Sin evidencia autoritativa de compromisos, un activo devuelve 409 y conserva su estado.
- Proponer una migración aditiva v3 en el coordinador SQLite del piloto. Ampliar Swagger/OpenAPI combinado con las rutas propias y preservar las operaciones M01/M02.

## Capabilities

### New Capabilities

- `gestion-operativa-recursos` — inventario y actividad de recursos propios bajo sesión HTTPS.

### Modified Capabilities

Ninguna. [RF09-A vigente](../../specs/gestion-privada-recursos-rf09-demo/spec.md) y [RF09-B vigente](../../specs/actividad-privada-recursos-rf09-demo/spec.md) se limitan a la demo y su Bearer. Una capability HTTPS independiente permite conservar sus escenarios, composición y códigos, con otro origen de autoridad y persistencia.

## Impact

- Aprobado en análisis y arquitectura. [RF09/HU07](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) y [ADR-003/005/007/008](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) respaldan modalidades, REST, roles y repositorios. ADR-014 orienta la coordinación frontend, sin cambios de interfaz en esta revisión.
- Vigente y comprobable en la base. [Identidad M01](../../specs/identidad-acceso-usuarios/spec.md), [Establecimientos M02](../../specs/gestion-operativa-establecimientos/spec.md), [Plan Maestro](../../../Doc/05-planificacion/01-sprint-03/PLAN-MAESTRO-MODULAR-V2.md), [acta RF09-A](../archive/2026-12-01-gestionar-recursos-propios-rf09-demo/approval.md) y [acta RF09-B](../archive/2026-12-01-gestionar-actividad-recursos-propios-rf09-demo/approval.md).
- Propuesto para ratificación. Contrato HTTPS, permisos por operación, v3 y respuesta conservadora ante compromisos indeterminables. La ficha pública M02 tiene un campo de recursos, pero hoy entrega una lista vacía en el piloto. Su alimentación por M03 queda fuera de R1, aunque la demo sí proyecte recursos activos de fichas publicadas. La extensión necesita ratificación transversal.
- Fuera de alcance. Web, M04–M08, caché y colas, motor de producción, publicación pública y cambios de contratos M01/M02. PC-05, PC-11, RF13, DF-02 y ADR-012 conservan sus estados. RF16 permanece parcial.
