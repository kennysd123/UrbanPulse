# Revisión del change

- Estado metodológico. Propuesta con validación estructural, pendiente de revisión humana.
- Change y capability. `operar-fundamento-financiero-pagos` / `gestion-operativa-pagos`.
- Revisión de artefactos. R1, identificada por [SHA256SUMS.txt](SHA256SUMS.txt). La aprobación debe referir a la revisión exacta y sus huellas.
- Base efectiva. `integration/sprint03-m05-r1-dt-fe01`, HEAD `d592f6d2b28f7c3b944ef5df7c7f419ee4d63072`, tree `04fa471567f205cd96b527267316f754cf5ca1fe`. Revalidar rama y base antes de Apply.
- Validación técnica. 2026-12-04, America/Lima. OpenSpec 1.13.1, `openspec validate operar-fundamento-financiero-pagos --strict --no-interactive` correcto y `./scripts/check-sdd.ps1` correcto. Cuatro artefactos de esquema completos, 0/11 tareas ejecutadas.
- Aprobación Apply + Verify. Pendiente. Este encargo autorizó solo Propose. Evidencia del responsable pendiente.
- Decisiones para ratificar. Alcance interno sin endpoints ni migración operativa, rango y precisión monetarios, redondeo, tratamiento de adelanto igual al total, una obligación por proceso y reglas de incertidumbre/reintentos. Confirmar fronteras del diseño y coordinación de migraciones con M03/M04/M05. Cualquier ajuste material requiere revisar las huellas antes de Apply.
- Tests y Verify limpio. Pendientes de Fase 2. La conformidad estructural no acredita comportamiento, concurrencia operativa ni pagos reales.
- Fase 3. Selección/staging, commit, Sync, Archive, planificación e integración pendientes de autorización de cierre agrupada y explícita sobre las acciones y destinos revisados. Push queda fuera de esta revisión y requiere autorización separada.

## Historial

2026-12-04. Se verifica handoff definitivo de la integración y se crea el worktree con su HEAD/tree. Se prepara R1 para revisión. ADR-012, DF-KARAOKE-01, RF13 y pendientes PC conservan sus estados. No se registra aprobación humana.

## Ejecución aprobada y cierre local R1

- Fecha operativa. 2026-12-04, America/Lima. El dictamen Apply-Verify-R1 autorizó la ejecución sobre la base `d592f6d2b28f7c3b944ef5df7c7f419ee4d63072` y la revisión de Propose identificada por `b51590d56e2f8b77c73fc3377178e1eff4b6b6719949ee460c92d0cd01117990`.
- **DF-M08-01.** PEN en céntimos enteros positivos de 1 a 9 007 199 254 740 991, con aritmética entera ampliada y validación antes de convertir y persistir.
- **DF-M08-02.** Porcentaje en puntos básicos enteros de 1 a 10 000.
- **DF-M08-03.** Redondeo una vez al céntimo más próximo, mitades hacia arriba. Rechazo de importes negativos, cero para obligación positiva, fracciones, moneda distinta, adelanto fijo sobre el total, adelanto porcentual redondeado a cero y desbordamiento.
- **DF-M08-04.** Adelanto igual al total admisible. Conserva la opción y produce saldo contractual cero después de aplicar, sin recepción ficticia. Las etiquetas, bruto/neto, liquidación y devoluciones siguen pendientes.
- **DF-M08-05.** Una obligación inmutable por proceso acreditado, con total, adelanto, opción, importe requerido, moneda, cliente, receptor y versión.
- **DF-M08-06.** Un intento con posible efecto, replay equivalente y conflicto si se cambia el contenido. La incertidumbre bloquea otro intento. Una nueva clave solo habilita otro intento tras rechazo definitivo acreditado, con autorización vigente y sin otro intento activo o aprobado.
- **DF-M08-07.** Alcance interno. DDL modular probado en bases temporales. Sin montaje HTTP, activación operativa, pasarela, cobros, confirmación, recepción de saldo ni frontend.
- **Coordinación CF01/M08.** CF01 lidera próxima migración operativa, coordinador SQLite, M04/OBS01, composición HTTPS y OpenAPI. M08 aporta dominio, casos de uso, puertos, repositorios, DDL y pruebas aisladas, sin reservar versión global. Codex 01 integrará conjuntamente después del cierre conforme de CF01.
- **Ejecución y Verify.** 11/11 tareas, 5 requisitos y 18/18 escenarios del delta. M08 24/24. Regresión general 1 807 casos, 1 795 aprobados, 8 fallos de inicialización por OpenSSL ausente del PATH y 4 omitidos por permisos de enlaces simbólicos de Windows. Repetición HTTPS con OpenSSL 17/17, incluidos los ocho afectados. OpenSpec strict 42/42 y check-sdd conformes en Apply/Verify. El dictamen de cierre confirmó esas evidencias y rectificó el recuento anterior de 17 escenarios. Archivo ZIP acreditado `f23fb213f6fe55d591e3af2304726f4c975abb4cf8417eafc89c760e9f0e3fb9`.
- **Límites.** Cuatro pruebas omitidas pendientes de acreditación en entorno compatible. SQLite operativo v4, OpenAPI HTTPS 22/23 y huellas, demo, frontend y dependencias preservados. ADR-012 y pendientes PC/DF conservan su alcance. N04 S08/S09 operativos y RF13 siguen pendientes. El aviso preexistente por N04 duplicado corresponde a otro expediente.
- **Autorización agrupada de Fase 3.** El dictamen de cierre autorizó actualización del expediente, staging de 19 archivos, commit técnico, Sync de `gestion-operativa-pagos`, Archive, planificación y handoff. El merge conjunto es posterior y condicionado. Push fuera de la autorización.
- **Huellas.** [SHA256SUMS.txt](SHA256SUMS.txt) identifica la revisión histórica aprobada. Las copias originales de los seis artefactos y del manifiesto, así como los manifiestos separados de ejecución, índice y cierre, se conservan en evidencias locales ignoradas. Las huellas históricas de `approval.md` y `tasks.md` corresponden a sus copias anteriores a esta actualización.
