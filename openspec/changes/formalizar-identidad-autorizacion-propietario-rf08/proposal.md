# Propuesta R2 — Identidad, autorización y titularidad para RF08

## Why

HU06/RF08 requiere que un propietario gestione su establecimiento. La demo actual ofrece catálogo y ficha públicos, pero carece de una frontera de Usuarios que acredite identidad, rol efectivo y la relación con el establecimiento para futuras operaciones privadas.

## What Changes

- Estrategia autorizada C primero y B después. Este change propone la base reutilizable de identidad y las decisiones de autorización para RF08. El primer incremento de gestión se propondrá por separado, empezando por registro privado en borrador.
- Usuarios resolverá el principal y sus roles efectivos. Establecimientos verificará el permiso de la operación y la titularidad mediante su repositorio. La asignación inicial tendrá una vía interna autorizada y verificable.
- La futura implementación aislada usará `node:sqlite` y credenciales bearer opacas revocables emitidas internamente para identidades sintéticas habilitadas. El tráfico HTTP de verificación será exclusivo de la suite en loopback. Los contratos internos conservarán independencia del mecanismo y del motor definitivo.
- La propuesta cubre controles verificables sin CRUD ni endpoints funcionales nuevos en este change. Publicación, retiro, ciclo de estados, transferencia, reclamación, delegación, copropiedad, cuentas públicas, recuperación, pagos y conciliación quedan para otros alcances. RF15 conserva la gestión administrativa de establecimientos en su ámbito aprobado. PC-11 sigue abierto.

## Capabilities

### New Capabilities

- `identidad-autorizacion-propietario-rf08` — Frontera de Usuarios, permisos por operación, evidencia de titularidad y aislamiento del catálogo.

### Modified Capabilities

Ninguna.

## Impact

### Fuentes y alcance de aprobación

| Referencia | Evidencia y alcance |
| --- | --- |
| HU06 → RF08 | Origen explícito de gestionar información y condiciones propias. Identificar al propietario receptor no acredita vinculación financiera. [HU06](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md#hu06--administrar-establecimiento), [RF08 y matriz](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) |
| AC04 y RF08 → DA05 → ADR-007 | AC04 protege datos. AC04 y RF08 figuran en el origen explícito de DA05. ADR-007 adoptada exige control por roles dejando abiertos mecanismos y permisos concretos. [AC04](../../../Doc/01-analisis-de-sistema/04-atributos-de-calidad.md#ac04--seguridad), [DA05](../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md#da05--seguridad-y-control-de-acceso), [ADR-007](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-007--autenticación-y-autorización-por-roles) |
| EQ-04 y PC-11 | EQ-04 aporta el criterio observable de denegación sin exposición ni cambios y controles positivos. Los procedimientos y métricas siguen por revisar. PC-11 mantiene abiertos permisos, mecanismos y seguridad de integraciones. [EQ-04](../../../Doc/01-analisis-de-sistema/08-escenarios-atributos-calidad.md), [PC-11](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) |
| C4 nivel C3 | Identidad y roles en Usuarios, gestión autorizada en Establecimientos. La colaboración concreta es propuesta. RF15/HU11 no concede administración de cuentas. [C3, §§3–4](../../../Doc/04-modelo-c4/03-componentes-c3.md), [Actores](../../../Doc/01-analisis-de-sistema/01-actores.md) |
| RC04 → DA08 → ADR-008 | Cadena complementaria de persistencia relacional y repositorios. RF08 no figura como origen de DA08. SQLite se selecciona para la demo aislada. [RC04](../../../Doc/01-analisis-de-sistema/05-restricciones.md#rc04--base-de-datos-relacional), [DA08](../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md), [ADR-008](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-008--persistencia-mediante-repositorios) |

Del carácter propio de RF08 y de AC04 se deriva comprobar autorización por recurso en el backend. La autorización de Propose R2 permite formalizar la cardinalidad, la credencial, la precedencia HTTP y las fronteras concretas. Apply requiere aprobar explícitamente las huellas de R2. Las fuentes revisadas admiten esta propuesta sin diffs normativos. El esquema actual admite borrador, publicado y retirado, pero sus valores no constituyen una matriz aprobada de transiciones.

La línea base conserva los contratos de [catálogo por ubicación](../../specs/consulta-catalogo-por-ubicacion/spec.md) y [documentación de la demo](../../specs/documentacion-api-demo/spec.md). La acreditación sintética de identidad de cancha se refiere a recursos y configuraciones. Las superficies compartidas y el plan de coordinación están detallados en el [diseño](design.md).
