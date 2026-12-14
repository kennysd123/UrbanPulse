# GestiÃ³n operativa de Recursos web

## Purpose

Permitir al propietario autenticado en el perfil HTTPS gestionar el inventario, alta inactiva, ediciÃ³n referencial y activaciÃ³n explÃ­cita de recursos propios desde las interfaces `UI-P06 V2` a `UI-P09 V2`, respetando los contratos M03, la identidad visual V1/V2 normalizada, el aislamiento de sesiÃ³n y la separaciÃ³n estricta con el perfil `demo`.

## Requirements

### Requirement: Inventario privado de recursos por establecimiento y paginaciÃ³n contractual

La aplicaciÃ³n web SHALL incorporar `Recursos` como acceso permanente en el menÃº lateral del propietario HTTPS (`/cuenta/recursos` y activo en todas las pantallas M03), resolviendo sin fan-out: estado vacÃ­o con acceso a `Nuevo establecimiento` cuando no hay establecimientos, acceso directo al inventario cuando existe un Ãºnico establecimiento en colecciÃ³n completa (`desplazamiento === 0 && !hayMas`), o selector paginado de establecimientos propios cuando existen varios o pÃ¡gina parcial. En `/cuenta/establecimientos/:establecimientoId/recursos` (`UI-P06 V2`) SHALL mostrar el inventario privado de recursos segmentado por establecimiento autorizado, paginar mediante `limite` y `desplazamiento` contractuales, aplicar filtros locales etiquetados explÃ­citamente sobre la pÃ¡gina cargada y mostrar conteos totales Ãºnicamente cuando la colecciÃ³n estÃ© acreditada como completa (`desplazamiento === 0 && !hayMas`). Fuente: `gestion-operativa-recursos`, `UI-P06 V2`.

#### Scenario: Acceso permanente desde menÃº lateral (0, 1 o varios establecimientos)

- **WHEN** el propietario accede a `Recursos` desde el menÃº lateral con 0 establecimientos, 1 establecimiento en colecciÃ³n completa o mÃºltiples establecimientos paginados
- **THEN** `/cuenta/recursos` muestra respectivamente estado vacÃ­o con enlace a `Nuevo establecimiento`, acceso directo al inventario del Ãºnico establecimiento o selector paginado sin fan-out ni deducciÃ³n desde pÃ¡gina parcial, manteniendo `Recursos` activo en la navegaciÃ³n.

#### Scenario: Listado paginado, vacÃ­o y selector de establecimiento

- **WHEN** el propietario accede al inventario de un establecimiento propio con recursos, sin recursos o cambia de pÃ¡gina o establecimiento
- **THEN** la interfaz consulta `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos`, muestra tabla en escritorio y tarjetas en mÃ³vil (o estado vacÃ­o si no hay registros) y actualiza la navegaciÃ³n segÃºn `navegacion`.

#### Scenario: Filtros locales y conteos no globales

- **WHEN** el usuario filtra por nombre, estado o modalidad o visualiza una pÃ¡gina parcial (`hayMas === true` o `desplazamiento > 0`)
- **THEN** los filtros operan exclusivamente sobre los elementos cargados con etiqueta visible de filtro local y la interfaz no muestra totales globales deducidos de una pÃ¡gina parcial ni indicadores de negocio no acreditados.

### Requirement: Alta inicialmente inactiva con modalidad derivada y conversiÃ³n monetaria exacta

La interfaz de registro `/cuenta/establecimientos/:establecimientoId/recursos/nuevo` (`UI-P07 V2`) SHALL mostrar el establecimiento asociado y la modalidad derivada (`gras_sintetico`, `karaoke_box`, `salon`, `recreo`) en solo lectura, indicar estado inicial `Inactivo`, exigir `nombre` obligatorio, aceptar `capacidadReferencial` y `tarifaReferencial` opcionales con conversiÃ³n decimal exacta a `montoCentimos` entero y criterios `por_hora`, `por_evento` o `por_persona`, y omitir carga de imÃ¡genes y campos protegidos en `POST`. Fuente: `gestion-operativa-recursos`, `UI-P07 V2`.

#### Scenario: Alta vÃ¡lida con y sin campos opcionales

- **WHEN** el propietario registra un recurso con `nombre` vÃ¡lido y opcionalmente capacidad y tarifa en PEN (`S/`)
- **THEN** el frontend convierte el monto a `montoCentimos` entero sin punto flotante, envÃ­a `POST` sin campos protegidos ni imagen y muestra el recurso creado con `activo: false` y la modalidad derivada devuelta por el servidor.

#### Scenario: ValidaciÃ³n de entrada, establecimiento retirado y alta incierta

- **WHEN** el usuario ingresa datos invÃ¡lidos, intenta registrar sobre un establecimiento en estado `retirado`, o el `POST` sufre un corte de red o timeout
- **THEN** el formulario valida y bloquea la peticiÃ³n en retirado (`409 establecimiento_retirado`), y ante resultado incierto bloquea el doble envÃ­o sin reintentar automÃ¡ticamente, ofreciendo reconciliaciÃ³n mediante consulta al inventario.

### Requirement: EdiciÃ³n referencial cerrada y preservaciÃ³n de estado

La interfaz de ediciÃ³n `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId/editar` (`UI-P08 V2`) SHALL mantener en solo lectura el establecimiento asociado, la modalidad derivada y el estado de actividad, permitir editar exclusivamente `nombre`, `capacidadReferencial` y `tarifaReferencial` (enviando `null` para limpiar opcionales y omitiendo campos sin cambios), impedir `PATCH` vacÃ­o, advertir mediante diÃ¡logo `Cambios sin guardar` al salir con modificaciones y conservar los datos capturados ante errores recuperables. Fuente: `gestion-operativa-recursos`, `UI-P08 V2`.

#### Scenario: EdiciÃ³n mÃ­nima, limpieza con null y cambios sin guardar

- **WHEN** el propietario modifica solo ciertos campos, limpia capacidad o tarifa o intenta abandonar el formulario con cambios pendientes
- **THEN** el frontend emite `PATCH` Ãºnicamente con los campos cambiados (o `null` al limpiar opcionales), bloquea envÃ­os vacÃ­os y solicita confirmaciÃ³n en el diÃ¡logo `Cambios sin guardar` conservando los datos ante errores `400`/`409`/`503`.

### Requirement: Detalle, activaciÃ³n explÃ­cita y desactivaciÃ³n conservadora en R1

La interfaz de detalle `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId` (`UI-P09 V2`) SHALL presentar Ãºnicamente los atributos acreditados del recurso, enlace a ediciÃ³n y gestiÃ³n explÃ­cita de actividad sin acciones de eliminaciÃ³n ni reservas. Antes de confirmar la activaciÃ³n SHALL advertir expresamente que en esta versiÃ³n del piloto un recurso activado no podrÃ¡ desactivarse mientras falte evidencia autoritativa de ausencia de compromisos y que activar no garantiza disponibilidad ni habilita reservas. Para recursos activos SHALL mostrar la desactivaciÃ³n restringida con explicaciÃ³n accesible y manejo defensivo de `409 compromisos_no_acreditados`, y para inactivos elegibles SHALL preservar la semÃ¡ntica de respuesta del servidor. Fuente: `gestion-operativa-recursos` AR-01 a AR-04, `UI-P09 V2`.

#### Scenario: Advertencia previa, activaciÃ³n explÃ­cita e idempotencia

- **WHEN** el propietario solicita activar un recurso inactivo en un establecimiento elegible
- **THEN** el diÃ¡logo de confirmaciÃ³n muestra la advertencia de irreversibilidad en R1 y ausencia de garantÃ­a de disponibilidad, ejecuta `POST /activar` tras confirmaciÃ³n explÃ­cita y refleja el estado devuelto por el servidor (incluyendo `cambioAplicado: false` si ya estaba activo).

#### Scenario: DesactivaciÃ³n restringida en activos, conflicto 409 y establecimiento retirado

- **WHEN** el recurso estÃ¡ activo, el servidor responde `409 compromisos_no_acreditados` o el establecimiento se encuentra `retirado`
- **THEN** la interfaz explica de forma accesible la restricciÃ³n de desactivaciÃ³n en R1 sin ofrecer mecanismos alternativos para eludirla, permite Ãºnicamente consulta en establecimientos retirados y ante mutaciones inciertas relee el detalle distinguiendo estado observado de autorÃ­a.

### Requirement: Aislamiento de identidad, proxy HTTPS estricto y calidad visual responsive

Las interfaces de recursos SHALL operar exclusivamente con sesiÃ³n HTTPS M01 y rol `propietario` (sin considerar `administrador` como propietario automÃ¡tico ni usar Bearer demo), limpiar datos privados y descartar respuestas tardÃ­as ante cambio de usuario, pÃ©rdida de rol, `401` vigente o `logout_uncertain`, habilitar en `vite.config.ts` Ãºnicamente las seis rutas M03 sin capturar rutas M04 ni demo, y cumplir diseÃ±o responsive en `1440`, `768` y `390` px sin desbordamiento horizontal, con contraste legible, navegaciÃ³n por teclado y gestiÃ³n y retorno de foco en diÃ¡logos. Fuente: `identidad-acceso-usuarios-web`, `gestion-operativa-establecimientos-web`.

#### Scenario: Aislamiento entre propietarios, cambio de rol y logout_uncertain

- **WHEN** cambia el principal autenticado, se revoca el rol `propietario` o ocurre `logout_uncertain` durante una consulta o mutaciÃ³n M03
- **THEN** se descartan respuestas de generaciones anteriores, se limpian los datos y formularios privados en memoria y se bloquean nuevas mutaciones hasta restablecer una sesiÃ³n vÃ¡lida.

#### Scenario: SeparaciÃ³n HTTPS/demo, preservaciÃ³n M01/M02 y accesibilidad responsive

- **WHEN** la aplicaciÃ³n se ejecuta en perfil `https` o `demo` y se inspecciona en `1440`, `768` y `390` px
- **THEN** el proxy `https` habilita exclusivamente las seis operaciones M03 manteniendo `apiNotEnabledGuard` para rutas no habilitadas, el perfil `demo` conserva `/propietario/**` intacto, M01 y M02 no sufren regresiones y los diÃ¡logos y vistas mantienen foco accesible sin desbordamiento horizontal.

### Requirement: Gestión web de configuración espacial y revisiones por establecimiento (`UI-P18`)

El frontend privado HTTPS del propietario (`modules/recursos`) SHALL exponer las rutas `/cuenta/espacio` y `/cuenta/establecimientos/:establecimientoId/espacio` bajo `PortalShellLayout` y carga diferida (`DT-FE-01`), consumiendo exclusivamente `GET` y `PUT /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-espacial` con sesión HTTPS M01 y `Idempotency-Key`, distinguiendo `revision` aplicable de `revisionUltima`, `vigenteDesde`, `historial`, cobertura (`acreditada` | `indeterminada`), `altasUnidades` mediante alias locales resueltos a IDs estables por el servidor, y representando visualmente relaciones independientes, divisibles y mixtas como ayuda visual no autoritativa.

#### Scenario: Consulta y alta inicial o prospectiva con acreditación operativa y manejo de conflictos

- **WHEN** un propietario autorizado consulta o propone una configuración espacial (`revisionEsperada`, `vigenciaDesde`, `altasUnidades`, `asignaciones`)
- **THEN** la interfaz muestra por separado la revisión aplicable, la `revisionUltima`, el historial y la cobertura (`acreditada` o `indeterminada`)
- **AND** ante ausencia de acreditación o `409` (`compromisos_no_acreditados`, `vigencia_invalida`, `revision_desactualizada`, `establecimiento_retirado`, `modalidad_incompatible`) informa el código específico sin permitir autoacreditación, conservando la `Idempotency-Key` y DTO ante `503`/timeout y exigiendo relectura + nueva clave ante `revision_desactualizada`.

### Requirement: Reorganización de canchas sin validación del operador

«Canchas registradas» y «Configuración de canchas» SHALL ofrecer al propietario, mediante la operación compuesta, añadir canchas independientes, crear una cancha divisible con canchas nuevas o existentes, separar una división conservando la completa o las partes, y retirar una cancha, con la fecha de vigencia elegida o calculada. SHALL conservar la representación gráfica de UX02, con las canchas independientes como piezas separadas y no como partes de una sola superficie. Ante `409 ocupacion_incompatible` SHALL listar los compromisos en conflicto con fecha y hora en formato es-PE de 12 horas, y SHALL permitir elegir otra fecha. El editor avanzado de bajo nivel SHALL NOT formar parte de la navegación del propietario, y los mensajes habituales SHALL NOT mencionar OBS01, revisiones, huellas, versiones SQLite ni al operador. Fuente: D-08 de ADM01 (aprobada el 11/12/2026).

#### Scenario: Separar una división con reservas futuras

- **WHEN** el propietario separa una cancha divisible y el backend desplaza la vigencia por una Reserva confirmada
- **THEN** la interfaz informa «El cambio se aplicará el [fecha] a las [hora], después de las reservas ya confirmadas», y la distribución vigente se sigue mostrando hasta entonces.

#### Scenario: Sin mensajes técnicos

- **WHEN** el propietario completa la configuración de un establecimiento nuevo con la acreditación técnica vigente
- **THEN** no aparece ninguna indicación de validación técnica pendiente ni de contactar al operador.

### Requirement: Fotografías del recurso en alta, detalle y asistente compuesto

El alta de recurso SHALL ofrecer «Fotografías del recurso (opcional)» después de la tarifa referencial, con carga tras crear el recurso; el detalle SHALL ofrecer la galería propia del recurso (máximo 5). El asistente compuesto de canchas SHALL permitir elegir fotografías por cancha planificada y asociarlas con `recursosCreados[].ref → recursoId` después de la operación. El encabezado del alta SHALL NOT mostrar identificadores internos de diseño (observación 24.3). Fuentes HU17/RF23 y D-13/D-20 de ADM01-E.

#### Scenario: Asociación por referencia

- **WHEN** el asistente compuesto crea dos canchas con fotografías elegidas para cada una
- **THEN** cada grupo se carga en la galería del `recursoId` devuelto para su `ref`, sin activar los recursos.

### Requirement: Recorrido progresivo de recursos

La web SHALL conservar el formulario individual por categoría y ofrecer al titular de canchas una vía independiente por defecto y divisiones o combinaciones compatibles bajo demanda. SHALL reconciliar cada alta por ref con recursoId antes de completar capacidad y fotografías. HU07/RF09 y HU17/RF23 como base, OBS-ACE-01/02.

#### Scenario: Respuesta desordenada

- **WHEN** las altas vuelven en orden inverso y falla una fotografía
- **THEN** se conserva la asociación por ref y se reintenta solo el archivo fallido.

#### Scenario: Activación parcial

- **WHEN** el resultado separa activados y noActivados
- **THEN** se informa el resultado por cancha y se enlaza cada pendiente sin confundir vigencia futura con actividad actual.

### Requirement: Aplicación compartida recuperable

El titular SHALL previsualizar por cancha los cambios de horario o tarifa y confirmar explícitamente las sustituciones personalizadas. La web SHALL conservar resultados por recurso y operación. OBS-ACE-06.

#### Scenario: Conflicto parcial

- **WHEN** una tarifa se guarda y otra devuelve 409
- **THEN** se conserva el éxito y se recarga la revisión afectada antes de reconfirmar.

#### Scenario: Resultado incierto

- **WHEN** se pierde respuesta de una escritura
- **THEN** se coteja la lectura vigente y programada antes de ofrecer reintento sin repetir éxitos.
