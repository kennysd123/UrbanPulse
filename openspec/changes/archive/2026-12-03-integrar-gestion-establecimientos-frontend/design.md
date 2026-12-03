# Diseño técnico: `integrar-gestion-establecimientos-frontend`

## 1. Contexto y contrato base

- **Base integrada:** `96e6b0d67ecac7a89e05cf1db444852a93047429` (`integration/sprint03-m01-m02-r1` con `M01-R2`).
- **Contratos OpenAPI verificados (sin cambios en las 9 rutas M02 respecto a `5a2e8bb...`):**
  - Registro habilitado: SHA-256 `2641f18f6f90df17584bb343e5939fc11610b745ab363a709ab337cc2d230702`
  - Registro deshabilitado: SHA-256 `cb4b86332ed5898d59cb4920eecf8d6dbf8b028a2714737e0fb514ab90df2abd`
- **Arquitectura:** Monolito frontend modular (`ADR-014`). `modules/usuarios/` no importa `modules/establecimientos/`. La composición administrativa y de rutas vive en `app/`.

## 2. Resolución de observaciones (`M02-F-OBS01` a `M02-F-OBS06`)

### M02-F-OBS01 — Rutas definitivas y separación de perfiles
- **Públicas:** `/`, `/establecimientos`, `/establecimientos/:establecimientoId`.
- **Propietario HTTPS (`/cuenta/establecimientos/**`):**
  - `/cuenta/establecimientos`: vista unificada `UI-P01 + UI-P02` (resumen del propietario basado en resultados cargados + listado de propios en los 3 estados con paginación y acceso a alta/detalle/edición).
  - `/cuenta/establecimientos/nuevo`: `UI-P03 V2` (evaluada antes que rutas dinámicas).
  - `/cuenta/establecimientos/:establecimientoId/editar`: `UI-P04 V2` (evaluada antes que detalle).
  - `/cuenta/establecimientos/:establecimientoId`: `UI-P05 V2` (detalle y revocación acotada de WhatsApp).
- **Administrador HTTPS:**
  - `/admin`: `UI-A01` (dashboard administrativo).
  - `/admin/establecimientos`: `UI-A02` (bandeja administrativa).
  - `/admin/establecimientos/:establecimientoId`: `UI-A03` (revisión, detalle, publicación y retirada).
- **Preservación RF08:** `/propietario/**` permanece exclusivo para el perfil demo Bearer (`OwnerLayout` / `OwnerSession`), sin fallback automático entre perfiles.

### M02-F-OBS02 — Contacto revocado y actualización pública
- `UI-C03 V2-R` se utiliza únicamente como referencia funcional del estado de contacto ausente; se **suprime** el CTA `"Consultar disponibilidad"` y no se declara aprobada la lámina completa.
- Si `enlaceWhatsApp` falta o no coincide con `^https://wa\.me/[1-9][0-9]{7,14}$`, `UI-C03 V2` renderiza `"Contacto no disponible"` sin incluir número, `wa.me`, `tel:` ni `mailto:` en el DOM ni ocultarlos mediante CSS.
- La ficha permanece `publicado` tras `PATCH {"contactoWhatsApp":null}`. Al volver a consultar o navegar hacia la ficha pública (`Cache-Control: no-store`), se refleja el estado vigente sin prometer invalidación instantánea en otras pestañas.

### M02-F-OBS03 — Indicadores y filtros locales
- Los KPIs en `UI-A01`, `UI-A02` y `UI-P01` nunca infieren totales globales por `hayMas === false` aislado: solo muestran conteos globales si `desplazamiento === 0 && !navegacion.hayMas && !navegacion.limiteNavegacionAlcanzado`; en otro caso muestran conteos explícitos de `"resultados cargados"` o `"No disponible"`.
- No se recorre automáticamente toda la colección paginada para calcular KPIs.
- Los filtros de texto, categoría y estado en `UI-A02` se etiquetan explícitamente como filtros locales sobre los resultados cargados.

### M02-F-OBS04 — Navegación contextual desde M01
- `AccountPage.tsx` incorpora únicamente una prop opcional `renderRoleActions?: (roles: UserRole[]) => ReactNode` (sin importar `modules/establecimientos/` ni modificar `LoginPage.tsx`, `RegisterPage.tsx` o `validacion-contrasena.ts`).
- `app/App.tsx` inyecta los accesos por rol efectivo: `cliente` → `"Explorar establecimientos"` (`/establecimientos`), `propietario` → `"Mis establecimientos"` (`/cuenta/establecimientos`), `administrador` → `"Panel administrativo"` (`/admin`). Multiples roles muestran únicamente sus accesos correspondientes, sin selector de rol.

### M02-F-OBS05 — Aislamiento de datos privados
- Se reutilizan `AuthProvider` y `useUserSession()`.
- Las consultas y formularios privados se vinculan al `principal.usuarioId` activo y a una generación de identidad/solicitud con `AbortController`.
- Ante cambio de principal, `401`, `ended` o `logout_uncertain`: se limpian estados y formularios privados en memoria, se abortan lecturas en vuelo, se descartan respuestas tardías obsoletas (evitando que un `401` previo invalide una nueva sesión) y se suspenden mutaciones protegidas.

### M02-F-OBS06 — Recursos gráficos y tipografías
- Reutilización de `assets/brand/*`, `assets/auth/*`, `assets/icons/categories/{glass,outline}/*`, `assets/states/*` y tipografías locales (`@fontsource-variable/plus-jakarta-sans@5.3.0`, `@fontsource-variable/inter@5.3.0`).
- Cuando falten fotografías reales, usar ilustraciones decorativas por categoría (nunca fotos de los mockups como registros reales). No instalar librerías de iconos ni fuentes; usar SVG locales ligeros solo si son indispensables.

## 3. Proxy HTTPS (`vite.config.ts`) y precisiones (`M02-F-OBS07` a `M02-F-OBS11`)

- **Proxy exacto (`M02-F-OBS08`, `OBS14`, `OBS15`):** Reglas mutuamente excluyentes según `URBANPULSE_PROPIETARIO_PERFIL` (`"https"` | `"demo"`):
  - En perfil `"https"` (`secure: true`, `changeOrigin: false`, `ca: URBANPULSE_API_TLS_CA`): únicamente `^/api/v1/usuarios/(?:registro|sesion)$`, `^/api/v1/establecimientos(?:/[A-Za-z0-9_-]{1,64})?(?:\?.*)?$`, `^/api/v1/propietario/establecimientos(?:/[A-Za-z0-9_-]{1,64})?(?:\?.*)?$` y `^/api/v1/admin/establecimientos(?:/[A-Za-z0-9_-]{1,64}(?:/estado-publicacion)?)?(?:\?.*)?$`. Cualquier ruta `/api/*` fuera de esas cuatro (incluidas `M03`/`M04` o demo) recibe `404` local (`Cache-Control: no-store`) sin reenviar cookies ni hacer fallback al backend demo.
  - En perfil `"demo"`: conserva exclusivamente las rutas demo RF08/RF09-B (incluyendo explícitamente `/activar` y `/desactivar` en Recursos, subsanando la omisión preexistente de `96e6b0d`) y devuelve `404` local para rutas HTTPS no habilitadas.
  - Configuraciones inválidas o contradictorias (`URBANPULSE_PROPIETARIO_PERFIL` distinto de `https`/`demo` o `https` sin `URBANPULSE_USUARIOS_ORIGIN`) fallan explícitamente al iniciar Vite.
- **Perfil explícito (`OBS18`):** `vite.config.ts` inyecta `__URBANPULSE_PROFILE__` (`"https"` | `"demo"`) en `shared/api/httpClient.ts` (`appProfile`). El perfil seleccionado durante el `build` debe coincidir con el perfil de ejecución (`vite preview`/`dev`), evitando configuraciones contradictorias. Nunca usar `status === "unavailable"` como selector de perfil ni exponer enlaces demo ante fallos de identidad HTTPS.
- **Navegación por roles (`OBS17`):** `PublicLayout.tsx` y `AccountPage.tsx` (`renderRoleActions`) muestran únicamente las rutas y etiquetas correspondientes a los roles efectivos: visitante (`Iniciar sesión` y `Área del propietario` → `/iniciar-sesion`), `cliente` sin otros roles (`Mi cuenta`), `propietario` (`Mi cuenta` y `Área del propietario` → `/cuenta/establecimientos`), `administrador` (`Mi cuenta` y `Panel administrativo` → `/admin`), y ambos accesos si concurren ambos roles.
- **Filtro `ubicacion` (`M02-F-OBS09`):** Soportado en `UI-C02 V2` junto con `q`, `categoria` y `distrito`, reiniciando `desplazamiento = 0` al cambiar filtros.
- **Mutaciones inciertas (`M02-F-OBS10`):** Sin reenvío automático de `POST` ni `PATCH`; bloqueo de doble envío en vuelo; relectura `GET` en `PATCH` distinguiendo estado observado de confirmación propia y conservando incertidumbre si el `GET` falla.
- **Sesión incierta y cambio de roles (`M02-F-OBS11`):** Limpieza de datos y formularios privados, `AbortController`, generaciones por sesión (`usuarioId` + `roles`) y solicitud, y suspensión de operaciones protegidas ante `logout_uncertain`.
