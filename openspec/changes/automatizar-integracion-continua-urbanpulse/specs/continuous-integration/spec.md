# Spec Delta

## Purpose

Establece validaciones reproducibles y de mínimo privilegio para que las revisiones de UrbanPulse acrediten el commit probado, backend, frontend, OpenSpec y dependencias sin desplegar la aplicación.

## ADDED Requirements

### Requirement: Identidad del código probado
Cada ejecución SHALL registrar `PR_HEAD_SHA`, `PR_BASE_SHA`, `TESTED_SHA`, `COMPARISON_BASE_SHA`, `GITHUB_RUN_ID` y `GITHUB_RUN_ATTEMPT`. El checkout ejecutado SHALL corresponder exactamente a `TESTED_SHA`, comprobado contra `git rev-parse HEAD`; la base para detectar cambios SHALL derivarse del tipo de evento y los artefactos SHALL conservar la identidad.

#### Scenario: Pull Request sobre commit de integración
- **WHEN** CI se dispara para un Pull Request
- **THEN** registra `PR_HEAD_SHA`/`PR_BASE_SHA`, define `COMPARISON_BASE_SHA=PR_BASE_SHA` y obtiene el diff de cambios del base al head del PR; `TESTED_SHA` es el SHA de merge del evento probado por Actions, se comprueba contra el HEAD real y se distingue del head/base y del run/attempt.

#### Scenario: Ejecución no asociada a Pull Request
- **WHEN** CI se dispara por push u otro evento autorizado
- **THEN** define `TESTED_SHA` desde el SHA del evento y `COMPARISON_BASE_SHA` desde `before`; representa SHA PR como ausentes y verifica el commit probado. Si `before` es el SHA cero, declara la base no disponible y ejecuta validación completa, sin sustituirla por una referencia remota móvil.

### Requirement: Verify local y remoto separados
Apply, Verify local, autorización Git, publicación de rama, Verify remoto y acreditación/integración SHALL ser fases distinguibles. CI SHALL NOT presentar una validación local como ejecución de GitHub Actions ni realizar staging, commit, push, Sync, Archive o despliegue automáticamente.

#### Scenario: Validación local previa
- **WHEN** Apply se completa en un worktree
- **THEN** las pruebas y Verify local quedan identificados como evidencia local y preceden la revisión Git y cualquier autorización separada para staging/commit.

#### Scenario: Verificación remota de rama publicada
- **WHEN** existe autorización independiente para publicar la rama revisada
- **THEN** GitHub Actions ejecuta Verify remoto sobre el SHA del evento y su resultado se revisa antes de acreditar/integrar; la ejecución no publica ni despliega por sí misma.

### Requirement: Suite backend y cobertura con evidencia
CI SHALL instalar backend desde el lockfile en `ubuntu-24.04` con Node `24.22.3` y npm `11.19.1`, registrar Node, npm, OpenSSL efectivo (`process.versions.openssl`), SQLite efectivo (`process.versions.sqlite`), SO/arquitectura e identidad Git, y ejecutar una sola vez la suite completa mediante cobertura HTML/LCOV. La evidencia SHALL indicar estado completo/parcial, resultado y salida de pruebas.

#### Scenario: Acreditación backend
- **WHEN** CI ejecuta `npm run coverage`
- **THEN** TypeScript y la suite se ejecutan una vez bajo cobertura en el runner ratificado, y HTML, LCOV, `run.json`, TAP o reporte estructurado y metadatos (incluidos SQLite/OpenSSL) quedan vinculados a SHA/run/attempt.

#### Scenario: Fallo antes de cobertura
- **WHEN** instalación, compilación o validación del inventario falla antes de que el script escriba reportes
- **THEN** CI conserva metadatos del fallo como evidencia parcial y no presenta reportes antiguos como salida de esa ejecución.

### Requirement: Cuatro pruebas SEC-02 acreditadas individualmente
En Linux, CI SHALL comprobar el resultado individual de cada prueba SEC-02 mediante TAP o reporte estructurado; el código de salida global por sí solo SHALL NOT acreditar los casos.

#### Scenario: Conteo SEC-02 Linux
- **WHEN** se ejecutan los casos de enlace simbólico válido interno, enlace roto, enlace válido externo y enlace roto usado como ancestro
- **THEN** el reporte identifica los cuatro casos con 4 aprobadas, 0 omitidas y 0 fallidas; cualquier falta, skip, fallo o reporte incompleto falla el gate, sin alterar guardas ni pruebas.

### Requirement: Validación frontend y fronteras
CI SHALL instalar frontend desde su lockfile, comprobar tipos, ejecutar el verificador de fronteras/ciclos y construir la aplicación.

#### Scenario: Frontend conforme
- **WHEN** pasan typecheck, `check:boundaries` y build
- **THEN** el job informa cero ciclos y cero violaciones y asocia el resultado al `TESTED_SHA` del run.

### Requirement: Auditorías y contrato de excepciones
CI SHALL ejecutar las auditorías completa y `--omit=dev` para cada paquete y consumir el contrato candidato de SEC01. SHALL clasificar hallazgos como Remediado, Excepción temporal aprobada, Excepción vencida, Nuevo/no autorizado o Error técnico; SHALL NOT aplicar supresiones globales.

#### Scenario: Hallazgo remediado
- **WHEN** una auditoría exitosa ya no reporta el aviso aplicable
- **THEN** el resultado se registra como Remediado con paquete, árbol, SHA y ejecución.

#### Scenario: Excepción vigente y exacta
- **WHEN** un hallazgo coincide exactamente con aviso, paquete/versión, cadena y ambiente de un registro completo, aprobado independientemente y no vencido
- **THEN** se identifica como Excepción temporal aprobada, no como remediación, y conserva responsable, mitigaciones y vencimiento.

#### Scenario: Excepción vencida o fuera de alcance
- **WHEN** falta aprobación/campo, venció la fecha o el hallazgo no coincide con el alcance registrado
- **THEN** el gate falla como Excepción vencida o Nuevo/no autorizado; no se aplica una supresión automática.

#### Scenario: Hallazgo nuevo
- **WHEN** la auditoría exitosa encuentra un aviso no cubierto por un registro exacto y vigente
- **THEN** CI informa el aviso y falla el gate sin publicar secretos ni ocultar la cadena afectada.

#### Scenario: El autor del PR no aprueba su excepción
- **WHEN** un PR presenta o modifica una excepción cuyo aprobador coincide con el autor del PR
- **THEN** la excepción no se considera aprobada y el gate falla; si falta identidad verificable para la aprobación, el resultado también falla de forma cerrada.

#### Scenario: Error técnico de auditoría
- **WHEN** falla la conexión al registro, autenticación, resolución, comando o parseo y no existe resultado válido
- **THEN** CI informa Error técnico y falla como resultado desconocido; no lo reporta como cero vulnerabilidades.

### Requirement: Validación OpenSpec por cambios y ciclo de vida
CI SHALL detectar cambios nuevos/modificados, cambios en specs canónicas, resultados de Sync/Archive y eliminaciones en `openspec/`. SHALL validar estrictamente el alcance afectado y SHALL NOT ejecutar Sync ni Archive.

#### Scenario: Change nuevo o modificado
- **WHEN** el diff agrega o modifica un change activo
- **THEN** CI valida estrictamente cada change afectado y falla si el CLI o la validación falla.

#### Scenario: Spec canónica o resultado de Sync
- **WHEN** el diff modifica `openspec/specs/` como resultado de Sync u otro cambio autorizado
- **THEN** CI valida las specs afectadas y los changes relacionados, informa el diff de resultado y no ejecuta Sync.

#### Scenario: Resultado de Archive
- **WHEN** el diff mueve un change a `openspec/changes/archive/`
- **THEN** CI comprueba el resultado archivado y la integridad de sus tareas mediante validación disponible, sin ejecutar Archive ni omitir la revisión humana.

#### Scenario: Eliminación OpenSpec inesperada
- **WHEN** el diff elimina un change, spec o artefacto sin un resultado de Archive coherente y verificable
- **THEN** CI falla y enumera las rutas eliminadas; no las restaura ni las ignora automáticamente.

#### Scenario: Hallazgo N04 preexistente
- **WHEN** la validación identifica el N04 ya presente en `formalizar-contratos-confirmacion-mvp` tanto en base como en la revisión
- **THEN** lo etiqueta como antecedente preexistente, lo distingue de una regresión nueva y lo reporta sin suprimirlo, autoexcepcionarlo ni modificar el change histórico.

#### Scenario: Regresión o error del validador
- **WHEN** aparece un hallazgo nuevo, una validación estricta falla o el CLI no puede producir un resultado interpretable
- **THEN** el gate falla explícitamente; la ausencia de reporte válido no se interpreta como éxito.

### Requirement: Evidencias íntegras y limitadas a una ejecución
Los artefactos SHALL identificar SHA probado, PR head/base cuando apliquen, base de comparación, run ID/attempt, resultado, estado completo/parcial y versiones del entorno. Solo SHALL publicarse evidencia generada por esa ejecución y la retención inicial SHALL ser 14 días.

#### Scenario: Artefactos de ejecución actual
- **WHEN** finaliza un job
- **THEN** HTML, LCOV, TAP/reporte, `run.json`, metadata runtime y auditorías saneadas llevan identidad coincidente y un nombre único por paquete/SHA/run/attempt.

#### Scenario: Auditoría saneada
- **WHEN** se preservan resultados npm audit
- **THEN** el artefacto conserva estado y hallazgos necesarios para revisión, elimina credenciales/valores sensibles y no convierte saneamiento en omisión de hallazgos.

#### Scenario: Artefacto ausente o parcial
- **WHEN** un job falla antes de producir parte de la evidencia
- **THEN** se marca estado parcial, se preservan solo los archivos de ese run y no se carga un artefacto de otra ejecución para aparentar completitud.

### Requirement: Cobertura histórica no fija umbrales
CI SHALL conservar los resultados históricos como referencia y SHALL NOT imponer umbrales definitivos hasta reejecutar cobertura con toolchain ratificado y obtener aprobación humana.

#### Scenario: Umbral aún no ratificado
- **WHEN** el baseline Linux bajo Node/npm ratificados aún no ha sido revisado
- **THEN** CI reporta cobertura sin presentarla como nueva acreditación ni como gate aprobado.

### Requirement: Privilegios mínimos, secretos y acciones inmutables
Los workflows de PR SHALL tener solo permisos de lectura, SHALL NOT recibir secretos de despliegue y SHALL ejecutar un escaneo de secretos sin revelar valores. Toda acción externa SHALL fijarse a un SHA completo revisado.

#### Scenario: Pull Request sin privilegios de escritura
- **WHEN** CI se ejecuta para un Pull Request
- **THEN** dispone solo de permisos de lectura, no recibe secretos de despliegue ni token OIDC y no puede escribir en el repositorio.

#### Scenario: Secreto detectado
- **WHEN** el escáner detecta un secreto en el alcance revisado
- **THEN** CI falla sin imprimir el valor; la salida saneada conserva suficiente referencia para remediarlo.

#### Scenario: Acción externa
- **WHEN** un workflow usa una acción de terceros
- **THEN** la referencia queda fijada a un SHA completo y no a una etiqueta móvil.

### Requirement: Caché y cancelación controladas
CI SHALL cachear únicamente descargas npm con claves separadas derivadas del lockfile de cada paquete. La cancelación automática SHALL limitarse a ejecuciones supersedidas del mismo Pull Request.

#### Scenario: Lockfile modificado
- **WHEN** cambia un lockfile de paquete
- **THEN** su clave de caché cambia o se invalida y `npm ci` reproduce el lockfile actualizado.

#### Scenario: Ejecución supersedida
- **WHEN** un commit nuevo reemplaza una ejecución pendiente del mismo Pull Request
- **THEN** puede cancelarse esa ejecución redundante sin cancelar runs independientes de ramas protegidas.
