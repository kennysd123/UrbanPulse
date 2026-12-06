# consulta-reservas-gras-web Specification

## Purpose
Permitir a clientes autenticados y propietarios titulares consultar y visualizar reservas confirmadas de gras en el frontend HTTPS mediante los contratos `E3`, `E4` y `E5`, con presentación financiera exacta en PEN, paginación por cursor opaco, aislamiento de identidad y preservación de los límites financieros vigentes.

## Requirements

### Requirement: Listado de reservas propias del cliente (F2 — E3)

La web SHALL ofrecer la ruta `/reservas-gras` para usuarios autenticados con rol `cliente`, consumiendo `GET /api/v1/reservas-gras` con parámetros opcionales `limite` (1–50, por defecto 20) y `cursor` opaco (`siguienteCursor`). SHALL representar explícitamente los estados de carga, listado vacío, error recuperable y sesión vencida (`401`), y SHALL permitir avanzar mediante `siguienteCursor` y retroceder mediante historial local de cursores sin inventar filtros backend ni parámetros no admitidos por OpenAPI. Fuentes: RF14, HU10; E3 `openapi-reservas-gras.ts`.

#### Scenario: Listado propio paginado con cursor opaco

- **WHEN** un cliente autenticado consulta `/reservas-gras` y recibe una página con `siguienteCursor` no nulo
- **THEN** la interfaz muestra sus reservas ordenadas según backend, permite avanzar a la página siguiente enviando `cursor=siguienteCursor` y permite volver a la página anterior usando el cursor previo almacenado localmente.

#### Scenario: Estado vacío, error o sesión vencida en Mis reservas

- **WHEN** el backend responde lista vacía, error HTTP (`503`/`500`) o sesión vencida (`401`)
- **THEN** la interfaz muestra el estado vacío, mensaje de error con reintento controlado o redirección/aviso de inicio de sesión según corresponda, sin conservar datos de sesiones previas.

### Requirement: Detalle de reserva de gras del cliente (F3 — E4)

La web SHALL ofrecer la ruta `/reservas-gras/{reservaId}` consumiendo `GET /api/v1/reservas-gras/{reservaId}` para el cliente titular. SHALL mostrar exclusivamente información autorizada por el contrato (`establecimientoId`, `recursoId`, `inicioUso`, `finUso`, `confirmadaEn`, `clavesDeBloque`, `desglose`, `estado`, `moneda`, `totalCentimos`, `requeridoCentimos`, `opcion`, `modalidadPago` y `resumenFinanciero`), separando visualmente el estado de la Reserva (`confirmada`) de la situación financiera. SHALL manejar `404` con vista neutral indistinguible (sin revelar existencia ni datos de terceros) y `503` (`RESULTADO_INCIERTO` o contención) con aviso controlado y reintento seguro respetando `Retry-After` cuando esté presente. Fuentes: RF14, HU10, DP-04, DP-08; E4 `openapi-reservas-gras.ts`.

#### Scenario: Detalle autorizado con adelanto aplicado

- **WHEN** el cliente titular abre `/reservas-gras/{reservaId}` con `resumenFinanciero.estado = "verificado"` y modalidad adelanto
- **THEN** la interfaz muestra por separado el estado `Confirmada`, el periodo de uso y desglose, el total acordado, el importe aplicado y el importe pendiente exactos en PEN, sin mostrar comprobantes ni acciones de cancelación o devolución.

#### Scenario: Acceso ajeno 404 neutral y recuperación 503

- **WHEN** `GET /api/v1/reservas-gras/{reservaId}` responde `404` o `503`
- **THEN** ante `404` la interfaz muestra un mensaje neutral sin datos de terceros y ante `503` muestra recuperación controlada con reintento seguro respetando `Retry-After` sin inferir importes.

### Requirement: Listado de reservas del establecimiento para propietario titular (F4 — E5)

La web SHALL integrar en el panel del propietario (`PortalShellLayout`) la navegación hacia `/cuenta/reservas-gras` (selector de establecimiento) y `/cuenta/establecimientos/{establecimientoId}/reservas-gras`, consumiendo `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras` con paginación por `limite` y `cursor` opaco. SHALL exigir rol `propietario`, revalidar el ámbito por establecimiento y mostrar exclusivamente `clienteRef` opaco (`cli_...`) junto con periodo, recurso, estado e importes autorizados, sin exponer `usuarioId`, correos, teléfonos ni datos personales no presentes en el contrato. Ante `404` o `403` SHALL mostrar respuesta neutral o acceso restringido sin filtrar existencia de establecimientos ajenos. Fuentes: RF14, HU14 (contexto de consulta), RN-19; E5 `openapi-reservas-gras.ts`.

#### Scenario: Propietario titular consulta reservas de su establecimiento

- **WHEN** un propietario titular accede a `/cuenta/establecimientos/{establecimientoId}/reservas-gras`
- **THEN** la interfaz lista únicamente las reservas de ese establecimiento mostrando `clienteRef` opaco, periodo, recurso, estado `Confirmada` y resumen financiero separado, con navegación por cursor opaco.

#### Scenario: Propietario no titular o rol no autorizado

- **WHEN** un usuario sin rol `propietario` intenta acceder o el backend responde `404` por establecimiento ajeno o inexistente
- **THEN** la interfaz bloquea el acceso por rol o presenta mensaje neutral sin exponer información del establecimiento ni de clientes.

### Requirement: Presentación financiera exacta e independencia de estados

La web SHALL formatear todos los importes (`totalCentimos`, `requeridoCentimos`, `aplicadoCentimos`, `pendienteCentimos`, `tarifaCentimos`) exclusivamente desde los valores enteros en céntimos provistos por el backend en moneda `PEN` (`S/`), sin recalcular totales históricos ni inferir saldos en cliente. SHALL distinguir `Total de la Reserva`, `Importe aplicado`, `Importe pendiente` y `Resumen financiero no verificable`. Cuando `resumenFinanciero.estado === "no_verificable"` en `E3` o `E5`, la web SHALL mostrar una etiqueta explícita de resumen financiero no verificable y SHALL NOT mostrar `S/ 0.00` ni deducir importes como cero. SHALL NOT interpretar una reserva `confirmada` como pago total ni mostrar comprobantes, devoluciones, liquidaciones o conciliaciones inexistentes. Fuentes: DP-03, DP-04, DP-08, RF19.

#### Scenario: Resumen financiero no verificable en listados

- **WHEN** un elemento en `E3` o `E5` llega con `resumenFinanciero.estado = "no_verificable"`
- **THEN** la tarjeta o fila muestra la reserva como `Confirmada` con aviso `Resumen financiero no verificable` y omite los importes aplicado y pendiente sin mostrarlos como `S/ 0.00`.

### Requirement: Identidad visual, diseño responsive y límites financieros

La web SHALL preservar la identidad visual de UrbanPulse (`#7c3aed`, `#5b21b6`, tonalidades lavanda, logo y componentes existentes), sin introducir un sistema de diseño paralelo, y SHALL adaptarse a los anchos `360`, `390`, `768` y `1280` px sin desplazamiento horizontal. SHALL preservar la compatibilidad con el Incremento A (`CourtAgendaHttpsPage`, `OperacionGrasHttpsPage` en `retenida`/`expirada` y flujos `A5.2`). SHALL mantener `ALLOW_ORDER_CREATION=false` y `T2` deshabilitado en perfiles no acreditados, sin botones de pago real, creación de órdenes, confirmaciones públicas ni simulaciones financieras en producto.

#### Scenario: Visualización responsive sin activación financiera real

- **WHEN** se renderizan las vistas `F1`–`F4` en `360`, `390`, `768` y `1280` px
- **THEN** no existe desbordamiento horizontal, los controles conservan foco y navegación por teclado, y no aparece ningún botón de cobro real, creación de orden ni simulación de confirmación.
