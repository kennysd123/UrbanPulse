# ADR-014 — Arquitectura Frontend Modular (Feature-Based Architecture)

- **Estado:** Adoptada (alcance estructural del Sprint 03 — change `modularizar-frontend-urbanpulse-v2`)
- **Fecha:** 2026-12-02
- **Contexto:** El frontend web de UrbanPulse (`frontend/src/`) creció durante el Sprint 02 sobre carpetas técnicas planas (`api/`, `components/`, `pages/`), mezclando flujos públicos (`UI-C01–UI-C04`, solicitudes) y privados (`P01–P12`). Para habilitar el desarrollo paralelo del Sprint 03 (`M01 Usuarios`, `UI-C05–UI-C07`, `Mis reservas`, `pagos`) sin microfrontends ni reconstrucción de la aplicación, se requiere aislar los módulos de negocio dentro de un monolito frontend modular.

## Decisión

Organizar `frontend/src/` mediante **Feature-Based Architecture** en cuatro raíces:

- `app/`: composición raíz (`main.tsx`, `App.tsx`), enrutamiento y layouts (`PublicLayout`, `OwnerLayout`, `styles.css`, `owner.css`, dashboard `P01`).
- `modules/<modulo>/`: módulos de negocio autocontenidos con subcarpetas según necesidad (`api/`, `components/`, `hooks/`, `pages/`, `types/`, `utils/`) y una única interfaz pública en `index.ts`.
  - Módulos activos: `usuarios`, `establecimientos`, `recursos`, `disponibilidad`, `solicitudes`.
  - Módulos reservados (sin carpetas vacías hasta su implementación): `reservas` (`UI-C05`, `UI-C07`, `Mis reservas`), `pagos` (`UI-C06`) y `servicios`.
- `shared/`: utilidades transversales (`httpClient.ts`, `useRead.ts`, `States.tsx`, `OwnerUi.tsx`, tipos civiles/tarifarios comunes y formateadores) **sin dependencias hacia `modules/` ni `app/`**.
- `assets/`: recursos gráficos preservados.

## Reglas de frontera y verificación

1. `shared/` no importa de `modules/` ni de `app/`.
2. `modules/*` no importa de `app/`.
3. El consumo externo de cualquier módulo se realiza exclusivamente a través de `modules/<modulo>/index.ts`.
4. Ningún archivo interno de un módulo importa su propio `index.ts` (prevención de ciclos de barrel).
5. Grafo acíclico permitido entre módulos:
   - `usuarios`: `[]`
   - `establecimientos`: `["usuarios"]`
   - `recursos`: `["establecimientos", "usuarios"]`
   - `disponibilidad`: `["establecimientos", "usuarios"]`
   - `solicitudes`: `["usuarios"]`
   - El fallback R2 en `PlaceDetailPage` (`establecimientos`) se inyecta por slot desde `app/App.tsx` para evitar el ciclo `establecimientos ↔ disponibilidad`.
6. Verificación estática reproducible sin dependencias externas adicionales: `npm --prefix frontend run check:boundaries` (`frontend/scripts/check-module-boundaries.mjs`).

## Consecuencias

- Se preservan React 19, TypeScript, Vite, Tailwind CSS, la identidad visual UrbanPulse V1, todas las URLs, contratos REST y eventos Socket.IO sin modificar `backend/`.
- Se conserva intacto [ADR-013](ADR-013-notificaciones-tiempo-real-agenda.md) (notificaciones en tiempo real de agenda) y todas las decisiones `ADR-001–ADR-012`.
