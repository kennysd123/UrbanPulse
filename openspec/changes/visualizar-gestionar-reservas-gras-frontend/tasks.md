# Tasks

## 1. Puerta de aprobación y base modular

- [x] 1.1 Verificar aprobación explícita humana en `approval.md` antes de iniciar cualquier edición de código funcional; comprobar entorno en `D:` (`TEMP`, `TMP`, caché npm).
- [x] 1.2 Crear el módulo `frontend/src/modules/reservas/` (`types/reservasGras.https.ts`, `api/reservasGras.https.api.ts`, `index.ts`) y declarar `reservas: ["establecimientos", "recursos", "usuarios"]` en `frontend/scripts/check-module-boundaries.mjs`; verificar con `npm --prefix frontend run check:boundaries`.

## 2. F1 — Adaptación de Operación comercial (E2-B)

- [x] 2.1 Extender `OperacionGrasRespuesta` en `frontend/src/modules/disponibilidad/api/operacionesGras.https.api.ts` para incluir `estado: "retenida" | "expirada" | "confirmada"` y `reservaId: string | null`, manteniendo compatibilidad con Incremento A y `typecheck`.
- [x] 2.2 Actualizar `OperacionGrasHttpsPage.tsx` para distinguir `retenida`, `expirada` y `confirmada`, ocultar el contador de retención en `confirmada`, y mostrar el enlace a `/reservas-gras/{reservaId}` solo cuando `reservaId` no sea nulo, sin botones de confirmación ni cobro; verificar mediante pruebas unitarias/componente de los 3 estados.

## 3. F2 y F3 — Vistas de Cliente (Mis reservas E3 y Detalle E4)

- [x] 3.1 Implementar `ReservaResumenFinanciero.tsx` y `MisReservasGrasHttpsPage.tsx` consumiendo `GET /api/v1/reservas-gras` con paginación por cursor opaco (`limite`, `cursor`, historial local de retroceso), estados de carga, vacío, error, `401` sesión vencida y `resumenFinanciero.estado = "no_verificable"` sin mostrar `S/ 0.00`; verificar con pruebas de componente y consumidor HTTP.
- [x] 3.2 Implementar `DetalleReservaGrasHttpsPage.tsx` consumiendo `GET /api/v1/reservas-gras/{reservaId}`, separando estado de Reserva y resumen financiero en PEN desde céntimos, con `404` neutral y `503` con recuperación controlada respetando `Retry-After`; verificar con pruebas de pago total, adelanto, `404` y `503`.

## 4. F4 — Vista de Propietario (E5) y Navegación

- [x] 4.1 Implementar `OwnerReservasGrasEntryPage.tsx` (`/cuenta/reservas-gras`) y `OwnerReservasGrasHttpsPage.tsx` (`/cuenta/establecimientos/{establecimientoId}/reservas-gras`) consumiendo `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras`, mostrando exclusivamente `clienteRef` opaco (`cli_...`), paginación por cursor opaco, manejo de `403`/`404` neutral y aislamiento por `identityKey`; verificar con pruebas de titular, no titular y `no_verificable`.
- [x] 4.2 Integrar rutas y enlaces en `frontend/src/app/App.tsx`, `frontend/src/app/layouts/PublicLayout.tsx` (enlace «Mis reservas» para cliente autenticado) y `frontend/src/modules/usuarios/pages/AccountPage.tsx` (enlaces de rol), preservando los flujos del Incremento A (`A5.2`); verificar con `typecheck`, `check:boundaries` y `build`.

## 5. Verificación integral (Verify) y cierre

- [x] 5.1 Ejecutar verificaciones estáticas y modulares: `npm --prefix frontend run typecheck`, `npm --prefix frontend run check:boundaries`, `npm --prefix frontend run build` y suite de pruebas de componentes/consumidores HTTP del módulo `reservas` y `OperacionGrasHttpsPage`.
- [x] 5.2 Ejecutar pruebas E2E con backend HTTPS aislado (`ALLOW_ORDER_CREATION=false`, `T2` deshabilitado) validando: `E2-B` (`retenida`, `expirada`, `confirmada`), `E3` (paginación cursor opaco, carga/vacío/401), `E4` (total/adelanto, `404` neutral, `503` con `Retry-After`), `E5` (titular, ajeno `404`, `clienteRef` opaco, `no_verificable`), responsive `360`/`390`/`768`/`1280` px sin scroll horizontal, y preservación del Incremento A.
- [x] 5.3 Revisar `git status`, `git diff --check` y actualizar `.ai-context/session-handoff.md` antes de cualquier solicitud de autorización de staging/commit.
