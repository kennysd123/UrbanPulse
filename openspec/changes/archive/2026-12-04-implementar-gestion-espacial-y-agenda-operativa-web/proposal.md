# Proposal: implementar-gestion-espacial-y-agenda-operativa-web (FE-CF01)

## Why

El backend `CF01` quedó integrado en `integration/sprint03-cf01-m08-r1` (`HEAD: ed911fd933924f5da8752c04210e5055a34935aa`) sobre SQLite v5, exponiendo las seis operaciones privadas HTTPS para configuración espacial (`UI-P18`) y agenda operativa / ocupaciones (`UI-P16`), y el diseño visual `M05-R2` recibió aprobación visual condicionada el `2026-12-04`. Actualmente el frontend HTTPS carece de las vistas, adaptadores API, manejo de `Idempotency-Key`, lectura de revisión aplicable/última, gestión de cobertura indeterminada y enlaces de navegación para `UI-P18` y `UI-P16`.

## What Changes

- **Reutilización de capabilities existentes (sin crear capabilities redundantes):**
  - `gestion-operativa-recursos-web`: añade los requisitos de **UI-P18 — Configuración espacial** (`GET/PUT /configuracion-espacial`, unidades físicas estables, altas por alias locales, asignaciones, recursos compuestos, revisión aplicable vs `revisionUltima`, vigencia prospectiva, historial, cobertura acreditada/indeterminada y conflictos).
  - `gestion-operativa-disponibilidad-web`: añade los requisitos de **UI-P16 — Agenda operativa** (`GET/POST/PATCH /ocupaciones` y `POST /ocupaciones/{ocupacionId}/revocacion`, restricciones operativas, compromisos externos, paginación por cursor, `esRevisionActual`, corrección prospectiva, revocación, precisión de segundos en `America/Lima`, vista multicancha opcional sobre datos reales cuando exista configuración aplicable y diferenciación estricta frente a reservas confirmadas).
- **Rutas privadas HTTPS bajo `PortalShellLayout` y carga diferida (`DT-FE-01`):**
  - `UI-P18`: `/cuenta/espacio` (selector/entrada) y `/cuenta/establecimientos/:establecimientoId/espacio`.
  - `UI-P16`: `/cuenta/ocupaciones` (selector/entrada) y `/cuenta/establecimientos/:establecimientoId/ocupaciones`.
- **Resiliencia e idempotencia (`Idempotency-Key`):** Toda mutación genera `Idempotency-Key` (`1–64` caracteres `[A-Za-z0-9_-]`), conserva clave + DTO canónico ante `503`/timeout/respuesta incierta para reintento explícito sin duplicar operaciones, y exige relectura + nueva clave ante `409 revision_desactualizada`.
- **Proxy HTTPS (`vite.config.ts`) y preservación contractual:** Se habilitan en el proxy HTTPS las cuatro rutas `/configuracion-espacial` y `/ocupaciones*`, sin tocar backend, M01–M04-R2 (agenda pública informativa), reservas reales, retenciones ni pasarela de pagos (`M08`).
