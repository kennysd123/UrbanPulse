# Proposal

## Why

La ficha pública actual de establecimientos de tipo cancha mezcla información general con la consulta de disponibilidad al final de la página y usa el contrato R2 de tres resultados. El backend R3 publicado en `http://127.0.0.1:30211` ya expone `GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` con los cinco estados de agenda, lo que permite separar UI-C03 (ficha con tarjetas de recursos) y UI-C04 (página independiente del recurso).

## What Changes

- **UI-C03 (Ficha del establecimiento):** Rediseñar la ficha de establecimientos de categoría `cancha` para conservar la información pública existente (nombre, descripción, servicios, ubicación, horarios, tarifas, condiciones) y mostrar cada cancha en una tarjeta individual con nombre, capacidad referencial, tarifa referencial (si existen) y el botón `Ver disponibilidad` hacia UI-C04. Retirar el panel de disponibilidad incrustado al final de la ficha.
- **UI-C04 (Agenda pública del recurso):** Crear la ruta independiente `/establecimientos/:establecimientoId/recursos/:recursoId` verificando la pertenencia del recurso en la ficha pública `GET /api/v1/demo/establecimientos/{establecimientoId}` y consultando `GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`.
- **Estados visuales y límites R3:** Mapear los cinco estados (`libre`, `reservado`, `bloqueado`, `impedido`, `indeterminado`), mostrar duración variable y fechas de fin nocturnas, incluir leyenda visual, `Actualizar disponibilidad`, `consultadaEn`, selección visual exclusiva de bloques `libre` y botón `Continuar con la reserva` deshabilitado hasta contar con contrato de inicio de reserva.
- **Preservación:** No conectar canchas al formulario de salón/recreo (`/solicitudes/nueva`), no modificar `backend/`, no implementar Socket.IO ni alterar el incremento cerrado P06–P12. Reutilizar identidad UrbanPulse V1 y los cambios compatibles de `CourtAvailability.tsx` / `styles.css`.

## Capabilities

### New Capabilities

- `agenda-publica-cancha-ui-c03-c04` — Ficha pública de cancha con tarjetas individuales (UI-C03) y vista independiente de agenda por recurso con cinco estados R3 (UI-C04).

### Modified Capabilities

- Ninguna.

## Impact

- **Rutas frontend:** `/establecimientos/:id` (UI-C03) y `/establecimientos/:establecimientoId/recursos/:recursoId` (UI-C04).
- **Proxy Vite:** Agregar `^/api/v1/demo/canchas/[^/?]+/agenda(?:\\?.*)?$` manteniendo `VITE_API_BASE_URL=/api` y `URBANPULSE_API_ORIGIN=http://127.0.0.1:30211` para pruebas R3.
- **Restricciones:** Datos sintéticos (`naturalezaEvidencia: "sintetica"`, `garantiaReserva: false`, `retencionCreada: false`). Sin cálculos de importes totales ni reservas confirmadas reales.
