# Revisión del change

- **Estado metodológico** — R1 implementada, verificada y cerrada para la demo local.
- **Revisión de artefactos** — R1, identificada por las huellas SHA-256 de abajo.
- **Validación técnica** — `openspec validate sprint02-frontend-mvp --strict --no-interactive`, válida el 30/11/2026 (America/Lima).
- **Aprobación Apply y evidencia del responsable** — Aprobación explícita del responsable el 30/11/2026 (America/Lima) sobre R1 y las huellas de abajo. Alcance autorizado de las nueve tareas, React, Vite, TypeScript, Tailwind CSS, Fetch API y proxy local de mismo origen. El encargo fija a41571a como SHA de la rama frontend.
- **Base de trabajo** — `a41571a0bae66e9a7396f3cefd096bd260022f33`, confirmada por el agente de backend en el handoff local del 30/11/2026.
- **Verify** — Conforme el 30/11/2026. Nueve tareas y cuatro requisitos del delta verificados. La verificación del panel incluyó la condición sin operación y la integración posterior con Backend R2.
- **Selección/staging y commit** — Autorizados para los 28 archivos técnicos y el cierre documental de R1.
- **Push/PR** — Sin autorización separada.
- **Sync y cierre/Archive** — Autorizados explícitamente y ejecutados el 01/12/2026.

## Historial

El 30/11/2026 se preparó R1 para revisar alcance, diseño, criterios y tareas del frontend de Sprint 02.

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `4fc0a5c3b9228bd9c5b1f2e271155536a96ee14296299e2371dea615497a02e2` |
| [proposal.md](proposal.md) | `1000543a1090e4519c0f46bb6e73ed774932e37aed186526f9575d8e9558a476` |
| [design.md](design.md) | `71ea7800d3ed594ca4ef54a2c4954e8951655b344060011561ac8306728d4596` |
| [spec.md](specs/aplicacion-web-demo/spec.md) | `8f6b7adba1de6bc64c14c60e6a38f3c658dd2d8ff7a99c1addb13069ca4cef8f` |
| [tasks.md](tasks.md) | `d70f8de29d473446107e824f4e970d07006064f42ebb26b660c608273882373c` |

## Evidencia de Apply, Tests y Verify

- Se cotejaron los seis archivos trasladados y se verificó el SHA inicial y la rama del worktree. La tabla de huellas conserva la revisión aprobada. En Apply únicamente se marcaron las nueve casillas de tareas y se actualizó este registro.
- npm ci, comprobación TypeScript y build conformes. En Chrome se ejecutaron 17 comprobaciones a 375 y 1280 px, con tráfico REST real y once capturas externas al repositorio.
- Los recorridos de salón y recreo obtuvieron POST 201 y GET 200, también después de recargar. Se verificaron estados vacíos, 400, 404 y 409, recuperación de lecturas y envíos inciertos, y un único POST ante dos envíos simultáneos.
- OpenSpec estricto y git diff --check de árbol e índice conformes. Las rutas nuevas se revisaron por separado. La aplicación y el delta conservan las fronteras de RC01, RC03 y ADR-005.

## Verificación del panel de cancha con Backend R2

- El 30/11/2026, el responsable confirmó la compatibilidad del contrato de Backend R2 y la continuidad de Apply bajo R1. Se conservaron el alcance y los artefactos de diseño aprobados.
- El OpenAPI activo publica `GET /api/v1/demo/canchas/{recursoId}/disponibilidad`. El panel sólo ofrece el formulario cuando el OpenAPI del origen detrás del proxy describe esa operación. Se verificó también el estado deshabilitado con la instancia anterior.
- Chrome a 375 y 1280 px confirmó los tres HTTP 200 del recurso `demo-rec-cancha-01-a`, correspondientes al 29/02, 01/03 y 02/03 de 2028. Se observó un bloque impedido, dos indeterminados por evidencia espacial insuficiente, un día acreditado sin bloques y una fecha con configuración indeterminada. El bloque nocturno termina a las 01:00 del 01/03/2028 según `fin.fecha`. Se comprobaron el 404 real y la recuperación tras un fallo de transporte inducido.
- El build, la comprobación TypeScript y las 17 comprobaciones de regresión de R1 pasaron con R2. La SQLite sintética de la demo carece de un caso compatible según la evidencia.

## Cierre formal

- Commit técnico: `0c90d20982cb54b50013ebf9dbfe980ef3e5bf4b`.
- Sync trasladó cuatro requisitos a la [spec principal](../../../specs/aplicacion-web-demo/spec.md). Se ajustaron enlaces relativos al mover la propuesta y el diseño. Las huellas anteriores documentan la revisión previa a Apply, y se conserva su historial en el commit técnico.
- Se preservaron las 26 comprobaciones de Chrome y las observaciones de disponibilidad R2. El cierre documental no volvió a ejecutar las pruebas acreditadas.
