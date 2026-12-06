# Tareas — Incremento B M05

Apply y Verify modulares autorizados por `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01`. Solo se marcan las tareas completadas con evidencia modular. Las que dependen de composición, de escritores reales, de OBS01 o del Verify integrado permanecen abiertas. Los titulares se indican entre corchetes.

## 0. Puertas previas

- [x] 0.1 [Responsable] Resolver DH-B01 a DH-B12 y registrar la evidencia en `approval.md`.
- [x] 0.2 [Coordinación] Consolidar el contrato M05 ↔ M08 con el de Codex y congelar los nombres de la tabla de aplicación M08 y del vocabulario de situación. Ver el [contrato común R1](anexos/contrato-comun-m05-m08-r1.md), SHA-256 `f1dc0d8c…8d25`.
- [x] 0.3 [Coordinación] Reservar el número y el orden de la migración posterior a v6 (DH-B08): v7 conjunta, condicionada, M08 → M05. El registro corresponde a 2.3.
- [x] 0.4 [Coordinación + Antigravity] Acordar el cambio aditivo de E2 con el consumidor A5.2. Ver el [delta entregado](anexos/delta-e2-antigravity.md); conformidad emitida en integración B.

## 1. Dominio y aplicación M05 [Claude]

- [x] 1.1 Guardas puras de confirmación, motivos y proyección `retenida | expirada | confirmada`, con pruebas en el umbral de 600 s (599/600/601 s).
- [x] 1.2 Puertos de confirmación (consumidos de M08 y expuestos a M08 y CF02) sin importar aplicaciones ajenas.
- [x] 1.3 Caso de uso `confirmar` en una sola frontera `enEscritura`, sin E/S externa, con T1 y la frontera T2. Casos AC-B01 a AC-B08 y AC-B16 a AC-B20 modulares.
- [x] 1.4a Reservas y retenciones ajenas como impedimento en la confirmación (AC-B11, AC-B12, AC-B14).
- [x] 1.4b Reservas como impedimento en la adquisición A mediante CF02 (`LecturaReservasConfirmadasM05` cableada en `composicion-inicio-gras.ts` y `condiciones-gras-cf02.ts`, AC-B13).
- [x] 1.5 Consultas E2-B, E3, E4 y E5 con revalidación por rol, cursor ligado al ámbito y resumen M08 por puerto (AC-B27 a AC-B29).

## 2. Persistencia [Claude + Codex + Coordinación]

- [x] 2.1 [Codex] Tramo M08 de continuidad con `m08_c_aplicaciones(aplicacion_id, operacion_id)` referenciable. Entregado en `M08-CONTINUIDAD-FINANCIERA-MODULAR-APPLY-VERIFY-RESULT-01`, cotejado aquí como fixture contractual.
- [x] 2.2 [Claude] Tramo M05-B (`m05_b_reservas_gras`, `m05_b_evaluaciones_confirmacion`) en `migracion-reservas-gras.ts`, sin registrar; compatibilidad ensayada sobre v6 aislada con el DDL M08 entregado.
- [x] 2.3 [Coordinación] Registro en `MIGRACIONES_HTTPS_V7` (`base-https.ts`), huella de esquema y v7 conjunta (`DDL_M08_CONTINUIDAD_GRAS` → `MIGRACION_RESERVAS_GRAS`). Probada migración fresca, actualización desde v6, fallo inducido, `foreign_key_check`, y respaldo y restauración aislados.

## 3. Disponibilidad real y OBS01 [Coordinación con CF01/M04/M03/OBS01]

- [x] 3.1 CF02 incorpora el lector de Reservas M05 con evidencia de cobertura `m05-reservas` (AC-B23, AC-B24).
- [x] 3.2 Guarda de compromisos (Reservas y retenciones activas) en los escritores CF01, M04, M03 y M02 (`crearGuardasCompromisosComerciales`, AC-B25; DH-B06 y DH-B07).
- [x] 3.3 Evaluadores OBS01 (`AutoridadPilotoM04` y `evaluadorObs01PorDefecto`) rechazan `excluida` en v7 con productor habilitado y exigen `cubierta` (AC-B15, AC-B26).

## 4. HTTP y OpenAPI [Claude + Coordinación A4/A5.1]

- [x] 4.1 Adaptadores modulares E1 y E2-B con la precedencia vigente (query → método → sesión → rol → identificador → caso de uso) y los errores del anexo.
- [x] 4.2 Adaptadores modulares E3, E4 y E5 con paginación y `404` neutral.
- [x] 4.3a Fragmentos OpenAPI (`openapi-reservas-gras.ts`) validados semánticamente con el agregador del piloto (referencias, colisiones, `required`, paridad con los DTO). Anexo candidato regenerado desde el código.
- [x] 4.3b Montaje en `app-usuarios.ts` y en Swagger UI (`openapiOperacionGrasB()` + `openapiReservasGras()`), sustitución del GET A por E2-B y prueba de correspondencia entre rutas servidas y documentadas (AC-B30).

## 5. Verificación y Git

- [x] 5.1 Contención SQLite real entre conexiones competidoras (`BEGIN IMMEDIATE`) en confirmación, inicio, CF01, M04 y M03 (AC-B09, AC-B10, AC-B13).
- [x] 5.2a Verify modular M05-B (`backend/test-m05b`, 30/30) y regresión completa del backend sin degradación.
- [x] 5.2b Verify integrado M05/M08 con las autoridades reales y la composición (`incremento-b-m05-m08.test.ts`).
- [x] 5.3 `openspec validate confirmar-reservas-gras-ciclo-vida --strict`.
- [x] 5.4 Revisión Git final y selección explícita de archivos. Staging, commit, push, Sync y Archive requieren autorizaciones separadas.
