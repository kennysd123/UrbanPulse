# Diseño — Recursos propios en HTTPS

## Context

RF09-A/B ofrecen cuatro casos de inventario y dos acciones. La base integra M01 R2 y M02 backend, y `abrirBaseHttps` contiene dos migraciones. El repositorio M02 de fichas publicadas inicializa `recursos: []`. RF09-C/D ya tienen contratos demo de configuración temporal y bloques, fuera de este corte.

## Goals / Non-Goals

**Objetivo.** Adaptar el inventario privado y la actividad al piloto HTTPS, reutilizando reglas y modelos.

**Fuera de alcance.** Ficha pública con recursos M03, horarios, revisiones, disponibilidad, agenda, reservas, solicitudes operativas, servicios, condiciones de pago, Redis, RabbitMQ, cambios demo y trabajo frontend.

## Decisions

### Reutilización y fronteras

| Evidencia vigente | Reutilización |
|---|---|
| `recurso-privado-demo.ts` | Mapa categoría/modalidad, entidad privada, DTO referenciales, `leerCambiosRecurso`, `leerTarifaReferencial` y `aplicarCambiosRecurso`. Extraer solo la parte agnóstica si hace falta. |
| `GestionarRecursosPropiosDemo` y `UnidadTrabajoRecursosPropios` | Reusar el flujo de las seis operaciones y extracciones acotadas. El contexto demo incluye dependencias de horarios/bloques y paginación de Solicitudes. Ninguna se arrastra al puerto HTTPS. |
| `RepositorioRecursosPropiosDemoSql`, controlador y OpenAPI RF09-A/B | Reusar semántica de orden, límites, respuestas y modelos. Prever adaptador nuevo para el esquema piloto y cookie HTTPS, separado del repositorio, el Bearer y el DDL demo. El HTTP nuevo no depende de Solicitudes para parseo. |
| `PuertoIdentidad`, `PrincipalAutenticado`, `autorizarPropietario`, repositorio HTTPS M02 | Resolver identidad y autorización con M01. Consumir una proyección de autoridad M02 de ficha propia con categoría y estado mediante puerto; reusar la lectura propia subyacente. Recursos no interpreta por su cuenta la tabla de vínculos. |
| `base-https.ts` | Componer el adaptador desde el piloto, reusar coordinador y `enEscritura` en la conexión común. |

### Unidad de trabajo

El enrutador reconocerá los cuatro patrones exactos M03 con sus seis métodos. Las rutas hijas se despachan sin que M02 capture el prefijo. Tras método y precondiciones de transporte, decidir en orden sesión, rol/permiso, origen de escritura, IDs, titularidad/asociación, guardas de estado y modalidad, contenido y efecto. Validar de nuevo sesión efectiva, permiso, vínculo, par, categoría y estado en la misma transacción `BEGIN IMMEDIATE` que aplica las mutaciones. Las lecturas requieren una vista consistente del contexto y sus filas. No mantener una transacción abierta mientras se recibe el cuerpo HTTP.

Serializar retirada M02 y escritura M03 mediante la misma unidad de persistencia. Si la retirada confirma primero, la escritura deniega. Si M03 confirma primero, la retirada sigue su regla M02, preserva filas y actividad persistida y deja la gestión en solo consulta. Nueva lectura pública tras retirada conserva la exclusión M02. El posible consumo operativo futuro deberá exigir vigencia del establecimiento y del recurso en su propio contexto, sin inferir elegibilidad de `activo` aislado.

## Modalidad y ciclo de vida

| Categoría acreditada | Modalidad derivada | Ejemplo de nombre |
|---|---|---|
| `cancha` | `gras_sintetico` | Cancha auxiliar |
| `karaoke` | `karaoke_box` | Sala pequeña |
| `salon` | `salon` | Salón principal |
| `recreo` | `recreo` | Ambiente familiar |

| Estado M02 | Estado del recurso | Listado y detalle | Alta / edición | Activar | Desactivar |
|---|---|---|---|---|---|
| Borrador o publicado | Inactivo | 200 | Alta inactiva / edición conserva estado | 200 cambia a activo | 200 sin escritura |
| Borrador o publicado | Activo | 200 | Alta de otro inactivo / edición conserva estado | 200 sin escritura | 409 `compromisos_no_acreditados` |
| Retirado | Cualquiera | 200 de titular | 409 | 409 | 409 |

Matriz aplicable con rol, permiso y titularidad. Para detalle y mutación, el recurso pertenece al establecimiento. La modalidad incompatible persistida permite lectura privada para diagnóstico y bloquea la mutación con 409. Ninguna acción publica la ficha ni acredita disponibilidad o reserva.

### Desactivación segura

El piloto v2 tiene cuentas, sesiones, establecimientos y titularidad, sin inventario autoritativo y completo de compromisos para las cuatro modalidades. Registros sintéticos, solicitudes iniciales, tablas ausentes o vacías y el estado borrador no prueban ausencia. Se propone ratificar para todo R1 el 409 al pasar de activo a inactivo. El no-op de inactivo elegible responde 200 sin efecto. Aislamiento solamente podría aceptarse en otra revisión con una frontera acreditada de datos y escritores y coordinación atómica con la creación de compromisos. No se agrega un adaptador que devuelva ausencia por defecto y PC-05 sigue abierto.

### Migración candidata v3

Agregar una tercera migración de Recursos en el único coordinador `backend/src/piloto/infraestructura/base-https.ts`. Tabla propia con ID único, FK a `establecimientos(id)` sin cascada, estado booleano persistido, modalidad válida, nombre y opcionales íntegros. Mantener un índice por establecimiento e ID para paginar. Representar capacidad y tarifa opcionales de forma consistente y exigir tarifa completa cuando existe. Mantener `application_id`, versiones previas intactas y el esquema de datos históricos. Cero parte desde las tres migraciones y v2 añade solo Recursos, sin importar semillas.

La misma transacción actualiza DDL y `user_version`; ante fallo una v2 permanece v2, y la creación fallida no deja una base operable parcial. Comprobar integridad referencial y conservación de cuentas, credenciales, sesiones, establecimientos y titularidad. Rechazar bases demo o ajenas y versiones incompatibles. Prever respaldo consistente y restauración verificada para volver a v2; un binario v2 debe rechazar una base v3. SQLite es el adaptador del piloto.

## Contrato REST candidato

Base `/api/v1/propietario/establecimientos/{establecimientoId}/recursos`. Los sufijos son relativos a esa base.

| Método | Sufijo | Entrada | Éxito |
|---|---|---|---|
| GET | colección | Consulta opcional `limite`, `desplazamiento`, sin cuerpo | 200 `{recursos,navegacion}` |
| POST | colección | JSON `AltaRecurso`, sin consulta | 201 `{recurso}` y `Location` con la ruta relativa del detalle |
| GET | `/{recursoId}` | Sin cuerpo ni consulta | 200 `{recurso}` |
| PATCH | `/{recursoId}` | JSON `EdicionRecurso`, sin consulta | 200 `{recurso}` |
| POST | `/{recursoId}/activar` | Sin cuerpo ni consulta | 200 `{recurso,cambioAplicado}` |
| POST | `/{recursoId}/desactivar` | Sin cuerpo ni consulta | 200 `{recurso,cambioAplicado:false}` si ya está inactivo y las guardas se cumplen |

- Objetos cerrados. Alta exige `nombre` de texto no vacío tras recortar y admite `capacidadReferencial` y `tarifaReferencial` opcionales sin null. PATCH admite solo esas tres claves y exige al menos una. La omisión conserva el valor. `null` limpia exclusivamente capacidad o tarifa. La capacidad es un entero seguro positivo.
- Tarifa cerrada con `{concepto,montoCentimos,moneda,criterio}`, todos obligatorios. Concepto no vacío tras recortar, monto entero seguro no negativo, moneda `PEN` y criterio `por_hora`, `por_evento` o `por_persona`. El dato es informativo. No define precio de reserva, adelanto, cobro ni confirmación.
- `Recurso` exige `recursoId`, `establecimientoId`, `nombre`, `modalidad` y `activo` booleano. Los campos referenciales opcionales se omiten si no existen. Los IDs de ruta siguen la forma canónica HTTPS `^[A-Za-z0-9_-]{1,64}$`; el backend genera el ID del recurso y toma el establecimiento de la ruta autorizada. Rechazar `propietarioId`, `establecimientoId`, `recursoId`, `modalidad`, `activo` y claves desconocidas en escrituras.
- Orden ascendente binario por `recursoId`. `limite` de 1 a 50, por defecto 20. `desplazamiento` de 0 a 10000, por defecto 0. Aceptar solo parámetros conocidos sin duplicados. `navegacion` contiene `limite`, `desplazamiento`, `hayMas`, `siguienteDesplazamiento` anulable y `limiteNavegacionAlcanzado`, conforme a RF09-A. Inventario vacío devuelve 200 con lista vacía.
- Autoridad. Sesión vigente M01 desde la cookie protegida del mismo origen, rol efectivo propietario y permiso explícito para la operación. El rol administrador por sí solo no habilita inventario. M02 acredita el establecimiento y su titular. Recursos valida el par establecimiento/recurso. Las escrituras exigen `Origin` HTTPS exacto. El servidor no usa identidad de cabeceras o cuerpo ni Bearer demo como autoridad.
- Todas las respuestas privadas llevan `Cache-Control: no-store`. Éxitos y errores usan JSON UTF-8, con errores cerrados `{error,mensaje}`. Candidato alineado con el piloto: 400 `solicitud_invalida` por IDs, consulta, cuerpo o campos inválidos. 401 `no_autenticado` con `WWW-Authenticate: Session realm="UrbanPulse"`. 403 `acceso_denegado` por rol, permiso u origen. 404 `no_encontrado` neutro para ficha o recurso inexistente, ajeno, cruzado o sin titularidad acreditada. 405 con `Allow` según recurso. Para cuerpos JSON: 413 por superar el límite candidato del piloto de 64 KiB y 415 por tipo no admitido. 503 técnico, sin detalles internos.
- Conflictos 409 `establecimiento_retirado`, `modalidad_incompatible` o `compromisos_no_acreditados`. Las guardas de estado y modalidad preceden a cualquier no-op. Un establecimiento retirado conserva sus lecturas privadas autorizadas.
- OpenAPI combinado y Swagger documentarán cookie, seis operaciones, esquemas cerrados, variantes de error, ejemplos, paginación, `Location`, `Allow`, desafío y `no-store`. Mantener M01, 8–128, autorregistro por defecto deshabilitado, las nueve operaciones M02 y la separación demo.

## Risks / Trade-offs

Desactivar activos queda bloqueado incluso en borrador. Documentar `409` para no ofrecer en UI una transición que esta versión no puede confirmar. La retirada conserva actividad de inventario histórica sin habilitar operaciones posteriores. Presentar por separado una proyección pública de activos de fichas publicadas si se ratifica RF02/M02, usando un puerto de lectura de Recursos y sin tocar semántica de disponibilidad. Permisos detallados fuera del piloto, consistencia con compromisos y garantía de reservas siguen decisiones separadas.
