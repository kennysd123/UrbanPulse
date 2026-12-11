# Tasks

## 1. Identidad, base y permisos

- [x] 1.1 Confirmar revisión R2 y aprobación humana explícita de Apply; registrar SHA de artefactos aprobados antes de implementar.
- [x] 1.2 Definir comparación para PR (`PR_BASE_SHA` contra el diff `PR_HEAD_SHA`) y push (`before` contra SHA del evento); si `before` es SHA cero, ejecutar validación completa y no usar una ref móvil.
- [x] 1.3 Registrar `PR_HEAD_SHA`, `PR_BASE_SHA`, `COMPARISON_BASE_SHA`, `TESTED_SHA`, run ID y attempt desde el evento; verificar checkout exacto y que `git rev-parse HEAD == TESTED_SHA`.
- [x] 1.4 Verificar por prueba que Verify local, autorización de Git, publicación autorizada y Verify remoto son fases distintas y que el workflow no hace staging/commit/push/Sync/Archive/CD.
- [x] 1.5 Crear `.github/workflows/ci.yml` y solo los auxiliares mínimos definidos en design —diff OpenSpec, parser SEC-02, evaluador audit/exception y registro de excepciones—; comprobar que no se modifica `run-tests.mjs` ni se añaden helpers de metadata redundantes.

## 2. Jobs backend y frontend

- [x] 2.1 Crear jobs paralelos en `ubuntu-24.04` con Node `24.22.3`, npm `11.19.1` y `npm ci`; comprobar versiones y lockfiles antes de las pruebas.
- [x] 2.2 Ejecutar `npm run coverage` una vez; comprobar ejecución completa de la suite y outputs HTML, LCOV y `run.json` generados por ese run.
- [x] 2.3 Capturar salida TAP/reporte estructurado de esa ejecución y comprobar por nombre los cuatro SEC-02: 4 aprobadas, 0 omitidas, 0 fallidas; verificar que exit code 0 sin reporte completo no pasa.
- [x] 2.4 Registrar `process.versions.sqlite` y `process.versions.openssl` (OpenSSL efectivo de Node), Node/npm, plataforma/arquitectura, SHA PR/base, SHA probado, run ID/attempt, estado completo/parcial y exit code; comprobar metadata incluso si falla antes de coverage.
- [x] 2.5 Crear job Linux frontend paralelo con `npm ci`, `typecheck`, `check:boundaries` y `build`; comprobar cero ciclos/violaciones y build válido.

## 3. Auditorías y excepciones SEC01

- [x] 3.1 Revisar el contrato candidato SEC01 y obtener ratificación humana antes del consumo operativo; verificar aprobador independiente para cada excepción nueva/modificada y que el gate cubra backend/frontend sin modificar manifiestos/lockfiles.
- [x] 3.2 Capturar por separado `npm audit` y `npm audit --omit=dev` de cada paquete; comprobar que una falla de red, registro, comando o parseo queda como error técnico y falla el job.
- [x] 3.3 Probar los estados Remediado y Excepción temporal aprobada con registros válidos de alcance exacto; verificar que ambos son distintos.
- [x] 3.4 Probar excepciones vencidas, incompletas, fuera de ambiente/cadena y hallazgos nuevos; confirmar que fallan sin supresiones globales.
- [x] 3.5 Sanear artefactos de auditoría y verificar que no se imprimen valores sensibles ni se eliminan hallazgos necesarios.

## 4. Validación OpenSpec

- [x] 4.1 Comparar `PR_BASE_SHA...PR_HEAD_SHA` en PR o `before→TESTED_SHA` en push y ejecutar validación estricta para cada change nuevo/modificado; comprobar fallo ante CLI inválido o error estructural.
- [x] 4.2 Cambiar una spec canónica en una rama de prueba autorizada y verificar que se valida la spec y su resultado/change relacionado, sin ejecutar Sync.
- [x] 4.3 Verificar la validación de resultado archivado mediante `openspec validate --archived`; comprobar que CI no ejecuta Archive.
- [x] 4.4 Introducir una eliminación OpenSpec no acompañada de Archive coherente en una prueba aislada y comprobar que CI falla y enumera la ruta.
- [x] 4.5 Verificar que N04 se etiqueta como preexistente solo si también existe en base, sigue visible y no queda suprimido ni autoaprobado; no editar el change histórico.
- [x] 4.6 Verificar que un hallazgo nuevo en comparación con base falla y se informa como regresión, separado de un antecedente.

## 5. Evidencias y concurrencia

- [x] 5.1 Generar metadata de runtime/GitHub adicional para los campos que `run.json` no registra; comprobar consistencia SHA/run/attempt entre archivos.
- [x] 5.2 Publicar HTML, LCOV, TAP/reporte estructurado, `run.json`, metadata y auditorías saneadas solo desde directorios creados por el run actual; comprobar nombres únicos.
- [x] 5.3 Simular fallo parcial antes y después de coverage y confirmar `complete/partial`, resultado y ausencia de artefactos antiguos o de otro intento.
- [x] 5.4 Configurar retención inicial ratificada de 14 días y verificar que no se cachean artefactos de evidencia ni `node_modules`.
- [x] 5.5 Configurar caché de descargas npm por lockfile y verificar invalidación al cambiarlo.
- [ ] 5.6 Probar cancelación de run supersedido del mismo PR y verificar que no cancela ejecuciones independientes de ramas protegidas.

## 6. Verify remoto y coordinación

- [x] 6.1 Verificar permisos mínimos de solo lectura y ausencia de secretos de despliegue, `id-token` y permisos de escritura en Pull Request; escanear diff/historial acordado sin revelar valores.
- [x] 6.2 Fijar cada acción externa a SHA completo y verificar que el workflow no usa referencias móviles; conservar la lista de SHAs revisados.
- [x] 6.3 Ejecutar el workflow en una rama publicada con autorización separada; verificar que GitHub Actions prueba el SHA declarado y que el resultado remoto no se confunde con Verify local.
  - Evidencia (`REPOSITORY-CLEANUP-FINAL-RATIFICATION-01`, 2026-12-11): run 48726186760, evento `push` a `main` (publicación autorizada por `REPOSITORY-CLEANUP-CI-AUTHORSHIP-01`), `head_sha` `85892d0`. El paso «Verify checkout identity» terminó en `success` (comprueba `git rev-parse HEAD` = `TESTED_SHA`). Backend Linux Verify con 20/20 pasos `success` y Frontend Linux Verify con 13/13. El Verify local de esa revisión está registrado aparte, en `perfeccionar-usabilidad-ux02/tasks.md` §11.6.
- [x] 6.4 Revalidar contratos CF01/M08 integrados —OpenAPI, HTTPS, SQLite/escritores, puertos y permisos— sin asignar esquema/versión SQLite desde F02.
- [ ] 6.5 Revisar evidencias completas, gates, errores técnicos y hallazgos heredados; solicitar acreditación/integración humana independiente y mantener CD deshabilitado.
