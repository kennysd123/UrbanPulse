# Revisión del change

- Estado metodológico. Propuesta R1 validada estructuralmente, pendiente de revisión humana.
- Change y capability. `preparar-integracion-financiera-independiente-del-proveedor` / `gestion-operativa-pagos`.
- Revisión. Usar [SHA256SUMS.txt](SHA256SUMS.txt) para identificar los seis archivos exactos de R1.
- Base efectiva. `integration/urbanpulse-funcional`, HEAD `af1ad6c80036bfd903e8cf3622cd129f1b0d6371`, tree `f94657ed5364b3c3f4b4d2e6709b770ea2687c68`. Rama de trabajo `codex/sprint03-m08-r2a-provider-independent`. Revalidar identidad de base, alcance y huellas antes de Apply.
- Validación técnica del 2026-12-05, America/Lima. OpenSpec 1.13.1, validación estricta del change y general 46/46, `./scripts/check-sdd.ps1` correcto, cuatro artefactos de esquema completos, cinco requisitos, 17 escenarios y 0/10 tareas ejecutadas. El aviso informativo N04 duplicado corresponde al change preexistente `formalizar-contratos-confirmacion-mvp`.
- Apply. Pendiente de autorización explícita del responsable sobre esta revisión. La autorización recibida abarcó Propose R1.
- Decisiones para ratificar. Aislar adaptador y evidencias al arnés con DDL temporal y vinculación simulada, sin composición operativa. Autorizar una sola emisión por intento y recuperación por consulta tras ambigüedad, incluido el fallo entre commit y envío. Acordar con CF02/M05 las fronteras de condiciones versionadas, puertos, escritores y coordinación con OBS01. Aceptar la división propuesta de preparación interna R2A e integración real posterior condicionada.
- Tests y Verify limpio. Pendientes de implementación. Validación estructural y verificación del ZIP acreditan la integridad documental y la transferencia experimental, respectivamente.
- Selección, staging, commit, push, Sync y Archive. Fuera del encargo. Requieren las autorizaciones previstas en SDD.

## Historial

2026-12-05. Se verificó la base integrada vigente y el ZIP saneado, y se completó el expediente documental R1. El proveedor conserva su condición de candidato y ADR-012 permanece propuesto.

## Autorización Apply + Verify

2026-12-05, America/Lima. El dictamen APPLY-VERIFY-01 autoriza diez tareas sobre el manifiesto histórico R1 de SHA-256 `92b4311105869b006ff75f83e065f473867cdd008ba342baba0b1767e71f9114`. Se verificaron las seis huellas, base, tree e índice vacío antes de iniciar. La copia saneada de los archivos originales se conserva en `revision-r1/` del directorio externo de evidencias. El manifiesto del change conserva su contenido histórico.

D01 aprueba el arnés con DDL temporal y cero endpoints. D02 aprueba una emisión local y recuperación por consulta tras ambigüedad. D03 aprueba las fronteras del diseño y los fixtures, con coordinación pendiente para contratos operativos. D04 separa R2A interno de R2B condicionado. ADR-012 sigue propuesto.

## Resultado Apply + Verify

Estado vigente al 2026-12-05, America/Lima. Apply y Verify conformes para R2A interno. 10/10 tareas ejecutadas. Cinco requisitos nuevos y 17/17 escenarios acreditados localmente. Revisión humana del resultado y autorización de cierre pendientes.

- Typecheck y compilación de backend y suite M08 conformes. Node 24.22.3, npm 11.19.1 y WSL para las pruebas acreditadas. Suite R2A 29/29 incluyendo subcasos. Suite M08 55/55 y runner oficial `./scripts/test-cf01-m08-r1.ps1 -SoloM08` 55/55 con runtime WSL y huella previa externa.
- Regresión general WSL 1 814/1 814, cero fallos y cero omisiones. Windows 1 810 aprobadas, cero fallos y cuatro omisiones por privilegios de enlaces simbólicos. Esas cuatro se ejecutaron en WSL.
- Validación OpenSpec individual conforme, general 46/46 y `check-sdd.ps1` conforme. El aviso N04 duplicado pertenece al expediente previo `formalizar-contratos-confirmacion-mvp`.
- SQLite v5, OpenAPI HTTPS 28/29, Swagger, demo, P16/P18, autoridad CF01, OBS01 y dependencias operativas preservados. La compilación operativa excluye Pagos. La evidencia, el DDL y la aplicación de R2A son experimentales. SB01 parcial, cero vínculos y SB02–SB12 sin ejecutar. ADR-012 propuesto.
- HEAD y tree coinciden con la base aprobada. Índice vacío. Las huellas actuales del expediente y código constan en `huellas-change-apply.txt` del directorio externo, con el inventario y diferencial para revisión. El manifiesto local R1 identifica la copia original y conserva los bytes históricos.

## Cierre local autorizado

El dictamen CLOSE-SYNC-ARCHIVE-01 del 2026-12-05 declara conforme Apply + Verify para el alcance experimental local y autoriza cierre técnico, Sync, Archive y planificación. La integración queda pendiente. El commit técnico es `ea9bba895ed522f15f83f32ba7c3a88782a84657` con tree `d58f4910a8b7384a6c202c806bae93b867b0f438`. El Sync exclusivo de `gestion-operativa-pagos` es `75e6158be644bbfa3a7188750cc5becfc31f9714` con tree `422e5f6edc0461c8911fb3a763e7cf7f79faf4f5`. La [spec consolidada](../../../specs/gestion-operativa-pagos/spec.md) mantiene los cinco requisitos y 18 escenarios de M08-R1 y añade los cinco requisitos y 17 escenarios de M08-R2A.

El [manifiesto histórico R1](SHA256SUMS.txt), con SHA-256 `92b4311105869b006ff75f83e065f473867cdd008ba342baba0b1767e71f9114`, identifica los seis archivos originales preservados en `revision-r1/` de la evidencia permanente `evidencias-cierre/sprint03-m08-r2a-provider-independent`. El historial de Apply y el Archive cambiaron posteriormente `approval.md` y `tasks.md`, y los enlaces relativos de `proposal.md` se ajustaron al mover el expediente. El ZIP aprobado conserva SHA-256 `c6715880f8fd564c7aa36dd6ebb94dbcc2a926853d4c95adcacc51f0ae51c9c7`. Su copia permanente conserva el manifiesto, el diferencial de Apply, el inventario y los TAP. La spec consolidada en el commit Sync está identificada por su blob y la huella de archivo se registra en el manifiesto final externo.

ADR-012 permanece propuesto. SB01 sigue parcial, SB02–SB12 permanecen sin ejecutar y R2B continúa condicionado a acreditación externa. El laboratorio permanece con cierre parcial y puertas B y D cerradas. RF13 conserva su estado pendiente.
