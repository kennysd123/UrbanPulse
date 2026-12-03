# Registro de revisión — M03 Recursos backend R1

- Change `operar-recursos-en-perfil-https`. Base `96e6b0d67ecac7a89e05cf1db444852a93047429` de `integration/sprint03-m01-m02-r1`. Rama `codex/sprint03-modulo-recursos`.
- Alcance autorizado. Propose formal. Los antecedentes RF09-A/B conservan su aprobación en la demo. Se propone una capability independiente de inventario privado HTTPS.
- Ratificación D-M03-01. Confirmar operaciones y contrato candidato, incluida la lista explícita de permisos para propietario, alcance de la proyección M02 de autoridad y códigos de conflicto. El rol administrativo no confiere permisos de titular.
- Ratificación D-M03-02. Mantener 409 para desactivación de activos y aceptar que retirada conserva filas y actividad con solo consulta, exclusión pública y pérdida de aptitud para operaciones posteriores. La publicación de recursos en ficha se difiere. Cualquier extensión pública o excepción basada en aislamiento exige evidencia y revisión separada.
- Ratificación D-M03-03. Confirmar v3 aditiva del piloto, coordinador único y respaldo/restauración para retorno a v2. La propuesta no determina motor de producción.
- Estado. **ARCHIVADA (CIERRE FORMAL R1)**.
  - SHA técnico: `4efdc2e9f0ef8f60b9a5fda6fbc2b595e8b5f734` (tree definitivo `f84f8cee5076ced47147b0d4538539a74daf008b`, manifiesto `a33a33df1a81525f12d3b98b29f87c1f1df38f1908e4f57156de8d5b6323da39`).
  - SHA Sync: `8a9deedeec43e4a759385bef842db29ec498b056` (`openspec/specs/gestion-operativa-recursos/spec.md`, SHA-256 `ce15f390aa601af196d80617c0c9784656c21b848448fa402396f7903944bdda`).
  - Verify y OBS01–OBS09: 9/9 tareas, 22/22 escenarios PASS, Node `v24.22.3` / npm `11.19.1`, `tsc --noEmit` limpio, 10/10 pruebas dirigidas PASS, suite previa 1770 (1766 pass, 0 fail, 4 skipped heredadas), OpenAPI (`80d7aeb9...` / `479df29f...`) y Swagger UI verificados.
  - Autorización de Archive: `FORMAL-CLOSURE-R1`.
  - Limitaciones pendientes: `PC-05` y `PC-11` abiertos, `RF13` y `DF-02` pendientes, `RF16` parcial, `ADR-012` propuesta, desactivación de recursos activos bloqueada en R1, proyección pública M03 en M02 diferida, `RF09-C/D` HTTPS diferidos, M03 frontend pendiente, autorregistro deshabilitado por defecto y 4 pruebas históricas de symlinks omitidas en Windows.
- [Huellas SHA-256 de la revisión propuesta](SHA256SUMS.txt). La validación estructural se registra en el handoff de sesión.
