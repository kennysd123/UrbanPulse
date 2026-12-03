# Diseño revisado — Generación horaria de gras en HTTPS

## Context

M03 acredita categoría `cancha`, modalidad `gras_sintetico`, pertenencia y actividad; su alta deja el recurso inactivo y sin configuración. M01 acredita sesión y roles; M02 es autoridad de titularidad y publicación. La ratificación sustituye la programación manual por generación automática desde el horario aplicable para gras sintético HTTPS. RN-02, RF03/RF04/RF09 y la trazabilidad HU03/HU07 registran la especialización ratificada para gras sintético HTTPS. RF09-C/D, R2 y R3 conservan el alcance histórico demo.

## Goals / Non-Goals

R1 cubre semana operativa de cancha, guardas de alta/corrección y vista previa privada. La proyección pública, las restricciones operativas, las excepciones por fecha y el tiempo real esperan contratos propios. M04 no adquiere autoridad para reservar, retener, confirmar ni cobrar.

## Decisions

### Modelo A/B/C

| Alternativa | Evaluación |
|---|---|
| A. Bloques manuales diarios | Incompatible con generación automática y horas fijas. Se retira el POST diario del candidato HTTPS. |
| B. Horario semanal con generación y excepciones | Simplifica programación; con un único horario mutable se pierde trazabilidad. |
| C. Generación por fecha desde revisiones del horario | Ratificado. La unidad versionada es el horario semanal. Se recupera su procedencia y se preservan las referencias. Las excepciones futuras se versionarían como entradas explícitas, sin reintroducir bloques diarios manuales. |

Reusar `FechaCivil`, `HoraCivil`, `ExtremoCompleto`, `PeriodoValidado`, `referencia-temporal.ts` e `interseccion-temporal.ts`. Adaptar la lectura privada de RF09-C y las guardas/selector/snapshot de RF09-D. Conservar el evaluador y los puertos de evidencia R2/R3 para una composición pública posterior con fuentes autorizadas. Reutilización selectiva: las tablas, credenciales, corte y datos sintéticos quedan en demo.

### Horario, vigencia y generación

Semana ISO completa en la ficha de categoría `cancha`. Varios intervalos por día, días distintos y días cerrados explícitos. El generador aplica el mismo horario a cada recurso compatible. No se anticipan horarios por recurso. Un horario específico exigiría evidencia de operación distinta, precedencia sobre el general y una nueva ratificación. Las horas de apertura y cierre se alinean a `HH:00`; rechazar entradas desalineadas, vacías, invertidas, solapadas o con cruce implícito. Cruce nocturno con día siguiente explícito y duración menor de 24 horas en R1 candidato. Validar adyacencia, arrastre y borde domingo–lunes.

Vigencia ratificada: la primera configuración admite `vigenteDesde` igual a la fecha civil de hoy o futura, exclusivamente con ausencia y aislamiento acreditados para todo el ámbito afectado. La primera configuración de hoy no rectifica historia: una lectura puede derivar tramos pasados del día, sin elegibilidad de reserva. El reloj inyectable se convierte a America/Lima y se lee consistentemente en la unidad de trabajo. Las modificaciones de una programación vigente exigen fecha civil futura y se compara la última revisión registrada. Una corrección puede sustituir la última programación aún no efectiva para la misma fecha. Inserta una revisión y un vínculo de sustitución, conserva la anterior en el historial y selecciona la nueva. Una vez iniciada la vigencia, la corrección exige una fecha futura posterior. No insertar en medio del historial. Para cada intervalo vale la revisión aplicable al día civil en que abre. Un arrastre originado antes del cambio conserva la revisión anterior. Cotejar la transición de vigencia por ambos lados y rechazar intervalos superpuestos en ese borde. No editar retrospectivamente una revisión; una corrección programa una sucesora. Conservar historial y recuperar el resultado tras respuesta incierta mediante GET antes de reenviar.

Normalizar y ordenar las ventanas aplicables en un snapshot. Para cada intervalo, avanzar de hora exacta en hora exacta en `America/Lima` y emitir solamente tramos completos `[inicio,fin)` contenidos en el horario. Un tramo final a medianoche usa `00:00` y fecha siguiente explícita. La consulta por fecha D incluye los bloques con inicio en D, incluso si su ventana comenzó D−1. El generador no depende de la zona del sistema y no materializa un calendario. Ejemplo: 07:00–23:00 genera 16 bloques; 06:00–23:00 genera 17. Un turno 22:00–02:00 genera cuatro bloques: 22:00–23:00 y 23:00–00:00 se listan por inicio el primer día; 00:00–01:00 y 01:00–02:00 se listan al día siguiente. 07:00–09:30, 07:30–08:30 y 07:00–07:45 son inválidos como bloques individuales.

### Identidad, persistencia y correcciones

La clave semántica propuesta es `(recursoId, fechaCivilInicio, horaCivilInicio)` dentro de gras sintético, codificada como `g1.<recursoId>.<YYYY-MM-DD>.<HH>`. Los IDs canónicos de recurso son de 1–64 caracteres alfanuméricos ASCII, guion o guion bajo y no contienen puntos. La fecha gregoriana completa y HH en 00–23 son fijos. El separador punto y el prefijo de versión impiden ambigüedad. La web trata el ID como opaco. Separa identidad y procedencia. El mismo tramo conserva ID al cambiar la revisión; un bloque reaparecido mantiene identidad semántica sin revivir compromisos ni acreditaciones anteriores. La revisión del origen, el horario aplicable y los extremos se conservan como respaldo. Un futuro consumidor de compromisos deberá guardar la clave y los extremos y revisión del origen en su propio registro. No usar el ID como prueba de disponibilidad ni generar uno nuevo aleatoriamente por consulta.

SQLite v4 aditiva ratificada mediante `backend/src/piloto/infraestructura/base-https.ts`, el coordinador único HTTPS. Disponibilidad posee historial de revisiones de horario por establecimiento, segmentos por día, referencia al actor, inicio de vigencia e índice/selector de la última revisión con FK a su ámbito. Retener todas las revisiones requeridas para reconstruir referencias. Sin filas por bloque futuro ni migración de semillas. v3→v4 conserva las tablas de Usuarios, Establecimientos y Recursos. En una transacción se actualizan historia, selector y versión de esquema correspondiente. Cubrir creación desde cero, rechazo de bases demo/incompatibles, FK, rollback y restauración verificada de un respaldo v3.

### OBS01–OBS04 y guardas

| Observación | Respuesta del diseño candidato |
|---|---|
| OBS01 · Autoridad de aislamiento | Requerir una acreditación backend trazable de procedencia, universo de fichas/recursos/fechas, escritores e importaciones, fuentes externas, vigencia y exclusión de compromisos. Solo válida si el alcance ratificado excluye escritores o referencias no conciliados. Inactividad, tablas ausentes o una lista vacía no cubren ese universo. Mientras falte cobertura suficiente se devuelve 409. |
| OBS02 · Corrección privada | Horario inicial con revisión esperada nula y ausencia positiva. PUT posterior con la última revisión y sucesora futura. Una programación aún no efectiva puede corregirse para su misma fecha, con sustitución explícita y preservación del historial. Comparar el horario anterior y candidato sobre recursos afectados, cruces, ventanas e IDs. No reescribir historia. Un no-op canónico y autorizado exige la revisión esperada y conserva selector e historial. |
| OBS03 · Permisos efectivos | `disponibilidad:leer` para ambos GET y `disponibilidad:horarios:escribir` para PUT, ratificados. Evaluar permisos efectivos en backend a partir del principal vigente de M01 con la guarda de propietario y mantener separado el alcance de M02/M03. M02 acredita par titular/ficha, categoría y publicación; Recursos acredita pertenencia, modalidad y actividad. No inferir permiso de propietario del rol administrador, de un DTO ni de cabeceras. Revalidar en la transacción. |
| OBS04 · Límites y semántica | R1 usa una semana, horas exactas, extremos completos, tramos de 60 minutos y una fecha por consulta. Máximo 64 KiB por PUT y sin límite comercial de antelación ratificados. La cobertura se prueba por autoridad y alcance, no por una fecha arbitraria. Excepciones por fecha, horario particular y bloqueos tienen contrato pendiente. |

Ante un alta o corrección con efecto, exigir cobertura sobre todos los bloques que podrían cambiar, incluidos arrastres y dependencias espaciales. En este piloto privado la ausencia acreditada en todo el ámbito afectado cubre ese conjunto sin enumerar una semana recurrente indefinidamente. Se verifica el conjunto de recursos y la vigencia de la acreditación, con inventario de fuentes, escritores e importaciones. El caso de compromisos existentes exige otro modelo de cobertura. Si falta límite o cobertura, denegar. Un compromiso pertinente que quedaría invalidado bloquea la operación con 409. Ninguna revisión cancela reservas ni desplaza referencias, y la retención histórica no sustituye la protección. Horarios o excepciones futuras que se crucen requieren la misma guarda.

Escritura bajo la unidad transaccional HTTPS: relectura de sesión, permiso, titularidad, ámbito aplicable, revisión esperada y guardas, inserción histórica y actualización del selector. Dos altas concurrentes reciben un único 201; en dos correcciones con misma revisión anterior aplica como máximo una. Rollback revierte selector e historial de esa operación. El GET lee dato, titularidad, recursos y revisiones de un snapshot coherente. El retiro bloquea PUT y conserva GET privado de titular. Los recursos inactivos admiten vista previa privada de configuración y carecen de visibilidad pública.

### OBS01 · Autoridad operativa independiente

El responsable técnico del despliegue verifica evidencia y administra la acreditación mediante la CLI app-acreditaciones-m04.js. Los comandos son emitir <manifiesto>, consultar [id] y revocar <id> <motivo>. El archivo <ruta SQLite>.operadores-m04.json vincula entorno, revisión operativa y principal efectivo del sistema (SID Windows o UID efectivo) con una referencia del operador responsable. La CLI es independiente de M01 y carece de rutas REST. El despliegue protege con ACL ejecutables, SQLite y sus auxiliares, archivo operativo y evidencias. El administrador del sistema que controla esos archivos y la base pertenece a la frontera de confianza.

La migración asigna un UUID persistente y guarda la huella del esquema. La primera emisión vincula el entorno a la instancia. La CLI verifica v4, huella de composición compilada e inventario de escritores (M01, M02, M03, horarios M04 y CLI M04). No existe importador de compromisos en esa composición. El operador contrasta alcance físico y comercial, inventarios de importaciones y fuentes externas, e identifica por referencia evidencias de exclusión o conciliación sin compromisos. El manifiesto cubre todo el ámbito temporal y espacial afectado, incluidos arrastres. La mera falta de filas no acredita aislamiento. El SHA-256 verifica integridad y la evidencia operativa sustenta la declaración.

Cada emisión identifica una ficha de cancha por su alta HTTPS acreditada y sus recursos compatibles por su procedencia desde v4. El titular registra la ficha antes de emitir para obtener su identidad. La regla de inclusión explícita admite recursos nuevos de gras de esa misma ficha dados de alta bajo la composición cubierta. Otra ficha requiere otra acreditación. Los recursos anteriores a v4 se preservan y la vista privada devuelve procedencia no acreditada. Su incorporación requiere una verificación posterior autorizada. Los compromisos externos pertinentes impiden emitir esta acreditación.

Se persisten las evidencias, alcance, operador, composición, emisión, vigencia, huella, selector y eventos de revocación o sustitución con motivo. La consulta distingue vigente, vencida, invalidada, revocada y sustituida. Cambios de esquema, composición, configuración operativa, procedencia o ámbito espacial invalidan la cobertura. Cuando la guarda de una escritura detecta invalidación o vencimiento, conserva el motivo en el registro de eventos y retira únicamente el selector de acreditación. Una consulta puede informar el estado y la causa calculados antes de que una escritura observe y registre ese evento. El operador revoca antes de introducir cambios externos, usa una revisión operativa nueva y vuelve a evaluar. Para restaurar, cotejar revocaciones con el registro externo y emitir de nuevo antes de habilitar escrituras. Reevaluar al incorporar M05/M06.

El PUT con efecto verifica sesión, permiso, titularidad, ámbito, revisión y acreditación en BEGIN IMMEDIATE, que serializa la revocación y el efecto SQLite. Cobertura insuficiente devuelve 409 compromisos_no_acreditados sin mutar historia o selector. Una repetición exacta con la revisión esperada conserva el no-op. Esta autoridad no habilita desactivar recursos activos M03.

## Contrato REST R1 ratificado en alcance

`P = /api/v1/propietario/establecimientos/{establecimientoId}` y `R = P/recursos/{recursoId}`. IDs de ruta `^[A-Za-z0-9_-]{1,64}$`. Todas las operaciones son privadas: cookie M01, rol efectivo propietario, titularidad acreditada y permiso efectivo. Las escrituras requieren Origin HTTPS exacto. Sin Bearer demo ni identidad suministrada como autoridad.

| Operación | Entrada | Éxito |
|---|---|---|
| GET `P/horarios-atencion` | Sin cuerpo ni query | 200 `{establecimientoId,referenciaTemporal,estadoHorario,dias,estadoVigenciaUltima,revisionVigente,revisionHorario?,vigenteDesde?}`. `revisionHorario`, `vigenteDesde` y `dias` describen la última programación registrada. `revisionVigente` identifica la aplicable hoy o es null. `estadoVigenciaUltima` distingue `sin_programacion`, `pendiente` y `vigente`. |
| PUT `P/horarios-atencion` | JSON cerrado `{revisionEsperada,vigenteDesde,dias}`. `null` exige primera configuración; un ID opaco exige la última registrada. Vigencia de primera configuración hoy o futura bajo la guarda. Cambios de programación vigente con fecha futura. | 201 al crear, con `Location` de GET; 200 al corregir o repetir exactamente la última programación autorizada. Devuelve DTO de horario y `cambioAplicado`. |
| GET `R/bloques?fecha=YYYY-MM-DD` | Una fecha de inicio, sin cuerpo | 200 `{establecimientoId,recursoId,fecha,referenciaTemporal,estadoConfiguracion,bloques,revisionesHorario,motivo?}`. Cada bloque contiene `{bloqueId,inicio:{fecha,hora},fin:{fecha,hora}}` en orden de inicio. `revisionesHorario` lista `{revisionHorario,vigenteDesde}` aplicables, sin duplicados. |

`referenciaTemporal` solo admite `America/Lima`. Fecha gregoriana estricta YYYY-MM-DD, años 0001–9999; horas HH:00 de 00:00 a 23:00. IDs de revisión opacos de 1–64 caracteres canónicos. `dias` contiene exactamente siete objetos cerrados `{diaSemana,intervalos}`, ISO 1–7 sin duplicados. Cada intervalo cerrado contiene `{horaApertura,horaCierre,diaSiguiente}`; el flag es booleano y el intervalo es positivo e inferior a 24 horas. La semana se ordena por día y apertura. Array de intervalos vacío significa cierre para los turnos que **inician** ese día; arrastres válidos se conservan. Máximo 64 KiB en PUT, contado en bytes de cuerpo, incluyendo transferencia por chunks. Una sola fecha por consulta. Carece de límite comercial de antelación.

`estadoHorario` es `ausente` o `registrado`. Ausente devuelve `dias:[]`, estado de vigencia `sin_programacion`, `revisionVigente:null` y omite revisión y fecha de la última. Registrado incluye estos campos. La vigencia se decide con fecha civil de un reloj controlable, separada del orden de registro. `estadoConfiguracion` es `generada` (lista con tramos), `cerrada` (configuración válida sin tramos tras considerar arrastres) o `indeterminada` (lista vacía y motivo obligatorio: `horario_ausente`, `sin_revision_aplicable` o `procedencia_no_acreditada`). Motivo solo aparece en estado indeterminado. Corrupción estructural o fallo de snapshot devuelve 503; nunca se representan como ausencia o cerrado.

Respuestas JSON UTF-8 con `Cache-Control: no-store`. Error cerrado `{error,mensaje}`, códigos por familia:

| HTTP | Código y condición |
|---|---|
| 400 | `solicitud_invalida`: IDs, query, fecha, JSON, semana, horas, solapamiento interno o campos fuera de contrato. |
| 401 | `no_autenticado` con `WWW-Authenticate: Session realm="UrbanPulse"`. |
| 403 | `acceso_denegado`: rol, permiso u origen insuficiente. |
| 404 | `no_encontrado`: ausencia o acceso no acreditado de ficha o par, mismo cuerpo. |
| 405 | `metodo_no_permitido` con `Allow: GET, PUT` en horario y `Allow: GET` en bloques. |
| 409 | `establecimiento_retirado`, `modalidad_incompatible`, `revision_desactualizada`, `configuracion_ya_registrada`, `vigencia_invalida`, `solapamiento_entre_vigencias` o `compromisos_no_acreditados` por autoridad, cobertura o conciliación insuficiente, incluidos compromisos externos pertinentes. |
| 413 / 415 | `solicitud_demasiado_grande` / `tipo_contenido_no_admitido`. |
| 503 | `servicio_no_disponible`: fallo de almacenamiento, integridad o snapshot, sin detalles internos. |

En PUT: sesión/rol/permiso y origen, identificación y titularidad, estado y modalidad, cuerpo, revisión y guardas de efecto. Revalidar autorizaciones y precondiciones sujetas a carrera en la transacción. OpenAPI y Swagger añadirán exclusivamente estas tres operaciones: 21/22 según autorregistro deshabilitado/habilitado, con las 18/19 operaciones base preservadas. Sin POST manual, excepciones, bloqueos, agenda pública ni M05+ en R1.


### División recomendada R1/R2/R3

| Fase | Alcance y prerrequisito |
|---|---|
| R1 | Horario semanal de ficha, revisiones con guardas y vista previa privada para gras. M02 conserva su proyección pública. |
| R2 | Agenda pública de cancha publicada y activa, tras ratificar visibilidad transversal con M02/M03 y fuentes de ocupación y espacio. Mostrar todo bloque generado de un horario acreditado: `libre` solo con suficiencia positiva, `reservado` por reserva confirmada inequívoca, `bloqueado` por restricción autoritativa, `impedido` por incompatibilidad concluyente, `indeterminado` por evidencia insuficiente. Solo `libre` sería seleccionable en UI, sin garantía. Si falta horario, distinguir su ausencia del cierre. Con horario conocido y ocupación no determinable, mostrar todos los bloques generados como indeterminados. La primera publicación requiere un contrato de degradación explícito. |
| R3 | Evaluar karaoke con extremos completos, duración y granularidad propias. Evaluar actualización de agenda después de disponer de REST público acreditado. Mantener el alcance de ADR-013: invalidación posterior al commit, relectura, sin datos privados ni garantía. Salón y recreo esperan M06 y DF-02. |

Bloqueos operativos por mantenimiento: proponer un incremento complementario de R2, sujeto a permiso de propietario, motivo, vigencia, autoridad, revisión y protección de compromisos. Deben proyectarse encima de bloques generados y conservarlos visibles no seleccionables. Fuera de horario significa que no se genera bloque; el cierre explícito es configuración, y una incompatibilidad espacial acreditada se evalúa aparte. Una excepción de horario por fecha, si se ratifica, cambia las ventanas generadoras y atraviesa las guardas; no se representa como bloqueo sobre un bloque inexistente.

La selección de horas contiguas se recomienda para futura decisión M05. Priorizar tramos del mismo recurso sin huecos, verificar elegibilidad y evidencia conjunta y, cuando proceda, aplicar confirmación atómica del periodo completo. `seleccionado` pertenece exclusivamente al estado UI. La consulta no es reserva. PC-05/N04 y compatibilidad espacial de PC-04 mantienen sus pendientes.

## Risks / Trade-offs

El modelo evita programación diaria y permite reconstruir historial, con la obligación de conservar revisiones referenciadas. Hasta acreditar aislamiento o cobertura, se mantiene el 409 para configuraciones nuevas o correcciones con efecto. El paso público requiere una decisión transversal y una fuente de evidencia que distinga ausencia acreditada de ausencia de información. La duración fija es específica de gras sintético.
