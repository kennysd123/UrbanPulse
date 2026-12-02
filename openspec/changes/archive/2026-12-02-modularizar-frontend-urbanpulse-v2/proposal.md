# Proposal

## Why

El frontend actual de UrbanPulse (`frontend/src/`) concentra sus 24 archivos de código/estilos en carpetas técnicas planas (`api/`, `components/`, `pages/`, `app/`), mezclando dominios públicos y privados (catálogo, fichas, agenda R3, solicitudes de evento, borradores, recursos y editor P12). Esta estructura acopla módulos distintos antes de abordar las pantallas pendientes del Sprint 03 (`UI-C05`, `UI-C06`, `UI-C07` y `Mis reservas`) y dificulta el desarrollo paralelo sin regresiones.

Adoptar una **arquitectura frontend modular por funcionalidades de negocio** (Feature-Based Architecture / monolito frontend modular) sobre `app/`, `modules/`, `shared/` y `assets/` permite aislar los módulos de negocio manteniendo intactos React, TypeScript, Vite, la identidad visual UrbanPulse V1 y todos los contratos REST y Socket.IO vigentes.

## What Changes

- Reorganizar `frontend/src/` (refactoring estructural puro, sin cambios funcionales) en:
  - `app/`: composición raíz (`main.tsx`, `App.tsx`), enrutamiento y layouts (`PublicLayout`, `OwnerLayout` y `owner.css`).
  - `modules/`: módulos de negocio con implementación activa en el SHA base `c14680e2916d9a5b9f4e3575297650dd2e950d5c`:
    - `usuarios` (estado y comportamiento de sesión temporal Bearer en memoria y manejo de errores privados 401/403/503; sin implementar registro, contraseñas ni autenticación definitiva).
    - `establecimientos` (`UI-C01`, `UI-C02`, `UI-C03` y `P02–P05` borradores/selector).
    - `recursos` (`P06–P09` gestión privada de recursos propios).
    - `disponibilidad` (`UI-C04` agenda pública R3 + Socket.IO, fallback R2 `CourtAvailabilityPanel` y `P12` calendario/editor de bloques).
    - `solicitudes` (solicitud pública de evento, detalle público y `P10–P11` bandeja/detalle del propietario).
  - `shared/`: utilidades HTTP (`httpClient.ts`), hook `useRead`, componentes genéricos (`States.tsx`, navegación/encabezados base de `OwnerUi`), tipos civiles/tarifarios comunes y formateadores sin dependencia hacia `modules/`.
  - `assets/`: conservación íntegra de los 14 recursos gráficos existentes.
- Reservar documentalmente los espacios arquitectónicos para `reservas` (`UI-C05`, `UI-C07`, `Mis reservas`), `pagos` (`UI-C06`) y `servicios`, **sin crear carpetas vacías ni implementaciones ficticias** durante esta migración.
- Definir fronteras de importación entre `app/`, `modules/` y `shared/`, interfaces públicas por `index.ts` sin ciclos y verificación estática reproducible (`frontend/scripts/check-module-boundaries.mjs` con Node.js y TypeScript existentes, sin añadir dependencias npm).
- Proponer la actualización documental de arquitectura frontend (nuevo registro **ADR-014** en [07-decisiones-arquitectonicas.md](../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) y su archivo en `Doc/01-analisis-de-sistema/adr/ADR-014-arquitectura-frontend-modular.md`, además de `frontend/README.md`, preservando intacto `ADR-013-notificaciones-tiempo-real-agenda.md`).

### No-objetivos y límites

- No implementar microfrontends ni dividir el monolito desplegable frontend.
- No modificar `backend/`, contratos REST, eventos Socket.IO, rutas URL, estilos visuales ni el comportamiento de autenticación temporal.
- No implementar `reservas`, `pagos`, `RF13` ni resolver decisiones pendientes `PC-01–PC-12`.
- No instalar dependencias nuevas durante `Propose R1`, ni ejecutar movimientos de archivos (`Apply`), `staging`, `commit`, `push`, `Sync` o `Archive`.

## Capabilities

### New Capabilities

Ninguna. Se trata de un refactoring estructural puro sin nuevas capacidades observables ni cambios en requisitos funcionales.

### Modified Capabilities

Ninguna. Todos los requisitos funcionales y escenarios vigentes en `openspec/specs/` (incluidos `presentacion-uiux-v1`, `agenda-publica-cancha-ui-c03-c04`, `actualizar-agenda-publica-ui-c04-tiempo-real`, `panel-propietario-web-demo`, `panel-operativo-propietario-web-demo`, `editar-bloques-cancha-propietario-p12`, `solicitudes-evento-contextuales-demo`) permanecen inalterados.

### Evaluación de `skip_specs: true` y documentación de reglas arquitectónicas

- **Decisión propuesta**: activar `skip_specs: true` en `.openspec.yaml`, conforme a la regla de OpenSpec para refactorings puros sin cambio de comportamiento observable.
- **Dónde documentar las nuevas reglas arquitectónicas**: las reglas de modularización frontend (estructura `app/`–`modules/`–`shared/`, fronteras de importación, prevención de ciclos y reserva de módulos futuros) no corresponden a `openspec/specs/` (comportamiento de producto), sino a la documentación arquitectónica formal:
  1. Nuevo registro **ADR-014** en `Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md` y `Doc/01-analisis-de-sistema/adr/ADR-014-arquitectura-frontend-modular.md` (sin sobrescribir ni reutilizar `ADR-013-notificaciones-tiempo-real-agenda.md`).
  2. Referencia operativa en `frontend/README.md`.

## Impact

- **Fuentes de verdad consultadas y niveles de aprobación**:
  - `AGENTS.md` y `SDD.md` (reglas operativas vigentes).
  - `ADR-001–ADR-009` (adoptadas), `ADR-010/011` (aprobadas conceptualmente en su alcance acotado), `ADR-012` (propuesta — sin impacto directo en este refactor).
  - `openspec/specs/*` (28 specs vigentes preservadas sin modificación).
  - Propuestas/changes previos en `openspec/changes/`: `formalizar-contratos-confirmacion-mvp` y `precisar-periodos-temporales-pc-04` (preservados intactos; no existen propuestas previas de Sprint 03 en el SHA base ni en los worktrees inspeccionados).
- **Código afectado (solo en fase Apply autorizada)**: 24 archivos de código/estilos en `frontend/src/` (reubicación y actualización de imports relativos) + conservación de 14 archivos en `frontend/src/assets/`.
- **Sistemas no afectados**: `backend/`, `main`, demos activas, otros worktrees, base de datos, Redis y RabbitMQ.
