# Design

## Context

Ver [proposal.md](proposal.md) para la motivación, alcance y fuentes de verdad. El frontend actual (`frontend/src/`) está estructurado como monolito modular en React + TypeScript + Vite con límites de dependencias verificados por `frontend/scripts/check-module-boundaries.mjs` y estilos compartidos basados en `styles.css` y componentes `M02Ui` / `States` / `PortalShellLayout` / `PublicLayout`. El backend M05/M08 integrado expone `E1`, `E2-B`, `E3`, `E4` y `E5` bajo `/api/v1` con autenticación por cookie de sesión (`credentials: "include"`).

## Goals / Non-Goals

**Goals:**

- Adaptar `F1` (`OperacionGrasHttpsPage`) al contrato `E2-B` preservando el comportamiento `retenida` y `expirada` del Incremento A.
- Implementar `F2` (`/reservas-gras`), `F3` (`/reservas-gras/:reservaId`) y `F4` (`/cuenta/reservas-gras` y `/cuenta/establecimientos/:establecimientoId/reservas-gras`) en un módulo dedicado `frontend/src/modules/reservas/` respetando fronteras modulares acíclicas.
- Reutilizar `httpClient.ts` (`call`, `ApiError`, `retryAfterSeconds`), `formatCentimosSoles`, `formatLimaReadable`, `useUserSession`, `useIdentityIsolation`, `PortalShellLayout`, `PublicLayout` y `States`.
- Garantizar presentación financiera exacta desde céntimos, paginación por cursor opaco con historial local de retroceso, manejo de `401`/`403`/`404`/`503` y soporte responsive `360`/`390`/`768`/`1280` px sin scroll horizontal.

**Non-Goals:**

- Modificar backend, OpenAPI o contratos `E1`–`E5`.
- Activar `E1` en botones públicos de la UI, habilitar `T2` o `ALLOW_ORDER_CREATION=true`, o incorporar el selector de escenarios y datos ficticios del prototipo `UrbanPulse_Incremento_B_Kit_UI.zip`.
- Implementar cancelación (`RF13`), registro de saldo (`RF20`), devoluciones o filtros backend no declarados.

## Decisions

### D1. Nuevo módulo `frontend/src/modules/reservas/` y fronteras modulares

- **Decisión**: Crear `frontend/src/modules/reservas/` con `api/`, `types/`, `components/` y `pages/`, registrando `reservas: ["establecimientos", "recursos", "usuarios"]` en `frontend/scripts/check-module-boundaries.mjs`. Mantener `OperacionGrasHttpsPage` en `modules/disponibilidad` navegando por ruta de cadena (`/reservas-gras/${encodeURIComponent(op.reservaId)}`) para evitar dependencias circulares `disponibilidad -> reservas`.
- **Alternativa descartada**: Colocar todas las pantallas de reservas dentro de `modules/disponibilidad` (mezclaría consulta de reservas confirmadas con agenda/operaciones temporales y dificultaría el mantenimiento modular).

### D2. Paginación por cursor opaco con historial local de cursores

- **Decisión**: Consumir `limite` (por defecto `20`) y `cursor` tal como los entrega `siguienteCursor` en `E3`/`E5`, manteniendo en estado local una pila de cursores visitados (`[undefined, cursor1, cursor2, ...]`) para soportar el botón «Anterior» sin alterar el contrato backend. Reiniciar la pila ante cambio de identidad (`identityKey`) o `establecimientoId`.
- **Alternativa descartada**: Paginación por `offset` (no soportada por `E3`/`E5`) o solo botón «Siguiente» sin retroceso (peor usabilidad en listados).

### D3. Contraste DTO real vs nombres ilustrativos del kit UI

- **Decisión**: Ceñirse estrictamente a los campos de `IncrementoBGrasReservaCliente` y `IncrementoBGrasReservaPropietario` (`establecimientoId`, `recursoId`, `inicioUso`, `finUso`, `confirmadaEn`, `clavesDeBloque`, `desglose`, `totalCentimos`, `requeridoCentimos`, `opcion`, `modalidadPago`, `resumenFinanciero`, `clienteRef` en propietario). En `F4` (propietario), si el establecimiento ya fue cargado en el contexto del panel (`getOwnerEstablishmentHttps` o selector `OwnerReservasGrasEntryPage`), se puede mostrar su nombre comercial como complemento visual manteniendo `establecimientoId` y `recursoId` trazables; en `F2`/`F3` no se inventan campos ni se bloquea la vista esperando enriquecimientos opcionales.
- **Alternativa descartada**: Exigir campos `establecimientoNombre`/`recursoNombre` en `E3`–`E5` (violaría la restricción de no modificar contratos backend).

### D4. Manejo de `resumenFinanciero` (`verificado` vs `no_verificable`) y `503` con `Retry-After`

- **Decisión**: Crear un componente reutilizable `ReservaResumenFinanciero.tsx` que renderice:
  - Si `resumenFinanciero.estado === "verificado"`: `Total de la Reserva` (`totalCentimos`), `Importe aplicado` (`aplicadoCentimos`), `Importe pendiente` (`pendienteCentimos`) y nota explícita de que el estado de la Reserva y el financiero son independientes. Si `aplicadoCentimos` o `pendienteCentimos` fuese `null`, mostrar `No disponible` en lugar de `S/ 0.00`.
  - Si `resumenFinanciero.estado === "no_verificable"` (en `E3`/`E5`): insignia informativa «Resumen financiero no verificable» sin mostrar `S/ 0.00`.
  - En `F3` (`E4`), ante HTTP `503`, mostrar alerta controlada usando `err.retryAfterSeconds` (ya parseado por `httpClient.ts`) y botón manual «Reintentar» (con espera/temporizador informativo opcional sin bucles agresivos).

### D5. Integración de navegación sin romper Incremento A

- **Decisión**:
  - `PublicLayout.tsx` y `AccountPage.tsx`: añadir enlace «Mis reservas» (`/reservas-gras`) cuando `isHttpsProfile && isAuthenticated`.
  - `App.tsx`: añadir rutas `/reservas-gras`, `/reservas-gras/:reservaId`, `/cuenta/reservas-gras` y `/cuenta/establecimientos/:id/reservas-gras`, además de añadir el ítem «Reservas de gras» en `ownerNav` dentro de `PortalShellLayout`.

## Risks / Trade-offs

- **[Riesgo] Pérdida de historial de cursores al recargar página** → Mitigación: Comportamiento esperado para cursores opacos ligados al ámbito y sesión; al recargar se reinicia desde la primera página de forma segura.
- **[Riesgo] Desalineación visual o desbordamiento en 360/390 px** → Mitigación: Reutilizar grillas `minmax(min(..., 100%), 1fr)`, `minWidth: 0`, `overflowWrap: "anywhere"` para IDs largos y verificar en Playwright sobre los 4 breakpoints (`360`, `390`, `768`, `1280` px).
- **[Riesgo] Exposición accidental de datos tras cambio de sesión** → Mitigación: Usar `useIdentityIsolation` / reinicio de estado por `identityKey` en `F2`, `F3` y `F4`.
