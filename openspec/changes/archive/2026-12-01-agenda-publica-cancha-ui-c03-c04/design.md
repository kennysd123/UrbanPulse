# Design

## Context

El backend R3 (`http://127.0.0.1:30211`) publica `GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` (sin bearer, `Cache-Control: no-store`), además de mantener R2 en `/disponibilidad`. En el árbol de trabajo actual existen cambios públicos pendientes en `CourtAvailability.tsx` y `styles.css` (tabla responsiva sin enlace a `/solicitudes/nueva`) que pueden reutilizarse como base de estilos y formato tabular al ejecutar Apply.

## Goals / Non-Goals

- **Goals:** Separar UI-C03 (tarjetas de recursos en `PlaceDetail.tsx`) y UI-C04 (página `CourtAgenda.tsx` en `/establecimientos/:establecimientoId/recursos/:recursoId`), consumir R3 con cancelación `AbortController` / descarte de respuestas obsoletas, polling REST opcional solo cuando `document.visibilityState === "visible"` y sin solapar peticiones en curso.
- **Non-Goals:** No modificar `backend/`, no implementar Socket.IO/WebSocket, no habilitar inicio de reserva ni calcular importes totales, no alterar P06–P12 ni `/solicitudes/nueva`.

## Decisions

### Rutas y componentes
- **Rutas (`main.tsx`):**
  - `/establecimientos/:establecimientoId` → `PlaceDetail` (UI-C03).
  - `/establecimientos/:establecimientoId/recursos/:recursoId` → `CourtAgenda` (UI-C04), evaluada antes de rutas generales para no colisionar con `/establecimientos/:id`.
- **Contratos y cliente (`contracts.ts`, `client.ts`, `vite.config.ts`):**
  - `agendaOperation = "/api/v1/demo/canchas/{recursoId}/agenda"` y `agendaPath(resourceId, date)`.
  - Tipos `CourtAgendaBlock`, `CourtAgendaResponse` (discriminado por `estadoConfiguracion: "acreditada" | "no-determinable"`), `consultadaEn`, `referenciaTemporal: "America/Lima"`.
  - Ampliar proxy Vite con `^/api/v1/demo/canchas/[^/?]+/agenda(?:\\?.*)?$`.
- **UI-C03 (`PlaceDetail.tsx`):**
  - Para `place.categoria === "cancha"`, reemplazar el módulo inferior `CourtAvailabilityPanel` por una cuadrícula de tarjetas individuales de `place.recursos` con `nombre`, `capacidadReferencial`, `tarifaReferencial` y enlace `Ver disponibilidad` → `/establecimientos/${encodeURIComponent(place.establecimientoId)}/recursos/${encodeURIComponent(resource.recursoId)}`.
  - **Diferencial posterior por compatibilidad entre entornos (temporal):** Si `/openapi.json` no publica `agendaOperation` (ej. `5173 -> 30215` o `30210`), `PlaceDetail.tsx` omite el enlace a UI-C04, muestra `"Agenda R3 no habilitada en este entorno"` en las tarjetas y degrada de forma controlada al módulo R2 (`CourtAvailability.tsx`) sin inventar estados R3. Si ambos servidores Vite (`5173` y `5174`) comparten el mismo árbol `frontend/`, cada puerto conserva su origen backend respectivo.
- **UI-C04 (`CourtAgenda.tsx`):**
  - Lee la ficha pública `GET /v1/demo/establecimientos/{establecimientoId}` y verifica que `recursoId` exista en `establecimiento.recursos`; si no existe, muestra estado neutral (`Cancha no encontrada en este establecimiento`).
  - Verifica disponibilidad de `agendaOperation` en `/openapi.json`.
  - Consulta automáticamente `GET /v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` al seleccionar o cambiar una fecha válida (`YYYY-MM-DD`, por defecto fecha actual en `America/Lima` o `?fecha=` en URL), al pulsar `Actualizar disponibilidad` y mediante intervalo REST periódico (ej. cada 30 s) únicamente cuando la pestaña está visible y no hay petición activa.
  - Usa `AbortController` + contador de secuencia para descartar respuestas obsoletas al cambiar fecha/recurso o refrescar.
  - Mapeo visual de `bloques[].estado`:
    - `libre` → `Libre` (verde, seleccionable visualmente).
    - `reservado` → `Reservado` (rojo).
    - `bloqueado` → `Bloqueado` (gris).
    - `impedido` → `No disponible` (rojo oscuro, muestra `motivo`).
    - `indeterminado` → `Por verificar` (amarillo, muestra `motivos[]`).
  - Mantiene `Continuar con la reserva` visible pero `disabled` con aviso de contrato pendiente y etiqueta de datos sintéticos (`garantiaReserva: false`, `retencionCreada: false`).

## Risks / Trade-offs

- La actualización periódica REST puede coincidir con un cambio manual de fecha: se mitiga abortando la petición previa y validando `requestId === activeRequestId` antes de actualizar estado.
- `CourtAvailability.tsx` permanece montado en `PlaceDetail.tsx` únicamente como degradación controlada temporal hacia R2 cuando `/openapi.json` no publica el endpoint R3 (`/agenda`), evitando enlaces muertos en UI-C03 y sin inventar estados R3. Cuando R3 está disponible, `CourtAvailability.tsx` no se monta y sus estilos base en `styles.css` se reutilizan en `CourtAgenda.tsx`.
