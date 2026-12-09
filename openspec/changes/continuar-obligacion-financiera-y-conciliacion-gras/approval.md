# Revisión del change

- Base ratificada `b463f047dc302be75b9aac85acbf4f8d0ea84af0`, tree `2607c7634e639be4887edbe6549fb59ff50b4201`, SQLite v6.
- Propose coordinado recibido y aceptado para coordinación. El responsable ratificó el [contrato común M05/M08 R1](anexos/contrato-comun-m05-m08-r1.md) y autorizó Apply y Verify modular mediante `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01`.
- SHA-256 del contrato en UTF-8 sin BOM y LF `f1dc0d8cd9369f26493f0bdf1111d61a9eebef54adcc626cea0b8a71426b8d25`.
- DH-B01/B03 preservan aprobación tardía y prohíben nueva confirmación o despacho al vencer. DH-B04 exige atomicidad de aplicación y reserva. DH-B10 exige resumen autorizado de M08. DH-B02, DH-B05–B07, DH-B09 y DH-B11–B12 se conservan como reglas ratificadas del carril M05 y de la integración. DH-B08 reserva v7 condicionada a la compatibilidad y al DDL conjunto.
- El corte M08 usa la raíz A3, el receptor histórico y la identidad completa del contrato. M05 conserva las autoridades de vigencia y destino. Los puertos usan los aliases A3; el adaptador de composición deberá pasar el reloj lógico del coordinador correspondiente al scope autenticado.
- Composición real M05/M08, registro global de SQLite v7 (`MIGRACIONES_HTTPS_V7`), guardas de escritores, reacreditación OBS01 y paridad OpenAPI/Swagger ejecutados bajo `INTEGRATED-APPLY-VERIFY-AUTHORIZATION-01` en `antigravity/sprint03-incremento-b-integracion` (base `6db26845687b1f1f882379bbab70858d29dfd5ec`). Se incorporan **DEC-B13 a DEC-B16** (resumen no verificable `503`/`no_verificable`, omisión de `desde` conforme a spec, omisión de `condicionesVersion` en DTOs de Reserva y `Location` en `201` de E1). Cierre de Verify integrado (`INTEGRATED-VERIFY-COMPLETION-01` / `STORAGE-D-EXECUTION-AND-VERIFY-RESUME-01`) conforme: Tx-D/Tx-V reales de `ContinuidadGras`, `incremento-b-m05-m08.test.ts` `3/3`, `test-cf01-m08-r1.ps1 -SoloM08` `67/67`, Swagger Try It Out HTTPS v7 Chrome headless PASS (`E1`–`E5`) y regresión general backend `1863/1868` (`0` fail, `5` skipped conocidos). Mercado Pago R2B (tareas 2.1–2.4) sigue pendiente y exige autorización separada (`ALLOW_ORDER_CREATION=false`, SB01 parcial, SB02–SB12 pendientes). ADR-012 propuesto y RF13 pendiente.

## Validación documental previa

Propose validado con OpenSpec 1.13.1. Validación general reportada 48/48 y check-sdd conforme. Cuatro artefactos de esquema completos, cuatro requisitos, diez escenarios y nueve tareas iniciales. Aviso preexistente de N04 duplicado en el change histórico de confirmación.

## R2B · Propose de Preferencias · 2026-12-06

El responsable aceptó la evaluación comparativa y priorizó Checkout Pro por Preferencias, Split 1:1, OAuth por vendedor, PKCE S256, PEN y marketplace_fee como candidato. El mandato PREFERENCES-ARCHITECTURE-PROPOSE-01 autoriza preparación documental. La aprobación del Incremento B conserva su alcance histórico. Base general comprobada en 02bf1ac287b198df4f4f089f4343454a29c00b29, tree 46ee312dd82e41c32060d464852f16c446185339, SQLite v7. La revisión R2B, Apply, migración y pruebas de proveedor quedan pendientes de decisiones explícitas. SB01 parcial y SB02–SB12 pendientes. Mantener ambas puertas financieras en false.

## R2B · Adenda DH-MP-03 · 2026-12-06

El responsable aprobó DH-MP-03 para formalización e implementación focalizada dentro de este change (mandato SB02-READINESS-01, aclaración CLARIFICATION-01): adenda OpenSpec, diseño, escenarios, tareas, aprobación y manifiesto; Apply focalizado; puerto de verificación autenticada de identidad; pruebas de regresión; Verify de los componentes afectados y contratos frontend cuando corresponda. No se repite el Propose. Las condiciones obligatorias (rechazo de live_mode=true, rechazo de ambiguos y contradictorios, ausente distinto de false explícito, rechazo de identidades reales, desconocidas o cruzadas, sin sustitución por credenciales rechazadas, TEST- no suficiente, criterios alternativos cerrados por defecto y sin producción) están cubiertas por R2B-DHMP03-01…05 y R2B-REN-01. La aprobación no abre guardas financieras ni autoriza preferencias, órdenes, pagos, preflight remoto, Sync ni Archive. La revisión humana del diferencial sigue pendiente.

## R2B · FUNCTIONAL-CLOSURE-01 · 2026-12-07

El responsable aprobó priorizar la finalización funcional de UrbanPulse y mantener Checkout API Payments, OAuth, Card Payment Brick y Split 1:1 como arquitectura financiera principal. Suspendió las campañas financieras hasta resolver el error 2198 con Mercado Pago. SB03P y SB03P-B quedan cerradas sin pago (búsquedas por referencia vacías, cupos 1/1). El mandato autoriza la actualización normativa de la observabilidad financiera, la consolidación de M08, el proveedor simulado exclusivo de pruebas E2E y la resolución de bloqueos concretos de integración. No autoriza campañas, POST financieros externos, aplicaciones nuevas, staging, commit, Sync, Archive, merge, push ni despliegue. La revisión humana del diferencial y de esta adenda sigue pendiente.

## R2 · PROVIDER-READY-JOINT-INTEGRATION-01 · 2026-12-07

El responsable autorizó los candidatos backend `bcc797d` y frontend `9ea42cb`, junto con Apply y Verify en un worktree dedicado. Se comprobaron los árboles de ambos candidatos y los manifiestos del backend. La rama `codex/sprint03-m08-joint-r2` contiene el [montaje de demostración y su contrato](anexos/integracion-conjunta-r2.md) en el árbol de trabajo y queda pendiente de aceptación.

- **2.22** SQLite v8 verificado desde v7 y desde cero. Integridad, preservación, contención entre dos conexiones y huella `3e0bb5df80c32553d246b73a1b2c72698eec354674faee0194b625a1643314f6`. El arranque emitió OBS01 `d45cdb83-162e-4925-8534-f00e045808e3` mediante la autoridad real para la composición compilada.
- **2.25** Ocho operaciones HTTPS con autorización del dominio, proxy y Swagger real. Chrome recorrió catálogo, selección, retención, checkout, confirmación y consulta desde cliente y propietario. Suite M08 en Windows PowerShell 5.1 con 133 aprobadas y 0 fallidas.
- **2.21/2.26** Acreditación externa pendiente. La ejecución usó exclusivamente datos sintéticos y el proveedor local. ADR-012, Sync y Archive continúan pendientes.
