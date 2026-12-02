# Design: Modularización Frontend UrbanPulse V2

## Context

El frontend actual (`frontend/src/`) está organizado por capas técnicas planas (`api/`, `components/`, `pages/`, `app/`) heredadas del Sprint 02 (SHA base `c14680e2916d9a5b9f4e3575297650dd2e950d5c`). Consta de **38 archivos** (24 de código/estilos y 14 assets) sobre React 19.3.1, TypeScript 5.9.3, Vite 8.4.0, Tailwind CSS 4.3.5 y `socket.io-client` 4.8.4.

Principales acoplamientos detectados en la inspección focalizada:
- `api/owner.ts` mezcla rutas, tipos y formateadores de `establecimientos`, `recursos`, `solicitudes` y `disponibilidad`.
- `api/contracts.ts` mezcla tipos compartidos (`CivilDate`, `CivilTime`, `Tariff`, `CatalogResponse`) con contratos específicos de `establecimientos`, `disponibilidad` y `solicitudes`.
- `components/OwnerUi.tsx` mezcla utilidades genéricas (`OwnerLink`, `OwnerHeading`) con `PrivateError` (sesión/auth) y `EstablishmentSelector` (consulta de borradores de `establecimientos`).
- `pages/OwnerPanel.tsx` concentra simultáneamente el layout del propietario, el enrutamiento privado, la verificación de capacidades en `/openapi.json` y la autenticación temporal Bearer en memoria.
- `pages/CourtAgenda.tsx` embebe el hook `useAgendaFeed` (polling REST 30s + invalidación Socket.IO), mientras `api/use-agenda-realtime.ts` vive separado en `api/`.

## Goals / Non-Goals

**Goals:**
- Reorganizar `frontend/src/` en un **monolito frontend modular** basado en **Feature-Based Architecture** (`app/`, `modules/`, `shared/`, `assets/`).
- Alinear los módulos de negocio con los ocho módulos del sistema (`usuarios`, `establecimientos`, `recursos`, `disponibilidad`, `reservas`, `solicitudes`, `servicios`, `pagos`), creando únicamente los que tienen implementación activa hoy y reservando documentalmente los espacios futuros (`UI-C05`, `UI-C06`, `UI-C07`, `Mis reservas`).
- Establecer fronteras explícitas de importación, interfaces públicas mediante `index.ts` sin ciclos y mecanismos ligeros de verificación.
- Preservar al 100 % URLs, contratos REST, eventos Socket.IO, estilos, responsive, autenticación temporal, editor P12, polling REST, recuperación de errores y comandos `vite dev` / `vite preview`.

**Non-Goals:**
- Microfrontends, lazy-loading complejo o cambios de bundler/router.
- Cambios en `backend/`, `openspec/specs/`, contratos API o identidad visual UrbanPulse V1.
- Creación de carpetas vacías o implementaciones ficticias para `reservas`, `pagos` o `servicios`.
- Instalación de nuevas dependencias npm durante Propose.

## Árbol actual (`frontend/src/`)

```text
frontend/src/
├── api/
│   ├── client.ts
│   ├── contracts.ts
│   ├── owner.ts
│   ├── use-agenda-realtime.ts
│   └── use-read.ts
├── app/
│   └── main.tsx
├── assets/
│   ├── huamanga-futbol.webp
│   ├── brand/ (logo-horizontal.png, simbolo.png)
│   ├── icons/categories/glass/ (canchas.svg, karaokes.svg, recreos.svg, salones.svg)
│   ├── icons/categories/outline/ (canchas.svg, karaokes.svg, recreos.svg, salones.svg)
│   └── states/ (error-conexion.webp, inicio-sesion.webp, sin-resultados.webp)
├── components/
│   ├── CourtAvailability.tsx
│   ├── OwnerUi.tsx
│   ├── Places.tsx
│   └── States.tsx
├── pages/
│   ├── Catalog.tsx
│   ├── CourtAgenda.tsx
│   ├── EventRequest.tsx
│   ├── Home.tsx
│   ├── OwnerCalendar.tsx
│   ├── ownerCalendarEditor.ts
│   ├── OwnerDrafts.tsx
│   ├── OwnerPanel.tsx
│   ├── OwnerRequests.tsx
│   ├── OwnerResources.tsx
│   ├── PlaceDetail.tsx
│   ├── RequestDetail.tsx
│   └── owner.css
└── styles.css
```

## Árbol propuesto (`frontend/src/`)

```text
frontend/src/
├── app/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles.css
│   └── layouts/
│       ├── PublicLayout.tsx
│       ├── OwnerLayout.tsx
│       └── owner.css
├── modules/
│   ├── usuarios/
│   │   ├── components/
│   │   │   ├── OwnerLoginView.tsx
│   │   │   └── PrivateError.tsx
│   │   ├── hooks/
│   │   │   └── useOwnerSession.ts
│   │   ├── types/
│   │   │   └── session.ts
│   │   └── index.ts
│   ├── establecimientos/
│   │   ├── api/
│   │   │   └── establecimientos.api.ts
│   │   ├── components/
│   │   │   ├── CategoryIcon.tsx
│   │   │   ├── EstablishmentSelector.tsx
│   │   │   └── PlaceCard.tsx
│   │   ├── pages/
│   │   │   ├── CatalogPage.tsx
│   │   │   ├── HomePage.tsx
│   │   │   ├── OwnerDraftsPage.tsx
│   │   │   └── PlaceDetailPage.tsx
│   │   ├── types/
│   │   │   └── establecimiento.ts
│   │   └── index.ts
│   ├── recursos/
│   │   ├── api/
│   │   │   └── recursos.api.ts
│   │   ├── pages/
│   │   │   └── OwnerResourcesPage.tsx
│   │   ├── types/
│   │   │   └── recurso.ts
│   │   └── index.ts
│   ├── disponibilidad/
│   │   ├── api/
│   │   │   └── disponibilidad.api.ts
│   │   ├── components/
│   │   │   └── CourtAvailabilityPanel.tsx
│   │   ├── hooks/
│   │   │   ├── useAgendaFeed.ts
│   │   │   └── useAgendaRealtime.ts
│   │   ├── pages/
│   │   │   ├── CourtAgendaPage.tsx
│   │   │   └── OwnerCalendarPage.tsx
│   │   ├── types/
│   │   │   └── disponibilidad.ts
│   │   ├── utils/
│   │   │   └── ownerCalendarEditor.ts
│   │   └── index.ts
│   └── solicitudes/
│       ├── api/
│       │   └── solicitudes.api.ts
│       ├── pages/
│       │   ├── EventRequestPage.tsx
│       │   ├── OwnerRequestsPage.tsx
│       │   └── RequestDetailPage.tsx
│       ├── types/
│       │   └── solicitud.ts
│       └── index.ts
├── shared/
│   ├── api/
│   │   └── httpClient.ts
│   ├── components/
│   │   ├── OwnerUi.tsx
│   │   └── States.tsx
│   ├── hooks/
│   │   └── useRead.ts
│   ├── types/
│   │   └── common.ts
│   └── utils/
│       └── formatters.ts
└── assets/ (sin cambios — 14 archivos preservados en sus rutas)
```

> Nota: `styles.css` puede permanecer en `frontend/src/styles.css` o moverse a `frontend/src/app/styles.css`; mantenerlo en `app/styles.css` (o `src/styles.css` si se prefiere mínimo impacto) requiere verificar la ruta relativa `./assets/huamanga-futbol.webp` en el CSS si existiera referencia relativa. En `Design` se fija verificar cualquier `url(...)` en `styles.css` antes de moverlo, o conservar `frontend/src/styles.css` en la raíz de `src/` si referencia `assets/` directamente.

### Espacios arquitectónicos reservados para Sprint 03 (sin carpetas vacías)

| Módulo reservado | Alcance futuro Sprint 03 | Regla de integración prevista |
|---|---|---|
| `modules/reservas/` | `UI-C05` (resumen/inicio de reserva), `UI-C07` (confirmación/resultado) y `Mis reservas` (historial del cliente) | Consumirá `disponibilidad` (bloques) y `pagos` (`UI-C06`) vía sus `index.ts`; no se crean archivos ni implementaciones ficticias en este change. |
| `modules/pagos/` | `UI-C06` (pasarela/verificación backend) y registro de saldo (`HU14/RF20`, sujeto a `ADR-012` y `PC-06–PC-08`) | Se integrará con `reservas` sin exponer autoridad financiera en navegador. |
| `modules/servicios/` | Catálogo/gestión detallada de servicios complementarios de establecimiento/evento | Mientras no tenga UI propia, `Tariff` y formateadores residen en `shared/types/common.ts` y `shared/utils/formatters.ts`. |

## Matriz archivo actual → destino y distribución funcional

| Archivo actual | Destino propuesto | Módulo / Capa | Cobertura funcional |
|---|---|---|---|
| `src/app/main.tsx` | `src/app/main.tsx` + `src/app/App.tsx` + `src/app/layouts/PublicLayout.tsx` | `app` | Entrypoint, router público/privado, layout público |
| `src/pages/OwnerPanel.tsx` | `src/app/layouts/OwnerLayout.tsx` + `src/modules/usuarios/{hooks/useOwnerSession.ts,components/OwnerLoginView.tsx}` | `app` + `usuarios` | `P01` (Dashboard y composición en `app/`), `/openapi.json` gates; `usuarios` gestiona estado/comportamiento de sesión Bearer temporal en memoria |
| `src/pages/owner.css` | `src/app/layouts/owner.css` | `app` | Estilos del panel propietario |
| `src/styles.css` | `src/styles.css` (o `src/app/styles.css` previa revisión de `url()`) | `app` | Design tokens UrbanPulse V1 y estilos globales |
| `src/api/client.ts` | `src/shared/api/httpClient.ts` + rutas por dominio en cada `modules/*/api/*.api.ts` | `shared` + `modules/*` | `ApiError`, `read`, `writeOwner`, `call`, `apiBase` |
| `src/api/use-read.ts` | `src/shared/hooks/useRead.ts` | `shared` | Hook de lectura con `AbortController` y retry |
| `src/components/States.tsx` | `src/shared/components/States.tsx` | `shared` | `EmptyState`, `Loading`, `ReadError` |
| `src/components/OwnerUi.tsx` | `src/shared/components/OwnerUi.tsx` + `src/modules/usuarios/components/PrivateError.tsx` + `src/modules/establecimientos/components/EstablishmentSelector.tsx` | `shared` + `usuarios` + `establecimientos` | `OwnerLink`/`OwnerHeading`, errores 401/403/503, selector de borradores |
| `src/api/contracts.ts` | `src/shared/types/common.ts` + `modules/{establecimientos,disponibilidad,solicitudes}/types/` | `shared` + `modules/*` | Tipos civiles/tarifa comunes y contratos por dominio |
| `src/api/owner.ts` | `modules/{establecimientos,recursos,disponibilidad,solicitudes}/{api,types}/` + `shared/utils/formatters.ts` | `modules/*` + `shared` | Contratos y rutas privadas del propietario |
| `src/components/Places.tsx` | `src/modules/establecimientos/components/{PlaceCard,CategoryIcon}.tsx` + `src/shared/utils/formatters.ts` | `establecimientos` + `shared` | Tarjeta de catálogo, icono de categoría, `tariffText` |
| `src/pages/Home.tsx` | `src/modules/establecimientos/pages/HomePage.tsx` | `establecimientos` | `UI-C01` (Inicio y búsqueda) |
| `src/pages/Catalog.tsx` | `src/modules/establecimientos/pages/CatalogPage.tsx` | `establecimientos` | `UI-C02` (Catálogo, filtros y paginación) |
| `src/pages/PlaceDetail.tsx` | `src/modules/establecimientos/pages/PlaceDetailPage.tsx` | `establecimientos` | `UI-C03` (Ficha pública y tarjetas de canchas) |
| `src/pages/OwnerDrafts.tsx` | `src/modules/establecimientos/pages/OwnerDraftsPage.tsx` | `establecimientos` | `P02–P05` (Borradores de establecimientos) |
| `src/pages/OwnerResources.tsx` | `src/modules/recursos/pages/OwnerResourcesPage.tsx` | `recursos` | `P06–P09` (Recursos propios) |
| `src/components/CourtAvailability.tsx` | `src/modules/disponibilidad/components/CourtAvailabilityPanel.tsx` | `disponibilidad` | Fallback R2 en `UI-C03` |
| `src/api/use-agenda-realtime.ts` | `src/modules/disponibilidad/hooks/useAgendaRealtime.ts` | `disponibilidad` | Hook Socket.IO (`agenda.suscribir`, `agenda.cambiada`) |
| `src/pages/CourtAgenda.tsx` | `src/modules/disponibilidad/pages/CourtAgendaPage.tsx` + `hooks/useAgendaFeed.ts` | `disponibilidad` | `UI-C04` (Agenda pública R3 + polling REST 30s + Socket.IO) |
| `src/pages/OwnerCalendar.tsx` | `src/modules/disponibilidad/pages/OwnerCalendarPage.tsx` | `disponibilidad` | `P12` (Calendario y editor de bloques) |
| `src/pages/ownerCalendarEditor.ts` | `src/modules/disponibilidad/utils/ownerCalendarEditor.ts` | `disponibilidad` | Validaciones y diff del editor `P12` |
| `src/pages/EventRequest.tsx` | `src/modules/solicitudes/pages/EventRequestPage.tsx` | `solicitudes` | Solicitud pública de evento + recuperación de incertidumbre |
| `src/pages/RequestDetail.tsx` | `src/modules/solicitudes/pages/RequestDetailPage.tsx` | `solicitudes` | Detalle público de solicitud |
| `src/pages/OwnerRequests.tsx` | `src/modules/solicitudes/pages/OwnerRequestsPage.tsx` | `solicitudes` | `P10–P11` (Bandeja y detalle de solicitudes) |
| `src/assets/**` (14 archivos) | `src/assets/**` (sin cambios) | `assets` | Recursos gráficos UrbanPulse V1 |

## Dependencias entre módulos y prevención de ciclos

### Grafo de dependencias permitido

```text
app/  ──▶  modules/*/index.ts, shared/*, assets/*
modules/establecimientos ──▶ modules/usuarios/index.ts (OwnerSession, PrivateError), shared/*, assets/*
modules/recursos         ──▶ modules/establecimientos/index.ts (solo EstablishmentSelector), modules/usuarios/index.ts (OwnerSession, PrivateError), shared/*
modules/disponibilidad   ──▶ modules/establecimientos/index.ts (EstablishmentSelector, PlaceResponse), modules/usuarios/index.ts (OwnerSession, PrivateError), shared/*
modules/solicitudes      ──▶ modules/usuarios/index.ts (OwnerSession, PrivateError), shared/*
modules/usuarios         ──▶ shared/*, assets/*
shared/                  ──▶ assets/* (únicamente States.tsx; NUNCA importa de modules/ ni app/)
```

### Comunicación y desacoplamiento clave

1. **`PlaceDetailPage` (`UI-C03`) vs `CourtAvailabilityPanel` (`R2`)**: para evitar que `establecimientos` importe directamente desde `disponibilidad` (lo que crearía un ciclo `establecimientos ↔ disponibilidad` porque `CourtAgendaPage` lee `PlaceResponse` de `establecimientos`), `PlaceDetailPage` recibirá el fallback R2 mediante un prop/slot opcional (`renderFallbackAvailability?: (resources) => ReactNode`) inyectado desde `app/App.tsx`. Así el grafo es estrictamente acíclico (DAG).
2. **Interfaces públicas (`index.ts`)**: cada módulo expone únicamente las páginas, componentes, tipos y rutas necesarias para `app/` u otros módulos consumidores; nunca se importan rutas internas (`modules/X/api/...` o `modules/X/utils/...`) desde fuera del módulo `X`.
3. **Barrels seguros**: ningún archivo interno de un módulo importa de su propio `index.ts` (se usan imports relativos internos dentro del mismo módulo) para evitar ciclos de reexportación en Vite/TypeScript.

### Mecanismo ligero de verificación de límites arquitectónicos

Dado que no se instalan dependencias nuevas y se requiere reproducibilidad:
- Se implementa `frontend/scripts/check-module-boundaries.mjs` usando Node.js y la API de compilación de `typescript` ya instalada en `devDependencies`, registrado en `frontend/package.json` (`"check:boundaries": "node scripts/check-module-boundaries.mjs"`).
- El script resuelve imports reales (incluyendo `import type` y reexportaciones `export ... from ...`) y verifica:
  1. Ausencia de ciclos entre archivos y entre módulos.
  2. `shared/` no depende de `modules/` ni de `app/`.
  3. `modules/` no depende de `app/`.
  4. Consumo externo de cada módulo únicamente a través de `modules/<m>/index.ts`.
  5. Dependencias entre módulos estrictamente dentro del grafo permitido.
  6. Ausencia de imports hacia el propio `index.ts` dentro de un mismo módulo.
  7. Registro explícito de excepciones justificadas (por defecto lista vacía `[]`).
- Se acredita en pruebas aisladas con fixtures temporales que el verificador detecta al menos una violación de frontera y un ciclo.

## Estrategia de migración incremental

1. **Crear estructura destino y capa `shared/` + `usuarios/`**: mover `httpClient.ts`, `useRead.ts`, `States.tsx`, `OwnerUi.tsx` base, `common.ts`, `formatters.ts` y `usuarios/`.
2. **Migrar módulos de dominio uno por uno** (`solicitudes` → `recursos` → `disponibilidad` → `establecimientos`), manteniendo temporalmente reexports o actualizando imports en el mismo lote de Apply para que no coexistan dos implementaciones paralelas al cerrar la migración.
3. **Extraer `app/App.tsx`, `PublicLayout.tsx` y `OwnerLayout.tsx`**: conectar todas las rutas públicas (`/`, `/establecimientos`, `/establecimientos/:id`, `/establecimientos/:id/recursos/:recursoId`, `/solicitudes/nueva`, `/solicitudes/:id`) y privadas (`/propietario/**`).
4. **Eliminar carpetas antiguas vacías** (`src/api/`, `src/components/`, `src/pages/`) al completar el último movimiento.
5. **Verificación integral**: `npm run typecheck`, `npm run build`, verificación de ciclos/fronteras y pruebas funcionales/visuales en `vite dev` y `vite preview`.

## Risks / Trade-offs

- **Riesgo de rutas relativas rotas en `assets/` o `styles.css`**: mitigar verificando `url(...)` en CSS y ejecutando `npm run build` tras mover archivos.
- **Riesgo de regresión en el router manual (`location.pathname` / `history.pushState`)**: mitigar conservando intactas las expresiones regulares de rutas en `App.tsx` y `OwnerLayout.tsx` y probando navegación directa y botón atrás/adelante del navegador.
- **Riesgo de ciclos por barrel `index.ts`**: mitigar prohibiendo imports desde `./index` dentro del propio módulo y usando slot de composición en `App.tsx` para el fallback R2 de `PlaceDetailPage`.
- **Riesgo de dependencias ocultas en `node_modules` ausente en worktree limpio**: para ejecutar `tsc`/`vite build` en Apply será necesario `npm ci` en `frontend/` (solo lectura de lockfile, sin alterar `package-lock.json`).

## Documentación arquitectónica autorizada

- Registrar la decisión de modularización frontend como **ADR-014** en `Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md` y `Doc/01-analisis-de-sistema/adr/ADR-014-arquitectura-frontend-modular.md` (sin sobrescribir `ADR-013-notificaciones-tiempo-real-agenda.md` ni alterar decisiones previas).
- Actualizar `frontend/README.md` con la arquitectura Feature-Based, estructura de directorios, responsabilidades, fronteras, interfaces públicas, grafo de dependencias, comando `check:boundaries` y procedimiento para agregar nuevos módulos.
