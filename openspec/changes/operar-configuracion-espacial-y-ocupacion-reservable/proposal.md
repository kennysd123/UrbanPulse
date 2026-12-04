# CF01 — Configuración espacial y ocupación reservable

## Why

M03 registra recursos y configuraciones temporales, M04 administra agenda de gras y M05-R1 acreditó exclusión en un ensayo aislado. El piloto necesita una composición física verificable y un registro de ocupación compartido para que distintas operaciones sobre el mismo espacio no generen compromisos incompatibles.

## What Changes

- **M03:** incorporar unidades físicas estables, composiciones completas y revisiones con vigencia explícita y trazabilidad. La ausencia de cobertura espacial queda indeterminada.
- **M04:** proponer consultas privadas y registro, revisión y revocación de restricciones y compromisos externos. Todas las escrituras que puedan incidir en un mismo espacio participan en una frontera transaccional común.
- **M05:** reutilizar los invariantes experimentales probados, con repositorios y autoridades operativas dentro de sus fronteras. La futura retención y confirmación consumirán puertos de ocupación con evidencia propia.
- El alcance operativo recomendado es gras en el perfil HTTPS. El modelo de espacio e intervalos admite salas de karaoke independientes sin activar operaciones de karaoke ni formalizar DF-KARAOKE-01.
- La lectura privada mostrará ocupaciones acreditadas y advertirá cobertura insuficiente. La agenda pública M04-R2 conserva su contrato y sus garantías. CF01 excluye nuevas señales públicas, selección real, retenciones, confirmaciones, pagos, checkout, RF13, condiciones comerciales completas y frontend.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- **gestion-operativa-recursos** — gestión y resolución de composiciones físicas versionadas.
- **gestion-operativa-disponibilidad** — registro operativo de restricciones y compromisos externos, exclusión, recuperación y lectura privada.

## Impact

La configuración espacial, las restricciones y los compromisos externos se entregan juntos porque una edición de composición o una escritura que ignore a los otros productores puede invalidar la exclusión común. M03 y M04 conservan sus contratos y puertos especializados, con una integración operativa y un criterio de aceptación común. Las capabilities activas **confirmacion-consistente** y de agenda pública conservan sus obligaciones y alcance. El esquema y la composición del piloto requieren coordinación con M08. No se selecciona un motor de producción.

RF03 y RF09 aportan consulta pública y gestión operativa en sus alcances aprobados. RF04 y RF12 mantienen obligaciones de reserva y concurrencia por acreditar. RF05 y RF06 conservan consulta y reserva directa de karaoke; CF01 aporta diseño reutilizable sin activar esas operaciones. PC-04 mantiene pendientes espaciales, PC-05/N04 permanece abierto y DF-KARAOKE-01 requiere ratificación. DF-M05-01 a DF-M05-06 conservan la ratificación y el alcance registrados en el expediente M05-R1.

Fuentes: [RF aprobados](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [reglas y PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md), [spec de confirmación vigente](../../specs/confirmacion-consistente/spec.md) y [cierre experimental M05-R1](../archive/2026-12-04-preparar-reservas-gras-consistencia-disponibilidad/approval.md).
