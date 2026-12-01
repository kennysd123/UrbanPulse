# Proposal

## Why

El cliente necesita abrir una agenda por cancha y distinguir la configuración del día de la ocupación acreditada. R2 demuestra configuración, incertidumbre e impedimento genérico. El perfil SQLite actual deja la evidencia espacial sin inicializar y no acredita el caso favorable. El resultado puro de impedimento tampoco publica la clase de su fundamento. Ninguno permite distinguir por sí solo una reserva de un bloqueo.

## What Changes

- Proponer una vista pública de solo lectura en GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD, con estados explicables y OpenAPI. El endpoint R2 y su DTO conservan vigencia.
- Reutilizar G7-F9/G7-F10 y el trabajo de G7-F12/G7-F13. Proponer un perfil sintético explícito e independiente para verificar los casos que acrediten sus testigos. Conservar incertidumbre, impedimento genérico, configuración vacía acreditada y los fallos técnicos como resultados diferenciados.
- Sembrar casos reproducibles relativos a una fecha civil explícita, en SQLite externa nueva. Mantener los casos R2 existentes y la SQLite académica.
- Entregar en el diseño el mapa UI-C03–C07 y las puertas para configuración operativa, inicio de operación, pago y confirmación. R1 cubre consulta. La agenda no autoriza seleccionar un bloque para cobro o inicio de operación contra la demo.

## Capabilities

### New Capabilities

- agenda-publica-cancha-r3 — Agenda demostrativa por recurso y fecha con estado atribuible al fundamento acreditado.

### Modified Capabilities

## Impact

- **Aprobado y vigente:** RF03 y su contrato de consulta R2. RF04/RF12 y N01–N04 exigen reserva directa con pago verificado y aplicado y disponibilidad válida al confirmar. RF09-C solo lee configuración. A-01–A-05 y N04 incorporan extremos semiabiertos, referencia civil funcional y comparabilidad. [Requisitos](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [Confirmación](../../specs/confirmacion-consistente/spec.md) · [R2](../../specs/consulta-publica-disponibilidad-cancha/spec.md) · [RF09-C](../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md)
- **Derivado:** G7-F13 conserva su garantía de aportar evidencia espacial desconocida. La nueva vista necesita un proveedor sintético separado y una atribución interna ligada al efecto concluyente del evaluador. Compartir instantánea técnica es necesario para la lectura, pero no resuelve PC-05. [Evaluador](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) · [G7-F13](../../specs/acreditacion-sintetica-ocupaciones-cancha/spec.md)
- **Candidato R3:** ruta, DTO, estados y fixtures de este change. Mantiene ADR-001/002/004/005/007/008/009 y reutiliza SQLite de demo. No altera requisitos ni specs cerradas. [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- **Pendiente:** fuente autoritativa de reservas y restricciones operativas, cobertura y liberación de compromisos, facultades para escribir horarios, políticas de solapamiento de configuración y garantía concurrente. RF11/RF18/RF19 y ADR-012 conservan sus guardas. PC-04/PC-05/PC-06/PC-11 y P04-05 permanecen abiertos. [Reglas y PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) · [ADR-012](../../../Doc/01-analisis-de-sistema/adr/ADR-012-modelo-pagos-mvp.md)
