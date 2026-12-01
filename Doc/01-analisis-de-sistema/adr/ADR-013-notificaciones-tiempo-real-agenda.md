# ADR-013 — Notificaciones en tiempo real de cambios en la agenda pública de cancha

**Proyecto:** UrbanPulse

**Estado: ADOPTADA EXCLUSIVAMENTE PARA EL PILOTO DE NOTIFICACIONES DE AGENDA PÚBLICA DE CANCHA** (Aprobada con observaciones `RT-OBS-01`–`RT-OBS-05` el 01/12/2026; sin extensión a reservas, pagos ni otros eventos críticos).

**Fecha:** 01/12/2026

**Decisiones relacionadas:** ADR-001 (Monolito Modular), ADR-002 (Clean Architecture en cuatro capas), ADR-005 (API REST), ADR-008 (Repositorios), ADR-009 (Optimización de consultas de disponibilidad), ADR-010 (Redis limitado a fichas públicas), ADR-011 (RabbitMQ limitado a invalidación de fichas públicas).

---

## 1. Contexto

UrbanPulse mantiene un **Monolito Modular** (ADR-001) estructurado bajo **Clean Architecture** en cuatro capas —Presentación, Aplicación, Dominio e Infraestructura— con dependencias orientadas hacia el núcleo (ADR-002). La comunicación entre la aplicación web y el backend se realiza mediante **API REST** (ADR-005), y la persistencia del piloto utiliza **SQLite** mediante abstracciones de repositorio (RC04/ADR-008).

En el estado actual del piloto:
- La agenda pública de cancha **R3** (`GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`, con `Cache-Control: no-store`) proyecta los bloques configurados y evidencias sintéticas para **UI-C04**.
- La operación protegida **RF09-D** (`POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques`) permite al propietario autenticado registrar nuevas revisiones diarias de bloques dentro de una transacción SQLite (`BEGIN IMMEDIATE ... COMMIT`).
- Actualmente, **UI-C04** depende de consulta inicial, botón manual de actualización o polling periódico para enterarse de cambios confirmados por el propietario.

Restricciones vigentes que condicionan esta decisión:
- **REST R3** es la única fuente autoritativa de consulta pública de agenda.
- **SQLite** conserva la autoridad de persistencia en el piloto.
- **ADR-010 y ADR-011** restringen Redis y RabbitMQ exclusivamente a copias reconstruibles de fichas públicas de establecimientos y sus invalidaciones técnicas; no se extienden a disponibilidad ni a notificaciones de agenda.
- **PC-05** (garantía ante concurrencia y disponibilidad durante coordinación), **RF13** (cancelación) y los flujos de **reservas/pagos** permanecen abiertos o fuera de alcance.

---

## 2. Problema arquitectónico

Determinar cómo notificar a los clientes web que visualizan **UI-C04** cuando se confirma un cambio pertinente en la agenda de una cancha (inicialmente desde **RF09-D**), logrando:
1. Reducir la latencia percibida entre la confirmación en persistencia (`COMMIT`) y la actualización visual mediante REST R3.
2. Preservar la autoridad de REST R3 y SQLite, evitando que el canal en tiempo real calcule o afirme disponibilidad, reservas o estados privados.
3. No emitir notificaciones ante rollbacks, errores previos al commit, rechazos (`409`, `400`, `401`, `403`, `404`, `503`) o escrituras idempotentes sin cambio (`cambioAplicado: false`).
4. Mantener la independencia del Dominio y de los casos de uso respecto al transporte de notificaciones (ADR-002).
5. Evitar complejidad operativa injustificada en el piloto.

---

## 3. Alternativas de transporte consideradas

| Criterio | A. REST polling | B. Server-Sent Events (SSE) | C. Socket.IO (Candidato preferente) |
|---|---|---|---|
| **Complejidad** | Mínima. Reutiliza `GET R3`, proxy HTTP existente y sin nuevas dependencias. | Moderada. Usa HTTP estándar (`EventSource`), pero requiere gestionar conexiones abiertas, heartbeat y buffering en proxies. | Moderada-alta. Introduce servidor/cliente Socket.IO, salas de suscripción y configuración WebSocket/polling en el proxy. |
| **Comunicación bidireccional** | No (solicitud/respuesta iniciada por el cliente). | No (unidireccional servidor → cliente). Para suscripciones dinámicas por recurso exige endpoints REST auxiliares o reconectar con query params. | **Sí.** Permite suscripción y desuscripción dinámica (`suscribir`, `desuscribir`) sobre la misma conexión al cambiar de cancha en UI-C04 o en flujos interactivos futuros. |
| **Reconexión** | Implícita en cada intervalo del temporizador. | Nativa en `EventSource` con reintento automático y cabecera `Last-Event-ID`. | Nativa con backoff exponencial configurable y fallback automático a HTTP long-polling si WebSocket falla. |
| **Recuperación ante pérdidas** | Automática en el siguiente ciclo de polling. | Requiere buffer/retención en servidor si se desea replay por `Last-Event-ID`; de lo contrario, exige `GET R3` al reconectar. | No recupera eventos perdidos por defecto (Connection State Recovery no es infalible ni persistente); requiere `GET R3` al reconectar y polling REST de respaldo. |
| **Escalabilidad** | Mayor carga de lecturas repetidas en periodos sin cambios; fácil de escalar horizontalmente (stateless). | Conexiones HTTP persistentes por cliente; en múltiples instancias requeriría pub/sub externo. | Conexiones persistentes y estado de salas en memoria en instancia única; escalado horizontal futuro requeriría adaptador pub/sub (fuera del piloto). |
| **Garantías de entrega** | Lectura directa del último estado persistido en cada ciclo. | Al menos una vez solo con retención explícita; sin retención es *at-most-once*. | **Como máximo una vez (*at-most-once*) por defecto.** No garantiza entrega *exactly-once*. |

### Justificación del candidato preferente

Se propone **Socket.IO (Alternativa C)** como candidato preferente para evaluar en el piloto porque:
- Soporta **suscripción y desuscripción dinámica** por `recursoId` público mediante salas sin abrir nuevas conexiones HTTP al navegar entre canchas.
- Ofrece **reconexión automática** y **degradación a HTTP long-polling** manteniendo compatibilidad con proxy de mismo origen (`/socket.io`).
- Deja preparada una frontera limpia para notificaciones en tiempo real manteniendo **REST polling** como línea base de comparación y mecanismo de recuperación obligatorio.

---

## 4. Evaluación de Outbox vs. Emisión directa post-commit

Dado que la notificación debe emitirse únicamente cuando la transacción SQLite haya sido confirmada (`COMMIT`):

| Aspecto | Opción A: Emisión directa post-commit + recuperación REST (Recomendada) | Opción B: Outbox transaccional en SQLite + despacho posterior |
|---|---|---|
| **Mecanismo** | Tras `COMMIT` exitoso de SQLite y con `cambioAplicado === true`, el adaptador/borde emite `agenda.cambiada` a la sala del `recursoId`. | Dentro de la misma transacción SQLite se inserta un registro en tabla `outbox`; un despachador lee, envía por Socket.IO, reintenta y marca como despachado. |
| **Ventana de fallo** | Existe una **ventana de fallo** entre el `COMMIT` en SQLite y la emisión en memoria hacia Socket.IO (ej. caída abrupta del proceso justo tras `COMMIT`, o cliente desconectado en ese instante). | Reduce la ventana de pérdida ante caída del proceso entre commit y envío, pero no elimina la pérdida en el cliente si este desconecta sin replay/acknowledgment garantizado. |
| **Complejidad** | Baja. Sin nuevas tablas, sin polling interno a SQLite, sin política de retención, limpieza ni bloqueo de despachadores. | Alta para el piloto. Requiere esquema DDL adicional, ciclo de reintentos, manejo de poison messages, deduplicación y limpieza de tabla. |
| **Garantías** | *At-most-once* en el canal de eventos; consistencia eventual garantizada por **REST R3** (reconexión, foco/visibilidad, polling de respaldo y botón manual). | *At-least-once* en despacho del servidor; exige idempotencia estricta y sigue sin garantizar *exactly-once* de extremo a extremo. |

### Recomendación para el piloto

Se recomienda la **Opción A (Emisión directa posterior al commit con recuperación mediante REST R3)** como solución mínima suficiente para el piloto. No se incorpora Outbox transaccional en esta etapa porque REST R3 es la fuente autoritativa y cubre la recuperación ante la ventana de fallo mediante reconsulta en reconexión, retorno a pestaña visible, actualización manual y polling de respaldo. Solo se reabriría la Opción B si la evidencia experimental demostrara que la ventana de fallo impide cumplir el objetivo de calidad sin recuperación REST suficiente.

---

## 5. Decisión candidata y principios arquitectónicos

1. **Canal de invalidación, no de verdad:** Socket.IO transporta únicamente avisos de invalidación (`agenda.cambiada`) con carga mínima `{ eventoId, recursoId, fechas }`. El evento **no** representa una reserva, **no** acredita disponibilidad y **no** sustituye transacciones, reglas de dominio, guardas de concurrencia (PC-05) ni evidencias G7.
2. **REST R3 autoritativo:** El frontend nunca calcula estados de disponibilidad desde el evento; ante un aviso pertinente, ejecuta `GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`.
3. **Ubicación en Clean Architecture:**
   - **Dominio:** Permanece intacto y agnóstico de Socket.IO.
   - **Aplicación:** Define un puerto mínimo de notificación de agenda cambiada (o retorna el resultado de mutación confirmada para ser despachado fuera de la transacción), sin importar `socket.io`.
   - **Infraestructura / Presentación:** Implementa el servidor Socket.IO adjunto al `http.Server` existente en el borde HTTP del monolito, gestiona salas `recurso:<recursoId>`, valida identificadores, aplica límites de suscripción y ejecuta la emisión únicamente después de que `UnidadTrabajoRecursosPropios` complete `COMMIT`.
4. **Derivación de fechas afectadas y bloques nocturnos:**
   - Para RF09-D, la proyección R3 agrupa los bloques por **fecha civil de inicio** (`fecha_inicio`).
   - En consecuencia, un cambio en la revisión de la fecha `F` modifica la consulta R3 de la fecha `F`. Un bloque nocturno que cruza medianoche hacia `F+1` conserva `fin.fecha = F+1` dentro de la consulta de `F`, sin asumir automáticamente que cambia la consulta R3 de `F+1`, salvo que la proyección o regla de negocio del cambio afecte explícitamente configuraciones de otras fechas (en cuyo caso se incluirían en `fechas`).
5. **Privacidad y saneamiento:** No se publican credenciales, datos de propietarios, clientes, compromisos, importes ni motivos privados.
6. **Aislamiento respecto a ADR-010 y ADR-011:** Redis y RabbitMQ conservan su alcance exclusivo sobre fichas públicas de establecimientos y sus invalidaciones técnicas. No se introducen microservicios.

---

## 6. Escenario de calidad candidato

- **Objetivo experimental:** `p95 <= 2 segundos` de frescura desde el instante de `COMMIT` en SQLite hasta la visualización de la revisión actualizada en UI-C04 mediante `GET R3`.
- **Protocolo:** Al menos **30 mutaciones sintéticas controladas** en entorno aislado (puerto backend `30221`, SQLite sintética independiente generada con el sembrador integrado), midiendo separadamente:
  1. Métricas backend: instante de `COMMIT` y instante de emisión Socket.IO.
  2. Métricas navegador (E2E): instante de recepción en cliente, finalización del `GET R3` y actualización visual del DOM.
  3. Escenarios de fallo: rollback (sin emisión), `cambioAplicado: false` (sin emisión), eventos duplicados, desordenados, pérdida simulada, desconexión/reconexión y recuperación REST.
- **Límite:** El objetivo no se declara alcanzado hasta contar con evidencia experimental ejecutada tras la aprobación e implementación.

---

## 7. Consecuencias y pendientes

- **Positivas:** Desacopla la notificación en tiempo real del dominio y de RF09-D; mantiene un único proceso monolítico; reduce lecturas innecesarias frente al polling agresivo manteniendo recuperación segura vía REST.
- **Riesgos / Costes:** Añade dependencia `socket.io` en backend (y `socket.io-client` en frontend en incremento coordinado con Antigravity 01); requiere regla de proxy `/socket.io` en Vite y validación de `p95` bajo condiciones controladas.
- **Pendientes explícitos (no cerrados por esta propuesta):** Aprobación humana de ADR-013 y del change OpenSpec; ejecución en fase Apply; validación experimental de los 30+ casos; coordinación de proxy e integración UI-C04 con Antigravity 01; cierre de PC-05 y RF13.
