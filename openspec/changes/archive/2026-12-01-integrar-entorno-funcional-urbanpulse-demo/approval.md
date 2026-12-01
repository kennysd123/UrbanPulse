# Revisión del change

- Estado metodológico: Propose R1 aprobado para merge, Apply, Tests y Verify.
- «URBANPULSE — RF09-D-FORMAL-CLOSURE-AND-INTEGRATION-PREPARE» autoriza preparar la propuesta sobre las referencias cerradas. El merge, Apply y los commits de integración requieren autorización posterior.
- Backend `cd95f0e9bdd0800b6941f7534741018873d11cd7`, frontend `74dd9e6cacf4c7dad3f7af3843413a0f7e6aedb9` y ancestro común `0690bbd3035717886c7e77b559678465b7e461b6`.
- El alcance de infraestructura usa `skip_specs: true`. Las especificaciones sincronizadas existentes siguen siendo las fuentes de comportamiento. La revisión debe aprobar la composición del corte único y la separación de los escenarios A y B.

## Huellas SHA-256 de Propose R1

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `764cb2130c140aea7f7a00187c8401a329889c7f3e08e288f637f9e5681e7a9d` |
| [proposal.md](proposal.md) | `9fa174c1a6a3e10fc758c5ef46fc6a02f698ed672d23f64e15f0ec3a05e93b44` |
| [design.md](design.md) | `1195393d05a50abe87232b2fca080e4f79ea14e9ff3eeb6e1e489402a7896313` |
| [tasks.md](tasks.md) | `7118bc6c6958de344910f0dbec743bf8c77924b79c445a6280359283bc43da0a` |

“URBANPULSE — FUNCTIONAL-INTEGRATION-R1-APPROVE-AND-APPLY” aprueba las huellas exactas, las cinco tareas y la integración aislada. Merge verificado: `b73deba98aa0cb10ee197501f250ee3b75bec3ad`. Staging y commit del sembrador requieren autorización posterior.

## Registro de Apply, Tests y Verify

- Las cinco tareas se completaron sobre el merge aprobado. Se preservaron las referencias fuente y los contratos sincronizados. La composición se limita a infraestructura sintética.
- Los dos lockfiles y las compilaciones se verificaron con Node 24.22.3 y npm 11.19.1. Pasaron 32 pruebas dirigidas y una prueba nueva de integración.
- SQLite externa con FK íntegras, un corte activo, cuatro selectores y dos propietarios. El rechazo de una ruta existente conservó la huella del archivo.
- En una SQLite independiente, el POST protegido devolvió 201 y la revisión nueva se observó por RF09-C y R3. R3 conservó la indeterminación espacial, el POST obsoleto devolvió 409 y la agenda A conservó sus resultados. La demo activa conserva B en r1.
- Swagger y OpenAPI se verificaron por HTTP, y OpenAPI fue idéntico por proxy. El navegador acreditó UI-C03, UI-C04 y la solicitud autónoma. Los flujos privados se verificaron por HTTP con dos titulares y lecturas autenticadas por proxy. La navegación privada autenticada en navegador queda sin acreditar.
- El diferencial de siembra quedó fuera del índice. Staging y commit siguen pendientes de autorización.

## Aceptación técnica y autorización de staging · 01/12/2026

El responsable emitió el dictamen **CONFORME CON OBSERVACIONES** en «URBANPULSE — FUNCTIONAL-INTEGRATION-R1-TECHNICAL-ACCEPTANCE-STAGING». Aceptó Apply, Tests y Verify de las cinco tareas sobre el merge `b73deba98aa0cb10ee197501f250ee3b75bec3ad` y autorizó el staging selectivo de seis rutas de backend y cinco artefactos OpenSpec.

- Las operaciones privadas de P01–P12 se acreditaron por HTTP. La navegación autenticada en navegador queda pendiente de comprobación visual por Antigravity. La evidencia disponible no acredita un recorrido privado E2E completo.
- P12 sigue siendo de solo lectura. El POST RF09-D está disponible por HTTP directo o Swagger.
- La demo activa conserva el escenario B en `r1`. La fuente sintética de RF09-D tiene vigencia de siete días desde la siembra.
- La acreditación de una configuración temporal es independiente de la acreditación de disponibilidad.
- Socket.IO, las reservas y los pagos siguen pendientes. PC-05 permanece abierto.
- Commit, Sync, Archive y push requieren autorización posterior.

## Cierre formal · 01/12/2026

El responsable emitió el dictamen **CONFORME PARA COMMIT Y ARCHIVE** en «URBANPULSE — FUNCTIONAL-INTEGRATION-R1-FORMAL-CLOSURE». Aprobó las once rutas del índice, el tree `cd22bdc897126c2d70886fc3c1a81e1965e1eb63` y su SHA-256 `2a8af552539fa5ac7114be087e544baef45294bbc8a6c9e4b0b562603d2956cc` sobre 348 bytes binarios de `git cat-file tree`.

- Commit técnico `357f186a76b1cd941929a316de64d3e307c8243d` sobre el merge aprobado `b73deba98aa0cb10ee197501f250ee3b75bec3ad`. Cinco tareas completas. Se conservan las cuatro huellas históricas de Propose R1 y las evidencias de Apply, Tests y Verify ya aceptadas.
- Cierre mediante Archive con `skip_specs: true` y sin deltas de especificación. Las capacidades sincronizadas se preservan.
- Alcance de desarrollo y demostración local. La SQLite sintética es compartida y los escenarios A y B son independientes. B permanece en `r1` en la demo activa. El manifiesto sintético de RF09-D vence siete días después de la siembra. La configuración y la disponibilidad se acreditan por separado.
- Los flujos privados de P01–P12 se acreditaron por HTTP. La comprobación visual autenticada en navegador queda pendiente de Antigravity. P12 permanece de solo lectura y el POST RF09-D está disponible mediante HTTP y Swagger.
- Socket.IO sigue pendiente de implementación, ADR-013 de adopción y PC-05 permanece abierto. Reservas y pagos siguen pendientes.

Referencias de la propuesta desde el archivo: [R2](../../../specs/consulta-publica-disponibilidad-cancha/spec.md), [R3](../../../specs/agenda-publica-cancha-r3/spec.md), [RF09-C](../../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md), [RF09-D](../../../specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md), [solicitudes contextuales](../../../specs/solicitudes-evento-contextuales-demo/spec.md) y [catálogo ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md). Los enlaces relativos de proposal.md corresponden a la ubicación original de Propose R1.
