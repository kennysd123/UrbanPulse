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
