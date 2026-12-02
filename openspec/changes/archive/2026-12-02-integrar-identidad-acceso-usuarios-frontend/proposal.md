# Proposal

## Why

La base integrada `de5ff25884de4bdb837622925b081a6ea7bb46a0` (`integration/sprint03-base-modular-v2`) ya cuenta con el frontend modularizado (`ADR-014`, `frontend/src/modules/usuarios/`) y el backend de identidad y acceso de `M01 Usuarios` operando bajo HTTPS con cookie `__Host-urbanpulse_sesion` (`openspec/specs/identidad-acceso-usuarios/spec.md`). Sin embargo, el frontend solo dispone de la credencial Bearer temporal de demo (`/propietario/**`) y carece de las interfaces públicas de inicio de sesión, registro condicionado y gestión de sesión (`UI-U01` a `UI-U04`).

Integrar las interfaces `UI-U01` a `UI-U04` dentro de `frontend/src/modules/usuarios/` habilita la autenticación real de usuarios con fidelidad visual a las láminas oficiales `UI-U01-iniciar-sesion.png` y `UI-U02-crear-cuenta.png`, preservando intacto el perfil demo RF08 y preparando el terreno para los incrementos de `M02` (Establecimientos), `M05` (Reservas) y `M08` (Pagos).

## What Changes

- Implementar en `frontend/src/modules/usuarios/` las vistas y lógica de identidad contra el contrato real de `M01 Usuarios`:
  - `UI-U01` (`/iniciar-sesion`): inicio de sesión con `correo` y `contrasena`, mostrar/ocultar contraseña y navegación condicionada a registro.
  - `UI-U02` (`/crear-cuenta`): panel promocional lateral en escritorio + registro de cliente (`correo`, `contrasena`, `confirmarContrasena` validada solo en frontend) condicionado a la sonda `GET /api/v1/usuarios/registro` (`405 Allow: POST` vs `404` vs capacidad indeterminada).
  - `UI-U03` (`/cuenta`): visualización del principal efectivo (`usuarioId`, `roles`) y cierre de sesión (`DELETE /api/v1/usuarios/sesion`).
  - `UI-U04`: estado integrado en navegación para sesión finalizada (`204`), caducada (`401`) o cierre incierto (`503`), sin añadir rutas innecesarias.
- Incorporar composición HTTPS en `frontend/vite.config.ts` (y adaptación mínima en `shared/api/httpClient.ts` para `Retry-After` en `429` y respuestas vacías `202`/`204`) sirviendo frontend y API bajo el mismo origen HTTPS, conservando `Secure`, `HttpOnly` y validación TLS sin modificar `backend/`.
- Integrar los recursos visuales definitivos con transparencia real de `UrbanPulse-M01-Recursos-Visuales.zip` (`arco-del-triunfo-transparente.webp` `902×643 px`, `paisaje-huamanga-transparente.webp` `1166×429 px`, `silueta-huamanga-refinada.svg`, `ondas-violetas.svg`, iconos SVG y logos oficiales) en `frontend/src/assets/auth/`, e incorporar exclusivamente las dos dependencias tipográficas autorizadas `@fontsource-variable/plus-jakarta-sans` (`5.3.0`, licencia `SIL OFL 1.1`) y `@fontsource-variable/inter` (`5.3.0`, licencia `SIL OFL 1.1`) sin CDN externo.

### No-objetivos y límites

- No implementar `M02` (Establecimientos en perfil HTTPS), `M05` (Reservas: `UI-C05`, `UI-C07`, `Mis reservas`) ni `M08` (Pagos: `UI-C06`).
- No implementar ni simular *Continuar con Google* (OAuth/OIDC), recuperación/restablecimiento de contraseña, verificación de correo, campo *Nombre completo*, aceptación formal de términos ni selección pública de roles.
- No reemplazar ni alterar el perfil demo Bearer RF08 (`/propietario/**`).
- No modificar `backend/` ni ampliar el contrato REST de Usuarios.

## Capabilities

### New Capabilities

- `identidad-acceso-usuarios-web`: Interfaces web (`UI-U01` a `UI-U04`), máquina de estados de sesión por cookie `__Host-urbanpulse_sesion`, sonda de autorregistro condicionado, prevención de respuestas obsoletas, accesibilidad y composición bajo el mismo origen HTTPS.

### Modified Capabilities

Ninguna. Se preservan intactas las 29 specs vigentes en `openspec/specs/`, incluida `identidad-acceso-usuarios`.

## Impact

- **Fuentes de verdad consultadas:**
  - `AGENTS.md`, `SDD.md`, `ADR-001–ADR-014` (`ADR-014` frontend modular adoptado).
  - `openspec/specs/identidad-acceso-usuarios/spec.md` (vigente) y revisión contractual aceptada en `revision-contrato-m01-usuarios.md` (OpenAPI SHA-256 `2C722CF92AAC5FA3F466F99B04BD2118AD02F56B1DC177F7899D8A5E8AF6397A`).
  - Planificación preliminar aprobada en `.ai-context/planificacion-m01-frontend/` y láminas `UI-U01-iniciar-sesion.png` / `UI-U02-crear-cuenta.png`.
- **Código afectado (en fase Apply autorizada):** `frontend/src/modules/usuarios/**`, `frontend/src/app/{App.tsx,layouts/PublicLayout.tsx,styles.css}`, `frontend/src/shared/api/httpClient.ts`, `frontend/vite.config.ts` y assets/fuentes locales en `frontend/src/assets/`.
- **Sistemas no afectados:** `backend/`, perfiles demo RF08/R3/RF09-D, `main`, `integration/sprint03-base-modular-v2` y módulos `establecimientos`, `recursos`, `disponibilidad`, `solicitudes`.
