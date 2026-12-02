# Tasks: Integrar Identidad y Acceso de Usuarios Frontend (`M01`)

> **Puerta SDD**: Este artefacto incorpora las precisiones M01-F-R1-01 a M01-F-R1-06 y cuenta con aprobación condicionada para ejecutar `Apply`, `Tests` y `Verify` en `approval.md`. No modificar `backend/`, `integration/sprint03-base-modular-v2`, `main` ni demos activas.

## 1. Precondiciones, recursos gráficos y tipografías

- [x] 1.1 Subsanar M01-F-R1-01 a M01-F-R1-06 en `proposal.md`, `specs/identidad-acceso-usuarios-web/spec.md`, `design.md`, `tasks.md` y `approval.md`, y validar OpenSpec strict.
- [x] 1.2 Ejecutar `npm --prefix frontend ci` e instalar exclusivamente `@fontsource-variable/plus-jakarta-sans@5.3.0` y `@fontsource-variable/inter@5.3.0` (`SIL OFL 1.1`), actualizando `package.json` y `package-lock.json` sin modificar otras dependencias.
- [x] 1.3 Integrar en `frontend/src/assets/auth/` los recursos seleccionados: `arco-del-triunfo-transparente.webp` (`902×643 px`), `paisaje-huamanga-transparente.webp` (`1166×429 px`), `silueta-huamanga-refinada.svg`, `ondas-violetas.svg`, `logo-con-eslogan.png` y los 8 iconos SVG de autenticación.

## 2. Infraestructura frontend y composición HTTPS

- [x] 2.1 Actualizar `frontend/src/shared/api/httpClient.ts` para soportar respuestas vacías (`202`, `204`), lectura de cabecera `Retry-After` en `ApiError` (`429`) y preservación del parámetro `bearer` para el perfil demo RF08.
- [x] 2.2 Actualizar `frontend/vite.config.ts` para proxiar `^/api/v1/usuarios/(?:registro|sesion)$` hacia `URBANPULSE_USUARIOS_ORIGIN` y habilitar `server.https` / `preview.https` (`URBANPULSE_WEB_TLS_CLAVE`, `URBANPULSE_WEB_TLS_CERT`) con `secure: true`, `changeOrigin: false` y validación CA (`URBANPULSE_API_TLS_CA`), conservando el perfil demo HTTP cuando no haya configuración HTTPS.

## 3. Implementación en `frontend/src/modules/usuarios/` y `app/`

- [x] 3.1 Extender `modules/usuarios/types/session.ts` y crear `modules/usuarios/api/usuarios.api.ts` con `GET /registro` (sonda `405 Allow: POST` vs `404`), `POST /registro`, `POST /sesion`, `GET /sesion`, `DELETE /sesion`, manteniendo separado `OwnerSession` (RF08).
- [x] 3.2 Implementar `AuthProvider` y `useUserSession` en `modules/usuarios/hooks/useUserSession.tsx` como única fuente de estado persistente (estados, `AbortController`, generaciones, bloqueo de mutaciones concurrentes, limpieza inmediata de datos privados y consulta `GET /sesion` ante `POST` incierto).
- [x] 3.3 Implementar `AuthLayout.tsx`, `AuthIcons.tsx`, `SessionStatusBanner.tsx` (`UI-U04`), `LoginPage.tsx` (`UI-U01` `/iniciar-sesion`), `RegisterPage.tsx` (`UI-U02` `/crear-cuenta`) y `AccountPage.tsx` (`UI-U03` `/cuenta`) fieles a `UI-U01-iniciar-sesion.png` y `UI-U02-crear-cuenta.png` (sin marcos de dispositivo ni controles diferidos sin contrato).
- [x] 3.4 Importar `@fontsource-variable/plus-jakarta-sans` e `@fontsource-variable/inter` una sola vez en `app/main.tsx`, configurar `app/styles.css` (`Plus Jakarta Sans Variable` / `Inter Variable` + fallback `Segoe UI`, `system-ui`), y conectar `AuthProvider`, rutas y navegación por roles/capacidades en `app/App.tsx` y `app/layouts/PublicLayout.tsx`.

## 4. Tests, Verify funcional y Verify visual

- [x] 4.1 Ejecutar `npm --prefix frontend run typecheck`, `npm --prefix frontend run check:boundaries` (0 violaciones, 0 ciclos) y `npm --prefix frontend run build`.
- [x] 4.2 Verificar contra piloto HTTPS aislado (`URBANPULSE_USUARIOS_ORIGEN=https://127.0.0.1:<puerto-web>`):
  - Login válido (`200 { usuarioId, roles }`), los 3 roles (`cliente`, `propietario`, `administrador`), consulta tras recarga (`GET 200`), sesión inicial ausente (`401`).
  - Errores `400`, `401`, `403`, `429` (`Retry-After` + cooldown sin reintentos inmediatos), `503` (sin reintento automático, consulta `GET /sesion` previa), respuestas vacías `202`/`204`, prevención de doble envío y ausencia de secretos en JS/storage (`localStorage`/`sessionStorage` vacíos, cookie `HttpOnly`).
  - Sonda `GET /registro`: `405 Allow: POST` (habilitado), `404` (deshabilitado), `503` (indeterminado), registro repetido `202` uniforme sin enviar `confirmarContrasena` y transición a `404` entre sonda y `POST`.
  - Logout confirmado (`204` → `UI-U04`), pérdida/caducidad (`401` → limpieza + `UI-U04`), logout incierto (`503` → oculta datos privados, suspende operaciones, resolución `GET 200`/`401` sin afirmar revocación) y descarte de respuestas tardías obsoletas.
- [x] 4.3 Verificar separación de perfiles y preservación representativa de RF08 (`/propietario/**`) y portal público (`/`) en modo HTTP sin configuración HTTPS.
- [x] 4.4 Ejecutar Verify visual: capturas saneadas de `UI-U01` y `UI-U02` en `1440px`, `768px` y `390px` + `UI-U03`, `UI-U04`, registro deshabilitado y error `401`; verificadas tipografías (`Plus Jakarta Sans Variable`, `Inter Variable`) vía Font Loading API y cero desbordamiento horizontal.

## 5. Coordinación, documentación y cierre OpenSpec

- [x] 5.1 Generar `.ai-context/handoff-m01-usuarios-frontend.md` para coordinación con Codex (`codex/sprint03-modulo-establecimientos`) y actualizar `.ai-context/session-handoff.md`.
- [x] 5.2 Ejecutar `openspec validate --all --strict --no-interactive` y `git diff --check` sin ejecutar staging, commit, Sync, Archive, merge ni push.
