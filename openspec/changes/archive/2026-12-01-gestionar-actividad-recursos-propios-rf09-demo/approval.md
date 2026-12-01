# Revisión del change

- Estado metodológico: Propose R1 aprobada por el responsable. Apply, Tests y Verify completos, 4 de 4 tareas. Aceptación técnica conforme con observaciones.
- Base de propuesta: cierre de RF09-A `d1b5f53d8827467ac904b4a6ff8c8283838c7184`, rama `codex/solicitudes-contextuales-panel-propietario`.
- Validación técnica: `openspec validate gestionar-actividad-recursos-propios-rf09-demo --strict --no-interactive` conforme.
- Aprobación Apply: explícita sobre las cinco huellas de Propose R1. Se comprobaron las cinco huellas, la rama y el HEAD antes de editar.
- Evidencia del responsable: «URBANPULSE — RF09-B-R1-APPROVE-AND-APPLY» autoriza Apply, Tests y Verify de las cuatro tareas.
- Cierre humano, Sync y Archive autorizados y completados. Push pendiente de autorización.

## Huellas SHA-256 de Propose R1

Las huellas corresponden a la propuesta revisada antes de Apply. El avance de implementación se registra en las casillas de `tasks.md`.

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [proposal.md](proposal.md) | `daec69ae3a951c5f8401b0d5b2d160c3d1ca904cd672e82ab95b3d1cf932b866` |
| [design.md](design.md) | `ad9694f0df42eb068d33351d9d3e414938e8b02a50ca5d5f239e75bead10f3fa` |
| [spec.md](specs/actividad-privada-recursos-rf09-demo/spec.md) | `238938de7cc0430b611842a6aba795b73b36798cc77300a761cb016677edab40` |
| [tasks.md](tasks.md) | `9d2196049480c3276c67a425114dcdfa51f02aa570999be16919fe32897512b0` |

## Historial

- 01/12/2026 (America/Lima). Propuesta de activación explícita y desactivación protegida. La ausencia de evidencia completa bloquea el paso de activo a inactivo.
- 01/12/2026 (America/Lima). Verify AR-01–AR-04 conforme. La misma unidad de trabajo acredita identidad y alcance, aplica exclusivamente la activación y revierte fallos. Las pruebas acreditan repeticiones sin escritura, guarda de compromisos, FK y proyecciones vigentes. TypeScript conforme, 7 pruebas dirigidas aprobadas y regresión con 1718 aprobadas, 4 omitidas y 0 fallos. La demo independiente reprodujo las cuatro filas elegibles de la matriz HTTP y documentó las respuestas en OpenAPI.
- 01/12/2026 (America/Lima). El responsable emitió el dictamen **CONFORME CON OBSERVACIONES** en «URBANPULSE — RF09-B-R1-TECHNICAL-ACCEPTANCE-STAGING». Aceptó Apply, Tests y Verify, las cuatro tareas, AR-01–AR-04, las siete pruebas dirigidas y la regresión de 1718 pruebas aprobadas.

## Observaciones de la aceptación técnica

- La desactivación efectiva de recursos activos queda pendiente de evidencia completa de compromisos y reglas aprobadas para tratarlos.
- Las pruebas se ejecutaron con Node 24.14.0 y npm 11.9.0. El backend declara Node 24.22.3 y npm 11.19.1.
- Cuatro pruebas omitidas quedan pendientes de reproducción en un entorno compatible.
- Se conservan las observaciones de RF09-A sobre el acoplamiento entre Recursos y Solicitudes por reutilización de utilidades HTTP y de paginación, y la actualización pendiente de EQ-04 para distinguir la seguridad acreditada de la demo de la seguridad de producción.

## Cierre humano y sincronización

- 01/12/2026 (America/Lima). «URBANPULSE — RF09-B-CLOSURE-AND-RF09-C-PROPOSE» autorizó el cierre, el commit técnico, Sync, Archive y el commit documental.
- Commit técnico `60fd7c6c03c00428347c132cf89d8a9f51cdfcab`. AR-01 a AR-04 se sincronizaron en la [spec principal](../../../specs/actividad-privada-recursos-rf09-demo/spec.md). Se archivó el change conservando las cuatro observaciones de aceptación.
