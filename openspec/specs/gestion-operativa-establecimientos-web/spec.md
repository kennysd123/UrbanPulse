# gestion-operativa-establecimientos-web Specification

## Purpose

Proveer en la aplicación web modular de UrbanPulse (`ADR-014`) las interfaces públicas (`UI-C01`, `UI-C02 V2`, `UI-C03 V2`), de propietario (`UI-P01` a `UI-P05 V2`) y administrativas (`UI-A01` a `UI-A03`) para descubrir establecimientos publicados, registrar y editar borradores propios, revocar contacto de WhatsApp y ejecutar revisión, publicación y retirada bajo el perfil HTTPS `M01+M02`, preservando intacto el perfil demo Bearer `RF08`.

## Requirements

### Requirement: Portal público de catálogo y ficha informativa (`UI-C01`, `UI-C02 V2`, `UI-C03 V2`)

La aplicación web SHALL consumir `GET /api/v1/establecimientos` y `GET /api/v1/establecimientos/{establecimientoId}` para mostrar únicamente establecimientos en estado `publicado` con los filtros acreditados (`q`, `categoria`, `distrito`, `ubicacion`, `limite`, `desplazamiento`), utilizando ilustraciones decorativas por categoría cuando falten fotografías reales y sin habilitar botones operativos de reserva, disponibilidad, reseñas o favoritos no respaldados por `M02`.

#### Scenario: Catálogo público con publicados

- **WHEN** un visitante consulta `/establecimientos`
- **THEN** la interfaz muestra únicamente los establecimientos publicados devueltos por `GET /api/v1/establecimientos` con su categoría, distrito y dirección.

#### Scenario: Filtros y paginación en catálogo

- **WHEN** el visitante aplica `q`, `categoria`, `distrito`, `ubicacion` (búsqueda por dirección civil o referencia) o avanza de página mediante `limite` y `desplazamiento`
- **THEN** la interfaz reinicia `desplazamiento` a `0` al modificar filtros, envía únicamente parámetros válidos del contrato y actualiza el listado según `navegacion` sin añadir filtros de disponibilidad, precio o servicios.

#### Scenario: Ficha publicada con contacto autorizado

- **WHEN** el visitante abre `/establecimientos/{id}` de un establecimiento publicado con `enlaceWhatsApp` válido (`^https://wa\.me/[1-9][0-9]{7,14}$`)
- **THEN** se renderiza la proyección pública `M02Ficha` y el enlace de contacto autorizado sin exponer número privado ni botones de reserva.

#### Scenario: Ficha no encontrada, en borrador o retirada

- **WHEN** el visitante consulta `/establecimientos/{id}` de un establecimiento inexistente, en `borrador` o `retirado` y el backend responde `404`
- **THEN** se presenta un estado neutro de recurso no disponible sin revelar la existencia o estado interno del registro.

#### Scenario: Contacto ausente o revocado (`UI-C03 V2-R`)

- **WHEN** un establecimiento publicado carece de `enlaceWhatsApp` o el propietario revocó el contacto
- **THEN** la ficha sigue publicada, muestra `"Contacto no disponible"`, no incluye el CTA `"Consultar disponibilidad"` y no renderiza número ni enlaces `wa.me`, `tel:` o `mailto:` en el DOM ni ocultos por CSS.

### Requirement: Gestión privada del propietario HTTPS (`/cuenta/establecimientos/**`)

La aplicación web SHALL habilitar para el rol `propietario` autenticado por cookie las rutas `/cuenta/establecimientos`, `/cuenta/establecimientos/nuevo`, `/cuenta/establecimientos/:establecimientoId/editar` y `/cuenta/establecimientos/:establecimientoId`, con alta en seis pasos según D-20, un solo POST de borrador y edición por secciones de información general, ubicación, contacto, horarios y fotografías. La categoría SHALL permanecer inmutable y el contacto publicado SHALL admitir cambios separados según R1.

#### Scenario: Alta propia en borrador

- **WHEN** un propietario autenticado completa los 6 pasos visuales y confirma el envío en `/cuenta/establecimientos/nuevo`
- **THEN** se emite un único `POST /api/v1/propietario/establecimientos` y al recibir `201` se muestra el borrador creado sin publicarlo automáticamente.

#### Scenario: Alta con respuesta perdida o incierta

- **WHEN** `POST /api/v1/propietario/establecimientos` falla por timeout, red o `503`
- **THEN** no se reintenta `POST` automáticamente, se informa resultado incierto y se ofrece consultar `/cuenta/establecimientos` sin atribuir inequívocamente un registro encontrado al envío perdido.

#### Scenario: Edición de borrador propio

- **WHEN** el propietario edita campos permitidos de un establecimiento propio en `borrador`
- **THEN** se envía `PATCH /api/v1/propietario/establecimientos/{id}` únicamente con los campos modificados y el estado actualizado se refleja solo tras recibir `200`.

#### Scenario: Limpieza de campos opcionales con null

- **WHEN** el propietario solicita eliminar `descripcionPublica`, `ubicacion.referencia`, `ubicacion.coordenadas` o `contactoWhatsApp` de un borrador
- **THEN** el frontend envía `null` en la propiedad correspondiente de `M02Edicion` sin alterar los demás campos omitidos.

#### Scenario: Categoría inmutable en edición

- **WHEN** el propietario abre `/cuenta/establecimientos/:id/editar`
- **THEN** el campo `categoria` se muestra en solo lectura y nunca se incluye en el cuerpo `PATCH`.

#### Scenario: Aislamiento entre propietarios

- **WHEN** un propietario consulta o intenta editar un establecimiento ajeno y el backend responde `404`
- **THEN** la interfaz muestra estado neutro de recurso no disponible sin revelar titularidad ajena.

#### Scenario: Revocación acotada de WhatsApp en publicado

- **WHEN** el propietario confirma el diálogo de revocación en `/cuenta/establecimientos/:id` para un establecimiento `publicado` con contacto
- **THEN** se envía `PATCH` con `{"contactoWhatsApp":null}`, tras `200` se actualiza el detalle privado manteniendo el estado `publicado` y nuevas consultas a la ficha pública omiten el enlace.

### Requirement: Revisión, publicación y retirada administrativa (`/admin/**`)

La aplicación web SHALL componer en `app/` el panel administrativo (`/admin`, `/admin/establecimientos`, `/admin/establecimientos/:establecimientoId`) sin crear un noveno módulo funcional, consumiendo `GET /api/v1/admin/establecimientos`, `GET /api/v1/admin/establecimientos/{id}` y `PATCH /api/v1/admin/establecimientos/{id}/estado-publicacion` exclusivamente con los estados `borrador`, `publicado` y `retirado`, sin métricas globales inferidas ni exposición de datos privados ausentes en `M02Revision`.

#### Scenario: Revisión administrativa privada

- **WHEN** un administrador accede a `/admin/establecimientos/:id`
- **THEN** se muestra la ficha de revisión `M02Revision` con `titularidadAcreditada`, vista previa privada en borrador (sin enlace público ficticio) y sin contacto privado del propietario.

#### Scenario: Publicación de borrador acreditado

- **WHEN** el administrador confirma `Publicar` sobre un `borrador` con `titularidadAcreditada: true`
- **THEN** se envía `PATCH .../estado-publicacion` con `estadoEsperado: "borrador"` y `estadoPublicacion: "publicado"` y tras `200` el establecimiento pasa a `publicado`.

#### Scenario: Retirada de publicado con motivo obligatorio

- **WHEN** el administrador confirma `Retirar` sobre un `publicado` ingresando un motivo de `1` a `500` caracteres
- **THEN** se envía `PATCH .../estado-publicacion` con `estadoEsperado: "publicado"`, `estadoPublicacion: "retirado"` y `motivo`, quedando el registro solo en consulta tras `200`.

#### Scenario: Conflicto concurrente 409 en edición o transición

- **WHEN** una mutación `PATCH` recibe `409 conflicto_estado`
- **THEN** la interfaz reconsulta el detalle `GET`, actualiza el estado y las acciones vigentes y solicita una nueva decisión explícita al usuario.

#### Scenario: Permisos insuficientes y métricas acotadas

- **WHEN** un usuario sin rol o permiso recibe `403`, o la consulta administrativa no cubre toda la colección
- **THEN** se deniega la vista/acción sin simular éxito y los KPIs muestran conteos explícitos de resultados cargados o `"No disponible"`.

### Requirement: Navegación por roles, aislamiento de sesión y coexistencia HTTPS

La aplicación web SHALL reutilizar `AuthProvider` y `useUserSession()` como única fuente de sesión HTTPS, componer accesos por rol desde `app/` (con soporte opcional en `AccountPage.tsx` sin acoplar `usuarios` a `establecimientos` y sin modificar `LoginPage.tsx` ni `RegisterPage.tsx`), aislar datos privados ante cambios de identidad, extender el proxy TLS únicamente a rutas `M02` acreditadas y preservar intacto `/propietario/**` (demo Bearer `RF08`).

#### Scenario: Pérdida de sesión durante operación privada

- **WHEN** una operación privada M02 devuelve `401`
- **THEN** se invoca `invalidateSession()`, se limpian los datos y formularios privados en memoria y se muestra `UI-U04`.

#### Scenario: Mutaciones PATCH con respuesta incierta

- **WHEN** una edición de borrador, revocación de WhatsApp, publicación o retirada falla por timeout, red o `503`
- **THEN** se bloquean envíos duplicados en vuelo, no se reenvía `PATCH` automáticamente, se reconsulta el detalle autorizado mediante `GET` distinguiendo el estado observado de la confirmación inequívoca de la operación propia, y si la relectura falla se mantiene el resultado incierto.

#### Scenario: Cambio de principal o roles con respuestas pendientes

- **WHEN** cambia `usuarioId` o los roles/permisos efectivos del principal mientras una consulta M02 previa sigue en vuelo
- **THEN** la consulta previa se aborta sin asumir reversión en servidor, cualquier respuesta tardía (incluido un `401` obsoleto) se descarta por generación de sesión/solicitud y nunca invalida la sesión nueva.

#### Scenario: Cierre incierto de sesión (`logout_uncertain`)

- **WHEN** `useUserSession()` entra en `logout_uncertain` tras `DELETE /api/v1/usuarios/sesion` con `503` o error de red
- **THEN** se suspenden inmediatamente las operaciones protegidas M02, se limpian los datos y formularios privados en memoria y se descartan respuestas tardías obsoletas.

#### Scenario: Navegación contextual por roles

- **WHEN** un usuario autenticado consulta `/cuenta` o la navegación de aplicación con roles `cliente`, `propietario` o `administrador`
- **THEN** se muestran únicamente los accesos correspondientes a sus roles efectivos (`Explorar establecimientos`, `Mis establecimientos`, `Panel administrativo`) sin selector de rol ficticio.

#### Scenario: Separación de perfiles HTTPS y demo Bearer

- **WHEN** un propietario opera en `/propietario/**` (demo Bearer) o en `/cuenta/establecimientos/**` (HTTPS cookie)
- **THEN** ambos perfiles permanecen completamente separados sin fallback automático entre backends ni interferencia en el proxy TLS.

#### Scenario: Responsive y accesibilidad de formularios y diálogos

- **WHEN** las interfaces M02 se renderizan en `1440 px`, `768 px` y `390 px`
- **THEN** no existe desbordamiento horizontal, las tablas se adaptan a tarjetas en móvil y los formularios y diálogos modales conservan navegación por teclado, foco visible y etiquetas accesibles.

### Requirement: Panel administrativo ADM01

La aplicación raíz SHALL componer el panel administrativo en `/admin/**`, sin aplicación separada ni noveno módulo, con las secciones Inicio, Usuarios, Solicitudes de propietarios y Establecimientos. El Inicio SHALL mostrar únicamente los indicadores devueltos por `GET /api/v1/admin/resumen`, incluido el estado de la acreditación técnica, y SHALL NOT mostrar métricas fijas ni inferidas. Establecimientos SHALL ofrecer búsqueda, filtros por estado de publicación y administrativo, titular, detalle, publicación, retirada, suspensión, reactivación y observaciones, con confirmación expresa y motivo donde el contrato lo exige. El panel del propietario SHALL mostrar el estado administrativo, el motivo de suspensión y las observaciones abiertas de su establecimiento en la navegación existente, y SHALL permitir la edición publicada limitada. Fuentes: HU11/RF15 y D-04/D-12 de ADM01 (aprobadas el 11/12/2026).

#### Scenario: Inicio con datos reales

- **WHEN** el administrador abre `/admin`
- **THEN** los indicadores coinciden con la respuesta del resumen, y si la consulta falla se muestra «No disponible» sin cifras.

#### Scenario: Suspensión rechazada por operaciones en curso

- **WHEN** el administrador confirma suspender y recibe `409 operaciones_en_curso`
- **THEN** la interfaz explica que hay reservas o pagos en curso y que puede intentarlo más tarde, sin cambiar el estado mostrado.

#### Scenario: Propietario con observación

- **WHEN** el titular abre su establecimiento en borrador con una observación abierta
- **THEN** ve el texto de la observación con su fecha en lenguaje natural y puede corregir la ficha.

### Requirement: Fotografías en el asistente, la edición, el portal y la revisión

El asistente de registro SHALL tener seis pasos (Información general, Ubicación, Contacto, **Fotografías**, Vista previa, Confirmación). El paso Fotografías SHALL ser opcional y ofrecer selección múltiple, arrastrar y soltar, miniaturas, portada, orden, contador, validación previa, errores por archivo y progreso real, conservando la selección entre pasos sin `localStorage` y revocando las URL locales. Al confirmar SHALL crear primero el borrador una sola vez y luego cargar las fotografías con reintento individual; un fallo de carga SHALL NOT duplicar el establecimiento ni presentarse como éxito. La edición SHALL ofrecer la sección Fotografías dentro del formulario existente, solo lectura para retirados. El catálogo SHALL mostrar la portada o un marcador por categoría y la ficha una galería con visor accesible y las fotografías de cada recurso, con carga diferida. El detalle de revisión del administrador SHALL mostrar las fotografías sin acciones de modificación. Los textos SHALL NOT mencionar proveedor, bucket, claves ni códigos internos; las horas de la ficha SHALL mostrarse en 12 h AM/PM. Fuentes HU17/RF23 y D-13/D-20 de ADM01-E.

#### Scenario: Carga parcial en el asistente

- **WHEN** el propietario confirma un borrador con tres fotografías y una falla
- **THEN** el borrador existe una sola vez, dos fotografías aparecen en su galería y la fallida ofrece reintento sin repetir el alta.

### Requirement: Ubicación voluntaria y navegación pública

La web SHALL usar Leaflet y Geoapify en modo real a demanda, con atribución visible, sin geocodificar ni almacenar teselas. La web SHALL mantener dirección, distrito y referencia editables según estado y ofrecer mapa opcional con zoom, toque, arrastre y alternativa por teclado. Solo SHALL solicitar posición por acción expresa y guardar el punto tras confirmación. El portal SHALL cargar mapa a demanda y ofrecer Cómo llegar solo para un par público confirmado. OBS-ACE-05.

#### Scenario: Mapa real con captura habilitada

- **WHEN** el titular coloca o desplaza el marcador sobre la cartografía
- **THEN** se calcula el par local y se solicita confirmación sin guardar automáticamente ni enviar identificadores del proveedor.

#### Scenario: Modos aislados

- **WHEN** falta configuración válida o se solicita simulación fuera de pruebas
- **THEN** se evita toda petición cartográfica y se conserva la dirección y el ingreso manual.

#### Scenario: Permiso denegado o impreciso

- **WHEN** no se consigue una posición fiable
- **THEN** se conserva el formulario con selección manual y no se guarda el centro inicial.

#### Scenario: Fallo del proveedor

- **WHEN** las teselas fallan en la ficha
- **THEN** siguen disponibles dirección, reintento, fotos, disponibilidad, reserva y pago demo sin pedir ubicación al cliente.

#### Scenario: Sin par confirmado

- **WHEN** solo hay dirección
- **THEN** se muestra texto sin destino ni mapa ficticios.

#### Scenario: Destino válido

- **WHEN** se pulsa Cómo llegar
- **THEN** se abre Google Maps con destino codificado sin origen ni clave.

#### Scenario: Ampliación accesible

- **WHEN** el titular amplía, cambia la orientación o vuelve al formulario con Cerrar mapa o Escape
- **THEN** la vista SHALL conservar centro, zoom, marcador, confirmación, atribución y formulario sin escrituras. Al cerrar se restauran foco y desplazamiento.

#### Scenario: Prioridad de acciones

- **WHEN** el titular elige o mueve el punto
- **THEN** la web SHALL distinguir candidato morado y confirmado verde mediante texto e icono, solicitar nueva confirmación y conservar el ajuste manual entre las opciones secundarias.

#### Scenario: Ficha comercial

- **WHEN** se consulta una ficha
- **THEN** la web SHALL destacar la reserva y agrupar contacto autorizado, ruta válida y compartir sin cargar el mapa antes de solicitarlo.

### Requirement: Guía accionable de preparación

El detalle SHALL distinguir preparación, publicación y activación según lecturas privadas, ofrecer acceso por pendiente y señalar opcionales sin porcentajes. OBS-ACE-06.

#### Scenario: Publicación sin cancha lista

- **WHEN** la administración publica con recursos incompletos
- **THEN** la guía conserva pendientes y no ofrece reserva por ese solo hecho.

#### Scenario: Corrección pendiente

- **WHEN** el propietario propone una nueva dirección
- **THEN** el detalle distingue vigente y propuesta y la revisión administrativa permite decidir con motivo.

### Requirement: Captura voluntaria de la entrada

La web SHALL capturar automáticamente el par al seleccionar o terminar de desplazar el marcador, solicitar confirmación explícita de la entrada y conservar una vía sin proveedor. Fuente D-GEO01-02 ratificada.

#### Scenario: Selección de entrada
- **WHEN** se mueve el punto tras confirmarlo
- **THEN** cambia el candidato local, se invalida la confirmación y no hay escritura hasta reconfirmar y guardar.

#### Scenario: Sin servicio
- **WHEN** no hay clave, falla la red o se agota la cuota
- **THEN** se conserva la dirección, el punto guardado y el resto del formulario, con reintento manual.

### Requirement: Apertura informativa y compartición pública

La ficha SHALL mostrar apertura según semana vigente de Lima y actualizarla sin inferir disponibilidad. SHALL permitir compartir exclusivamente la URL pública por acción voluntaria. Mandato secciones 16 y 29.

#### Scenario: Medianoche y continuidad
- **WHEN** una sesión atraviesa medianoche o el extremo de dos intervalos adyacentes
- **THEN** se mantienen arrastres y continuidad y se recalcula el cierre sin usar una semana aún futura.

#### Scenario: Ausencia o fallo de lectura
- **WHEN** falta información fiable
- **THEN** se muestra Horario no informado y no se deduce cierre de una lista vacía.

#### Scenario: Compartición limpia
- **WHEN** el visitante pulsa Compartir
- **THEN** se comparte la ruta pública sin query, sesión o fragmento mediante Web Share o copia y se identifica el alcance local.

#### Scenario: Sin publicación
- **WHEN** la relectura responde 404 por suspensión o retiro
- **THEN** se retiran apertura, mapa, contacto y acción de compartir.
