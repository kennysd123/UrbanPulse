# Anexo — Contratos consumidos e inventario de pantallas

## 1. Contratos HTTP (`openapi-reservas-gras.ts`)

| ID | Método y Ruta | Actor | Uso en Frontend B | Errores clave manejados |
|---|---|---|---|---|
| E2-B | `GET /api/v1/operaciones-gras/{procesoId}` | `cliente` | F1: distinguir `retenida`, `expirada`, `confirmada` y navegar a `/reservas-gras/{reservaId}` cuando `reservaId !== null` | `400`, `401`, `403`, `404` neutral, `503` |
| E3 | `GET /api/v1/reservas-gras` | `cliente` | F2: listado paginado (`limite` 1–50, `cursor` opaco, `siguienteCursor`) | `400`, `401`, `403`, `503` |
| E4 | `GET /api/v1/reservas-gras/{reservaId}` | `cliente` | F3: detalle de reserva y resumen financiero separado en PEN | `400`, `401`, `403`, `404` neutral, `503` (`Retry-After`) |
| E5 | `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras` | `propietario` | F4: listado del establecimiento con `clienteRef` opaco (`cli_...`) | `400`, `401`, `403`, `404` neutral, `503` |
| E1 | `POST /api/v1/operaciones-gras/{procesoId}/confirmacion` | `cliente` | No expuesto en botones públicos; solo pruebas aisladas autorizadas | `409` (`CONFIRMACION_NO_PROCEDENTE`), `503` |

## 2. Inventario de pantallas y rutas

| Pantalla | Ruta propuesta | Estado | Layout | Módulo |
|---|---|---|---|---|
| F1. Operación comercial | `/operaciones-gras/:procesoId` | Existente (extender para `E2-B`) | `PublicLayout` | `disponibilidad` (`OperacionGrasHttpsPage`) |
| F2. Mis reservas | `/reservas-gras` | Nueva | `PublicLayout` | `reservas` (`MisReservasGrasHttpsPage`) |
| F3. Detalle de reserva | `/reservas-gras/:reservaId` | Nueva | `PublicLayout` | `reservas` (`DetalleReservaGrasHttpsPage`) |
| F4-Entrada. Selector establecimiento | `/cuenta/reservas-gras` | Nueva | `PortalShellLayout` | `reservas` (`OwnerReservasGrasEntryPage`) |
| F4. Reservas del establecimiento | `/cuenta/establecimientos/:id/reservas-gras` | Nueva | `PortalShellLayout` | `reservas` (`OwnerReservasGrasHttpsPage`) |
