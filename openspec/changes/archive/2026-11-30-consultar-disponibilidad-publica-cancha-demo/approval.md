# Revisión del change

- Estado metodológico: **Apply, Tests y Verify aceptados técnicamente. Dictamen: CONFORME CON OBSERVACIONES.**
- Base consolidada: `417a931bcf49847f419041af87939c0ad3f2055f`, con `a41571a0bae66e9a7396f3cefd096bd260022f33` como primer padre y `c3468f79a64b6b29094954aed71549563e9de81d` como segundo padre.
- Prerrequisito G7-F13: aceptado, incorporado y [archivado](../2026-11-30-acreditar-ocupaciones-sinteticas-cancha-demo/approval.md).
- Revisión de artefactos: el responsable autorizó preparar los tres ajustes de R2 el 30/11/2026, America/Lima, en «UrbanPulse — Sprint 02 / Backend R2 y consolidación». La aprobación humana explícita de las cinco huellas consta en el historial de Apply.
- Validación técnica: `openspec validate consultar-disponibilidad-publica-cancha-demo --strict --no-interactive` válido. Validación global estricta: 18 aprobadas, 0 fallidas.
- Aprobación Apply: autorizada explícitamente por el responsable sobre las cinco huellas registradas de R2. Completadas 7/7 tareas.
- Verify: C01–C06 comprobados antes de revisión Git, incluidos OpenAPI, Swagger, instantánea SQLite y regresión.
- Selección/staging: autorizado exclusivamente para implementación, pruebas, README y artefactos OpenSpec de R2, en la rama y base indicadas. Commit pendiente de autorización separada.
- Sync y Archive autorizados y ejecutados tras el cierre humano. Push/PR pendiente.

## Huellas aprobadas (Propose R2, antes de Apply)

| Artefacto | SHA-256 |
|---|---|
| [proposal.md](proposal.md) | `dd4d7d30c14da5d12b9e46b8113303e8c62821057d036f00e2ef75e2b7c4d604` |
| [spec.md](specs/consulta-publica-disponibilidad-cancha/spec.md) | `95887d2548a8eb13af03fe3f6c2c6fa61e7c59efe63bd5efa846e15fff1c2a03` |
| [design.md](design.md) | `7cd30baeedce0619fe9ea5639ac04e4ed6b3f12c62da5f55bd4d81a1df2aa905` |
| [tasks.md](tasks.md) | `d2b0f0df1ff2e9fe6366675148d31b98b4c28133e15ff94db5b954732ba5fdc7` |
| [.openspec.yaml](.openspec.yaml) | `8b9ca21166cdd3c46632a2940df3f168401ed9ca6c4739046c69727cb80aad68` |

## Historial de R2

- 30/11/2026 (America/Lima). Se registró el cierre de G7-F13, se preservaron las opciones OpenAPI de RF08 y se alinearon la fecha final en `fin.fecha` y la omisión del identificador interno de bloque. La autorización recibida corresponde a estos ajustes documentales y al merge local.


## Historial de Apply y Verify

- 30/11/2026 (America/Lima). El responsable aprobó R2 sobre las cinco huellas registradas y autorizó Apply, Tests y Verify en «UrbanPulse — Backend R2 APPROVE-AND-APPLY», sobre el SHA consolidado indicado arriba. Los seis archivos del change se copiaron al worktree de integración. Se verificaron las huellas aprobadas antes de implementar. El seguimiento de tareas se actualizó después de ejecutar las comprobaciones.
- Apply y Verify: C01–C02 cubiertos por pruebas HTTP de métodos, parámetros, publicación y modalidad. C03–C05 cubiertos por pruebas de extremos, vigencia, 0 escrituras, instantánea WAL/DELETE, saneamiento, 503 por lectura/corrupción y distinción entre día acreditado vacío e indeterminado. El caso compatible con D2 se probó usando un puerto inyectado. C06 cubierto por respuestas reales 200/400/404/405/500/503, contratos de RF08 con y sin la capacidad habilitada y ejecución de Try it out en Swagger.
- TypeScript 5.9.3 y regresión con node:test conformes. La regresión npm contabilizó 1.707 casos aprobados, 0 fallidos y 4 omitidos con Node 24.14.0 y npm 11.9.0. Se comprobó el proxy de mismo origen y se exportaron el contrato servido y los ejemplos reales al contexto local. Las mediciones se reservan para la base final.

## Registro histórico de Propose R1

- Estado metodológico: **Propuesta (`Propose R1` — Validada técnicamente; pendiente de revisión y aprobación humana)**
- Revisión de artefactos: pendiente de revisión humana sobre las huellas SHA-256 de `Propose R1` registradas abajo (preparada sobre `HEAD` `4d28f575fa9edb925d91d8b137c172fabee67c18`, proyectada para ejecutarse tras incorporar la base común `f01f7aa2d6e623bb0a40af1683c5d02e826a8b52` y el commit aislado de `G7-F13`)
- Validación técnica: `openspec validate "consultar-disponibilidad-publica-cancha-demo" --strict --no-interactive` (`valid`), `openspec validate --all --strict --no-interactive` (`12 passed, 0 failed`) y `./scripts/check-sdd.ps1` conforme, 29/11/2026 `America/Lima`
- Aprobación Apply: **pendiente (prohibido iniciar `Apply` hasta contar con: (1) aceptación e integración de `G7-F13` sobre `f01f7aa`, (2) aprobación humana explícita de `Propose R1` sobre estas huellas y (3) autorización independiente de `Apply`)**
- Evidencia del responsable: mandato `UrbanPulse — Cierre Sprint 02 / Línea de desarrollo funcional` (29/11/2026, `America/Lima`), que ordena preparar esta propuesta OpenSpec antes de solicitar autorización de implementación
- Verify limpio: pendiente (sin código implementado en fase `Propose`)
- Selección/staging y commit: sin autorización
- Push/PR: sin autorización separada
- Sync: pendiente de revisión de destinos
- Cierre/Archive: pendiente del responsable

### Huellas históricas (Propose R1)

| Artefacto (`Propose R1`) | SHA-256 |
|---|---|
| [proposal.md](proposal.md) | `b729c094fc8343b72ddfdb37c3f6769dde9d337447026c1095297b3af28a8b82` |
| [spec.md](specs/consulta-publica-disponibilidad-cancha/spec.md) | `0a1e1680b1b402fdd3bbd5b15f6b5be47cd4c043a8649222e9b8ac8624b46031` |
| [design.md](design.md) | `3282c293008dd2dbacfdb37394a2599eb91fb3bb4cf7aa048077debbe7b9548f` |
| [tasks.md](tasks.md) | `0c4c3a656c711bf38c929e610ee2807d7ae6b0b3358580216cedcb8246b8a98d` |
| [.openspec.yaml](.openspec.yaml) | `8b9ca21166cdd3c46632a2940df3f168401ed9ca6c4739046c69727cb80aad68` |

### Historial de R1

- 29/11/2026 (`America/Lima`): Creación mediante `openspec new change "consultar-disponibilidad-publica-cancha-demo"` y redacción de `Propose R1` (`proposal.md`, `specs/consulta-publica-disponibilidad-cancha/spec.md` con `C01`–`C06` y `16` escenarios `WHEN`/`THEN`, `design.md` y `tasks.md` con `0/7` tareas completadas). Se preservan abiertos `PC-04`, `P04-05`, `PC-05`, `PC-11`, `RF13` y `ADR-012`, y no se modifica ningún archivo de `backend/`, `package.json`, `package-lock.json` ni las `9` rutas verificadas de `G7-F13`.

## Verificación final en la base consolidada

OpenSpec muestra `all_done` y 7/7 tareas. La validación estricta del change y la global (16/16 en este worktree) pasaron. `check-sdd.ps1`, enlaces relativos, `git diff --check` e índice vacío, conformes. PC-04, P04-05, PC-05, PC-11, RF13 y ADR-012 conservan su estado. Los artefactos permanecen en el worktree local para revisión Git.

## Aceptación técnica y autorización de staging

- 30/11/2026 (America/Lima). El responsable emitió el dictamen **CONFORME CON OBSERVACIONES** en «UrbanPulse — Backend R2 / Aceptación técnica y staging». Aceptó Apply, Tests y Verify, las siete tareas, la cobertura C01–C06 y las limitaciones explícitas de disponibilidad sintética.
- Autorizó staging selectivo de R2 en `codex/sprint02-backend-integracion` sobre `417a931bcf49847f419041af87939c0ad3f2055f`. Quedan fuera de esta autorización commit, Sync, Archive y push.

- 30/11/2026 (America/Lima). El responsable autorizó el cierre humano, Sync, Archive y commit documental en «URBANPULSE — BACKEND-PANEL-R1-APPROVE-AND-APPLY». Commit técnico: 31887cd2ec905613fb7c8d918509f0aa76c9844d. Se sincronizaron C01–C06 y se ajustaron únicamente enlaces relativos en los artefactos archivados.
