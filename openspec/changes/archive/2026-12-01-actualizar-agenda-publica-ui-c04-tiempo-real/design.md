# Design: actualizar-agenda-publica-ui-c04-tiempo-real

## 1. Contexto y contrato de integración

Este diseño define la integración del cliente **Socket.IO** (`socket.io-client@^4.8.4`) en **UI-C04** (`frontend/src/pages/CourtAgenda.tsx`) consumiendo el contrato definitivo implementado por el backend bajo **ADR-013** (`notificar-cambios-agenda-cancha-tiempo-real`):

- **Ruta de transporte:** `/socket.io` sobre el mismo origen HTTP/HTTPS mediante proxy en `frontend/vite.config.ts` (`^/socket\\.io` con `target: URBANPULSE_API_ORIGIN`, `changeOrigin: true`, `ws: true`), admitiendo WebSocket y HTTP long-polling.
- **Eventos Cliente → Servidor (con ACK obligatorio):**
  - `agenda.suscribir` `{ recursoId }` → `{ ok: true, recursoId }` o `{ ok: false, codigo }` (`payload_invalido`, `recurso_no_suscribible`, `limite_suscripciones`, `frecuencia_excedida`, `error_validacion`).
  - `agenda.desuscribir` `{ recursoId }` → `{ ok: true, recursoId }` o `{ ok: false, codigo }`.
- **Evento Servidor → Cliente:**
  - `agenda.cambiada` `{ eventoId, recursoId, fechas }` emitido solo post-`COMMIT` en SQLite cuando `cambioAplicado === true`.
- **Principio rector:** Socket.IO **únicamente** transporta invalidaciones técnicas. **REST R3** (`GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`) sigue siendo la única fuente autoritativa; el frontend nunca calcula ni infiere estados desde el evento.

## 2. Arquitectura de módulos frontend

Se propone separar la gestión del transporte Socket.IO en un hook/adaptador dedicado para reducir la complejidad de `CourtAgenda.tsx` y mantener `useAgendaFeed` enfocado en la lectura autoritativa REST R3:

1. **`frontend/src/api/use-agenda-realtime.ts` (nuevo):**
   - Encapsula la instancia `Socket` de `socket.io-client` conectada al mismo origen (`path: "/socket.io"`).
   - Mantiene la máquina de estados del canal: `"disabled" | "connecting" | "active" | "reconnecting" | "degraded"`.
   - No considera activa la suscripción hasta recibir el ACK `{ ok: true, recursoId }` de `agenda.suscribir`.
   - Ante ACK `{ ok: false, codigo }` (por ejemplo `recurso_no_suscribible`, `limite_suscripciones`, `frecuencia_excedida`) o error de conexión/transporte, transiciona a estado `"degraded"` sin bloquear UI-C04 ni interrumpir el polling REST.
   - Al cambiar `recursoId`, emite `agenda.desuscribir` para el recurso anterior (si estuvo suscrito) antes de suscribir el nuevo; al desmontar, desuscribe y cierra limpiamente el socket.
   - Valida cada `agenda.cambiada`: estructura mínima (`eventoId` string, `recursoId === currentResourceId`, `Array.isArray(fechas)` y `fechas.includes(currentDate)`).
   - Mantiene un buffer FIFO acotado (máx. `50` entradas en `Set`/cola) de `eventoId` para descartar duplicados.
   - Invoca un callback `onInvalidate(meta)` cuando el evento es pertinente y no duplicado, y un callback `onSubscribed()` tras cada ACK exitoso (suscripción inicial y reconexión `connect`).

2. **`useAgendaFeed` en `frontend/src/pages/CourtAgenda.tsx`:**
   - Conserva `requestSeq` monotónico y `activeController` (`AbortController`) para abortar y descartar cualquier `GET R3` obsoleto al cambiar `recursoId`, `date` o al forzar lectura `replace`.
   - Incorpora `reconsultaPendiente` (`useRef<boolean>`): si llega una invalidación pertinente mientras `inFlight.current === true`, no aborta una lectura en curso del mismo `(recursoId, date)` ni dispara solicitudes paralelas descontroladas; marca `reconsultaPendiente = true` (coalesciendo múltiples eventos en vuelo en una única reconsulta posterior). Al finalizar el `GET` en curso (con `seq === requestSeq.current`), si `reconsultaPendiente` es `true`, la limpia y ejecuta inmediatamente una nueva lectura `GET R3`.
   - Mantiene el polling REST de respaldo cada `30000 ms` mientras `document.visibilityState === "visible"` **incluso con Socket.IO conectado**, pausándolo cuando la pestaña pasa a `hidden` y ejecutando `GET R3` inmediato al regresar a `visible`.
   - Conserva el botón manual `Actualizar disponibilidad` (`refresh()`).

## 3. Flujo de concurrencia y recuperación

| Situación | Comportamiento diseñado |
|---|---|
| Montaje inicial UI-C04 | `GET R3` inicial + conexión Socket.IO + `agenda.suscribir` con ACK; tras ACK satisfactorio, ejecuta `GET R3` para cerrar la ventana entre lectura inicial y suscripción. |
| Evento `agenda.cambiada` pertinente (sin `GET` en vuelo) | Verifica `eventoId` no duplicado, `recursoId === actual` y `fechas.includes(fechaActual)`; ejecuta `GET R3` inmediato en modo actualización suave (sin borrar tabla actual). |
| Múltiples eventos durante `GET R3` en vuelo | Marca `reconsultaPendiente = true` (coalescencia); al terminar el `GET` actual ejecuta una sola reconsulta limpia adicional. |
| Evento duplicado o desordenado | Si `eventoId` está en los últimos 50, se descarta; si llega desordenado sin haberse visto, provoca a lo sumo una lectura `GET R3` autoritativa vigente. |
| Evento de otra cancha u otra fecha | Descartado sin disparar `GET R3`. |
| Cambio de recurso o fecha | `AbortController.abort()` al `GET` previo, incremento de `requestSeq`, limpieza de `reconsultaPendiente`, `agenda.desuscribir` del recurso previo (si cambió de recurso) y `agenda.suscribir` del nuevo recurso. |
| Desconexión y reconexión (`connect`) | Estado visual `Reconectando…`; al reconectar, re-emite `agenda.suscribir` con ACK y al recibir `{ ok: true }` ejecuta `GET R3`. |
| Pérdida silenciosa de evento | Cubierta por el polling REST permanente cada `30 s` en pestaña visible, el retorno a pestaña visible (`visibilitychange`) y el botón manual. |
| Socket.IO deshabilitado o fallido | Degradación silenciosa a REST (estado `Actualización periódica` cada 30 s) sin errores bloqueantes en catálogo UI-C03 ni agenda UI-C04. |

## 4. Indicadores visuales discretos (UrbanPulse V1)

En la cabecera de controles de `CourtAgenda.tsx` se mostrarán indicadores compactos con tokens visuales existentes (`.agenda-status-row`, `.agenda-rt-badge`), sin alterar los cinco estados de la tabla ni los avisos legales/sintéticos:

- **Tiempo real activo** (`active`): `Actualización en tiempo real activa` (badge discreto verde/neutro).
- **Reconectando** (`reconnecting` / `connecting`): `Reconectando canal en tiempo real…`.
- **Respaldo / degradación** (`degraded` / `disabled`): `Actualización periódica (cada 30 s)` sin alarma bloqueante.
- **Lectura en curso** (`feed.refreshing`): `Actualizando agenda…` en el botón/estado vivo (`role="status"`).
- **Última consulta exitosa**: `Última consulta exitosa: <fecha/hora> (America/Lima)` usando `feed.data.consultadaEn` solo tras lectura `ready`.
- **Leyenda permanente:** Mantener explícito que la conexión en tiempo real solo avisa cambios publicados y **no garantiza disponibilidad ni retiene bloques**.

## 5. Entorno de verificación y protocolo de medición E2E

- **Entorno aislado futuro (Apply/Verify):**
  - Backend Socket.IO en instancia de prueba (ej. `http://127.0.0.1:30221` con `URBANPULSE_AGENDA_TIEMPO_REAL=1`, `URBANPULSE_AGENDA_CANCHA_R3=1`, `URBANPULSE_RF09D_PILOTO=1`, `URBANPULSE_REGISTRO_PRIVADO=1` y SQLite sintética independiente).
  - Frontend Vite aislado en `http://127.0.0.1:5186` (sujeto a disponibilidad del puerto; `URBANPULSE_WS_ORIGENES` debe incluir `http://127.0.0.1:5186` si se conecta directo o usar proxy `/socket.io` de mismo origen).
  - Prohibido escribir mutaciones de negocio sobre las demos estables (`5180/30218` y `5181/30222`).
- **Protocolo de medición E2E (`>= 30` mutaciones sintéticas controladas):**
  - Separar estrictamente la muestra nominal de latencia de las pruebas de recuperación ante fallos (desconexión, pérdida silenciosa, `409`, `503`).
  - Para cada mutación sintética nominal en P12 (`POST .../revisiones-bloques` con cambio real alternado sobre `demo-rec-cancha-01-a` en `2026-12-10`), registrar marcas correlacionadas:
    - `t_commit`: instante de `COMMIT` en SQLite (backend).
    - `t_emit`: instante de emisión `agenda.cambiada` (backend).
    - `t_recv`: instante de recepción de `agenda.cambiada` en el navegador (`performance.now()` / reloj sincronizado en localhost).
    - `t_get_end`: instante de finalización del `GET R3` en UI-C04.
    - `t_dom`: instante en que el DOM de UI-C04 refleja la nueva `revisionConfiguracion` / bloques actualizados (`MutationObserver` o aserción DOM tras commit de React).
  - Calcular `p50`, `p95` y `p99` de `t_dom - t_commit`. Objetivo experimental: **`p95 <= 2000 ms`**. No declarar el objetivo alcanzado antes de ejecutar y reportar la medición.
