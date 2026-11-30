# Revisión del change

- Estado metodológico: R1 aprobada por el responsable. Apply autorizado con Verify y cierre condicionados.
- Revisión de artefactos: R1 sobre el commit local y publicado `14af0d8f7dc9c370472976d2702d5fd047489345`.
- Evidencia del responsable: aprobó el 2026-11-30, America/Lima, el alcance de las siete huellas cotejadas y autorizó Apply, Verify, staging, commit, Sync, Archive y publicación de la rama independiente, sujetos a los criterios de aceptación.
- Aprobación Apply: autorizada sobre las huellas de esta R1 y el alcance de [diseño](design.md).
- Verify limpio: conforme. H02 y O01 acreditados para el registro privado.
- Selección/staging y commit: autorizados tras Verify conforme.
- Push/PR: push condicionado exclusivamente a la rama independiente.
- Sync: autorizado tras Verify e implementación confirmada para las tres capacidades del Propose.
- Cierre/Archive: autorizado tras H02, O01 y Verify conformes.

## Huellas SHA-256 de R1

| Artefacto sujeto a aprobación | SHA-256 |
| --- | --- |
| `.openspec.yaml` | `4fc0a5c3b9228bd9c5b1f2e271155536a96ee14296299e2371dea615497a02e2` |
| `design.md` | `014810648eab43bb08b5944a06837efb0067db8b9215a895b61adb8aa5abd2be` |
| `proposal.md` | `4d8661e5b5c237ff753478f853a24c7258b4cc94dd0babdd11c34a38b37c548f` |
| `specs/documentacion-api-demo/spec.md` | `55058fce5da67badd83f65702dd55880891d7776a27b095eef6d74aab2695230` |
| `specs/identidad-autorizacion-propietario-rf08/spec.md` | `66fd72e819ca8dabd3b5565bb8acdefce351f7326ffe87a9dac23089c0c5cdd0` |
| `specs/registro-privado-establecimiento-demo/spec.md` | `58d469e7460317b5854f8a86e2474233391335ad987266efe59181d39482ab9b` |
| `tasks.md` | `c96d2d02243afe07cdff37a52309d1ca5365fa682fc4a9b2c588490f75608dc7` |

## Validación técnica

El 2026-11-30, America/Lima, la validación estricta de `registrar-establecimiento-propietario-demo` pasó. La global obtuvo 11 aprobados y 0 fallos. `check-sdd.ps1` y `git diff --check` pasaron. N04 conserva su aviso informativo previo. Las nueve tareas están pendientes. El cierre de R2 conserva su Verify aceptado. Esta entrega es documental y no acredita implementación ni nuevas pruebas de producto.

## Verify consolidado de Apply

El 2026-11-30, America/Lima, se verificó la implementación con Node 24.22.3, npm 11.19.1 y TZ=UTC en una copia temporal. La compilación TypeScript pasó. El lockfile coincide con la copia probada (SHA-256 `589a3f77c2ede1112b769fc1d478eadaaac1918119c3ce011b6999f223d4d170`). Se ejecutaron las dos suites nuevas de registro (9 aprobadas), la suite RF08 de identidad y autorización (18 aprobadas) y el backend completo (1.237 aprobadas, 0 fallos, 4 omisiones de enlaces simbólicos preexistentes en Windows). Las nueve pruebas nuevas explican la diferencia frente a las 1.228 aprobaciones de referencia.

- H02. Se ejecutaron los cuatro casos de SQLite antes de habilitar la mutación real. Una conexión observadora confirmó alta y vínculo juntos, rechazo del participante externo antes de preparar escrituras, rollback ante fallo de asignación o confirmación, y cierre seguro ante rollback fallido (H01). Las pruebas verifican el resultado persistido y la ausencia de huérfanos.
- R01–R11. El registro reutiliza la identidad y elegibilidad efectivas de Usuarios y deriva la titularidad en el servidor. La cobertura incluye denegaciones, validación, colisión y fallo saneado, además de la exclusión del borrador del catálogo y ficha. El operador local conserva el alcance sintético de R2.
- O01. En Chrome, Swagger UI ejecutó el endpoint real con Authorize y Execute. Se observaron 201 con propietario, 400 por campo protegido, 401 sin credencial y con credencial inválida, y 403 con un cliente. Se comprobó el estado mostrado y el HTTP de red, una sola fila de borrador y su vínculo, la ausencia del bearer en fragmentos y almacenamiento del navegador, y la revocación de ambas credenciales emitidas. No se guardaron tokens, capturas ni trazas de red.
- OpenSpec estricto del change y global (11/11), check-sdd.ps1 y git diff --check conformes. Se mantienen el aviso informativo ajeno N04 y PC-11 abierto. Las superficies compartidas son README, tsconfig, composición HTTP, OpenAPI y Swagger. Antigravity y G7-F13 se preservaron.
- Se completaron 9/9 tareas. SHA-256 de tasks.md con las casillas completadas: `26d78f296173302c6f96f626aec97b4ebd8afabb5d21dc4f496170cbd21755f9`. La huella aprobada de la versión pendiente se conserva en la tabla y se recupera invirtiendo únicamente las nueve casillas.

## Historial

- 2026-11-30, America/Lima. Propose R1 preparado después del Sync y Archive de R2. H02 se incorpora al diseño del alta y O01 a su verificación futura. La aprobación humana debe abarcar el contrato REST y campos, la autoridad del vínculo, el puerto transaccional y la composición y evidencia de la demo. PC-11 sigue abierto.
