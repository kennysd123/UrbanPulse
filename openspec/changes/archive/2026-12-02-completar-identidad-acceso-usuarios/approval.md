# Revisión del change — R1

- Estado metodológico: R1 implementado, verificado y con contrato aceptado por Antigravity. 9/9 tareas completas. Cierre formal del backend y Archive autorizados y ejecutados. Integración con F00 y publicación pendientes.
- Base: `c14680e2916d9a5b9f4e3575297650dd2e950d5c`. La propuesta original se identifica por [huellas históricas](SHA256SUMS.txt). La revisión de entrada a Apply se identifica por [huellas del dictamen incorporado](SHA256SUMS-APPLY-R1.txt). La revisión de entrega para staging selectivo queda identificada en [huellas de entrega](SHA256SUMS-ENTREGA-R1.txt). El manifiesto y los archivos de la entrega anterior se preservaron en una copia local ignorada.
- Validación técnica: OpenSpec 1.13.1, `openspec validate completar-identidad-acceso-usuarios --strict --no-interactive`, válido el 2026-12-02 (America/Lima). `openspec status --change completar-identidad-acceso-usuarios` informó cuatro artefactos completos.
- Aprobación Apply: concedida el 2026-12-02 por el responsable mediante el dictamen M01-USUARIOS — APPLY-R1 sobre las seis huellas originales y las condiciones aquí incorporadas.
- Evidencia del responsable: dictamen M01-USUARIOS — APPLY-R1 del 2026-12-02. Autoriza altas de cliente controladas, provisión privilegiada fuera de HTTP, exclusiones académicas, cookie opaca, scrypt, SQLite aislada y contrato REST de R1. La exposición abierta requiere una decisión de publicación independiente.
- Verify del backend: conforme el 2026-12-02. Evidencia aceptada de regresión: 1 759 aprobadas, 0 fallidas y 4 omitidas por privilegios de enlaces simbólicos en Windows. Compilación y 9/9 pruebas dirigidas con Node 24.22.3. npm 11.19.1 no se encontró disponible. Se invocaron Node y TypeScript directamente en la verificación dirigida. HTTPS y Swagger comprobados en Chromium. Las pruebas no se repitieron para el staging.
- Staging selectivo: autorizado por el responsable mediante FINAL-STAGING para las 26 rutas del inventario revisado. Commit técnico autorizado por FORMAL-CLOSURE. Su tree coincide con el índice revisado.
- Push/PR: sin autorización separada.
- Sync: completado por FORMAL-CLOSURE y limitado a identidad-acceso-usuarios.
- Cierre/Archive: autorizado por el responsable en FORMAL-CLOSURE y ejecutado tras acreditar Sync.

## Historial

- 2026-12-02 — Propose R1 preparado y validado estructuralmente. La validación no confiere aprobación. La rama contiene artefactos sin seguimiento y la base permanece en el SHA indicado.
- 2026-12-02 — Autoridad humana de Apply registrada, precisiones incorporadas y validadas con OpenSpec strict y check-sdd. Se conserva el manifiesto original y la copia local de los archivos originales.
- 2026-12-02 — Apply, Tests y Verify backend ejecutados. Handoff y OpenAPI local entregados para revisión de Antigravity. El expediente está sin staging y sin commit.
- 2026-12-02 — Antigravity emitió «CONFORME / COMPATIBLE» en `.ai-context/revision-contrato-m01-usuarios.md` del worktree `codex/sprint03-frontend-modular-v2`, consultado en solo lectura. El OpenAPI revisado, `openapi-usuarios.json`, tiene SHA-256 `2c722cf92aac5fa3f466f99b04bd2118ad02f56b1dc177f7899d8a5e8af6397a`. La huella coincide con el acta y el JSON es semánticamente idéntico a la captura HTTPS con registro habilitado. Coinciden las cuatro operaciones, principal, cookie, errores, Retry-After y la evidencia de la sonda `GET /registro` (405 con Allow POST o 404). Se completa la tarea 4.2 sin depender de la implementación de la interfaz.

## Seguridad y publicación

El perfil HTTPS usa cookie protegida de mismo origen, persistencia aislada y credenciales distintas de la demo Bearer. El autorregistro está deshabilitado por defecto y se comprobó el 404 al deshabilitarlo. El correo es declarado. Verificación de correo, recuperación y cambio de contraseña y MFA quedan diferidos. Los límites de intentos son por proceso. El piloto verificado operó en loopback. PC-11 sigue abierto fuera del alcance del incremento y la publicación en Internet requiere decisión explícita.

## Cierre formal — 2026-12-02

- Commit técnico: `80d43c7d01728afb09fe7cb75a0a72d869f4ee1e`. Tree autorizado y verificado `8345a6b4d3466b84de6a1baf4b8580ba54410fc1`. SHA-256 del manifiesto del índice de 26 archivos `f5c73408354a528af46ce1a58b56df6e33923b15823d3ee4e4371d530e64e0ef`.
- Commit de Sync: `626bdf07d468dd1d11f46ba117f010e244435839`. Delta [de origen](specs/identidad-acceso-usuarios/spec.md) SHA-256 `5ee46e5dc2cf4cac4ba984812d56289b285bc6015536f29ee435e14ccfc4cd58`. [Spec principal](../../../specs/identidad-acceso-usuarios/spec.md) SHA-256 `4c793ff031bb9a2c051aa840978bf57a4b07fed639d4401d96b2f8f787ecf15d`. El propósito y los cinco requisitos con nueve escenarios se conservaron. La validación estricta de 29 specs fue satisfactoria.
- Antigravity cerró F00 en `93162b52dd060d76c99652d1a24e22b67d28bf14` en `codex/sprint03-frontend-modular-v2`. Su dictamen «CONFORME / COMPATIBLE» corresponde al OpenAPI cuya huella se registró previamente. Este cierre es del backend. La implementación e integración de la interfaz de Usuarios siguen pendientes.
- Se preservaron los tres manifiestos históricos. Para comprobar la revisión de entrega byte a byte, usar los blobs del commit técnico en la ruta activa original. Archive conserva el delta y las tareas. La propuesta solo ajusta enlaces por la nueva ubicación y el acta añade esta evidencia.
