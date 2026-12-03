# Gestión operativa de Recursos web

## Purpose

Permitir al propietario autenticado en el perfil HTTPS gestionar el inventario, alta inactiva, edición referencial y activación explícita de recursos propios desde las interfaces `UI-P06 V2` a `UI-P09 V2`, respetando los contratos M03, la identidad visual V1/V2 normalizada, el aislamiento de sesión y la separación estricta con el perfil `demo`.

## ADDED Requirements

### Requirement: Inventario privado de recursos por establecimiento y paginación contractual

La aplicación web SHALL incorporar `Recursos` como acceso permanente en el menú lateral del propietario HTTPS (`/cuenta/recursos` y activo en todas las pantallas M03), resolviendo sin fan-out: estado vacío con acceso a `Nuevo establecimiento` cuando no hay establecimientos, acceso directo al inventario cuando existe un único establecimiento en colección completa (`desplazamiento === 0 && !hayMas`), o selector paginado de establecimientos propios cuando existen varios o página parcial. En `/cuenta/establecimientos/:establecimientoId/recursos` (`UI-P06 V2`) SHALL mostrar el inventario privado de recursos segmentado por establecimiento autorizado, paginar mediante `limite` y `desplazamiento` contractuales, aplicar filtros locales etiquetados explícitamente sobre la página cargada y mostrar conteos totales únicamente cuando la colección esté acreditada como completa (`desplazamiento === 0 && !hayMas`). Fuente: `gestion-operativa-recursos`, `UI-P06 V2`.

#### Scenario: Acceso permanente desde menú lateral (0, 1 o varios establecimientos)

- **WHEN** el propietario accede a `Recursos` desde el menú lateral con 0 establecimientos, 1 establecimiento en colección completa o múltiples establecimientos paginados
- **THEN** `/cuenta/recursos` muestra respectivamente estado vacío con enlace a `Nuevo establecimiento`, acceso directo al inventario del único establecimiento o selector paginado sin fan-out ni deducción desde página parcial, manteniendo `Recursos` activo en la navegación.

#### Scenario: Listado paginado, vacío y selector de establecimiento

- **WHEN** el propietario accede al inventario de un establecimiento propio con recursos, sin recursos o cambia de página o establecimiento
- **THEN** la interfaz consulta `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos`, muestra tabla en escritorio y tarjetas en móvil (o estado vacío si no hay registros) y actualiza la navegación según `navegacion`.

#### Scenario: Filtros locales y conteos no globales

- **WHEN** el usuario filtra por nombre, estado o modalidad o visualiza una página parcial (`hayMas === true` o `desplazamiento > 0`)
- **THEN** los filtros operan exclusivamente sobre los elementos cargados con etiqueta visible de filtro local y la interfaz no muestra totales globales deducidos de una página parcial ni indicadores de negocio no acreditados.

### Requirement: Alta inicialmente inactiva con modalidad derivada y conversión monetaria exacta

La interfaz de registro `/cuenta/establecimientos/:establecimientoId/recursos/nuevo` (`UI-P07 V2`) SHALL mostrar el establecimiento asociado y la modalidad derivada (`gras_sintetico`, `karaoke_box`, `salon`, `recreo`) en solo lectura, indicar estado inicial `Inactivo`, exigir `nombre` obligatorio, aceptar `capacidadReferencial` y `tarifaReferencial` opcionales con conversión decimal exacta a `montoCentimos` entero y criterios `por_hora`, `por_evento` o `por_persona`, y omitir carga de imágenes y campos protegidos en `POST`. Fuente: `gestion-operativa-recursos`, `UI-P07 V2`.

#### Scenario: Alta válida con y sin campos opcionales

- **WHEN** el propietario registra un recurso con `nombre` válido y opcionalmente capacidad y tarifa en PEN (`S/`)
- **THEN** el frontend convierte el monto a `montoCentimos` entero sin punto flotante, envía `POST` sin campos protegidos ni imagen y muestra el recurso creado con `activo: false` y la modalidad derivada devuelta por el servidor.

#### Scenario: Validación de entrada, establecimiento retirado y alta incierta

- **WHEN** el usuario ingresa datos inválidos, intenta registrar sobre un establecimiento en estado `retirado`, o el `POST` sufre un corte de red o timeout
- **THEN** el formulario valida y bloquea la petición en retirado (`409 establecimiento_retirado`), y ante resultado incierto bloquea el doble envío sin reintentar automáticamente, ofreciendo reconciliación mediante consulta al inventario.

### Requirement: Edición referencial cerrada y preservación de estado

La interfaz de edición `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId/editar` (`UI-P08 V2`) SHALL mantener en solo lectura el establecimiento asociado, la modalidad derivada y el estado de actividad, permitir editar exclusivamente `nombre`, `capacidadReferencial` y `tarifaReferencial` (enviando `null` para limpiar opcionales y omitiendo campos sin cambios), impedir `PATCH` vacío, advertir mediante diálogo `Cambios sin guardar` al salir con modificaciones y conservar los datos capturados ante errores recuperables. Fuente: `gestion-operativa-recursos`, `UI-P08 V2`.

#### Scenario: Edición mínima, limpieza con null y cambios sin guardar

- **WHEN** el propietario modifica solo ciertos campos, limpia capacidad o tarifa o intenta abandonar el formulario con cambios pendientes
- **THEN** el frontend emite `PATCH` únicamente con los campos cambiados (o `null` al limpiar opcionales), bloquea envíos vacíos y solicita confirmación en el diálogo `Cambios sin guardar` conservando los datos ante errores `400`/`409`/`503`.

### Requirement: Detalle, activación explícita y desactivación conservadora en R1

La interfaz de detalle `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId` (`UI-P09 V2`) SHALL presentar únicamente los atributos acreditados del recurso, enlace a edición y gestión explícita de actividad sin acciones de eliminación ni reservas. Antes de confirmar la activación SHALL advertir expresamente que en esta versión del piloto un recurso activado no podrá desactivarse mientras falte evidencia autoritativa de ausencia de compromisos y que activar no garantiza disponibilidad ni habilita reservas. Para recursos activos SHALL mostrar la desactivación restringida con explicación accesible y manejo defensivo de `409 compromisos_no_acreditados`, y para inactivos elegibles SHALL preservar la semántica de respuesta del servidor. Fuente: `gestion-operativa-recursos` AR-01 a AR-04, `UI-P09 V2`.

#### Scenario: Advertencia previa, activación explícita e idempotencia

- **WHEN** el propietario solicita activar un recurso inactivo en un establecimiento elegible
- **THEN** el diálogo de confirmación muestra la advertencia de irreversibilidad en R1 y ausencia de garantía de disponibilidad, ejecuta `POST /activar` tras confirmación explícita y refleja el estado devuelto por el servidor (incluyendo `cambioAplicado: false` si ya estaba activo).

#### Scenario: Desactivación restringida en activos, conflicto 409 y establecimiento retirado

- **WHEN** el recurso está activo, el servidor responde `409 compromisos_no_acreditados` o el establecimiento se encuentra `retirado`
- **THEN** la interfaz explica de forma accesible la restricción de desactivación en R1 sin ofrecer mecanismos alternativos para eludirla, permite únicamente consulta en establecimientos retirados y ante mutaciones inciertas relee el detalle distinguiendo estado observado de autoría.

### Requirement: Aislamiento de identidad, proxy HTTPS estricto y calidad visual responsive

Las interfaces de recursos SHALL operar exclusivamente con sesión HTTPS M01 y rol `propietario` (sin considerar `administrador` como propietario automático ni usar Bearer demo), limpiar datos privados y descartar respuestas tardías ante cambio de usuario, pérdida de rol, `401` vigente o `logout_uncertain`, habilitar en `vite.config.ts` únicamente las seis rutas M03 sin capturar rutas M04 ni demo, y cumplir diseño responsive en `1440`, `768` y `390` px sin desbordamiento horizontal, con contraste legible, navegación por teclado y gestión y retorno de foco en diálogos. Fuente: `identidad-acceso-usuarios-web`, `gestion-operativa-establecimientos-web`.

#### Scenario: Aislamiento entre propietarios, cambio de rol y logout_uncertain

- **WHEN** cambia el principal autenticado, se revoca el rol `propietario` o ocurre `logout_uncertain` durante una consulta o mutación M03
- **THEN** se descartan respuestas de generaciones anteriores, se limpian los datos y formularios privados en memoria y se bloquean nuevas mutaciones hasta restablecer una sesión válida.

#### Scenario: Separación HTTPS/demo, preservación M01/M02 y accesibilidad responsive

- **WHEN** la aplicación se ejecuta en perfil `https` o `demo` y se inspecciona en `1440`, `768` y `390` px
- **THEN** el proxy `https` habilita exclusivamente las seis operaciones M03 manteniendo `apiNotEnabledGuard` para rutas no habilitadas, el perfil `demo` conserva `/propietario/**` intacto, M01 y M02 no sufren regresiones y los diálogos y vistas mantienen foco accesible sin desbordamiento horizontal.
