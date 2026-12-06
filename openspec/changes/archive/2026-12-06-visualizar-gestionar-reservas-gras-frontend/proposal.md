# Proposal

## Why

El backend M05/M08 del Incremento B ya se encuentra integrado localmente en `integration/urbanpulse-funcional` (`02bf1ac287b198df4f4f089f4343454a29c00b29`), exponiendo el delta `E2-B` y los endpoints de consulta de reservas de gras (`E3`–`E5`) y confirmación (`E1`). Sin embargo, el frontend actual solo cubre el Incremento A (`OperacionGrasHttpsPage` contra `E2-A`) y no ofrece interfaces para visualizar reservas confirmadas de gras para clientes autenticados ni para propietarios titulares.

## What Changes

- **F1 — Operación comercial (`E2-B`)**: Adaptar `OperacionGrasHttpsPage` y su cliente HTTP (`operacionesGras.https.api.ts`) para consumir `GET /api/v1/operaciones-gras/{procesoId}` en su versión `E2-B`, distinguiendo `retenida`, `expirada` y `confirmada`, ocultando el temporizador de retención cuando el estado es `confirmada` y habilitando la navegación a `/reservas-gras/{reservaId}` únicamente cuando el backend entrega `reservaId` no nulo. No se habilitan simulaciones ni botones de confirmación pública (`E1` permanece reservado para pruebas aisladas autorizadas).
- **F2 — Mis reservas (`E3`)**: Incorporar la pantalla `/reservas-gras` para el cliente autenticado (`cliente`), consumiendo `GET /api/v1/reservas-gras` con paginación por cursor opaco (`limite` 1–50, por defecto 20, `siguienteCursor` e historial local de cursores para retroceder), estados de carga, vacío, error, `401` sesión vencida y representación de `resumenFinanciero.estado = "no_verificable"` sin inventar filtros backend.
- **F3 — Detalle de reserva (`E4`)**: Incorporar la pantalla `/reservas-gras/{reservaId}` para el cliente titular, consumiendo `GET /api/v1/reservas-gras/{reservaId}`, separando claramente el estado de la Reserva de su situación financiera (`totalCentimos`, `aplicadoCentimos`, `pendienteCentimos` formateados exactamente en PEN desde céntimos), con manejo neutral de `404` y recuperación controlada de `503` (respetando `Retry-After`).
- **F4 — Reservas del propietario (`E5`)**: Incorporar la vista `/cuenta/establecimientos/{establecimientoId}/reservas-gras` (y su selector de entrada `/cuenta/reservas-gras` integrado en `PortalShellLayout`) para el propietario titular, consumiendo `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras`, mostrando exclusivamente `clienteRef` opaco (`cli_...`) sin exponer datos personales ni identificadores internos del cliente, con paginación por cursor opaco y soporte para `no_verificable`.
- **Presentación financiera y diseño UX/UI**: Conservar la identidad visual de UrbanPulse (`#7c3aed`, `#5b21b6`, tonalidades lavanda, logo original y componentes existentes), diseño responsive para `360`, `390`, `768` y `1280` px sin desplazamiento horizontal, y separación estricta de límites modulares (`frontend/scripts/check-module-boundaries.mjs`).

### Alcance y exclusiones (Non-goals)

- **Fuera de alcance**: Modificación del backend M05/M08 o de los contratos `E1`–`E5`; activación de pagos reales, creación de órdenes (`ALLOW_ORDER_CREATION=false`), Mercado Pago R2B o habilitación de `T2` en perfiles no acreditados; cancelación (`RF13`), devoluciones, conciliaciones, comprobantes o registro manual de saldo posterior (`RF20`); filtros backend inexistentes; datos ficticios o selectores de escenarios del prototipo UI en producto.

### Fuentes de verdad, niveles de aprobación y contrastes

- **Hechos aprobados**: Actores, HU10/HU14 y RF14/RF19 (`Doc/01-analisis-de-sistema/01-actores.md`, `02-historias-del-usuarios.md`, `03-requisitos-funcionales.md`), `ADR-001`–`ADR-009` adoptadas, `DF-04` y `DP-02`/`DP-03`/`DP-04`/`DP-08` aprobadas (`AGENTS.md` §3–§4).
- **Contratos vigentes integrados**: `backend/src/reservas/presentacion/openapi-reservas-gras.ts` (`E1`, `E2-B`, `E3`–`E5`) y especificación `openspec/changes/confirmar-reservas-gras-ciclo-vida/specs/consulta-reservas-gras/spec.md` (estado integrado localmente en `integration/urbanpulse-funcional`).
- **Pendientes y propuestas**: `ADR-012` (propuesta), `RF13` (pendiente), `PC-01`–`PC-12` (abiertos), Mercado Pago R2B / `T2` / `OBS01` (pendientes).
- **Contraste kit UI vs OpenAPI real**: El prototipo en `UrbanPulse_Incremento_B_Kit_UI.zip` ilustra nombres de establecimiento/recurso y controles de escenario ficticios; los DTO reales `E3`/`E4`/`E5` entregan `establecimientoId` y `recursoId` sin campos de nombre ni filtros de fecha/estado. La propuesta se ciñe estrictamente a OpenAPI y no inventa campos ni filtros.

## Capabilities

### New Capabilities

- `consulta-reservas-gras-web`: Consulta y visualización web HTTPS de reservas confirmadas de gras para clientes (`GET /api/v1/reservas-gras` y `GET /api/v1/reservas-gras/{reservaId}`) y propietarios titulares (`GET /api/v1/establecimientos/{establecimientoId}/reservas-gras`), con presentación financiera exacta en PEN desde céntimos, paginación por cursor opaco, manejo de errores `401`/`403`/`404`/`503`, diseño responsive `360`/`390`/`768`/`1280` px y aislamiento financiero (`ALLOW_ORDER_CREATION=false`, sin cobros ni confirmaciones públicas).

### Modified Capabilities

- `inicio-comercial-reservas-gras-web`: Extensión del seguimiento de operación comercial de gras (`OperacionGrasHttpsPage` y `operacionesGras.https.api.ts`) para consumir el delta `E2-B` (`estado: "retenida" | "expirada" | "confirmada"` y `reservaId: string | null`), ocultar el contador en `confirmada` y permitir navegar al detalle `/reservas-gras/{reservaId}` solo cuando `reservaId` esté autorizado, sin simular confirmaciones ni alterar el flujo de inicio del Incremento A.

## Impact

- **Frontend (`frontend/src/`)**:
  - Nuevo módulo `frontend/src/modules/reservas/` (API `reservasGras.https.api.ts`, tipos `reservasGras.https.ts`, páginas `MisReservasGrasHttpsPage.tsx`, `DetalleReservaGrasHttpsPage.tsx`, `OwnerReservasGrasEntryPage.tsx`, `OwnerReservasGrasHttpsPage.tsx`, componentes compartidos de presentación financiera y tarjetas/listados).
  - Extensión en `frontend/src/modules/disponibilidad/` (`operacionesGras.https.api.ts` y `OperacionGrasHttpsPage.tsx`) para `E2-B`.
  - Composición de rutas y navegación en `frontend/src/app/App.tsx`, `frontend/src/app/layouts/PublicLayout.tsx` y `frontend/src/modules/usuarios/pages/AccountPage.tsx` (enlaces para cliente autenticado y propietario).
  - Regla de fronteras modulares en `frontend/scripts/check-module-boundaries.mjs` (declarar módulo `reservas` con dependencias permitidas `["establecimientos", "recursos", "usuarios"]`).
- **Backend / OpenAPI / Otros worktrees**: Sin impacto ni modificaciones.
