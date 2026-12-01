# Revisión del change

- Estado metodológico: R3 cerrado por el responsable con dictamen **CONFORME CON OBSERVACIONES**. Especificación sincronizada y change archivado.
- Base: Sprint 02 publicado `0690bbd3035717886c7e77b559678465b7e461b6`, rama `codex/disponibilidad-publica-cancha-r3`.
- Evidencia del responsable: «URBANPULSE — BACKEND-CANCHA-DISPONIBILIDAD-RESERVAS-ROADMAP» autoriza preparar Propose R1.
- «URBANPULSE — PUBLIC-COURT-AGENDA-R3-APPROVE-AND-APPLY» aprueba Apply, Tests y Verify de las cinco tareas para lectura sintética. Las cinco huellas coincidieron antes de Apply y se revisó el alcance funcional.
- El cierre autoriza el commit técnico y el documental, Sync de agenda R3 y Archive del change. Merge y push requieren autorización posterior.

## Huellas SHA-256 de Propose R1

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [proposal.md](proposal.md) | `28aa468ff825883c03109fd8ccfd5d0023f4351e9a7ebce6da2fb9dc14b31986` |
| [design.md](design.md) | `b9eb0e1795c59a1d7859934b472cb4187ec3e9058bc72fe1c6b4032078e11973` |
| [spec.md](specs/agenda-publica-cancha-r3/spec.md) | `a87a1ab125956b900acf7d9aaf83b941dece9c62a97ab3fdc53c8f5faaf7a066` |
| [tasks.md](tasks.md) | `2789301925e97a1a7ce3192438f41e90de2a5558fdfd3305b104f873448ee5c2` |

Las huellas corresponden a Propose R1 antes de Apply. La variación posterior de `tasks.md` registra las cinco tareas completadas.

## Verify del 01/12/2026

- TypeScript y pruebas dirigidas con Node 24.22.3 y npm 11.19.1. Pasaron 352 pruebas que abarcan R3 y regresión de disponibilidad. En `npm --prefix backend test` pasaron 1728, se omitieron cuatro por privilegios de enlaces simbólicos en Windows y hubo cero fallos.
- Swagger ejecutó la agenda con HTTP 200 y `Cache-Control: no-store`. Se comprobó correspondencia OpenAPI y HTTP en dos SQLite independientes, con fechas base 2026-12-10 y 2028-02-29. Se observaron los cinco estados, el cruce de medianoche, la revisión vacía y la configuración indeterminada.
- La demo R3 queda en el puerto 30211 con SQLite sintética externa. R2 conserva su contrato, incluida la interpretación del caso espacial insuficiente. La verificación WAL con dos conexiones acredita coherencia de lectura de la demo.

## Aceptación técnica del 01/12/2026

«URBANPULSE — PUBLIC-COURT-AGENDA-R3-TECHNICAL-ACCEPTANCE» acepta Apply, Tests y Verify con dictamen **CONFORME CON OBSERVACIONES**. Autoriza el staging selectivo de 18 archivos de backend y seis artefactos OpenSpec. Las 352 pruebas dirigidas y las 1728 pruebas de regresión aprobadas se registran como ejecuciones independientes.

- Los compromisos y las reservas de la demo son sintéticos.
- La consulta no garantiza ni retiene el horario.
- La confirmación real de reservas permanece pendiente.
- Las cuatro omisiones de la regresión corresponden a permisos para crear enlaces simbólicos en Windows.
- La comunicación mediante WebSocket y Socket.IO sigue fuera del alcance actual.
- La configuración operativa privada y sus escrituras quedan fuera de R3.

Durante el staging se normalizaron las líneas vacías al final de `approval.md`, `design.md`, `proposal.md`, `spec.md` y `tasks.md`. Las huellas anteriores identifican los artefactos originales de Propose R1.

## Cierre formal del 01/12/2026

«URBANPULSE — PUBLIC-COURT-AGENDA-R3-FORMAL-CLOSURE» aprueba los 24 archivos del staging, el commit técnico, Sync y Archive. Se conserva el dictamen **CONFORME CON OBSERVACIONES** y sus seis observaciones.

- Commit técnico `5889dca0aa069ff0295a64d0e147048091fc24d7`, padre `0690bbd3035717886c7e77b559678465b7e461b6`.
- Árbol técnico `ccd3a736111ae311244b6cbbcd27f638798beac8` y SHA-256 `21fc827f250074c2734486b956ba6c5c30a43957e74627d7a5c534ff27130a3e`, recomputado sobre los 348 bytes de `git cat-file tree`.
- Sync incorpora AG-01 a AG-04 en la [especificación principal](../../../specs/agenda-publica-cancha-r3/spec.md).
