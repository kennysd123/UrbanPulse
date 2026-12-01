# Proposal: actualizar-agenda-publica-ui-c04-tiempo-real

## Why

La agenda pública de cancha **UI-C04** (`/establecimientos/:establecimientoId/recursos/:recursoId`) actualmente depende de la lectura inicial, el botón manual `Actualizar disponibilidad`, el retorno de visibilidad de la pestaña y el polling REST cada 30 segundos sobre **R3** (`GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`). Cuando el propietario registra una nueva revisión de bloques desde **P12** (`RF09-D`), el visitante puede tardar hasta 30 segundos en ver la actualización.

El backend ya cuenta con el piloto Socket.IO bajo **ADR-013** (`notificar-cambios-agenda-cancha-tiempo-real`, operativo en `http://127.0.0.1:30221`), que emite avisos técnicos de invalidación `agenda.cambiada` después del `COMMIT` en SQLite sin calcular disponibilidad ni exponer datos privados. Se requiere integrar el cliente Socket.IO en **UI-C04** para disparar reconsultas `GET R3` inmediatas ante mutaciones pertinentes, conservando REST R3 como única fuente autoritativa y manteniendo la recuperación completa ante desconexiones, pérdidas silenciosas o entornos sin tiempo real habilitado.

## What Changes

- Incorporar la dependencia `socket.io-client@^4.8.4` en `frontend/package.json` (solo en fase Apply).
- Configurar en `frontend/vite.config.ts` el proxy de mismo origen para `^/socket\\.io` con soporte WebSocket y HTTP long-polling (`ws: true`, `changeOrigin: true`).
- Crear un adaptador/hook Socket.IO independiente (p. ej. `frontend/src/api/use-agenda-realtime.ts`) que gestione conexión al mismo origen (`path: "/socket.io"`), suscripción/desuscripción (`agenda.suscribir`, `agenda.desuscribir`) con ACK obligatorio, validación de payload (`recursoId`, `fechas`), deduplicación acotada de `eventoId` (últimos 50) y estado discreto del canal.
- Extender `useAgendaFeed` y `CourtAgenda.tsx` para coordinar invalidaciones Socket.IO con concurrencia segura (`AbortController`, `requestSeq`, `reconsultaPendiente` y coalescencia durante `GET` en vuelo), reconsulta tras ACK inicial y reconexión, polling REST permanente cada 30 s en pestaña visible, reconsulta al volver a pestaña visible y actualización manual.
- Añadir indicadores visuales discretos en `CourtAgenda.tsx` y `frontend/src/styles.css` coherentes con UrbanPulse V1 (tiempo real activo, reconectando, actualización periódica, actualizando agenda y última consulta exitosa), sin presentar la conexión Socket.IO como garantía de disponibilidad.
- Preservar intactos el catálogo **UI-C03**, los cinco estados de **UI-C04**, el editor **P12** y el funcionamiento puramente REST cuando el transporte en tiempo real no esté habilitado o falle.

## Scope & Boundaries

- **Incluye:** Cliente Socket.IO en UI-C04, proxy Vite `/socket.io`, indicadores discretos de frescura/transporte, pruebas de aceptación (19 escenarios) y protocolo de medición E2E (`>= 30` mutaciones correlacionando `t_commit`, `t_emit`, `t_recv`, `t_get_end` y `t_dom` con objetivo `p95 <= 2000 ms`).
- **No incluye:** Cambios en `backend/`, modificaciones al editor `P12`, creación de reservas o pagos, cierre de `PC-05` o `RF13`, ni alteración de demos activas (`5180/30218`, `5181/30222`).

## Capabilities

### New Capabilities

- `actualizar-agenda-publica-ui-c04-tiempo-real`: Suscripción Socket.IO con ACK, invalidación reactiva hacia `GET R3`, concurrencia/recuperación y visualización discreta del estado de actualización en UI-C04.

## Impact

- **Archivos candidatos (Apply futuro):** `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, `frontend/src/api/use-agenda-realtime.ts` (nuevo), `frontend/src/pages/CourtAgenda.tsx`, `frontend/src/styles.css`.
- **Riesgos mitigados:** Respuestas obsoletas (`AbortController` + `requestSeq`), pérdida silenciosa de eventos (polling REST 30 s + `visibilitychange` + reconexión), bloqueo de UI si Socket.IO falla (degradación transparente a REST).
