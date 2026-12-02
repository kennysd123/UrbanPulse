# Design: Integrar Identidad y Acceso de Usuarios Frontend (`M01`)

## Context

Sobre la base integrada `de5ff25884de4bdb837622925b081a6ea7bb46a0` (`integration/sprint03-base-modular-v2`), `frontend/src/modules/usuarios/` contiene únicamente la sesión temporal Bearer de demo RF08 (`useOwnerSession`, `OwnerLoginView`, `PrivateError`), mientras el backend ya expone `M01 Usuarios` sobre HTTPS con cookie `__Host-urbanpulse_sesion` (`backend/src/usuarios/presentacion/http-usuarios.ts`).

Se dispone del paquete visual definitivo `UrbanPulse-M01-Recursos-Visuales.zip` (transparencia real verificada) junto con `UI-U01-iniciar-sesion.png`, `UI-U02-crear-cuenta.png`, ondas SVG y 8 iconos SVG del complemento de autenticación.

## Goals / Non-Goals

**Goals:**
- Implementar `UI-U01` (`/iniciar-sesion`), `UI-U02` (`/crear-cuenta`), `UI-U03` (`/cuenta`) y `UI-U04` (estado integrado) dentro de `frontend/src/modules/usuarios/` con una **única fuente de estado de sesión persistente** para toda la aplicación, respetando `ADR-014`.
- Reproducir visualmente `UI-U01-iniciar-sesion.png` y `UI-U02-crear-cuenta.png` (logo con eslogan, fondo lavanda, ondas violetas, Arco del Triunfo ilustrado, siluetas y paisaje de Huamanga, tarjeta translúcida, botones degradados, panel promocional y responsive `1440px` / `768px` / `390px`) sin marcos de mockup ni láminas completas como fondo.
- Incorporar tipografías locales `@fontsource-variable/plus-jakarta-sans` (`5.3.0`, `OFL-1.1`) y `@fontsource-variable/inter` (`5.3.0`, `OFL-1.1`) sin CDN externo.
- Operar frontend y API bajo el mismo origen HTTPS (`Vite HTTPS + proxy TLS`) preservando `Secure`, `HttpOnly`, `SameSite=Lax` y validación TLS sin modificar `backend/`.
- Preservar íntegramente el perfil demo Bearer RF08 (`/propietario/**`).

**Non-Goals:**
- Implementar `M02` (Establecimientos HTTPS), `M05` (Reservas) o `M08` (Pagos).
- Implementar o simular *Google OAuth/OIDC*, *¿Olvidaste tu contraseña?*, *Nombre completo*, verificación de correo, términos ficticios o selección pública de roles.
- Modificar `backend/` o introducir `vite preview` como solución definitiva de producción.

## Estructura modular (`ADR-014`)

```text
frontend/src/
├── app/
│   ├── main.tsx                        # Importa una sola vez @fontsource-variable/{plus-jakarta-sans,inter} + AuthProvider
│   ├── App.tsx                         # Enrutamiento /iniciar-sesion, /crear-cuenta, /cuenta + preservación pública/demo
│   ├── styles.css                      # Tokens --font-heading: 'Plus Jakarta Sans Variable', ... / --font-body: 'Inter Variable', ...
│   └── layouts/
│       └── PublicLayout.tsx            # Navegación condicionada por estado de sesión/roles y capacidades acreditadas
├── modules/usuarios/
│   ├── api/usuarios.api.ts             # GET/POST/DELETE /v1/usuarios/sesion, POST/GET sonda /v1/usuarios/registro
│   ├── types/session.ts                # UserPrincipal, UserRole, AuthState, RegistrationAvailability + OwnerSession (RF08)
│   ├── hooks/
│   │   ├── useUserSession.tsx          # AuthProvider + useUserSession() (única fuente de estado persistente)
│   │   └── useOwnerSession.ts          # Preservado intacto para demo Bearer RF08
│   ├── components/
│   │   ├── AuthLayout.tsx              # Fondo lavanda, ondas SVG, ilustraciones transparentes Huamanga, logo y panel lateral
│   │   ├── AuthIcons.tsx               # 8 iconos SVG de autenticación (correo, candado, ojo, ojo-oculto, iniciar-sesion, crear-cuenta, usuario, volver)
│   │   ├── SessionStatusBanner.tsx     # UI-U04 integrado (sesión finalizada, caducada o cierre incierto 503)
│   │   ├── OwnerLoginView.tsx          # Preservado para RF08
│   │   └── PrivateError.tsx            # Preservado para RF08
│   ├── pages/
│   │   ├── LoginPage.tsx               # UI-U01 (/iniciar-sesion)
│   │   ├── RegisterPage.tsx            # UI-U02 (/crear-cuenta)
│   │   └── AccountPage.tsx             # UI-U03 (/cuenta)
│   └── index.ts                        # Interfaz pública estable del módulo
├── assets/auth/                        # arco-del-triunfo-transparente.webp (902x643), paisaje-huamanga-transparente.webp (1166x429),
│                                       # silueta-huamanga-refinada.svg, ondas-violetas.svg, logo-con-eslogan.png, iconos/*.svg
└── shared/api/httpClient.ts            # Preserva Bearer opcional + soporte Retry-After en ApiError (429) y respuestas vacías (202/204)
```

Grafo de dependencias (`check:boundaries`): `usuarios` sigue con `[]` dependencias hacia otros módulos (`0` ciclos, `0` violaciones).

## Tipografías autorizadas (`M01-F-R1-02`)

- Paquetes verificados en registro npm oficial (licencia **SIL OFL 1.1**, sin descargas CDN en runtime):
  - `@fontsource-variable/plus-jakarta-sans@5.3.0` → `'Plus Jakarta Sans Variable'` (`--heading` / encabezados).
  - `@fontsource-variable/inter@5.3.0` → `'Inter Variable'` (texto general, formularios y controles).
- Fallback preservado: `"Segoe UI", system-ui, sans-serif`.
- Importación única en `frontend/src/app/main.tsx` sin duplicar binarios manuales en `assets/`.

## Seguridad y concurrencia (`M01-F-R1-06`)

- **Única fuente de sesión:** `AuthProvider` en `app/main.tsx` expone el estado compartido de `useUserSession` a toda la app; ninguna pantalla mantiene sesión independiente.
- **Secretos:** nunca almacenar tokens/cookies en JS, `localStorage` ni `sessionStorage`.
- **Generaciones y mutaciones:** `requestGenerationRef` descarta respuestas tardías; `AbortController` cancela lecturas del cliente (sin asumir cancelación del efecto en servidor). `mutationLockRef` bloquea mutaciones login/logout concurrentes y evita doble envío en la misma pestaña (sin afirmar resolución de concurrencia entre pestañas por un lock React).
- **Logout incierto (`503` / red):** ocultar inmediatamente datos privados, suspender operaciones protegidas, no afirmar revocación confirmada, permitir reintento explícito o consulta `GET /api/v1/usuarios/sesion` (`200` acredita sesión vigente; `401` ausencia de sesión utilizable).
- **Login incierto (respuesta perdida en `POST`):** consultar `GET /api/v1/usuarios/sesion` antes de repetir la mutación; sin reintentos automáticos de escritura.
- **Autorregistro:** sonda `GET /api/v1/usuarios/registro` (`405 Allow: POST` → habilitado; `404` → deshabilitado; `503`/error → indeterminado); si `POST` devuelve `404`, transicionar a deshabilitado.

## Composición HTTPS concreta (`M01-F-R1-04`, sin modificar `backend/`)

| Aspecto | Detalle de configuración |
|---|---|
| **Variables frontend (`frontend/vite.config.ts`)** | `URBANPULSE_USUARIOS_ORIGIN` (target HTTPS del servidor `app-usuarios.js`, p. ej. `https://127.0.0.1:3444`), `URBANPULSE_WEB_TLS_CLAVE` (clave PEM del servidor Vite), `URBANPULSE_WEB_TLS_CERT` (certificado PEM del servidor Vite con SAN acorde al host/IP), `URBANPULSE_API_TLS_CA` (CA/certificado PEM para validar TLS del backend piloto). |
| **Variable backend (distinta)** | `URBANPULSE_USUARIOS_ORIGEN` = origen exacto del navegador/Vite (p. ej. `https://127.0.0.1:5190`), para que `req.headers.origin === origen` en `http-usuarios.ts` valide sin falsificar `Origin`. |
| **Proxy y TLS** | Ruta proxy restringida exclusivamente a `^/api/v1/usuarios/(?:registro\|sesion)$`; `secure: true`, `changeOrigin: false`, `agent: new https.Agent({ ca })`. Prohibido `secure: false` o `NODE_TLS_REJECT_UNAUTHORIZED=0`. |
| **Perfil explícito y fallback demo** | Si no se configuran `URBANPULSE_USUARIOS_ORIGIN` ni TLS web, Vite opera en HTTP estándar preservando el perfil demo Bearer RF08 (`/propietario/**`) sin presentar autenticación persistente como operativa ni redirigir operaciones demo hacia el piloto HTTPS. |
| **Producción** | Reverse proxy TLS único en el dominio público; `vite preview` con HTTPS queda limitado a verificación local/piloto controlado. |
