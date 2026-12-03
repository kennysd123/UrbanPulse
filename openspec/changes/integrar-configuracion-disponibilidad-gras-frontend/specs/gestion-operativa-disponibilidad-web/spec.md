# Gestión operativa de Disponibilidad web (M04 Gras R1)

## Purpose

Permitir al propietario autenticado en el perfil HTTPS configurar la programación semanal de horarios de atención y consultar la vista previa de bloques automáticos de 60 minutos para establecimientos de categoría `cancha` (gras sintético) mediante `UI-P12A V2`, `UI-P12B V2` y `UI-P12C V2`, respetando los contratos M04, el aislamiento de identidad M01 y la separación estricta con el perfil `demo`.

## ADDED Requirements

### Requirement: Acceso permanente a Disponibilidad y selección de establecimiento compatible

La aplicación web SHALL incorporar `Disponibilidad` como acceso permanente en el menú lateral del propietario HTTPS (`/cuenta/disponibilidad`), conservando `Recursos` y manteniéndose activo en todas las rutas de disponibilidad. Sin realizar fan-out masivo ni deducir colecciones completas desde páginas parciales, SHALL resolver establecimientos de categoría `cancha` mediante estado vacío si no hay compatibles, acceso directo si existe uno único en colección completa (`desplazamiento === 0 && !hayMas`) o selector paginado en caso contrario. Fuente: `M04 R1`, `OBS10`.

#### Scenario: Navegación lateral permanente y resolución 0, 1 o varios establecimientos

- **WHEN** el propietario accede a `Disponibilidad` con 0 establecimientos compatibles, 1 compatible en colección completa o múltiples establecimientos paginados
- **THEN** `/cuenta/disponibilidad` muestra estado vacío, redirige a `/cuenta/establecimientos/:establecimientoId/disponibilidad` o presenta el selector paginado respectivamente, manteniendo `Disponibilidad` activo en el menú lateral.

### Requirement: Editor semanal de horarios de atención y confirmación explícita

La interfaz `/cuenta/establecimientos/:establecimientoId/disponibilidad` (`UI-P12A V2`) SHALL hidratarse desde `GET /horarios-atencion`, distinguir `revisionVigente` de la última programación registrada (`vigente` o `pendiente`), permitir editar los 7 días ISO (`1..7`) en `America/Lima` con horas exactas `HH:00`, múltiples intervalos, días cerrados, cruce al día siguiente (`diaSiguiente`), validación de solapamientos y ayudas locales, advertir cambios sin guardar y confirmar mediante `UI-P12C V2` antes de emitir `PUT` con `revisionEsperada` y `vigenteDesde`. En establecimientos `retirado` SHALL permitir solo consulta. Fuente: `M04 R1`, `OBS-M04-F04/F05`.

#### Scenario: Alta inicial, corrección futura, no-op y establecimiento retirado

- **WHEN** el propietario registra una programación inicial (`revisionEsperada: null`), corrige una programación futura, repite sin cambios (`cambioAplicado: false`) o consulta un establecimiento `retirado`
- **THEN** la interfaz emite `PUT` tras confirmación explícita (`201`/`200`), refleja el estado y `cambioAplicado` devueltos por el servidor y bloquea la edición cuando el establecimiento está `retirado`.

#### Scenario: Conflictos 409, acreditación revocada y mutación incierta

- **WHEN** el `PUT` recibe `409` (`revision_desactualizada`, `configuracion_ya_registrada`, `compromisos_no_acreditados`, `vigencia_invalida`, `solapamiento_entre_vigencias`) o sufre fallo/timeout incierto
- **THEN** bloquea el doble envío sin reintentar automáticamente, informa la causa sin exponer comandos CLI, ofrece relectura `GET` ante conflictos de revisión o resultado incierto y distingue estado observado de autoría.

### Requirement: Vista previa de bloques generados de 60 minutos

La interfaz `/cuenta/establecimientos/:establecimientoId/disponibilidad/bloques` (`UI-P12B V2`) SHALL consultar `GET /recursos/{recursoId}/bloques?fecha=YYYY-MM-DD` para recursos propios de gras activos e inactivos, mostrar `bloqueId` como identidad estable, fecha y hora explícitas de `inicio` y `fin` (incluyendo cruces de medianoche y arrastre desde la víspera), las `revisionesHorario` aplicables y diferenciar los estados `generada`, `cerrada` e `indeterminada` (`horario_ausente`, `sin_revision_aplicable`, `procedencia_no_acreditada`), sin presentar los bloques como reservables ni permitir edición individual. Fuente: `M04 R1`, `OBS-M04-F02`.

#### Scenario: Consulta de jornada generada, cerrada e indeterminada

- **WHEN** el propietario consulta la vista previa para un recurso de gras en fechas con jornada generada (p. ej. 16 o 17 bloques), jornada cerrada o configuración indeterminada
- **THEN** la vista muestra los bloques devueltos por el servidor con `inicio`/`fin` explícitos o el estado/motivo correspondiente, sin sustituir el resultado con cálculos locales.

### Requirement: Aislamiento de identidad, proxy HTTPS acotado y calidad responsive

Las interfaces M04 SHALL operar con sesión HTTPS M01 y rol `propietario`, limpiar datos privados y descartar respuestas tardías ante cambio de usuario, pérdida de rol, `401` vigente o `logout_uncertain`, habilitar en `vite.config.ts` únicamente las rutas `horarios-atencion` y `bloques` en perfil `https` preservando `demo` y bloqueando rutas no habilitadas, y cumplir responsive `1440`/`768`/`390` px, contraste WCAG y gestión de foco/Escape en diálogos. Fuente: `M01–M03`, `OBS-M04-F06/F07`.

#### Scenario: Aislamiento de sesión, proxy HTTPS/demo y accesibilidad responsive

- **WHEN** cambia la sesión o rol, se prueban rutas bloqueadas en `https` o `demo`, o se inspecciona en `1440`, `768` y `390` px
- **THEN** se descartan respuestas obsoletas, el proxy `https` no captura rutas M04 R2 ni `demo` pierde su comportamiento, y las vistas mantienen foco accesible sin desbordamiento horizontal.
