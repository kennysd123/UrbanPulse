# Contrato de eventos Socket.IO — Agenda pública de cancha

**Change:** `notificar-cambios-agenda-cancha-tiempo-real`
**Estado:** Aprobado para piloto backend (ADR-013 adoptado con observaciones `RT-OBS-01`–`RT-OBS-05`)
**Habilitación:** `URBANPULSE_AGENDA_TIEMPO_REAL=1` (junto con `URBANPULSE_AGENDA_CANCHA_R3=1`)
**Transporte:** Socket.IO v4 sobre `http.Server` existente (path por defecto `/socket.io`, compatible con proxy de mismo origen).

---

## 1. Eventos Cliente → Servidor (ACK obligatorio)

### `agenda.suscribir`
Suscribe el socket a las notificaciones de invalidación pública de una cancha. El cliente oficial **debe** enviar callback ACK y no considerar activa la suscripción hasta recibir `{ ok: true, recursoId }`.

- **Payload:**
```json
{
  "recursoId": "demo-rec-cancha-01-a"
}
```
- **Validación (`RT-OBS-01`, `RT-OBS-02`, `RT-OBS-04`):**
  1. Payload debe ser un objeto plano con única clave `recursoId` (`string` que cumpla `^[A-Za-z0-9_-]{1,64}$`). Caso contrario: `{ ok: false, codigo: "payload_invalido" }`.
  2. Control de frecuencia por socket (máx. `30` solicitudes cada `10 s`). Caso contrario: `{ ok: false, codigo: "frecuencia_excedida" }`.
  3. Idempotencia: si el socket ya está suscrito a `recurso:<recursoId>`, responde `{ ok: true, recursoId }` sin consumir cupo adicional.
  4. Límite máximo por socket: `10` salas simultáneas. Si se excede: `{ ok: false, codigo: "limite_suscripciones" }`.
  5. Elegibilidad pública en SQLite: el recurso debe existir, estar activo (`activo = 1`), tener categoría `cancha`, modalidad `gras_sintetico` y establecimiento `publicado` (sin exigir disponibilidad acreditada). Si no cumple o no existe: respuesta neutral `{ ok: false, codigo: "recurso_no_suscribible" }` sin exponer titularidades ni datos privados. Si ocurre fallo técnico de lectura: `{ ok: false, codigo: "error_validacion" }`.
- **Sala asignada:** `recurso:<recursoId>`
- **ACK exitoso:** `{ "ok": true, "recursoId": "demo-rec-cancha-01-a" }`
- **Autorización:** Pública (no acepta ni requiere credenciales privadas).

### `agenda.desuscribir`
Remueve el socket de la sala del recurso indicado. Es idempotente si el socket no ocupaba la sala.

- **Payload:**
```json
{
  "recursoId": "demo-rec-cancha-01-a"
}
```
- **ACK:** `{ "ok": true, "recursoId": "..." }` (incluso si no estaba suscrito) o `{ "ok": false, "codigo": "payload_invalido" | "frecuencia_excedida" }`.

### Códigos contractuales de error
- `payload_invalido`: formato incorrecto, tipo inválido o identificador fuera de patrón.
- `recurso_no_suscribible`: respuesta neutral para recurso inexistente, no publicado, inactivo o de modalidad/categoría incompatible.
- `limite_suscripciones`: superado el máximo de `10` suscripciones activas por socket.
- `error_validacion`: fallo temporal de lectura en persistencia al verificar elegibilidad.
- `frecuencia_excedida`: exceso de solicitudes de suscripción/desuscripción en la ventana de control.

### Límites operativos y seguridad (`RT-OBS-04`)
- Máximo de suscripciones por socket: `10`.
- Tamaño máximo de mensaje (`maxHttpBufferSize`): `4096` bytes.
- Límite de conexiones concurrentes en piloto: `100`.
- Orígenes permitidos configurables (`URBANPULSE_WS_ORIGENES`); sin confiar exclusivamente en CORS.
- Limpieza automática de salas en `disconnect`.

---

## 2. Eventos Servidor → Cliente

### `agenda.cambiada`
Notificación técnica de invalidación emitida **únicamente después de `COMMIT` en SQLite** cuando `cambioAplicado === true` en RF09-D.

- **Destino:** Sala `recurso:<recursoId>`.
- **Carga útil mínima obligatoria:**
```json
{
  "eventoId": "evt-0193a8f2-9c10-4b2e-8d1a-1234567890ab",
  "recursoId": "demo-rec-cancha-01-a",
  "fechas": ["2026-12-10"]
}
```
- **Reglas de campos:**
  - `eventoId`: identificador opaco único por emisión (UUID v4 o equivalente), usado por el cliente para deduplicación.
  - `recursoId`: identificador público de la cancha afectada.
  - `fechas`: arreglo no vacío de fechas `YYYY-MM-DD` únicas y ordenadas correspondientes a las consultas `GET R3` potencialmente afectadas.
- **Prohibiciones:** No incluir bloques, horarios, estados (`libre`/`reservado`/`bloqueado`/`impedido`/`indeterminado`), credenciales, titulares, clientes, importes ni motivos internos.

---

## 3. Reglas de proxy de mismo origen (Vite)

Para el futuro incremento en `frontend/vite.config.ts` (responsabilidad de Antigravity 01):
```ts
"^/socket\\.io": {
  target: URBANPULSE_API_ORIGIN,
  changeOrigin: true,
  ws: true,
}
```
- Permite que tanto HTTP long-polling como el upgrade WebSocket viajen por el mismo origen (`http://127.0.0.1:5180` o `5181`) hacia el backend sin problemas de CORS.
