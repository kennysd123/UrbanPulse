# Proposal: integrar-agenda-publica-gras-frontend

## Why

La base común `integration/sprint03-m04-r1-r2` (`c9b8dae15a0b388fec9a60a8f481b75a005c8182`) ya expone en el backend HTTPS el inventario público de canchas en `GET /api/v1/establecimientos/{establecimientoId}` (`recursoId`, `nombre`, `modalidad`) y la consulta pública de agenda `GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`. Sin embargo, la aplicación web HTTPS aún no muestra la sección **Nuestras canchas** en `UI-C03` ni habilita `UI-C04` sobre el perfil HTTPS, manteniendo bloqueada la ruta en `vite.config.ts`.

## What Changes

- **Capability nueva `consulta-agenda-publica-gras-web`:** Se propone como capability independiente (análoga a `consulta-agenda-publica-gras` en backend) para separar limpiamente la consulta pública sin sesión (R2) de la configuración privada del propietario (`gestion-operativa-disponibilidad-web`, R1).
- **UI-C03 V3 (`PublicPlaceDetailPage.tsx`):** Incorporar la sección **Nuestras canchas** con los recursos activos devueltos en `establecimiento.recursos` (`recursoId`, `nombre`, `modalidad`), botón **Consultar horarios** y estados vacíos/error, preservando la ficha M02 y sin exponer capacidad, tarifa ni ocupación ficticia.
- **UI-C04 V3 (`CourtAgendaHttpsPage.tsx` + `PublicAgendaBlocksGrid.tsx`):** Implementar la consulta pública de agenda por cancha y fecha civil `America/Lima` consumiendo `GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` sin sesión obligatoria, con selector de cancha, selector de fecha, actualización manual, cancelación por `AbortController` + generación de solicitud y renderizado fiel de `generada` (bloques no reservables con `Por verificar`), `cerrada` e `indeterminada`.
- **Proxy HTTPS acotado (`vite.config.ts`):** Habilitar únicamente `^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/agenda(?:\?.*)?$` en perfil `https`, manteniendo intactos los 3 endpoints R1 y el perfil `demo`.
- **Fuera de alcance:** Reservas, pagos, retenciones, disponibilidad positiva (`libre`), `UI-C04G` interactiva, polling/Socket.IO, karaoke y refactorización de `DT-FE-01`.
