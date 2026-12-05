# Design

## Context

Véase `proposal.md` para la motivación. No existe `.github/workflows/`. Backend declara Node `24.22.3` y npm `11.19.1`; frontend tiene scripts `typecheck`, `check:boundaries` y `build`.

`backend/scripts/run-tests.mjs` ejecuta TypeScript y la suite completa una vez bajo c8, comprueba el inventario de pruebas compiladas, crea un directorio de evidencia nuevo fuera del checkout y genera HTML, `lcov.info` y `run.json` en modo c8. `run.json` incluye modo, Node, npm cuando se identifica por el user-agent, plataforma, arquitectura, zona horaria, HEAD, fecha, inventario de pruebas, versión de c8 y exit code. El script no registra `process.versions.sqlite`, PR head/base, GitHub run ID/attempt ni persiste TAP. El reporter TAP se hereda en stdout; el resumen de c8 también se emite en consola. Un fallo antes de crear/escribir el informe puede dejar sin reporte c8 o `run.json`.

Las cuatro pruebas SEC-02 omitidas en Windows son identificables por sus nombres TAP. N04 ya fue informado como antecedente en `formalizar-contratos-confirmacion-mvp`: el delta declara ADDED un requisito que existe en la spec canónica. Esta revisión no altera ese expediente ni presupone que su hallazgo esté aprobado.

Como antecedente comunicado, M08-R1 cerró localmente en HEAD `4088347338da9cae55a89cb4ddd92b190a7259f1`, tree `9e108b4fd061c4f9d89f93d0353d746519574450`, con 24/24 en M08, OpenSpec strict 42/42 y 11/11 tareas archivadas. La regresión general reportada fue 1807 casos: 1795 aprobados, 8 fallos de inicialización OpenSSL y 4 omitidos; una repetición HTTPS separada aprobó 17/17. Se preservan como dos ejecuciones distintas; no se repiten ni se combinan con evidencia F02. M08 no se considera integrado antes de la integración autorizada con CF01. También se reportaron siete enlaces relativos desplazados por Archive; son antecedente y no se corrigen en Changes ajenos.

## Goals / Non-Goals

**Goals:**

- Acreditar el SHA que realmente se probó, el intento de Actions y los resultados de esa ejecución.
- Separar evidencia local, remota e integración autorizada.
- Comprobar cuatro casos SEC-02 individualmente y adjuntar la evidencia que el script no guarda.
- Integrar auditorías mediante el contrato candidato SEC01, validar OpenSpec por diff y conservar resultados saneados.

**Non-Goals:**

- Crear workflows, cambiar scripts/manifiestos/lockfiles, instalar herramientas, ejecutar CI o desplegar durante Propose.
- Ejecutar Sync/Archive desde CI, cambiar `AGENTS.md`, resolver N04 en su change histórico o aprobar automáticamente avisos de base.
- Seleccionar versiones SQLite/esquema global, modificar migraciones o revalidar CF01/M08 ahora.

## Decisions

### 1. Identidad y fases de verificación

Para `pull_request`, registrar `PR_HEAD_SHA` y `PR_BASE_SHA` desde el payload, definir `COMPARISON_BASE_SHA=PR_BASE_SHA` y usar `PR_BASE_SHA...PR_HEAD_SHA` para el inventario del cambio. `TESTED_SHA` será el `github.sha`/merge commit que Actions prueba; hacer checkout de ese SHA exacto y comprobar que `git rev-parse HEAD == TESTED_SHA`. Así se prueba la combinación propuesta con su base y se distingue el diff del SHA probado. Para `push`, `TESTED_SHA` será el SHA del evento y `COMPARISON_BASE_SHA` será el `before` del mismo evento; comparar ese SHA con el probado. Si `before` es el SHA cero, declarar base no disponible y ejecutar validación completa, sin sustituirla por una referencia remota móvil. Los campos PR quedan ausentes. Registrar siempre `GITHUB_RUN_ID` y `GITHUB_RUN_ATTEMPT`; no aceptar SHA arbitrarios como autoridad.

Las fases permanecen separadas: (1) Apply aprobado; (2) pruebas y Verify local; (3) revisión Git y autorización explícita de staging/commit; (4) autorización separada de publicar la rama; (5) Verify remoto observado en GitHub Actions sobre `TESTED_SHA`; (6) acreditación e integración tras revisión humana. CI no hace Git, Sync, Archive ni despliegue. Esta secuencia conserva las puertas de `AGENTS.md`/`SDD.md`; evidencia local no se etiqueta como GitHub Actions.

### 2. Backend, SEC-02 y salidas de prueba

Ejecutar jobs backend/frontend paralelos en `ubuntu-24.04`, con Node `24.22.3`, npm `11.19.1` y `npm ci`. Ejecutar una sola vez `npm run coverage`, no `npm test` más cobertura. Los outputs propios del script son HTML, LCOV y `run.json` si la ejecución alcanza la escritura del reporte. TAP y texto de c8 van a stdout; no hay `tap` persistido ni metadata de SQLite, OpenSSL o IDs de Actions en `run.json`.

El workflow capturará la salida propia del job en un archivo nuevo de evidencia y obtendrá de ella TAP/reporte estructurado verificable; no llamará a ese log “TAP” a menos que contenga y valide únicamente el reporte TAP. Debe identificar los cuatro casos SEC-02 por nombre/ID y comprobar 4 pass, 0 skip, 0 fail además del exit code global. Falta, skip, fallo, TAP no parseable o resultado incompleto bloquea el gate. No se modifican pruebas ni guardas.

Un paso de metadata separado registra `process.versions.sqlite`, `process.versions.openssl`, Node, npm, Linux/arquitectura, `PR_HEAD_SHA`, `PR_BASE_SHA`, `COMPARISON_BASE_SHA`, `TESTED_SHA`, run ID/attempt, resultado y estado completo/parcial. La metadata debe emitirse incluso en fallos previos a cobertura; los reportes que no existan se marcan ausentes, nunca se recuperan de otro run. Se conserva `URBANPULSE_EVIDENCE_DIR` fuera del checkout. Si también se registra la versión del ejecutable OpenSSL del sistema, será diagnóstica y no sustituirá la versión efectiva del runtime Node.

### 3. Frontend y contratos

Los jobs backend y frontend corren paralelos en Linux con toolchain fijado y `npm ci`. Frontend ejecuta `typecheck`, `check:boundaries` y `build`. La suite backend ya cubre OpenAPI/correspondencia; no duplicar esas pruebas en otro comando.

### 4. Auditorías y contrato SEC01

F02 consume el contrato candidato de SEC01 con los campos `advisory_ids`, `package`, `version`, `dependency_chain`, `environment`, `exposure`, `mitigations`, `responsible`, `approval` (`approver`, `date`, `reference`) y `expires_at` UTC. La aceptación del formato y su mecanismo operativo siguen sujetos a revisión.

Para toda excepción nueva o modificada en un PR, comparar el principal de aprobación con la identidad del autor del PR. Si coinciden, o si no se puede verificar la identidad del aprobador/autor, el resultado es no conforme. Un push sin contexto de PR no autoriza una excepción nueva: requiere referencia de aprobación verificable y evidencia independiente; si no está disponible, falla cerrado.

Clasificación:

- **Remediado:** auditoría exitosa y aviso ausente para la resolución aplicable.
- **Excepción temporal aprobada:** registro completo, aprobación verificable, alcance exacto de aviso/paquete/versión/cadena/ambiente y vencimiento futuro.
- **Excepción vencida:** fecha transcurrida.
- **Nuevo/no autorizado:** hallazgo sin excepción o registro incompleto/fuera de alcance.
- **Error técnico:** registro npm no disponible, autenticación/red/comando/JSON fallido; resultado desconocido y job rojo, nunca “sin vulnerabilidades”.

Ejecutar auditoría completa y `--omit=dev` para ambos paquetes. Capturar JSON de cada ejecución en archivo propio, validar exit/schema y sanear datos sensibles sin quitar avisos o cadenas necesarias. No usar `npm audit fix`, allowlist global ni convertir el resultado `--omit=dev` en garantía integral.

### 5. OpenSpec, Sync, Archive y antecedentes

Inventariar rutas agregadas, modificadas, renombradas y eliminadas usando la base propia del evento: `PR_BASE_SHA...PR_HEAD_SHA` para el diff de un PR y `before→TESTED_SHA` para push. Los tests del PR se ejecutan sobre `TESTED_SHA` (merge commit), que se conserva por separado de la base y del head:

- Cada change activo nuevo/modificado se valida en modo estricto.
- Si se modifican specs canónicas, se valida el conjunto de specs y el cambio/resultado relacionado.
- Un Sync se reconoce por cambios canónicos ya presentes en el diff; CI valida el resultado, pero no ejecuta Sync.
- Un movimiento a `openspec/changes/archive/` se comprueba con la validación de archivados (`openspec validate --archived`) y las specs afectadas; CI no ejecuta Archive.
- Una eliminación sin resultado de Archive coherente falla. El error del CLI o la ausencia de reporte válido falla explícitamente.

Para distinguir regresión de antecedente, comparar hallazgos del alcance aplicable en la base correcta del evento y en la revisión; informar hallazgos idénticos como preexistentes y los nuevos como regresiones. Esa etiqueta no es una excepción automática. N04 se reporta explícitamente cuando esté dentro del alcance validado; no se modifica `formalizar-contratos-confirmacion-mvp`. Una falla estricta del change tocado continúa fallando; cualquier política general para permitir hallazgos heredados requiere decisión humana.

### 6. Evidencias, saneamiento y retención

Separar artefactos de cobertura (`index.html`, `lcov.info`, `run.json`) de capturas añadidas por CI: salida TAP/estructurada, metadata de runtime/GitHub y auditorías saneadas. `run.json` no se reescribe para simular los campos ausentes. Toda evidencia incluye `TESTED_SHA`, PR SHA cuando aplique, run ID/attempt, resultado, estado completo/parcial y versiones.

Usar directorio temporal nuevo por job y nombres de artefacto con paquete, SHA, run ID y attempt. Subir solo archivos producidos por ese run, incluso como evidencia parcial ante fallo; no usar caché para artefactos ni recuperar reportes anteriores. La retención inicial es 14 días. Publicar sin secretos, bases de datos, checkout completo ni datos no autorizados.

### 7. Permisos, concurrencia y coordinación

PR usa permisos mínimos de lectura y no recibe secretos de despliegue, `id-token` ni permisos de escritura. Todas las acciones externas se fijan por SHA completo; las versiones/SHA concretos y el escáner se registran y revisan al implementar. El escaneo de secretos cubre el alcance acordado del PR/historial y falla sin imprimir valores. Cachear únicamente descargas npm con claves separadas derivadas de cada lockfile; no cachear reportes ni `node_modules`. Cancelar solo runs supersedidos del mismo PR; no cancelar verificaciones independientes protegidas.

### Archivos auxiliares mínimos propuestos

- `.github/workflows/ci.yml`: orquesta los dos jobs y sus permisos, eventos, artefactos y gates.
- `.github/scripts/validate-openspec-diff.mjs`: compara base/head o before/tested, detecta cambios y eliminaciones, ejecuta validaciones por alcance y clasifica hallazgos heredados.
- `.github/scripts/verify-sec02-report.mjs`: lee TAP/reporte capturado y comprueba los cuatro casos individualmente sin repetir la suite.
- `.github/scripts/evaluate-npm-audit.mjs`: clasifica outputs audit, aplica el contrato exacto de excepciones, rechaza errores técnicos y produce reporte saneado.
- `.github/security/dependency-exceptions.json`: registro versionado del contrato; comienza vacío y solo incorpora excepciones aprobadas independientemente.

La metadata de runtime/GitHub puede generarse desde el workflow con Node fijado; no requiere un helper adicional ni cambios en `backend/scripts/run-tests.mjs`. Ningún auxiliar se crea durante esta corrección documental.

CF01 ha presentado, según información de coordinación suministrada, una propuesta R1 de acreditación espacial por establecimiento, ocupaciones prospectivas con historial, agenda informativa M04-R2, escrituras condicionadas a OBS01, coordinador SQLite y operaciones privadas. CF01 Apply sigue pendiente. No verificar ni modificar su worktree en F02. Coordinar con CF01/M08, antes de Apply, contratos OpenAPI/HTTPS, permisos, puertos, scripts y cambios integrados. Si cambian esquema o escritores SQLite, exigir nueva acreditación OBS01; esta propuesta no asigna versión SQLite ni migraciones y no bloquea Propose.

## Risks / Trade-offs

- [SHA de PR confundido con SHA probado] → verificar checkout contra `TESTED_SHA` y conservar PR head/base por separado.
- [Reporter devuelve código 0 pero omite SEC-02] → validar cada prueba y conteo explícito, no solo el exit code.
- [Auditoría falla por indisponibilidad] → clasificar error técnico y fallar con resultado desconocido.
- [N04 se interpreta como regresión nueva o se suprime] → comparación base/revisión visible; no modificar historial ni aprobar excepción automática.
- [Archivos viejos se adjuntan al run] → directorio nuevo por ejecución e identidad completa en nombres/metadata.
- [Dependencias/contratos CF01-M08 cambian durante Apply] → revalidar contra base integrada y los contratos actuales antes de considerar el gate completo.

## Migration Plan

1. Apply solo tras aprobación humana; primero acordar SHA, toolchain, acciones y contrato de excepción.
2. Integrar auditorías después de lockfiles SEC01 aprobados; no editar lockfiles desde F02.
3. Probar localmente, completar Verify local y revisión Git; staging/commit y publicación requieren autorizaciones separadas.
4. Observar Verify remoto en Actions tras publicar la rama autorizada; luego revisar evidencia para acreditación/integración.
5. No habilitar CD. Si falla, corregir mediante nueva revisión aprobada, sin alterar scripts/pruebas para forzar éxito.

## Open Questions

- Confirmar eventos y ramas cubiertos sin incluir `pull_request_target`; fijar SHAs completos de acciones y versiones/checksum de herramientas.
- Ratificar cómo presentar/verificar el contrato de excepción y quién puede aprobarlo; conservar la política de no supresiones globales.
- Resolver la política de gate para hallazgos OpenSpec heredados como N04: se reportan y no se suprimen automáticamente.
- Definir durante Apply la identidad verificable del aprobador independiente y los SHA/versiones concretos de acciones y escáner; si no se pueden acreditar, el gate falla cerrado.
- Revisar permisos de acceso a artefactos y la implementación del saneamiento sin alterar hallazgos.
