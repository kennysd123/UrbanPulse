# Revisión del change

- Estado metodológico: Aprobado para cierre formal (`CONTINUE-FORMAL-CLOSURE`, 2026-12-02)
- Rama y worktree: `codex/sprint03-m01-usuarios-frontend` · `C:\Users\Jose Valentin\.codex\worktrees\sprint03-m01-usuarios-frontend\UrbanPulse`
- Base autorizada: SHA `de5ff25884de4bdb837622925b081a6ea7bb46a0` (`integration/sprint03-base-modular-v2`)
- Huellas originales verificadas (Propose R1):
  - `.openspec.yaml`: `24E6707F13078A1BEEBE8EFEF6799CA2ECDAA3450BD7749206D91DCBAA45550D`
  - `approval.md` (R1): `54832AA5C43F30FD0015A872046E538DE0B7FD9E0941AD579C0B357132B34877`
  - `design.md`: `085ABDB09D1295167D94F83C959A53AE9967CC9E22EE2FA317A190F719C9CA96`
  - `proposal.md`: `009897E3A61A5C3C8BD758D7582149B37992726FCAC15A172EF1FDC1E2401DDE`
  - `specs/identidad-acceso-usuarios-web/spec.md`: `C6EE7AB57E99AD2E66CAEF7380677022A3668D7BBE54F37A410EFC14405BC647`
  - `tasks.md`: `6657A2FCB8AF1410468830575C9BDC1743D56532F6DAA9C6C7DF5C67E6855210`
- Huellas post-precisiones (pre-Apply):
  - `.openspec.yaml`: `24E6707F13078A1BEEBE8EFEF6799CA2ECDAA3450BD7749206D91DCBAA45550D`
  - `proposal.md`: `AC349DDE9B82E5D9A5C4A5CB98427D01D409B54BE5B8E45038258E44F42A8E0C`
  - `specs/identidad-acceso-usuarios-web/spec.md`: `CF2834874BB0CF6723BBAFC4D076DCE63BCA0206C0A660E84748C7628A38EA8E`
  - `design.md`: `F670F509D7F50833356BA55DFA3FD8214A1118054BE8573DF032DD2B5AD05127`
  - `tasks.md` (pre-Apply): `0736C84EC6D1F9631F958665FEE9406C2091B41CE9274CD83D2B184B534B484C`
- Huella definitiva post-Apply / Verify:
  - `tasks.md` (post-Verify): `9451337CCB44D5481E069F602052D2760A509A4CCDBE8781F2B8EA8597F1E07C`
- Validación técnica: `openspec validate "integrar-identidad-acceso-usuarios-frontend" --strict --no-interactive` → válido (`Change 'integrar-identidad-acceso-usuarios-frontend' is valid`, 2026-12-02).
- Recursos visuales definitivos: disponible `UrbanPulse-M01-Recursos-Visuales.zip` (`arco-del-triunfo-transparente.webp` `902×643 px`, `paisaje-huamanga-transparente.webp` `1166×429 px`, `silueta-huamanga-refinada.svg`, transparencia real verificada).
- Autorización limitada de dependencias tipográficas: `@fontsource-variable/plus-jakarta-sans@5.3.0` y `@fontsource-variable/inter@5.3.0` (licencia **SIL OFL 1.1**, registro npm oficial, sin CDN externo ni actualización de otras dependencias).
- Aprobación Apply: Aprobación condicionada otorgada por el responsable (`PROPOSE R1 CONFORME CON PRECISIONES MENORES`, 2026-12-02) tras subsanación de M01-F-R1-01 a M01-F-R1-06; habilita `Apply`, `Tests` y `Verify`.
- Evidencia del responsable: Dictamen `APPLY-R1` (2026-12-02).
- Verify limpio: **PASS (15/15 tareas, 19/19 escenarios)** — `typecheck` (0 errores), `check:boundaries` (52 archivos, 0 violaciones, 0 ciclos), `build` (122 módulos, 538 ms), `openspec validate --all --strict` (32/32), piloto HTTPS aislado + suite dirigida `verify-m01-directed.mjs` (10/10 PASS: `403`, `429` + cooldown, `503` login incierto + `GET 401`, doble envío, respuesta obsoleta, logout `503` + `GET 200`, pérdida `401`, sonda `503` indeterminada, `405->404`, preservación demo RF08 HTTP), capturas en `UrbanPulse-M01-Verify-Visual.zip` (`1440`/`768`/`390` px, Font Loading API). Matriz en `.ai-context/resultado-verify-m01-frontend.json`.
- Conformidad visual R1: Otorgada por el responsable sobre las interfaces actuales de Usuarios (`UI-U01`, `UI-U02`, `UI-U03`, `UI-U04`) en instancia HTTPS aislada y `UrbanPulse-M01-Verify-Visual.zip` (2026-12-02).
- Ajuste diferido M01-R2 (`PASSWORD-POLICY-COORDINATION`): Reducción de longitud mínima de contraseña de `15` a `8` caracteres (`8` a `128`, ayuda `"Usa entre 8 y 128 caracteres."`) registrada en `.ai-context/handoff-m01-usuarios-frontend.md` (§9) para `M01-R2` cuando el backend actualizado esté disponible; R1 mantiene vigente `15`–`128`.
- Selección/staging y commit: Autorizado explícitamente sobre el candidato de `38` archivos (`git write-tree`: `456978dd7c6a4346776e1b1e16e39f149d5eed9d` como punto de partida + actualización de este `approval.md` para cierre formal, 2026-12-02).
- Push/merge: No autorizado (mantener rama local sin `merge` ni `push`).
- Sync: Autorizado explícitamente hacia `openspec/specs/identidad-acceso-usuarios-web/spec.md` (2026-12-02).
- Cierre/Archive: Autorizado explícitamente tras Verify limpio, conformidad visual y revisión Git (2026-12-02).

## Precisiones subsanadas (M01-F-R1-01 a M01-F-R1-06)

- **M01-F-R1-01**: integradas especificaciones exactas de `UrbanPulse-M01-Recursos-Visuales.zip` (`902×643`, `1166×429`, `silueta-huamanga-refinada.svg`) y reutilización del kit de autenticación.
- **M01-F-R1-02**: autorizadas exclusivamente `@fontsource-variable/plus-jakarta-sans@5.3.0` e `@fontsource-variable/inter@5.3.0` (`SIL OFL 1.1`), importación única en `main.tsx` y fallback `Segoe UI, system-ui, sans-serif`.
- **M01-F-R1-03**: separados en `spec.md` los 19 escenarios individuales (incluidos HTTP `400` y registro deshabilitado entre sonda y `POST`).
- **M01-F-R1-04**: precisada composición Vite HTTPS + proxy TLS (`URBANPULSE_USUARIOS_ORIGIN` vs `URBANPULSE_USUARIOS_ORIGEN`, `secure: true`, `changeOrigin: false`, CA de prueba, sin `secure: false` ni modificar `backend/`).
- **M01-F-R1-05**: actualizado `approval.md` con huellas originales, validación OpenSpec, recursos, excepción tipográfica y nuevas huellas.
- **M01-F-R1-06**: fuente única de sesión persistente (`AuthProvider` + `useUserSession`), manejo de logout/login incierto, generaciones y bloqueo de mutaciones concurrentes sin reintentos automáticos de escrituras.

## Historial

- 2026-12-02 (R1): Creación de artefactos Propose R1.
- 2026-12-02 (Apply-R1): Subsanadas M01-F-R1-01 a M01-F-R1-06, revalidado OpenSpec strict e iniciada implementación.
- 2026-12-02 (Verify & Cierre Formal): Completadas M01-F-V01 a M01-F-V05, otorgada conformidad visual R1, diferido `M01-R2` (`8–128` caracteres) y autorizado cierre formal (commit técnico, Sync y Archive; sin merge ni push).
