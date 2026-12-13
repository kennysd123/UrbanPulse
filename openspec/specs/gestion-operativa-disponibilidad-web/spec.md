# Gestión operativa de Disponibilidad web (M04 Gras R1)

## Purpose

Permitir al propietario autenticado en el perfil HTTPS configurar la programación semanal de horarios de atención y consultar la vista previa de bloques automáticos de 60 minutos para establecimientos de categoría `cancha` (gras sintético) mediante `UI-P12A V2`, `UI-P12B V2` y `UI-P12C V2`, respetando el contrato privado de tres endpoints M04, el aislamiento de identidad M01, la separación estricta entre los perfiles `https` (`$env:URBANPULSE_PROPIETARIO_PERFIL = 'https'`) y `demo`, las observaciones `OBS-M04-F01` a `OBS-M04-F14` y la aprobación visual humana otorgada el `2026-12-03`.

## Requirements

### Requirement: Acceso permanente a Disponibilidad y selección de establecimiento compatible

La aplicación web SHALL incorporar `Disponibilidad` como acceso permanente en el menú lateral del propietario HTTPS (`/cuenta/disponibilidad`), conservando `Recursos` y manteniéndose activo en todas las rutas de disponibilidad. Sin realizar fan-out masivo ni deducir colecciones completas desde páginas parciales, SHALL resolver establecimientos de categoría `cancha` mediante estado vacío si no hay compatibles, acceso directo si existe uno único en colección completa (`desplazamiento === 0`, `hayMas === false`, `limiteNavegacionAlcanzado === false`) o selector paginado mediante `limite` y `desplazamiento` contractuales en caso contrario. Fuente: `M04 R1`, `OBS10`, `OBS-M04-F08`.

#### Scenario: Navegación lateral permanente y resolución 0, 1 o varios establecimientos

- **WHEN** el propietario accede a `Disponibilidad` con 0 establecimientos compatibles, 1 compatible en colección completa o múltiples establecimientos paginados
- **THEN** `/cuenta/disponibilidad` muestra estado vacío, redirige a `/cuenta/establecimientos/:establecimientoId/disponibilidad` o presenta el selector paginado respectivamente, manteniendo `Disponibilidad` activo en el menú lateral.

### Requirement: Editor semanal de horarios de atención y confirmación explícita

La interfaz `/cuenta/establecimientos/:establecimientoId/disponibilidad` (`UI-P12A V2`) SHALL hidratarse desde `GET /api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion`, distinguir `revisionVigente` de la última programación registrada (`revisionHorario`, `vigente` o `pendiente`), permitir editar los 7 días ISO (`1..7`) en `America/Lima` con horas exactas `HH:00`, múltiples intervalos con adyacencia válida, días cerrados, cruce al día siguiente (`diaSiguiente`), validación de solapamientos y ayudas locales, advertir cambios sin guardar y confirmar mediante `UI-P12C V2` antes de emitir `PUT /api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion` con `revisionEsperada = revisionHorario` y `vigenteDesde`. En establecimientos `retirado` SHALL permitir solo consulta. Fuente: `M04 R1`, `OBS-M04-F04/F05/F09/F10/F12`.

#### Scenario: Alta inicial, corrección futura, no-op y establecimiento retirado

- **WHEN** el propietario registra una programación inicial (`revisionEsperada: null`), corrige una programación futura (`revisionEsperada = revisionHorario`), repite sin cambios (`cambioAplicado: false`) o consulta un establecimiento `retirado`
- **THEN** la interfaz emite `PUT` tras confirmación explícita (`201`/`200`), refleja el estado y `cambioAplicado` devueltos por el servidor y bloquea la edición cuando el establecimiento está `retirado`.

#### Scenario: Conflictos 409, acreditación revocada y mutación incierta

- **WHEN** el `PUT` recibe `409` (`revision_desactualizada`, `configuracion_ya_registrada`, `compromisos_no_acreditados`, `vigencia_invalida`, `solapamiento_entre_vigencias`) o sufre fallo/timeout incierto
- **THEN** bloquea el doble envío sin reintentar automáticamente, informa la causa sin exponer comandos CLI, ofrece una única relectura `GET` ante conflictos de revisión o resultado incierto y conserva el estado de incertidumbre si dicha relectura también falla.

### Requirement: Vista previa de bloques generados de 60 minutos

La interfaz `/cuenta/establecimientos/:establecimientoId/disponibilidad/bloques` (`UI-P12B V2`) SHALL consultar `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/bloques?fecha=YYYY-MM-DD` para recursos propios de gras activos e inactivos, mostrar `bloqueId` como identidad estable, fecha y hora explícitas de `inicio` y `fin` (incluyendo cruces de medianoche y arrastre desde la víspera), las `revisionesHorario` aplicables y diferenciar los estados `generada`, `cerrada` e `indeterminada` (`horario_ausente`, `sin_revision_aplicable`, `procedencia_no_acreditada`), sin presentar los bloques como reservables ni permitir edición individual. Fuente: `M04 R1`, `OBS-M04-F02/F13`.

#### Scenario: Consulta de jornada generada, cerrada e indeterminada

- **WHEN** el propietario consulta la vista previa para un recurso de gras en fechas con jornada generada (p. ej. 16 o 17 bloques), jornada cerrada o configuración indeterminada (incluyendo recursos legados migrados de SQLite v3 a v4 con `procedencia_no_acreditada`)
- **THEN** la vista muestra los bloques devueltos por el servidor con `inicio`/`fin` explícitos o el estado/motivo correspondiente (`bloques: []`), sin sustituir el resultado con cálculos locales.

### Requirement: Aislamiento de identidad, proxy HTTPS acotado y calidad responsive

Las interfaces M04 SHALL operar con sesión HTTPS M01 y rol `propietario`, limpiar datos privados y descartar respuestas tardías ante cambio de usuario/recurso o `401` vigente, habilitar en `vite.config.ts` únicamente las rutas `horarios-atencion` y `bloques` en perfil `https` preservando `demo` y bloqueando rutas no habilitadas (`404`/`405` con `Allow`), y cumplir responsive `1440`/`768`/`390` px, contraste y gestión de `Escape` en diálogos. Fuente: `M01–M03`, `OBS-M04-F01/F03/F06/F07/F11/F14`.

#### Scenario: Aislamiento de sesión, proxy HTTPS/demo y accesibilidad responsive

- **WHEN** cambia la sesión o recurso, se prueban rutas/métodos excluidos en `https` o `demo`, o se inspecciona en `1440`, `768` y `390` px
- **THEN** se descartan respuestas obsoletas, el proxy `https` no captura rutas M04 R2 ni `demo` pierde su comportamiento, y las vistas mantienen foco accesible sin desbordamiento horizontal.

### Requirement: Gestión web de agenda operativa y ocupaciones privadas (`UI-P16`)

El frontend privado HTTPS del propietario (`modules/disponibilidad`) SHALL exponer las rutas `/cuenta/ocupaciones` y `/cuenta/establecimientos/:establecimientoId/ocupaciones` bajo `PortalShellLayout` y carga diferida (`DT-FE-01`), consumiendo exclusivamente `GET /ocupaciones`, `POST /ocupaciones`, `PATCH /ocupaciones/{ocupacionId}` y `POST /ocupaciones/{ocupacionId}/revocacion` bajo `/api/v1/propietario/establecimientos/{establecimientoId}` con precisión de segundos en `America/Lima`, filtros por recurso/tipo/periodo, paginación por cursor, distinción explícita de `esRevisionActual` frente al historial, `cobertura` (`acreditada` | `indeterminada`), corrección prospectiva y revocación con motivo, sin confundir compromisos externos con reservas confirmadas ni presentar una lista vacía como disponibilidad libre.

#### Scenario: Alta, corrección, revocación y vista multicancha con idempotencia y aislamiento de contexto

- **WHEN** un propietario consulta ocupaciones (o la vista multicancha opcional respaldada únicamente por datos reales de `GET /configuracion-espacial` y `GET /ocupaciones`) y ejecuta un alta, corrección prospectiva o revocación
- **THEN** la interfaz envía `Idempotency-Key` y `Origin`, conserva la clave y el DTO ante `503`/timeout para reintento explícito, exige relectura + nueva clave ante `409 revision_desactualizada`, descarta datos si cambia el establecimiento o la sesión (`useIdentityIsolation`), y no declara incompatibilidades ni disponibilidad libre cuando la cobertura es `indeterminada`.

### Requirement: Cambio de horario con conflictos explicados

El editor de horarios de atención SHALL enviar el cambio aunque existan reservas futuras y SHALL presentar la respuesta del backend. Ante `409 horario_incompatible` SHALL conservar el formulario, listar cada conflicto con fecha, horas en formato de 12 horas, cancha y tipo («reserva confirmada», «reserva en proceso de pago» o «compromiso externo»), sin datos del cliente, SHALL indicar cuando existen más conflictos que los mostrados y SHALL ofrecer aplicar el cambio desde la vigencia sugerida, que el backend revalida. Ante `409 compromisos_no_acreditados` SHALL indicar que la plataforma no puede confirmar el cambio en este momento, sin pedir al propietario que contacte al operador. Fuente: D-06 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Reducción con una reserva afectada

- **WHEN** el propietario reduce el cierre a 9:00 p. m. y existe una reserva de 9:00 p. m. a 10:00 p. m. el sábado
- **THEN** la interfaz muestra ese conflicto y la opción de aplicar el horario desde el día siguiente a la última reserva afectada.

#### Scenario: Conflictos adicionales

- **WHEN** el backend informa 25 conflictos y devuelve 20
- **THEN** la interfaz muestra los 20 e indica que hay 5 conflictos más.

#### Scenario: Ampliación aplicada

- **WHEN** el propietario amplía el cierre y el backend responde 200
- **THEN** la interfaz confirma el cambio con su fecha de vigencia y el horario se conserva al recargar.
