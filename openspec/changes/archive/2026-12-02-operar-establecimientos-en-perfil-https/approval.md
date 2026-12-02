# Revisión del change — M02 R1

- Estado metodológico: R1 implementado, probado y cotejado mediante Verify técnico. 9/9 tareas técnicas. El cierre formal del backend R1 quedó autorizado y se registra en esta acta.
- Base: `de5ff25884de4bdb837622925b081a6ea7bb46a0` de `integration/sprint03-base-modular-v2`. Rama de propuesta `codex/sprint03-modulo-establecimientos`.
- Identificación de revisión: [SHA-256 R1](SHA256SUMS.txt) de la propuesta original, preservados byte a byte en una copia local ignorada. [SHA-256 de entrada a Apply](SHA256SUMS-APPLY-R1.txt).
- Validación técnica: OpenSpec 1.13.1, `openspec validate operar-establecimientos-en-perfil-https --strict --no-interactive`, conforme el 2026-12-02. Cuatro artefactos OpenSpec completos.
- Aprobación Apply: autorizado por el responsable mediante el dictamen M02-ESTABLECIMIENTOS-BACKEND — APPLY-R1 sobre las seis huellas originales y las precisiones incorporadas.
- Decisiones ratificadas D-M02-01 a 04 y observaciones resueltas en diseño OBS01 revocación exclusiva con null, OBS02 snapshot relacional, OBS03 coordinador HTTPS con v1 intacta y v2 aditiva, OBS04 Vite HTTPS con proxy TLS y CA validada. Edición general de publicados y republicación diferidas.
- RF16: se conserva como parcial. La aprobación de proveedor y la comprobación del mapa quedan para su incremento.
- Verify y pruebas: Node 24.22.3 y npm 11.19.1. Compilación conforme. 23 aprobadas, 0 fallidas y 0 omitidas en la ejecución final, incluido HTTPS real y catálogo vía Swagger en Chromium. La revisión Git y el cotejo del inventario completan el alcance técnico de la tarea 4.1.
- FINAL-STAGING: el responsable aceptó Apply, Tests y Verify y autorizó únicamente el staging selectivo. Commit, Sync y Archive se autorizaron posteriormente. Merge y push quedan pendientes. El cierre backend y la futura integración de la interfaz M02 se registran por separado.

## Revisión contractual y entrega final de R1

- OpenAPI revisado por el responsable (SHA-256) `46b40f0c02a8574576203d216ad0f0705514b3827c23ad89588ef9a1f372a9fb`.
- OpenAPI final (SHA-256) `5a2e8bb2ae019571980ac9eb5b4d9e2b4e88564ae5a102b1b505dd651b534b0e`.
- Handoff revisado y conservado para Antigravity (SHA-256) `2451fea8a5c4ddf0c230daa99b319081009d1783dc464060a9b4166542c6c4e2`.
- La comprobación HTTPS aislada devolvió 200 en `/openapi.json` y `/docs`. Solo cambió el título del OpenAPI combinado a «UrbanPulse — API del piloto HTTPS». Se conservaron OpenAPI 3.1.0, la versión de la API y el documento M01 individual. La captura tiene ocho rutas, tres operaciones de sesión y nueve de Establecimientos. El autorregistro permanece deshabilitado por defecto.
- Las [huellas documentales de FINAL-STAGING](SHA256SUMS-ENTREGA-R1.txt) identifican los seis artefactos del commit técnico en la ruta activa original.

## Historial

- 2026-12-02, America/Lima — Se retomó la planificación preliminar aceptada y se comprobó la base integrada F00 + M01. Propose R1 creado para revisión. Apply no iniciado.

- 2026-12-02 — Se cotejaron las seis huellas originales. Se incorporó el dictamen APPLY-R1 antes de modificar código. El delta contiene 8 requisitos y 15 escenarios; se conservan 9 tareas.

- 2026-12-02 — Apply, Tests y Verify técnico ejecutados. OpenSpec strict y check-sdd conformes. Las seis huellas de esta entrega se cotejaron y se preservaron en la evidencia local anterior a FINAL-STAGING. Sin staging ni operaciones de cierre.

## Cierre formal — 2026-12-02

- El responsable confirmó el candidato de 30 archivos y autorizó commit técnico, Sync y Archive. Se reutilizó la evidencia aceptada de 23 pruebas aprobadas, 0 fallidas y 0 omitidas.
- Commit técnico `54a6989aef525142a8213217c5cdf754a5ec9f99`. Tree autorizado `4e489d4de3f657eeeddd96e2f36e47f6161f367f`. SHA-256 del manifiesto staged `71b445c99ffd296007b4f3c8b970bd06750720ccc757af9999a2c3f7dd6e740c`.
- Sync `e58309572c9a6945256d6069b30d3d83253c3871`. Se sincronizó únicamente `gestion-operativa-establecimientos` con el propósito, ocho requisitos y quince escenarios aprobados. SHA-256 del [delta](specs/gestion-operativa-establecimientos/spec.md) `a5536409add5fa0e10367214b4eec79e6de2dde8dbf8091dadf79a17b88895cc`. SHA-256 de la [spec principal](../../../specs/gestion-operativa-establecimientos/spec.md) `26f53f6b561dabaa82d3ad81fcac51e4f912ae3138bcbacc247e88bb4df57de9`.
- Archive conserva los manifiestos históricos, los artefactos de la revisión y las tareas completas. El acta añade el cierre y los enlaces relativos se ajustan a la nueva ubicación. Las huellas de FINAL-STAGING se reproducen desde el commit técnico. El manifiesto staged y los artefactos de revisión se preservan en el contexto local ignorado.
- El backend R1 está cerrado formalmente. Integración, publicación y frontend M02 siguen pendientes. RF16 permanece parcial. PC-05, PC-11, RF13, DF-02 y ADR-012 conservan su estado. El piloto mantiene el autorregistro deshabilitado por defecto.
