# Revisión del change

- Estado metodológico: **CONFORME PARA COMMIT TÉCNICO, SYNC Y ARCHIVE (`FORMAL-CLOSURE-R1`, 2026-12-03)**
- Tree staged aceptado previo a cierre: `56d962d20721ac3739cb0153f232048848b1b366` (manifiesto SHA-256: `3AB7EDF21CB8A350217F036F1E52C7CB9F0BBFDF49765D91AB5C16355B3A7171`, `26` archivos: `7` M, `19` A).
- Rama y worktree: `codex/sprint03-m02-establecimientos-frontend` · `C:\Users\Jose Valentin\.codex\worktrees\sprint03-m02-establecimientos-frontend\UrbanPulse`
- Base autorizada: SHA `96e6b0d67ecac7a89e05cf1db444852a93047429` (`integration/sprint03-m01-m02-r1`, incluye `M01-R2`)
- Huellas históricas preservadas (Propose R1):
  - `.openspec.yaml`: `24E6707F13078A1BEEBE8EFEF6799CA2ECDAA3450BD7749206D91DCBAA45550D`
  - `proposal.md`: `7F6BE8CC6FF74D51293229D2DF45EF6E014CF114A166747A44301286660A1ED5`
  - `specs/gestion-operativa-establecimientos-web/spec.md` (R1): `5186C2DB7673DFFD3ADBE432E72B6A848F1E28F1F84005133F237F70AA72E610`
  - `design.md` (R1): `DD186B1B6DAEA7F6803116D7A48D3C36C83F7B5EED289D2E3725EFEC61BFF647`
  - `tasks.md` (R1): `0A35D436EF40F83FA224844BF07190FEFED39D025A50902715A52730D6B2B94A`
  - `approval.md` (R1): `9647F5EB1AF803267ECD9154D86656575B384059B215D3DC59CF5B61D74E2200`
- Inventario OpenSpec definitivo (`M02-F-OBS07`): `4` requisitos, `24` escenarios (`24/24 PASS`), `14` tareas (`14/14 [x]`) en `6` bloques.
- Toolchain verificado (`OBS12` + `OBS18`): Node `v24.22.3`, npm `11.19.1`.
- Verify limpio: **PASS** — `typecheck` (0 errores), `check:boundaries` (65 archivos, 0 violaciones, 0 ciclos), `build` (136 módulos, 438 ms), `openspec validate --all --strict` (34/34), `check-sdd.ps1`, `git diff --check`, `verify-m02-remediation.mjs` (código `0`), `verify-m02-polish.mjs` (código `0`), `verify-m02-final-prep.mjs` (código `0`, `OBS17`/`OBS18`, `409`/`413`/`415` reales, retorno de foco `Escape`, cambio de roles en mismo `usuarioId`, `UrbanPulse-M02-Verify-Visual.zip` `29` PNGs SHA-256 `222D91521C00D63BAB2FC706AFF6CD4D7C2D01C5094BB54DDB0E7AC4F2030FEA`). Matriz individual en `.ai-context/resultado-verify-m02-frontend.json`.
- Contrato OpenAPI de referencia:
  - Registro habilitado: `2641f18f6f90df17584bb343e5939fc11610b745ab363a709ab337cc2d230702`
  - Registro deshabilitado: `cb4b86332ed5898d59cb4920eecf8d6dbf8b028a2714737e0fb514ab90df2abd`
- Referencias visuales: `UrbanPulse-UIUX-V1` + `UrbanPulse-UIUX-V1-Complemento-M02` (`8` láminas aprobadas + variante `UI-C03 V2-R` usada únicamente como referencia de contacto ausente).
- Validación OpenSpec strict: **PASS** (`Change 'integrar-gestion-establecimientos-frontend' is valid`; `openspec validate --all --strict --no-interactive`: `34 passed, 0 failed`).
- Aprobación Apply, Tests y Verify: **Autorizado por el responsable (`APPLY-R1`, 2026-12-02)**.
- Aceptación visual expresa (`VISUAL-ACCEPTANCE-AND-RESUME-STAGING-R1`, 2026-12-03): El responsable aprobó expresamente las interfaces M02 Establecimientos frontend, la variante `UI-C03 V2-R` (*Contacto no disponible*), los refinamientos visuales `UIUX-POLISH-R1`, la identidad visual y la distribución actual.
- Precisión contractual RF09-B (`task-1190`, código `0`): Verificado que `/activar` y `/desactivar` en el perfil demo usan `POST` (corregido el smoke previo que probó `PATCH`).
- Selección/staging: **Autorizado explícitamente (`VISUAL-ACCEPTANCE-AND-RESUME-STAGING-R1`, 2026-12-03)** para los `26` archivos del candidato M02 (`7` modificados, `13` frontend nuevos, `6` artefactos OpenSpec).
- Commit técnico ejecutado: SHA `9d7ce86b6cede6fee84fedb30c1afc4115683fb8`, tree `ca0cdfeeaa66a4b9918aeb739c33c9d605cb82bb`.
- Sync ejecutado: SHA `ccaf73bc2b34ab11f3cc05cc5a2e33a8511b6be8` hacia `openspec/specs/gestion-operativa-establecimientos-web/spec.md` (SHA-256 `ED82E41A503AD19C80C50C762702A20D65D01786E6BC153ADFF4C418683B9269`).
- Archive: **Autorizado explícitamente (`FORMAL-CLOSURE-R1`, 2026-12-03)** para archivar `integrar-gestion-establecimientos-frontend`.
- Merge / push: **sin autorización** (detenerse antes de merge o push).

## Observaciones resueltas en Propose R1

- **M02-F-OBS01:** Rutas definitivas `/establecimientos/**`, `/cuenta/establecimientos/**` y `/admin/**`, preservando `/propietario/**` exclusivo para demo Bearer RF08.
- **M02-F-OBS02:** Contacto revocado con `"Contacto no disponible"`, sin CTA `"Consultar disponibilidad"` y sin enlaces/datos ocultos por CSS en DOM.
- **M02-F-OBS03:** Indicadores basados solo en consulta completa verificada (`desplazamiento === 0 && !hayMas && !limiteNavegacionAlcanzado`), resultados cargados o `"No disponible"`.
- **M02-F-OBS04:** Navegación contextual por roles desde `app/` mediante slot opcional en `AccountPage.tsx`, sin acoplar `usuarios` a `establecimientos` ni tocar `LoginPage`/`RegisterPage`.
- **M02-F-OBS05:** Aislamiento de datos privados mediante `AuthProvider`/`useUserSession`, `AbortController`, generaciones de solicitud y limpieza ante cambio de principal o `401`.
- **M02-F-OBS06:** Reutilización de assets y tipografías existentes, placeholders decorativos por categoría y SVG ligeros locales.
