# Proposal

## Why

El repositorio no tiene workflows GitHub Actions y la evidencia histórica de cobertura se obtuvo con Node `24.14.0`/npm `11.9.0`, no como acreditación Linux del toolchain ratificado. CI necesita identificar inequívocamente el commit probado, separar las verificaciones locales y remotas, y publicar evidencias propias de cada ejecución sin despliegue.

## What Changes

- Diseñar CI en `ubuntu-24.04` con Node `24.22.3`/npm `11.19.1`, jobs backend/frontend paralelos y SHA efectivo verificable.
- Registrar `PR_HEAD_SHA`, `PR_BASE_SHA`, `TESTED_SHA`, base de comparación, `GITHUB_RUN_ID` y `GITHUB_RUN_ATTEMPT`; distinguir bases de `pull_request` y `push` y asociar artefactos a la ejecución.
- Distinguir Apply, Verify local, autorización de staging/commit, publicación controlada, Verify remoto en Actions y acreditación/integración posterior.
- Mantener una única ejecución de la suite backend bajo `npm run coverage`, comprobar individualmente los cuatro casos SEC-02 y capturar la evidencia adicional que el script no persiste.
- Consumir el contrato candidato de excepciones de SEC01 para clasificar auditorías; impedir que el autor de un PR apruebe su propia excepción, sin supresiones globales ni éxito si el registro npm falla técnicamente.
- Validar por diff los changes OpenSpec, specs canónicas y resultados de Sync/Archive; distinguir hallazgos de base de nuevas regresiones y reportar N04 sin excepción automática.
- Restituir controles normativos de permisos mínimos, escaneo de secretos, acciones fijadas por SHA completo, caché npm por lockfile y cancelación limitada al mismo PR.
- Registrar SQLite y OpenSSL efectivos; publicar evidencias saneadas, de ejecución actual, con retención inicial de 14 días. Sin CD, despliegues automáticos ni secretos de despliegue en PR.

No crear workflows ni modificar scripts, manifiestos, lockfiles, código funcional, pruebas o especificaciones canónicas durante Propose.

## Capabilities

### New Capabilities

- `continuous-integration`: validaciones Linux reproducibles de backend, frontend, OpenSpec/OpenAPI y seguridad con identidad y evidencia vinculadas al SHA y a la ejecución.

### Modified Capabilities

Ninguna. CI valida capacidades existentes; no cambia el comportamiento de la aplicación.

## Impact

- Archivo futuro principal: `.github/workflows/ci.yml`, solo durante Apply aprobado.
- Auxiliares mínimos propuestos: `.github/scripts/validate-openspec-diff.mjs`, `.github/scripts/verify-sec02-report.mjs`, `.github/scripts/evaluate-npm-audit.mjs` y `.github/security/dependency-exceptions.json` (vacío hasta existir excepciones aprobadas). La metadata runtime puede generarse desde el workflow; no requiere cambiar `run-tests.mjs`.
- Consume `backend/package.json`/lockfile y `frontend/package.json`/lockfile sin modificarlos.
- `backend/scripts/run-tests.mjs` genera HTML, LCOV y `run.json`; TAP se emite a stdout, no se persiste, y `run.json` no contiene SQLite, OpenSSL ni IDs/intento de GitHub. F02 requerirá capturas/metadatos adicionales sin modificar el script.
- Frontend usa `npm ci`, `npm run typecheck`, `npm run check:boundaries` y `npm run build`.
- Baseline histórico conservado: 1807 pruebas, 1803 aprobadas, 0 fallidas, 4 omitidas, 173 suites; statements 88.01%, branches 86.70%, functions 91.37% y lines 88.01%. No es acreditación Linux ni umbral ratificado.
- Antecedente M08-R1 comunicado: cierre local en HEAD `4088347338da9cae55a89cb4ddd92b190a7259f1`, tree `9e108b4fd061c4f9d89f93d0353d746519574450`; ejecución general 1807 casos (1795 aprobados, 8 fallos de inicialización OpenSSL, 4 omitidos) y repetición HTTPS separada 17/17. Se conservan como ejecuciones distintas; no se repiten ni se presentan como evidencia F02/Linux. M08 no se considera integrado antes de su integración autorizada con CF01.
- Se incorpora como contexto de coordinación la propuesta R1 de CF01 sobre acreditación espacial, ocupaciones prospectivas, agenda M04-R2 informativa, escrituras condicionadas a OBS01, coordinador SQLite y seis operaciones privadas. CF01/M08 no se modifican ni bloquean Propose; F02 deberá revalidar contratos integrados posteriormente.
- No se habilitan Swagger público, registro, escrituras experimentales, solicitudes de evento, reservas ni pagos; no cambia el perfil DEMO.
