# Design: notificar-cambios-agenda-cancha-tiempo-real

## 1. Resumen arquitectónico y estado

Este diseño detalla la incorporación candidata de notificaciones en tiempo real para la agenda pública de cancha (**R3** / **UI-C04**) bajo **ADR-013 candidato**, manteniendo:
- **Monolito Modular** (ADR-001) y **Clean Architecture** en 4 capas (ADR-002).
- **API REST** (`GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`) como única fuente autoritativa (ADR-005).
- **SQLite** como persistencia definitiva del piloto (RC04/ADR-008).
- **Redis (ADR-010)** y **RabbitMQ (ADR-011)** estrictamente acotados a fichas públicas de establecimientos (no se usan para disponibilidad ni notificaciones de agenda).
- **PC-05** (concurrencia de reservas) y **RF13** (cancelación) explícitamente abiertos.

---

## 2. Comparación de alternativas de transporte

| Dimensión | REST Polling | Server-Sent Events (SSE) | Socket.IO (Candidato preferente) |
|---|---|---|---|
| Complejidad operativa | Baja (ya existe en UI-C04) | Media (stream HTTP, buffering proxy) | Media-alta (dependencia `socket.io`, salas, proxy WS) |
| Bidireccionalidad | No | No (solo servidor → cliente) | Sí (suscripción/desuscripción dinámica por `recursoId`) |
| Reconexión automática | Por temporizador | Nativa (`EventSource`) | Nativa con backoff y fallback HTTP long-polling |
| Recuperación ante pérdidas | En el siguiente ciclo | `Last-Event-ID` requiere buffer en servidor | Sin replay garantizado por defecto; requiere `GET R3` |
| Escalabilidad | Stateless horizontal | Estado de conexión abierta | Estado de salas en memoria (instancia única en piloto) |
| Garantía de entrega | Lectura directa de BD | *At-most-once* sin buffer | ***At-most-once* por defecto** (no *exactly-once*) |

**Decisión candidata:** Adoptar **Socket.IO** como canal de invalidación en el piloto, manteniendo **polling REST de respaldo** (frecuencia moderada en pestaña visible) y recuperación explícita por **GET R3**.

---

## 3. Evaluación de Outbox vs. Emisión directa post-commit

- **Opción A (Recomendada para el piloto): Emisión directa post-commit + recuperación mediante REST R3.**
  - Flujo: `COMMIT` SQLite → verificación de `cambioAplicado === true` → emisión `io.to("recurso:" + recursoId).emit("agenda.cambiada", payload)`.
  - **Ventana de fallo identificada:** Entre el `COMMIT` en SQLite y la ejecución síncrona/asíncrona de `emit()` en memoria, una caída abrupta del proceso Node o una desconexión transitoria del cliente puede perder el aviso.
  - **Mitigación suficiente:** Como Socket.IO no sustituye a REST R3, el cliente recupera cualquier cambio perdido al reconectar (`connect`), al volver a pestaña visible (`visibilitychange`), al pulsar actualización manual o mediante el polling REST de respaldo.
- **Opción B: Outbox transaccional en SQLite + despachador.**
  - Requiere tabla `outbox`, inserción en la misma transacción RF09-D, polling/despachador en segundo plano, reintentos, deduplicación y limpieza.
  - Sigue sin garantizar *exactly-once* de extremo a extremo hasta el navegador si el socket se desconecta.
  - **Conclusión:** No se incorpora Outbox en el piloto para evitar sobreingeniería, dejando documentada su eventual evaluación solo si las mediciones experimentales lo exigieran.

---

## 4. Punto exacto de emisión post-commit en RF09-D

En la implementación actual de **RF09-D**:
1. `ControladorRevisionBloquesPiloto.manejarPeticion` (`backend/src/recursos/presentacion/controlador-revision-bloques-piloto.ts:66`) invoca `this.caso.ejecutar(...)` (`RevisarBloquesCanchaDemo`).
2. `RevisarBloquesCanchaDemo.ejecutar` (`backend/src/recursos/aplicacion/revisar-bloques-cancha-demo.ts:77`) ejecuta dentro de `this.trabajo.ejecutar(true, ctx => { ... })`.
3. `RepositorioRecursosPropiosDemoSql.ejecutar` (`backend/src/recursos/infraestructura/repositorio-recursos-propios-demo-sql.ts:61-146`):
   - Inicia `BEGIN IMMEDIATE` (línea 63).
   - Ejecuta la lógica del caso de uso (incluyendo `this.piloto.evaluar(...)` y `this.piloto.guardar(...)`).
   - Ejecuta `this.db.exec("COMMIT")` en la línea **141** y retorna `resultado` en la línea **142**.
   - Si ocurre cualquier error, ejecuta `ROLLBACK` en la línea **144** y relanza la excepción.

**Diseño de emisión post-commit:**
- La emisión **NUNCA** ocurre dentro de `operacion(ctx)` ni antes de la línea 141 (`COMMIT`).
- Cuando `RevisarBloquesCanchaDemo.ejecutar` retorna `{ estado: "guardada", dato }` **después** de que `this.trabajo.ejecutar(...)` haya completado `COMMIT`:
  - Se verifica `dato.cambioAplicado === true`.
  - Se verifica que exista modificación pertinente para R3 (en RF09-D, `cambioAplicado === true` sobre una cancha publicada y activa implica una nueva revisión vigente para `dato.fecha`).
  - Se invoca un puerto de aplicación `PuertoNotificacionAgendaPublica.notificarCambio({ recursoId: dato.recursoId, fechas: [dato.fecha] })` **fuera de la transacción** (en el borde de presentación o en un coordinador post-commit), de modo que un fallo en la emisión Socket.IO **no** revierta ni falle la respuesta HTTP `201` ya confirmada en SQLite.

### Condiciones negativas (prohibición de emisión)
No se emite `agenda.cambiada` ante:
- `ROLLBACK` o excepción en SQLite (`503 escritura_no_confirmada` o `lectura_no_acreditada`).
- Errores de validación o autorización (`400`, `401`, `403`, `404`).
- Rechazos de negocio/guardas (`409`: `recurso_no_elegible`, `revision_no_determinable`, `revision_desactualizada`, `solapamiento_configuracion`, `compromiso_pertinente`, `cobertura_insuficiente`, `fuente_incoherente`).
- Respuesta `200` con `cambioAplicado: false` (conjunto de bloques idéntico al vigente).

---

## 5. Derivación de fechas afectadas y bloques nocturnos

De acuerdo con `RepositorioAgendaPublicaCanchaSql` y `consultarAgendaPublicaCancha`:
- R3 consulta `demo_configuraciones_cancha` y `demo_bloques_configurados_cancha` filtrando por `fecha_inicio = fechaIso`.
- Un bloque nocturno que inicia en `F` (ej. `2026-12-10 23:00`) y termina en `F+1` (`2026-12-11 01:00`) pertenece a la revisión de la fecha de inicio `F`, conservando `fin.fecha = "2026-12-11"` dentro de la respuesta `GET R3?fecha=2026-12-10`.
- Por lo tanto, al confirmarse RF09-D para `fecha = F`, la consulta R3 afectada es `[F]`. No se asume automáticamente que la consulta `GET R3?fecha=F+1` cambie por un extremo nocturno terminado en `F+1`.
- Si en el futuro una mutación afectara múltiples fechas de inicio, el derivador devolverá el conjunto deduplicado y ordenado de todas las `fecha_inicio` cuya proyección R3 pueda variar.

---

## 6. Integración con Clean Architecture

```text
Presentación (borde HTTP)
  ControladorRevisionBloquesPiloto ──(si estado === "guardada" && cambioAplicado)──▶ PuertoNotificacionAgendaPublica
  ServidorDemoSolicitudesHttp (http.Server) ◀── adjunta ── ServidorSocketAgendaPublica (Infraestructura)

Aplicación
  PuertoNotificacionAgendaPublica (interfaz TS pura, sin importar socket.io)
  RevisarBloquesCanchaDemo (sin dependencia directa de socket.io)

Dominio
  (Sin cambios, 100% agnóstico de transporte)

Infraestructura
  AdaptadorSocketIoAgendaPublica implements PuertoNotificacionAgendaPublica
  ServidorSocketAgendaPublica (adjunto al http.Server existente, salas recurso:<recursoId>)
```

---

## 7. Contrato de recuperación frontend para Antigravity 01 (UI-C04) — RT-OBS-02 y RT-OBS-03

`frontend/` **no se modifica en este incremento**. El contrato que implementará Antigravity 01 posteriormente en UI-C04 contempla:
1. **Conexión y suscripción con ACK obligatorio (`RT-OBS-02`):** Al montar UI-C04 para `(establecimientoId, recursoId)`, conectar al mismo origen (`path: "/socket.io"` proxied por Vite) y emitir `agenda.suscribir` con `{ recursoId }` esperando ACK `{ ok: true, recursoId }`. No considerar activa la suscripción hasta recibir ACK satisfactorio. Tras suscripción o reconexión exitosa, ejecutar `GET R3` para cerrar la ventana entre lectura inicial y suscripción. Al cambiar de cancha o desmontar, emitir `agenda.desuscribir` del recurso previo.
2. **Recepción de `agenda.cambiada`:**
   - Validar que `payload.recursoId === recursoActual` y que `payload.fechas.includes(fechaActual)`. Ignorar eventos de otros recursos o fechas no visualizadas.
   - **Deduplicación:** Mantener un buffer acotado (ej. últimos 50 `eventoId` vistos) para descartar duplicados.
   - **Disparo de lectura:** Nunca calcular estados desde el evento ni declarar disponibilidad por una conexión Socket.IO activa; ejecutar `GET /api/v1/demo/canchas/{recursoId}/agenda?fecha={fechaActual}`.
3. **Concurrencia de lecturas y eventos:**
   - **Invalidación durante GET en curso:** Si llega un `agenda.cambiada` pertinente mientras hay un `GET R3` en vuelo, marcar `reconsultaPendiente = true` y al finalizar el `GET` en curso disparar una nueva lectura limpia.
   - **Cambio de cancha o fecha:** Abortar (`AbortController`) cualquier `GET R3` previo en curso y descartar respuestas de selecciones anteriores.
   - **Eventos desordenados:** Dado que cada evento solo dispara un `GET R3` fresco (estado autoritativo completo), un evento tardío/desordenado solo provoca a lo sumo una lectura autoritativa vigente o se descarta si ya fue deduplicado.
4. **Recuperación ante pérdidas silenciosas y visibilidad (`RT-OBS-03`):**
   - **Polling REST de respaldo permanente:** Conservar polling REST de respaldo (referencia **30 segundos**) mientras la pestaña esté visible, **incluso si Socket.IO permanece conectado**, para recuperar eventos perdidos silenciosamente.
   - **Reconexión Socket.IO (`connect` tras desconexión):** Re-emitir `agenda.suscribir` (con ACK) y lanzar `GET R3` inmediato.
   - **Pestaña oculta (`document.visibilityState === "hidden"`):** Pausar el polling REST de respaldo mientras la pestaña esté oculta; al volver a `visible`, ejecutar `GET R3` inmediato.
   - **Actualización manual:** Conservar el botón `Actualizar disponibilidad` ejecutando `GET R3`.

---

## 8. Seguridad, operación y escenario de calidad (`RT-OBS-04` y `RT-OBS-05`)

- **Habilitación explícita:** El servidor Socket.IO se habilita únicamente con `URBANPULSE_AGENDA_TIEMPO_REAL=1` (junto con `URBANPULSE_AGENDA_CANCHA_R3=1`). Cuando está deshabilitado, se preserva íntegramente el comportamiento REST anterior.
- **Seguridad y límites operativos (`RT-OBS-04`):**
  - Elegibilidad pública (`RT-OBS-01`): validar en SQLite que el recurso exista, esté activo, tenga categoría `cancha`, modalidad `gras_sintetico` y establecimiento `publicado` (respuesta neutral `recurso_no_suscribible` sin filtrar datos privados).
  - Máximo `10` suscripciones simultáneas por socket (suscripción repetida al mismo recurso es idempotente y no consume cupo).
  - Tamaño máximo de mensaje HTTP/WS acotado (`maxHttpBufferSize: 4096` bytes).
  - Límite de frecuencia de solicitudes de suscripción/desuscripción por socket (máx. `30` peticiones cada `10 s`, rechazando exceso con `frecuencia_excedida`).
  - Límite de conexiones simultáneas en el piloto (`100` conexiones máximas).
  - Orígenes permitidos configurables (`URBANPULSE_WS_ORIGENES` o localhost de desarrollo/preview por defecto), sin confiar exclusivamente en CORS.
  - Rechazo controlado de payloads malformados (`payload_invalido`) sin excepciones no controladas ni aceptación de credenciales privadas.
- **Separación de mediciones (`RT-OBS-05`):**
  - **Medición backend (este incremento):** Mide `t_commit`, `t_emit`, `t_recv` (cliente `socket.io-client` de prueba) y `t_get_end` (`GET R3`) en `>= 30` mutaciones sintéticas controladas en puerto aislado `30221`, calculando `p50`, `p95` y `p99`.
  - **Medición E2E completa (incremento futuro UI-C04):** Medirá hasta `t_dom` en navegador para validar el objetivo experimental `p95 <= 2000 ms`. No se declara alcanzado el `p95` E2E con mediciones exclusivamente backend.

---

## 9. Inventario previsto de archivos para fase Apply

### Nuevos archivos previstos (Backend)
- `backend/src/disponibilidad/aplicacion/puerto-notificacion-agenda-publica.ts`
- `backend/src/disponibilidad/infraestructura/servidor-socket-agenda-publica.ts`
- `backend/src/disponibilidad/infraestructura/adaptador-socket-agenda-publica.ts`
- `backend/test/integracion/notificacion-tiempo-real-agenda.test.ts`

### Archivos existentes previstos a modificar (Backend, solo tras aprobación de Apply)
- `backend/package.json` / `backend/package-lock.json` (dependencia `socket.io`)
- `backend/src/solicitudes/presentacion/servidor-demo-solicitudes-http.ts` (adjuntar `ServidorSocketAgendaPublica` al `http.Server` y cierre limpio en `detener()`)
- `backend/src/recursos/presentacion/controlador-revision-bloques-piloto.ts` (notificación post-commit cuando `resultado.estado === "guardada" && resultado.dato.cambioAplicado`)
- `backend/src/app-demo-establecimientos.ts` (composición del adaptador cuando el perfil R3 + piloto estén activos)
- `backend/README.md` (documentación de arranque en puerto aislado `30221`)

### Archivos fuera de alcance de este change (referencia para Antigravity 01)
- `frontend/vite.config.ts` (proxy `/socket.io` con `ws: true`)
- `frontend/` (cliente `socket.io-client` y lógica de recuperación en UI-C04)
