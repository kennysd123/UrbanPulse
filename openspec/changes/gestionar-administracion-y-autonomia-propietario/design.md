# Design

**Estado:** Aprobado para Apply y Verify el 2026-12-11 (`CONSOLIDATED-APPROVAL-APPLY-VERIFY-01`), con las precisiones de [approval.md](approval.md). Los participantes, nombres de clases y DTO siguen siendo diseño del change; no aprueban clases ni carpetas fuera de él.

## Context

### 1. Diagnóstico focalizado (base `f7ee11f`)

Se inspeccionaron solo las dependencias de ADM01. «Montado» significa compuesto en `backend/src/app.ts` o en `frontend/src/app/App.tsx`; «probado» significa cubierto por las suites de `npm test`.

| Capacidad | Implementada | Montada | Probada | Interfaz | Situación para ADM01 |
|---|---|---|---|---|---|
| Roles `cliente`, `propietario`, `administrador` (M01) | Sí: `usuarios_rol`, PK `(cuenta_id, rol)` admite varios roles | Sí | Sí | — | Reutilizable. Los roles se resuelven en cada petición desde la base, así que un cambio de rol es efectivo en la siguiente petición. |
| Estado de cuenta (`usuarios_cuenta.habilitada`) | Columna y filtros en el inicio de sesión y la resolución del principal | Sí | Sí (spec «Revocación, caducidad y cambio de rol») | No | Reutilizable para suspender. No hay operación que la cambie ni historial. |
| Alta de propietario o administrador | Solo CLI `main.js --aprovisionar <rol> <correo>` con contraseña por stdin, actor = usuario del sistema, registro en `usuarios_provision` | CLI oficial | Sí | No | Reutilizable para la cuenta administrativa. No sirve para convertir una cuenta existente (`ON CONFLICT(correo) DO NOTHING`; `usuarios_provision` admite una fila por cuenta). |
| Registro público de clientes | `POST /usuarios/registro`, desactivado por defecto (`registroClientes: false`) | Condicional | Sí | Sí | Sin cambios. |
| Cuenta administrativa en la demostración | No existe. El sembrador crea `propietario@` y `cliente@` | — | — | — | Pendiente (D-10). |
| Solicitud del rol propietario | No existe en código ni en requisitos | — | — | — | Nueva (D-01, D-02). |
| Administración de cuentas | No existe. Excluida por `01-actores.md`, HU11 y AGENTS.md §4 | — | — | — | Requiere decisión normativa (D-01). |
| Revisión administrativa de establecimientos (RF15) | `GET /admin/establecimientos`, `GET /admin/establecimientos/{id}`, `PATCH …/estado-publicacion` (borrador→publicado, publicado→retirado con motivo) | Sí | Sí | Sí: `/admin`, `AdminEstablishmentsPage`, `AdminReviewDetailPage` | Reutilizable. Faltan búsqueda, filtros, datos del titular, suspensión reversible y observaciones. `retirado` es terminal y `UNIQUE(establecimiento_id, nuevo)` impide volver a publicar. |
| Gestión propia de establecimientos (RF08) | Alta, consulta y edición de borradores; revocación de contacto publicado | Sí | Sí | Sí | Reutilizable. Una ficha publicada no se puede editar (D-12). |
| Titularidad | `establecimientos_titularidad` (un titular, origen `alta-https`), autorización en backend, 404 uniforme para ajenos | Sí | Sí | — | Se conserva. El administrador no adquiere titularidad. |
| Selector de establecimiento activo | `EntradaEstablecimientoActivo` y contexto en `app/` | Sí | Sí (UX02) | Sí | Se conserva. |
| Configuración compuesta de canchas (UX02) | `POST …/configuracion-canchas`: altas, división de una independiente con dos partes nuevas, activación, declaración, compromisos externos, vigencia automática o explícita | Sí | Sí (UX02) | Sí | Ampliable (D-08). No admite usar canchas existentes como partes, separar divisiones ni retirar canchas. |
| Editor avanzado (`PUT …/configuracion-espacial`) | Exige cobertura cuya `huellaPropuesta` coincida con la propuesta **nueva** | Sí | Sí | Sí, con el aviso «solo aplica distribuciones validadas técnicamente por el operador» | La declaración del propietario solo puede emitirse para una revisión ya guardada; solo un manifiesto CF01 del operador satisface esa guarda. Es la causa del aviso observado en UX02. |
| Desactivar un recurso (M03) | `POST …/desactivar` responde siempre `409` si está activo (spec R1) | Sí | Sí | Sí | No hay forma de retirar una cancha (D-08). |
| Horarios (M04) | `PUT …/horarios-atencion` | Sí | Sí | Sí | Bloquea cualquier cambio si existe cualquier compromiso futuro (`ocupaciones.compromete` o `compromisosComerciales.compromete`) y exige OBS01 (`autorizarEfecto`). La spec vigente solo prohíbe los cambios que **quitarían** un bloque comprometido. |
| OBS01 (M04) | Acreditación por establecimiento, emitida por un operador inscrito en `<base>.operadores-m04.json` (SID/UID), por CLI (`app-acreditaciones-m04`) o por el sembrador | Sí | Sí | — | El lanzador solo la emite para `huamanga-demo`. Requisito de CF02/M05 (`evaluarComercialGras`), de los cambios de horario y del paso «validación técnica». Se invalida al cambiar la huella de esquema o de composición. |
| Declaración del propietario (UX02, DH-UX02-01) | Acreditación CF01 `declaracion-propietario` por revisión espacial y ventana | Sí | Sí | Sí | Su contexto incluye la revisión de horario: un cambio de horario la invalida y obliga a declarar otra vez (D-07). |
| Cuenta con varios roles en M05 | `autenticarSesionCliente` asigna `cliente` si la cuenta lo tiene | Sí | — | — | Defecto latente: una cuenta `cliente + propietario` recibe `ROL_NO_PERMITIDO` en `GET /establecimientos/{id}/reservas-gras` (D-11). M08 revalida por rol y no está afectado. |
| Suspensión y reservas | CF02 y M05 leen `estadoPublicacion === "publicado"` desde la proyección M02 de su corte | Sí | Sí | — | Una suspensión aplicada en esa proyección bloquea nuevas selecciones sin modificar M05 (D-04). |

**Operador técnico.** No es un rol de M01. Es el principal del sistema operativo (SID o UID) inscrito en la política operativa junto a la base. Aprovisiona cuentas privilegiadas por CLI y emite o revoca acreditaciones técnicas. El administrador es un rol de la aplicación. No son equivalentes.

### 2. Decisiones materiales

| ID | Decisión | Problema | Alternativas | Recomendación | Impacto | Condición de aceptación |
|---|---|---|---|---|---|---|
| **D-01** | Administración de cuentas por el administrador | Excluida por HU11, `01-actores.md` y AGENTS.md §4; el mandato la pide | (a) No ampliar: el rol propietario sigue por CLI. (b) Mínima: listar, buscar, filtrar, consultar, suspender o reactivar cuentas de cliente o propietario, y decidir solicitudes. (c) Gestión completa de roles | **(b)** | Nuevos HU y RF candidatos (HU15 «Solicitar el rol propietario» y RF21; HU16 «Administrar cuentas» y RF22; identificadores a fijar por el responsable). En Apply se actualizan los cuatro documentos y AGENTS.md §4 | El responsable aprueba ampliar el alcance del administrador y la edición de esos documentos cerrados. Sin D-01, las tareas A.2 y A.3 quedan suspendidas |
| **D-02** | Solicitud del rol propietario | No hay camino autorizado para ser propietario | (a) El administrador asigna el rol directamente. (b) Solicitud `pendiente → aprobada \| rechazada` | **(b)**. Una pendiente por cuenta; nueva solicitud tras un rechazo; el rechazo exige motivo; la aprobación añade `propietario` y conserva `cliente`; sin desistimiento ni retirada del rol en ADM01 | Tabla nueva. El rol es efectivo en la siguiente petición | Datos mínimos: nombre comercial, distrito, teléfono y mensaje opcional |
| **D-03** | Efectos de suspender una cuenta | Definir qué ocurre con reservas, pagos y establecimientos | (a) Solo acceso. (b) Cascada sobre sus establecimientos | **(a)**: revoca sesiones e impide iniciar sesión; reservas, pagos, saldos y establecimientos quedan intactos; la interfaz advierte si es titular de establecimientos publicados. Las cuentas administradoras no se suspenden por HTTP | Sin cascada. El administrador suspende el establecimiento por separado si procede | Una solicitud pendiente de una cuenta suspendida no puede aprobarse (`409 cuenta_suspendida`) |
| **D-04** | Estado administrativo de establecimientos y observaciones | Solo existe `retirado`, terminal | (a) Solo la retirada existente. (b) Suspensión reversible separada de la publicación, más observaciones sobre borradores | **(b)**. Una ficha suspendida no aparece en el catálogo ni admite selecciones nuevas, y no puede publicarse. Las Reservas confirmadas se conservan y siguen visibles para cliente y propietario. Con retenciones en curso, la suspensión se rechaza (`409 operaciones_en_curso`) | Dos tablas nuevas. Lectura M05 de retenciones en curso, sin cambios en M05 | La observación solo aplica a borradores y se cierra al publicar |
| **D-05** | Acreditación técnica de ámbito de instancia | Un establecimiento nuevo nunca es reservable sin el operador | (a) Mantener OBS01 por establecimiento. (b) Botón administrativo que emita OBS01 (contradice la spec: los roles web no son autoridad técnica). (c) Acreditación de instancia emitida por el operador. (d) Suprimir OBS01 | **(c)**. Mismo manifiesto y mismas comprobaciones que OBS01, sin establecimiento: se evalúa para cada ficha con su procedencia vigente (alta HTTPS, cancha, recursos de gras con procedencia M04). La acreditación por establecimiento tiene precedencia. Revocable, con vencimiento, y se invalida si cambia la base, el esquema, la composición, la política o el operador | Tabla nueva. El lanzador la emite en la demostración. No es una bandera: es un manifiesto íntegro del operador | No emite nada automáticamente sin el principal del operador. Se mantiene la separación OBS01–declaración |
| **D-06** | Cambio compatible de horario | Todo cambio se bloquea con cualquier compromiso futuro | (a) Statu quo. (b) Aplicar si todos los compromisos posteriores a la vigencia caben en el horario nuevo | **(b)**. Rechazo `409 horario_incompatible` con la lista de conflictos y la fecha mínima sugerida. Vigencia mínima: mañana (sin cambios) | Alinea la implementación con «Protección de compromisos frente a alta o corrección» | Nunca cancela, mueve ni libera Reservas o retenciones. Sigue exigiendo OBS01 vigente |
| **D-07** | Declaración independiente del horario | Cambiar el horario invalida la declaración | (a) Statu quo. (b) Contexto sin revisión de horario | **(b)**, aceptando las declaraciones existentes con el contexto anterior | La declaración se renueva solo por ventana, revisión espacial o procedencia | Sin migración de datos |
| **D-08** | Reorganización de canchas | No se puede deshacer una división ni retirar una cancha | (a) Abrir el editor avanzado al propietario. (b) Ampliar la operación compuesta | **(b)**: dividir usando canchas independientes existentes; separar conservando la completa o las partes; retirar una cancha independiente. El recurso retirado no se borra; se desactiva cuando su retiro es vigente | Cambios en CF01, M03 y CF02 (recurso fuera de la distribución = «No disponible») | Los compromisos del recurso afectado posteriores a la vigencia bloquean o desplazan la vigencia; las revisiones siguen siendo históricas |
| **D-09** | Persistencia SQLite v9 | A, D-04 y D-05 necesitan tablas | (a) Sin migración (inviable para solicitudes, historial y acreditación de instancia). (b) Una migración aditiva v9 | **(b)**: cinco tablas, sin alterar tablas existentes; guarda «Esquema v8 no acreditado»; comprobación de claves foráneas antes y después | Cambia la huella de esquema: se invalidan las acreditaciones técnicas vigentes y el lanzador las reemite. Las declaraciones del propietario no dependen del esquema | El lanzador hace una copia consistente (`VACUUM INTO`) antes de migrar una base existente. La base del responsable solo se migra al arrancarla desde `main` tras el merge |
| **D-10** | Cuenta administrativa de demostración | No existe | (a) Credencial en el código funcional (rechazada). (b) Sembrador para bases nuevas y `npm run aprovisionar` para bases existentes | **(b)** | El sembrador usa el aprovisionamiento oficial y la convención de credencial de demostración que ya aplica a las otras cuentas, solo en entorno `demostracion-m08` | Ninguna ruta HTTP asigna `administrador` |
| **D-11** | Cuenta con varios roles en Reservas | Defecto latente | (a) Retirar `cliente` al aprobar (rompe «Mis reservas»). (b) Vincular el actor al rol exigido por la ruta | **(b)** | Cambio acotado en la autenticación HTTP de M05; sin cambios en retención, confirmación ni idempotencia | M05-B y M08 sin regresiones |
| **D-12** | Edición de una ficha publicada | El propietario no puede corregir nada de una ficha publicada | (a) Statu quo. (b) Editar nombre, descripción y referencia con historial; dirección, distrito y coordenadas siguen bloqueados | **(b)** | Se registra como evento del establecimiento | No cambia la procedencia, OBS01 ni las declaraciones |

### 3. Responsabilidades y matriz de permisos

- **Propietario:** opera sus establecimientos (ficha, canchas, horarios, tarifas, activación, compromisos externos, mantenimiento, declaraciones, reservas y cobros) sin intervención ajena cuando el backend acredita la compatibilidad.
- **Administrador:** solicitudes de propietario, suspensión de cuentas, revisión, publicación, observaciones, suspensión y retirada de establecimientos. No adquiere titularidad ni opera establecimientos ajenos.
- **Operador técnico:** despliegue, migraciones, acreditación técnica de instancia o de establecimiento, alta de cuentas administradoras y manifiestos CF01 excepcionales. Nada de esto se traslada a un botón del panel.

| Operación | Anónimo | Cliente | Propietario | Administrador | Operador (CLI) |
|---|---|---|---|---|---|
| Presentar solicitud de propietario | — | Sí (sin rol propietario) | — | — | — |
| Consultar solicitudes propias | — | Sí | Sí | — | — |
| Listar, consultar y decidir solicitudes | — | — | — | Sí | — |
| Listar y consultar cuentas | — | — | — | Sí | — |
| Suspender o reactivar cliente o propietario | — | — | — | Sí (motivo) | — |
| Suspender o reactivar administrador; asignar `administrador` | — | — | — | — | Sí |
| Gestionar establecimientos, canchas y horarios propios | — | — | Titular | — | — |
| Publicar, observar, suspender, reactivar y retirar | — | — | — | Sí | — |
| Resumen administrativo | — | — | — | Sí | — |
| Acreditación técnica de instancia o establecimiento | — | — | — | — | Sí |

Acciones con confirmación expresa en la interfaz: aprobar y rechazar solicitudes, suspender y reactivar cuentas, suspender y reactivar establecimientos, publicar y retirar, retirar o separar canchas, y cambiar un horario con canchas ya reservadas.

### 4. Estados

**Solicitud de propietario:** `pendiente → aprobada` (efecto: rol propietario) y `pendiente → rechazada` (motivo obligatorio). Estados finales. Tras un rechazo se puede presentar otra solicitud.

**Cuenta:** `habilitada ⇄ suspendida` (columna existente `habilitada`). Cada transición registra actor, motivo y fecha.

**Establecimiento:** se distinguen

| Dimensión | Valores | Fuente |
|---|---|---|
| Publicación | `borrador`, `publicado`, `retirado` (sin cambios) | M02 |
| Administrativo | `activo`, `suspendido` (nuevo; ausencia de fila = `activo`) | M02 |
| Operativo | Siguiente paso de configuración (`siguientePaso` de UX02) | CF01/M04 |
| Recursos | `activo` por recurso; papel en la distribución | M03/CF01 |
| Financiero | Vínculo receptor y obligaciones | M08 (sin cambios) |

## Goals / Non-Goals

**Goals:** los escenarios A a G del mandato, con autorización efectiva en el backend, contratos documentados y regresión verde.

**Non-Goals:** los de la propuesta, más: sin aplicación administrativa separada, sin noveno módulo, sin métricas decorativas, sin datos personales innecesarios en las respuestas administrativas.

## Decisions

### 5. Contratos HTTP candidatos

Convenciones comunes, heredadas de M01 y M02: cookie `__Host-urbanpulse_sesion`; verificación de `Origin` en escrituras; JSON UTF-8 ≤ 4 KiB (M01) o 64 KiB (M02) con objetos cerrados; `Cache-Control: no-store`; rechazo de cabeceras de identidad declaradas; errores `{ error, mensaje }`; en 409, `error` lleva el código del conflicto y el detalle se añade al mismo objeto (por ejemplo `estadoActual`, `retencionesVigentes`, `pagosEnCurso`, `conflictos`). Paginación `limite` (1–50, por defecto 20) y `desplazamiento` (0–10000) con el objeto `navegacion` de M02. Identificadores con el patrón de M02. Todas las operaciones nuevas y extendidas se documentan en el OpenAPI único y en Swagger UI.

#### 5.1 Nuevas (11)

| # | Método y ruta | Actor | Entrada | Respuesta | Errores | Idempotencia |
|---|---|---|---|---|---|---|
| N1 | `POST /api/v1/usuarios/solicitudes-propietario` | Sesión sin rol `propietario` ni `administrador` | `{ nombreComercial (1–120), distrito (6 valores M02), telefono (E.164), mensaje? (≤500) }` | `201 SolicitudPropietario` (sin `Location`: se consulta en N2) | 400, 401, 403, `409 solicitud_pendiente` (incluye `solicitudId`), 503 | Índice único de pendiente por cuenta: un reintento recibe 409 con el id existente |
| N2 | `GET /api/v1/usuarios/solicitudes-propietario` | Cualquier sesión | — | `200 { solicitudes: SolicitudPropietario[] }` (20 más recientes) | 401, 503 | Lectura |
| N3 | `GET /api/v1/admin/solicitudes-propietario` | Administrador | `estado?`, `q?` (correo o nombre comercial), paginación | `200 { solicitudes: SolicitudAdmin[], navegacion }` | 400, 401, 403, 503 | Lectura |
| N4 | `GET /api/v1/admin/solicitudes-propietario/{solicitudId}` | Administrador | — | `200 SolicitudAdmin` | 400, 401, 403, 404, 503 | Lectura |
| N5 | `PATCH /api/v1/admin/solicitudes-propietario/{solicitudId}/estado` | Administrador | `{ estadoEsperado: "pendiente", estado: "aprobada" \| "rechazada", motivo? (1–500, obligatorio al rechazar) }` | `200 SolicitudAdmin` | 400, 401, 403, 404, `409 conflicto_estado \| cuenta_suspendida`, 503 | Compare-and-set sobre `estadoEsperado`; una repetición recibe 409 y la interfaz vuelve a consultar |
| N6 | `GET /api/v1/admin/usuarios` | Administrador | `q?` (correo), `rol?`, `estado?` (`habilitada \| suspendida`), paginación | `200 { usuarios: UsuarioAdmin[], navegacion }` | 400, 401, 403, 503 | Lectura |
| N7 | `GET /api/v1/admin/usuarios/{usuarioId}` | Administrador | — | `200 UsuarioAdminDetalle` | 400, 401, 403, 404, 503 | Lectura |
| N8 | `PATCH /api/v1/admin/usuarios/{usuarioId}/estado` | Administrador | `{ estadoEsperado, estado: "habilitada" \| "suspendida", motivo (1–500) }` | `200 UsuarioAdmin` | 400, 401, 403 (cuenta administradora o propia), 404, `409 conflicto_estado \| operaciones_en_curso`, 503 | Compare-and-set |
| N9 | `GET /api/v1/admin/resumen` | Administrador | — | `200 ResumenAdmin` | 401, 403, 503 | Lectura en un solo corte |
| N10 | `PATCH /api/v1/admin/establecimientos/{id}/estado-administrativo` | Administrador | `{ estadoEsperado: "activo" \| "suspendido", estado, motivo (1–500) }` | `200 { establecimientoId, estadoAdministrativo, reservasConfirmadasFuturas }` | 400, 401, 403, 404, `409 conflicto_estado \| establecimiento_retirado \| operaciones_en_curso`, 503 | Compare-and-set |
| N11 | `POST /api/v1/admin/establecimientos/{id}/observaciones` | Administrador | `{ texto (1–1000) }` | `201 Observacion` | 400, 401, 403, 404, `409 conflicto_estado` (no es borrador), 503 | Sin clave: cada envío crea una observación; la interfaz bloquea el doble envío |

#### 5.2 Extendidas, compatibles (6)

| # | Operación existente | Extensión |
|---|---|---|
| E1 | `GET /api/v1/admin/establecimientos` | Consulta: `q`, `ubicacion`, `distrito`, `estado`, `estadoAdministrativo`, `observacion=abierta`. Cada elemento añade `titular { usuarioId, correo, estado }`, `estadoAdministrativo` y `observacionAbierta` |
| E2 | `GET /api/v1/admin/establecimientos/{id}` | Añade `titular`, `estadoAdministrativo { estado, motivo?, desde? }` y `observaciones` (últimas 20) |
| E3 | `GET` y `PATCH /api/v1/propietario/establecimientos/{id}` | GET añade `estadoAdministrativo` y `observaciones` abiertas. PATCH admite en `publicado` los campos `nombrePublico`, `descripcionPublica` y `ubicacion.referencia` (D-12); el resto sigue con 409 |
| E4 | `PATCH /api/v1/admin/establecimientos/{id}/estado-publicacion` | `borrador → publicado` con ficha suspendida: `409 establecimiento_suspendido`. Al publicar se cierran las observaciones abiertas |
| E5 | `GET` y `POST /api/v1/propietario/establecimientos/{id}/configuracion-canchas` | POST añade `separaciones[]` y `retiros[]` y admite canchas existentes como partes. Conflictos `ocupacion_incompatible` con `conflictos[]`. GET informa los retiros programados |
| E6 | `PUT /api/v1/propietario/establecimientos/{id}/horarios-atencion` | `409 horario_incompatible` con `conflictos[]` y `vigenciaSugerida` |

Las 56 operaciones documentadas en `f7ee11f` se conservan con su método y ruta. Total previsto: 67.

#### 5.3 DTO

```text
SolicitudPropietario { solicitudId, estado: "pendiente"|"aprobada"|"rechazada", nombreComercial, distrito,
  telefono, mensaje?, creadaEn (ISO), decididaEn?, motivo? }
SolicitudAdmin = SolicitudPropietario + { solicitante { usuarioId, correo, estado }, decididaPor? { correo } }
UsuarioAdmin { usuarioId, correo, roles[], estado: "habilitada"|"suspendida", creadaEn,
  establecimientosTitular (número), solicitudPendiente (booleano) }
UsuarioAdminDetalle = UsuarioAdmin + { solicitudes[] (5), eventos[] (20: tipo, fecha, actor.correo, motivo?),
  establecimientos[] (50: establecimientoId, nombrePublico, estadoPublicacion, estadoAdministrativo) }
ResumenAdmin { consultadoEn, usuarios { total, habilitados, suspendidos, propietarios, administradores },
  solicitudesPropietario { pendientes }, establecimientos { borrador, publicado, retirado, suspendidos,
  conObservacionAbierta }, acreditacionTecnica { estado: "vigente"|"ausente"|"vencida"|"invalidada", venceEn? } }
Observacion { observacionId, texto, creadaEn, autor { correo }, estado: "abierta"|"atendida" }
Conflicto { fecha (AAAA-MM-DD), inicio (HH:MM), fin (HH:MM), diaSiguiente (fin tras la medianoche), recursoId,
  recursoNombre, tipo: "reserva"|"retencion"|"compromiso_externo"|"bloqueo_operativo" }   — sin datos del cliente
  (`bloqueo_operativo` solo en E5: una cancha que sale no puede tener bloqueos posteriores)
DetalleConflictos { conflictos[] (primeros 20, por inicio), totalConflictos, hayMasConflictos }   — universo completo
```

Las respuestas administrativas nunca incluyen contraseñas, derivaciones, sales, huellas o tokens de sesión, datos del vínculo de cobro ni datos de clientes de reservas.

#### 5.4 Ampliación de `configuracion-canchas` (E5)

```text
EntradaConfiguracionCanchas (UX02) + {
  divisiones[].partes: referencias nuevas o canchas independientes existentes,
  separaciones?: [{ principal: recursoId, conservar: "completa" | "partes" }]   (máx. 10),
  retiros?: [recursoId]                                                        (máx. 20)
}
```

- **Separar, conservando la completa:** las partes salen de la distribución; la principal conserva sus unidades y pasa a independiente.
- **Separar, conservando las partes:** la principal sale; las partes conservan sus unidades y pasan a independientes.
- **Retirar:** una cancha independiente sale de la distribución. Para retirar una parte primero se separa.
- **Guarda de los recursos que salen o cambian de unidades:** Reservas confirmadas, retenciones vigentes y ocupaciones CF01 (compromisos externos y bloqueos operativos) **de ese recurso** con fin posterior a la vigencia. Con vigencia explícita: `409 ocupacion_incompatible` con `DetalleConflictos` y `vigenciaSugerida` (`AAAA-MM-DDTHH:MM:SS`, Lima: fin del último compromiso). Con vigencia automática: la vigencia se desplaza al final del último compromiso y se informa en `resultado.vigenteDesde`.
- **Resultado:** añade `retirados[]` y `separados[{ principal, conservar, salen[] }]`. **Estado (GET):** añade `salidasProgramadas[{ recursoId, nombre, desde, motivo: "retiro"|"separacion" }]` y `fueraDeDistribucion` por cancha: verdadero cuando la cancha no figura en la última configuración, aunque su salida esté solo programada; hasta la fecha de salida conserva `papelVigente` y sigue reservable.
- **No retorno:** una cancha que salió de la distribución no vuelve a ella ni se reorganiza (`409 division_invalida`); la revisión espacial nueva no la asigna y el editor de bajo nivel tampoco.
- **Guarda de los recursos recompuestos:** la de UX02 por unidades afectadas, sin cambios.
- **Efecto:** revisión espacial nueva (histórica), declaración y desactivación M03 del recurso cuando su salida es vigente. Una salida programada mantiene el recurso activo hasta la vigencia. La disponibilidad se resuelve con la revisión aplicable al periodo de uso: en un periodo posterior a la salida, CF02 lo resuelve como «No disponible» (estado `fuera`, antes «Por verificar»), aunque la consulta se haga antes de la vigencia. El recurso nunca se borra.
- **Materialización:** idempotente (`activo = 0` solo si sigue activo), al componer la aplicación (arranque), cada 60 s sin retener el proceso, antes de leer el estado y dentro de la operación compuesta. No depende de la sesión del propietario y sobrevive a reinicios.

#### 5.5 Cambio compatible de horario (E6)

1. Se conservan las validaciones actuales (forma, revisión esperada, vigencia ≥ mañana, solapamiento entre vigencias).
2. Se reúnen, en la misma transacción, las Reservas confirmadas, las retenciones vigentes y los compromisos externos CF01 vigentes cuyo fin es posterior al inicio civil de `vigenteDesde`. Las restricciones (mantenimiento, limpieza o cierres) no exigen apertura y no se comprueban.
3. Cada compromiso debe quedar completamente dentro de los intervalos que el horario nuevo genera para su fecha, incluido el cruce de medianoche.
4. Si alguno queda fuera: `409 horario_incompatible` con `DetalleConflictos` (primeros 20, `totalConflictos`, `hayMasConflictos`) y `vigenciaSugerida` (día siguiente al fin del último conflicto del universo completo, nunca anterior a la vigencia pedida). No se escribe nada. Cada intento vuelve a validar.
5. Si todos caben y la acreditación técnica está vigente, se guarda la revisión.

Ejemplos: ampliar el cierre de 22:00 a 23:00 se aplica; reducirlo a 21:00 con una Reserva 21:00–22:00 se rechaza con ese conflicto.

### 6. Acreditación técnica de instancia y alcance de OBS01

- **Emisión:** `app-acreditaciones-m04 emitir-instancia <manifiesto>` (operador inscrito) y el sembrador de la demostración. El manifiesto es el de OBS01 sin `establecimientoId`, con `ambito: "instancia"`.
- **Vinculación:** instancia, entorno, versión, huella de esquema, composición, escritores, política operativa y operador emisor. Se registran vencimiento, huella de integridad, sustitución y revocación con motivo.
- **Evaluación (`AutoridadPilotoM04.evaluar`):**
  1. Si existe una acreditación de establecimiento, se evalúa como hoy.
  2. Si no, se evalúa la de instancia: integridad, misma base y composición, política y operador vigentes, sin vencer, y procedencia de negocio verificable de la ficha (alta HTTPS, cancha, todos los recursos de gras con procedencia M04).
  3. La invalidación o el vencimiento se registran como hoy.
- **CF02/M05:** sin cambios de código: siguen llamando a `evaluarComercialGras`.

| Garantía OBS01 | En ADM01 |
|---|---|
| Solo el operador del sistema emite y revoca | Se mantiene |
| Manifiesto íntegro con fuentes, aislamiento y escritores | Se mantiene |
| Invalidación por cambio de base, esquema, composición, política u operador | Se mantiene |
| Vencimiento y revocación con historial | Se mantiene |
| Ámbito acotado a un establecimiento y a sus recursos conocidos | **Evoluciona (D-05):** ámbito de instancia evaluado por ficha. `incluirNuevosRecursos` deja de ser necesario porque la procedencia de cada recurso se verifica en cada evaluación |
| Separación entre OBS01 y la declaración del propietario | Se mantiene |
| Botón web o bandera global como autoridad | Sigue prohibido |

### 7. Persistencia SQLite v9 (D-09, aplicada)

Una sola migración, `MIGRACION_ADM01`, añadida como novena entrada de la autoridad existente (`MIGRACIONES_HTTPS_V9`). Antes exige `user_version = 8` y huella v8 acreditada, y comprueba claves foráneas antes y después. Después actualiza `huella_esquema`. `AutoridadPilotoM04.identidad()` admite la versión 9 con su inventario de escritores. No se modifican tablas ni migraciones históricas.

Implementación aplicada (fuente normativa del esquema: `backend/src/usuarios/infraestructura/migracion-administracion-usuarios.ts`, `backend/src/establecimientos/infraestructura/migracion-administracion-establecimientos.ts` y `backend/src/disponibilidad/infraestructura/migracion-acreditacion-instancia.ts`). Cinco tablas `STRICT`:

| Tabla | Restricciones que impiden estados parciales |
|---|---|
| `usuarios_solicitud_propietario` | `pendiente` ⇔ sin `decidida_por`/`decidida_en`; `rechazada` ⇔ `motivo`; teléfono E.164 (9–16 caracteres); distrito entre los seis valores; índice único parcial de una pendiente por cuenta. Disparadores: el alta solo es `pendiente`; la decisión ocurre una sola vez, por un administrador distinto del solicitante, sin cambiar los demás campos; sin borrado |
| `usuarios_evento` | `secuencia` por cuenta (`max + 1`), actor administrador distinto de la cuenta; suspensión y reactivación alternan, nunca sobre administradores y concuerdan con `habilitada`; `rol_otorgado` exige la solicitud aprobada por el mismo actor y en la misma fecha, y el rol ya presente; inmutable |
| `establecimientos_estado_administrativo` | Fila creada solo como `suspendido`, por un administrador y no retirado; toda actualización cambia el estado; sin borrado |
| `establecimientos_evento` | `detalle` JSON objeto con comprobaciones por tipo; suspensión/reactivación concuerdan con la fila de estado (actor, fecha, motivo); observación solo sobre borrador por un administrador; `observacion_atendida` única y referida a una observación existente; `edicion_publicada` solo por el titular; inmutable |
| `disponibilidad_acreditacion_instancia` | Registro JSON con `manifiesto.ambito = 'instancia'`, huella hexadecimal de 64, `emitida_en`/`vence_en` iguales a los del JSON, `vigente` único (1/NULL) emparejado con `estado_final`, `finalizada_en`, `finalizada_por` y `motivo`; el alta solo es vigente; la única actualización es vigente → final; sin borrado |

Copia previa: `respaldarAntesDeMigrar` ejecuta `VACUUM INTO '<base>.respaldo-v<N>-<instante>.sqlite'` antes de migrar una base existente (arranque, sembrador y aprovisionamiento). Nunca restaura automáticamente.

- **Compatibilidad:** solo añade tablas. Las bases v8 existentes migran sin pérdida y sin reescribir filas. Las cuentas, sesiones, reservas, retenciones, obligaciones y pagos conservan sus filas y sus huellas.
- **Atomicidad:** la migración y cada operación administrativa se ejecutan en `BEGIN IMMEDIATE` (`enEscritura`). Las decisiones usan `UPDATE … WHERE estado = ?` y comprueban `changes = 1`.
- **Efecto en reservas:** ninguno sobre filas. La suspensión de un establecimiento solo cambia la proyección M02 que leen CF02 y M05.
- **Efecto en OBS01:** al cambiar la huella de esquema, las acreditaciones técnicas vigentes quedan invalidadas en la siguiente evaluación. El lanzador las reemite (como ya ocurre tras un cambio de composición).
- **Efecto en M08:** sin cambios de tablas ni de escritores. Las pruebas que fijan `user_version = 8` se ajustan para aceptar v9 sin cambiar sus aserciones financieras.

### 8. Seguridad

- **Autorización:** solo en el backend y en cada petición. El rol `administrador` se comprueba con la cuenta habilitada leída en la misma transacción que el efecto. Ninguna ruta HTTP asigna `administrador`, y ningún cuerpo acepta `rol`, `roles`, `usuarioId`, `titular` ni cabeceras de identidad.
- **Escalada de privilegios:** el solicitante no elige el rol (solo existe la solicitud de propietario). Un propietario no puede presentar solicitudes. Un administrador no puede suspender cuentas administradoras ni aprobar sus propias solicitudes (no puede tenerlas).
- **Revocación:** la suspensión revoca las sesiones en la misma transacción. La retirada de un rol no existe en ADM01.
- **Acceso cruzado:** se conserva el 404 uniforme de titularidad. Las rutas administrativas nunca devuelven datos del vínculo de cobro.
- **Concurrencia:** compare-and-set con `estadoEsperado`, índice único de pendiente y `BEGIN IMMEDIATE`. Dos decisiones sobre la misma solicitud: una aplica y la otra recibe 409.
- **Entradas:** objetos cerrados, longitudes en puntos de código, teléfono E.164, distrito enumerado, motivo obligatorio donde se indica y límites de cuerpo.
- **Exposición:** el listado de cuentas solo devuelve correo, roles, estado, fecha de alta y conteos.
- **Transporte:** sin cambios en HTTPS, cookies `__Host-`, `SameSite=Lax`, comprobación de origen ni CA local.

## Risks / Trade-offs

- **R-01 · Ampliación normativa.** D-01 cambia el alcance aprobado del administrador. Mitigación: la parte afectada queda suspendida sin la decisión y se proponen HU y RF candidatos.
- **R-02 · Ámbito de instancia.** Un operador acredita a la vez todas las fichas presentes y futuras. Mitigación: la procedencia se verifica en cada evaluación, la acreditación de establecimiento tiene precedencia, y la de instancia vence, se revoca y se invalida igual que OBS01.
- **R-03 · Migración de una base con datos reales del responsable.** Mitigación: copia `VACUUM INTO` antes de migrar, guarda v8 y migración aditiva. Durante Apply solo se usan bases aisladas.
- **R-04 · Pruebas fijadas a v8 o a la huella de composición.** Mitigación: ajustar solo las aserciones de versión. Las huellas históricas de OpenAPI se tratan como en UX02 (inventario aparte, sin recalcular huellas antiguas).
- **R-05 · Salida programada de un recurso.** Entre la configuración y la vigencia el recurso sigue activo. Mitigación: CF02 resuelve «No disponible» desde la vigencia y la guarda impide compromisos posteriores.
- **R-06 · Suspensión con pagos en curso.** Mitigación: la suspensión se rechaza mientras existan retenciones vigentes no confirmadas, de modo que no se crean pagos aprobados sin confirmación por esta causa.

## Migration Plan

1. Apply sobre bases aisladas en `D:/UrbanPulse-Worktrees/_runtime/ADM01/` con puertos propios (API 5743, web 5488).
2. Verify integrado en `integration/adm01` con una base nueva y con una **copia** consistente de una base v8.
3. Tras el merge autorizado, el responsable arranca su base con `npm run dev`. El lanzador hace la copia previa, migra a v9 y reemite la acreditación técnica.
4. **Reversión:** restaurar la copia previa y volver a `f7ee11f`. Las tablas nuevas no participan en v8.

## Open Questions

Resueltas por la aprobación consolidada: identificadores HU15, HU16, RF21 y RF22; vigencia de la acreditación de instancia (7 días en demostración, 24 horas en otros entornos, producción sin habilitar).

## 9. Estrategia de validación

| Conjunto | Pruebas focalizadas (backend) |
|---|---|
| A | Solicitud: alta, duplicado concurrente, rechazo sin motivo, aprobación y rol efectivo en la petición siguiente, cuenta suspendida. Cuentas: filtros, suspensión con sesiones revocadas, intento sobre un administrador, cliente o propietario sin permiso. Multirol: cliente+propietario en las rutas de cliente y de propietario de M05. Establecimientos: filtros, suspensión con y sin retenciones, publicación bloqueada, observaciones, edición publicada limitada. Escalada: cuerpos con `rol`, cabeceras de identidad y origen ajeno |
| B | Acreditación de instancia: emisión por operador inscrito y no inscrito, precedencia, invalidación por esquema, composición, política y procedencia, vencimiento. Horario: ampliación, reducción compatible e incompatible, cruce de medianoche, retención, compromiso externo, restricción ignorada, sin acreditación. Declaración: sobrevive al cambio de horario, compatibilidad con declaraciones previas. Canchas: dividir con existentes, separar en sus dos variantes, retirar con y sin compromisos, vigencia automática desplazada, CF02 «No disponible» tras la salida |
| C | OpenAPI: 67 operaciones, esquemas y Swagger. Montaje: módulo que atiende cada ruta nueva. Migración v8→v9 sobre una copia, claves foráneas e idempotencia de apertura |

**Regresión integrada final**, con las referencias de `f7ee11f`: backend 1889/1893 (4 omitidas), M05B 30/30, M08 133/133, frontend UX02 35/35, CF01 6/6, M08 5/5, A5.2 2/2, Incremento B 4/4, paginación 7/7, E2E de composición 28/28, persistencia 5/5, E2E UX02 37/37, OpenSpec estricto, CI y gitleaks. Las cifras pueden subir con las pruebas nuevas, pero ninguna suite existente puede bajar.

**E2E ADM01** (escenarios A–G del mandato) en el runtime integrado con Chrome por CDP, como en UX02.

## 10. Dependencias entre conjuntos y frontend

- **A** no depende de **B**. **B** no depende de A salvo D-09 (misma migración). **C** depende de los contratos de A y B.
- **Orden backend:** D-09 (migración) → A (M01 y M02) y B (M04, CF01 y M03) en paralelo → OpenAPI → integración.
- **Frontend:** actividades por dependencia en el mandato de Antigravity (`_runtime/ADM01/MANDATO-FRONTEND-ADM01.md`). Claude es propietario de `App.tsx` (rutas y navegación), del contexto de sesión, del contexto de establecimiento activo, de `httpClient.ts`, de `vite.config.ts` (lista blanca del proxy) y de los tipos compartidos. Antigravity propone esos cambios y Claude los integra.

## Ampliación ADM01-E — Diseño de fotografías

### Capas

- **Dominio** (`multimedia/dominio/fotografias.ts`): límites, formatos admitidos, detección por firma, animación estructural y coherencia de la declaración.
- **Aplicación** (`gestion-fotografias.ts`, `conciliacion-multimedia.ts`, `puertos.ts`): casos de uso de galería, autorización por operación (titularidad, rol y estado vía puertos de M02/M03), cupos, portada, orden, reemplazo, idempotencia, visibilidad del contenido y conciliación.
- **Infraestructura**: `repositorio-fotografias-sql.ts`, `migracion-multimedia.ts` (v10), `procesador-imagenes-sharp.ts`, `almacen-objetos-r2.ts`, `almacen-objetos-local.ts`, `configuracion-multimedia.ts`, `composicion-multimedia.ts`.
- **Presentación** (`http-fotografias.ts`, `openapi-multimedia.ts`): rutas propias, multipart acotado (pre-autorización antes de leer el cuerpo), errores naturales y OpenAPI.

### Flujo de carga

1. Pre-autorización (sesión, rol, origen, titularidad, estado, almacenamiento habilitado).
2. Lectura acotada del cuerpo (5 MB + holgura) y procesamiento con Sharp fuera de transacciones, con semáforo de 2 procesos y 6 en espera.
3. `BEGIN IMMEDIATE`: comprobación de cupo y registro `pendiente` (reserva el cupo y la idempotencia).
4. Escritura de principal y miniatura en el almacén.
5. Transacción corta: `disponible` con orden y portada; en reemplazo, la anterior pasa a `eliminada` con limpieza en la misma transacción.
6. Fallo: `fallida` + obligaciones de limpieza; incertidumbre: igual, con `503 carga_no_confirmada` y sin reenvío.

### Visibilidad y entrega

Contenido público si el establecimiento está publicado y no suspendido y, para recursos, el recurso está activo; en otro caso solo titular o administrador, y 404 para el resto. Respuesta `image/webp` con `Cache-Control: private, no-cache`, ETag `"<id>.<variante>"` (304 tras reautorizar), `Vary: Cookie`, `Content-Security-Policy: sandbox` y `Cross-Origin-Resource-Policy: same-origin`. El catálogo y la ficha solo leen metadatos.

### Configuración

`URBANPULSE_MEDIA_PROVIDER` (`deshabilitado` por defecto, `local` o `r2`), `URBANPULSE_MEDIA_LOCAL_DIR` (absoluto), `URBANPULSE_MEDIA_PREFIJO` (por defecto `urbanpulse/<entorno>`) y `URBANPULSE_MEDIA_R2_ARCHIVO` (ruta del archivo privado). La validación nombra campos, nunca valores.

### Verificación ADM01-E

Suite `backend/test/adm01-e/` con almacenes aislados (nunca R2 en `npm test` ni en CI); prueba acotada en R2 fuera de las suites, con prefijo `urbanpulse-tests/adm01-e/{ejecución}/` y limpieza verificada; recorrido integrado por la API y E2E con navegador en el runtime `_runtime/ADM01-E` (5588/5843).
