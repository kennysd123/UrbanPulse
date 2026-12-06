# Revisión del change

- Estado metodológico: Apply y Verify **integrados** ejecutados (`INTEGRATED-APPLY-VERIFY-01`) sobre base `6db26845687b1f1f882379bbab70858d29dfd5ec` en worktree `D:\UrbanPulse-Worktrees\Sprint03-Incremento-B-Integracion` (`antigravity/sprint03-incremento-b-integracion`)
- Revisión de artefactos: Propose coordinado aceptado y Apply modular integrado con `INTEGRATED-APPLY-VERIFY-AUTHORIZATION-01`
- Decisiones humanas: DH-B01 a DH-B12 ratificadas en `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01` y consolidadas en el [contrato común R1](anexos/contrato-comun-m05-m08-r1.md), SHA-256 `f1dc0d8cd9369f26493f0bdf1111d61a9eebef54adcc626cea0b8a71426b8d25`; **DEC-B13 a DEC-B16** ratificadas en `INTEGRATED-APPLY-VERIFY-AUTHORIZATION-01`
- Referencia física M08: `DDL_M08_CONTINUIDAD_GRAS`, SHA-256 `1158316a7096ef4233c26b5b35622f75713ed25c6cc231cf1e911be93a49fdf5` (`CONTRACT-DDL-TRANSFER-01`), compuesta realmente en `MIGRACIONES_HTTPS_V7` (`base-https.ts`)
- Validación técnica: `openspec validate --all --strict --no-interactive` (50/50)
- Aprobación Apply: integrada autorizada por `INTEGRATED-APPLY-VERIFY-AUTHORIZATION-01`
- Evidencia del responsable: ratificación citada
- Verify limpio: modular M05-B (30/30), M08 (67/67), integrado (`incremento-b-m05-m08.test.ts` 3/3), Swagger Try It Out HTTPS v7 con Chrome headless (`201`/`200`/`404` en E1–E5), regresión general backend (`1868` tests, `1863` pass, `0` fail, `5` skipped conocidos) y frontend build conformes
- Selección/staging y commit: sin autorización
- Push/PR: sin autorización separada
- Sync: pendiente de revisión de destinos (`confirmacion-consistente`, `gestion-operativa-disponibilidad`, nueva `consulta-reservas-gras`)
- Cierre/Archive: pendiente del responsable

## Decisiones ratificadas (resumen)

DH-B01 prohíbe confirmar tras el vencimiento. DH-B02 admite T1 y T2 por el mismo caso de uso. DH-B03 impide nuevos despachos tras el vencimiento. DH-B04 hace atómicas la aplicación y la confirmación. DH-B05 reutiliza las unidades de la retención. DH-B06 protege las retenciones activas. DH-B07 protege las Reservas con `409`, sin cancelarlas. DH-B08 reserva v7 conjunta y condicionada. DH-B09 fija la referencia opaca del cliente. DH-B10 proyecta el resumen por puerto M08. DH-B11 registra una evaluación por proceso y motivo. DH-B12 acepta los estados sin cerrar PC-05. El detalle y su implementación están en [design.md](design.md#decisiones-ratificadas).

## Decisiones ratificadas en integración (DEC-B13–DEC-B16)

- **DEC-B13:** E4 responde `503 RESULTADO_INCIERTO` cuando el resumen financiero no pueda verificarse; E3/E5 conservan la Reserva y proyectan `resumenFinanciero: { estado: "no_verificable" }`.
- **DEC-B14:** Omisión de `desde` confirmada conforme a `consulta-reservas-gras/spec.md` (que exige rechazar con `400` cualquier parámetro distinto de `limite` y `cursor`).
- **DEC-B15:** `condicionesVersion` omitida en nuevos DTO de Reserva; preservada en persistencia, instantánea, correlación y contratos históricos A (incluido E2-B).
- **DEC-B16:** E1 responde `201` con `Location: /api/v1/reservas-gras/{reservaId}` y `200` en replay equivalente.

## Historial

- 2026-12-06 (America/Lima): Propose preparado por Claude según la asignación del responsable. Sin Apply, código de producto, v7, staging, commit, Sync, Archive ni push. ADR-012 sigue propuesta; RF13 y PC-01 a PC-12 siguen abiertos.
- 2026-12-06 (America/Lima): incorporación del contrato común R1 y, tras `CONTRACT-DDL-TRANSFER-01`, cotejo byte a byte con la copia de Codex y de la huella del DDL M08. Apply modular M05 en archivos exclusivos nuevos. Verify modular: `backend/test-m05b` 30/30; regresión del backend 1861/0/4; suite M08 del worktree 59/60 (el único fallo es la precondición de la huella CF01 externa del runner oficial). Sin v7, archivos compartidos, staging, commit, Sync, Archive ni push. RF13, PC-05 y ADR-012 siguen abiertos.
- 2026-12-06 (America/Lima): Apply y Verify integrados M05+M08 ejecutados por Antigravity (`INTEGRATED-APPLY-VERIFY-AUTHORIZATION-01`). Migración conjunta SQLite v7, composición real M05/M08, CF02, guardas de escritores, reacreditación OBS01, montaje HTTPS/Swagger E1–E5, conformidad A5.2 sobre E2-B y ratificación DEC-B13..B16. Sin staging, commit, Sync, Archive ni push. Mercado Pago R2B, RF13, PC-05 y ADR-012 siguen abiertos.
- 2026-12-06 (America/Lima): Cierre de Verify integrado (`INTEGRATED-VERIFY-COMPLETION-01` / `STORAGE-D-EXECUTION-AND-VERIFY-RESUME-01`): resueltas OBS-B01–OBS-B06 (Tx-D/Tx-V reales de `ContinuidadGras`, rollback atómico de falla tardía y T2 con autorización de servicio, frontera 599/600/601 s tras expiración, Swagger UI Try It Out real sobre HTTPS v7 en Chrome headless, diagnóstico de los 5 skips y contención `competir`, y actualización de artefactos). Campaña general en D: `1868` tests, `1863` pass, `0` fail, `5` skipped conocidos; `openspec validate --all --strict --no-interactive` `50/50`. Sin staging, commit, Sync, Archive ni push.
