# Propuesta: Integrar gestión operativa de establecimientos en frontend (`M02`)

## Why

Con el cierre de `M01 Usuarios` (incluido `M01-R2` de contraseñas `8–128` puntos de código Unicode en la base `96e6b0d67ecac7a89e05cf1db444852a93047429`) y de `M02 Establecimientos` backend, la aplicación web modular (`ADR-014`) necesita incorporar la gestión operativa completa de establecimientos sobre el perfil HTTPS por cookie (`__Host-urbanpulse_sesion`), preservando intactos el portal de identidad `M01` y el perfil demo Bearer `RF08`.

## What Changes

Se propone un único incremento coherente en frontend (`modules/establecimientos/`, `app/` y `shared/`, más un slot opcional de navegación en `AccountPage.tsx` sin acoplar `usuarios` a `establecimientos`) para conectar las **9 operaciones REST HTTPS** de `M02`:

1. **Portal público (`UI-C01`, `UI-C02 V2`, `UI-C03 V2` y referencia funcional `UI-C03 V2-R`):** catálogo paginado con filtros acreditados (`q`, `categoria`, `distrito`, `ubicacion`), ficha pública informativa con proyección autorizada y estado explícito `"Contacto no disponible"` ante ausencia o revocación de `enlaceWhatsApp`, sin CTA operativos de reserva/disponibilidad ni datos simulados.
2. **Portal del propietario HTTPS (`/cuenta/establecimientos/**`, `UI-P01`, `UI-P02`, `UI-P03 V2`, `UI-P04 V2`, `UI-P05 V2`):** dashboard/listado propio en los tres estados (`borrador`, `publicado`, `retirado`), alta de borrador en 5 pasos visuales respaldados por un único `POST`, edición parcial de borrador con categoría inmutable y limpieza de opcionales con `null`, y revocación acotada de WhatsApp en `publicado` (`PATCH {"contactoWhatsApp":null}`).
3. **Portal administrativo HTTPS (`/admin/**`, `UI-A01`, `UI-A02`, `UI-A03`):** composición en `app/` sin crear un 9.º módulo `Administrador`, bandeja paginada, revisión privada con `titularidadAcreditada` (sin contacto del propietario), publicación (`borrador → publicado`) y retirada con motivo obligatorio (`publicado → retirado`) usando `estadoEsperado` y manejo de `409`.
4. **Composición HTTPS y aislamiento de sesión:** extensión explícita del proxy TLS en `vite.config.ts` hacia las rutas `M02` acreditadas, separación estricta respecto a `/propietario/**` (demo Bearer `RF08`), y limpieza/cancelación por generación ante cambio de principal, `401` o `logout_uncertain`.

## Capabilities

### New Capabilities

- `gestion-operativa-establecimientos-web`: Interfaz web modular para descubrimiento público, alta/edición/revocación de contacto del propietario y revisión/publicación/retirada administrativa de establecimientos bajo el perfil HTTPS `M01+M02`.

### Modified Capabilities

- Ninguna.

## Impact

- **Código afectado:** `frontend/src/modules/establecimientos/`, `frontend/src/app/` (`App.tsx`, `PublicLayout.tsx`, `AdminLayout.tsx`), `frontend/src/shared/`, `frontend/vite.config.ts`, y slot opcional `renderRoleActions` en `frontend/src/modules/usuarios/pages/AccountPage.tsx` (sin tocar `LoginPage.tsx`, `RegisterPage.tsx` ni `validacion-contrasena.ts`).
- **Fuera de alcance:** `backend/`, `M03 Recursos`, `M04 Disponibilidad`, `M05–M08`, fotografías reales, reseñas, favoritos, mapas interactivos, administración de usuarios y creación de un 9.º módulo `Administrador`. `RF16` permanece parcial y `PC-11` abierto.
