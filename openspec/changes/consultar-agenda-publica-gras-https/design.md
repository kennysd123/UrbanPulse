# Diseño ratificado · Agenda pública de gras HTTPS R2

## Context

La base `8f21bea21258d1a5ef73c3123a2861a6b071a546` integra M01–M03 y M04-R1 con SQLite v4 y 21/22 operaciones HTTPS. El repositorio HTTPS de M02 filtra fichas publicadas y entrega `recursos: []`. El DTO público existente acepta `recursoId`, `nombre`, `modalidad`, `capacidadReferencial?` y `tarifaReferencial?`. M03 conserva relación con ficha, modalidad, actividad y datos referenciales. R1 ya ofrece un generador puro con semana ISO, revisión aplicable por fecha, arrastre de la víspera e ID `g1.<recursoId>.<YYYY-MM-DD>.<HH>`. Su historial SQLite y la procedencia local son fuentes de configuración. [Base de R1](../../specs/gestion-operativa-disponibilidad/spec.md) · [M02](../../specs/gestion-operativa-establecimientos/spec.md) · [M03](../../specs/gestion-operativa-recursos/spec.md)

RN-02, RF03 y el corte ratificado de R1 respaldan la jornada completa de gras. PC-04 permite usar la semántica temporal vigente y deja pendientes relaciones espaciales no acreditadas. RN-12/13 y N04 obligan a revalidar en confirmación y a evitar incompatibles bajo concurrencia. PC-05 sigue pendiente. La agenda R3 histórica usa testigos sintéticos y un contrato bajo `/api/v1/demo`, con duraciones variables. Su distinción entre fallo técnico, contradicción, impedimento e insuficiencia orienta R2. Sus muestras, adaptadores y acreditaciones siguen en demo. [RN y PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) · [Confirmación N04](../../specs/confirmacion-consistente/spec.md) · [D2–D6](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) · [Agenda demo](../../specs/agenda-publica-cancha-r3/spec.md)

## Goals / Non-Goals

- Publicar una proyección compatible del inventario de gras activo y una consulta por recurso y fecha. Conservar cada bloque configurado, aunque su disponibilidad sea indeterminada.
- Mantener el monolito modular y sus cuatro capas. Conservar contratos privados R1, demo, comportamiento de M03 y autorregistro deshabilitado por defecto.
- Dejar fuera de este incremento UI-C04, frontend, bloques manuales, mantenimiento operativo, R3 karaoke, tiempo real, reservas, retenciones y pagos. DF-KARAOKE-01 permanece pendiente de ratificación.

## Decisions

### D01 · Alternativas de entrega y alcance recomendado

| Alternativa | Consecuencia |
|---|---|
| Ficha y agenda configurada con degradación cerrada | Ratificada. En la composición inicial se emite `indeterminado` para todos los bloques generados. Mantiene utilidad informativa sin depender de M05. |
| Añadir un piloto de disponibilidad con evidencia positiva | Exige ratificar autoridad independiente, universo y evidencia operativa, vigencia, revocación y responsabilidad por fuente. OBS01 por sí sola resulta insuficiente. Alcance posterior sujeto a ratificación. |
| Esperar una agenda con fuentes M05 y restricciones operativas | Permite clasificación más rica una vez acreditada la cobertura. Retrasa innecesariamente la publicación de la configuración. |

La semántica de los cinco estados está ratificada. El esquema reserva los cinco valores y la composición inicial solo emite `indeterminado`. Las otras ramas quedan especificadas para una incorporación posterior. Cualquier fuente real necesita autorización particular y una estrategia verificable.

### D02 · Proyección en la ficha existente

Modificar el resultado de `GET /api/v1/establecimientos/{establecimientoId}`, dentro de `establecimiento.recursos`. Mantener método, ruta, envolvente, esquema de elementos, resultados neutrales y orden determinista por ID. La ficha publicada de categoría cancha proyecta exclusivamente sus recursos activos `gras_sintetico`. Un recurso previamente creado en v3 puede ser visible como inventario si pasa las guardas de M02/M03. La visibilidad del recurso es independiente de la acreditación de su horario.

La composición solo proyecta `recursoId`, `nombre` y `modalidad`. Los campos opcionales `capacidadReferencial` y `tarifaReferencial` permanecen en el DTO y se omiten de la respuesta: la activación del recurso carece de una política acreditada para exponerlos. La tarifa conserva concepto, monto en céntimos, moneda y criterio según el DTO existente. No fija un precio de reserva. Si la exposición de un campo opcional no se aprueba, se omite sin marcador inventado. No ampliar recursos de otras modalidades, catálogo paginado ni contactos. El resultado `[]` sigue válido ante falta comprobada de recursos elegibles. Un fallo de inventario responde 503, pues `[]` afirmaría ausencia.

La ficha existente satisface los selectores de establecimiento y cancha y evita un segundo endpoint para el inventario. La alternativa `GET /api/v1/establecimientos/{id}/canchas` aislaría el cambio para consumidores que dependan semánticamente de `[]`, con una solicitud adicional y **23/24** operaciones. B01. La ficha HTTPS conserva su envolvente y el tipo admite recursos no vacíos y los dos opcionales. PublicPlaceDetailPage no usa recursos para reservar o consultar demo. CourtAgendaPage y OwnerCalendarPage históricos consumen catalogPath demo, diferente de la ficha HTTPS. No editar frontend en R2 backend.

### D03 · Fronteras y consistencia

- M02 expone lectura pública de estado/categoría y compone su ficha a través de un puerto de inventario público definido en Aplicación. M03 implementa lectura por ID y colección por ficha, entrega solo vínculo, modalidad, actividad e información permitida. El coordinador de aplicación recibe ambos puertos. Ningún repositorio de módulo consulta directamente tablas ajenas para esta feature.
- Disponibilidad compone verificación M02/M03, lectura de su propio horario y procedencia, y generación pura R1. R2 no llama el controlador privado, no finge un principal y no duplica el generador. La raíz HTTPS compone las lecturas con una unidad SQLite de solo lectura, reusa la conexión transaccional y evita transacciones anidadas. La ficha y la agenda usan cada una su snapshot. Una visita posterior puede observar un estado más reciente.
- El snapshot de agenda incluye visibilidad, actividad, procedencia, revisiones y restricciones locales vigentes. Pruebas con dos conexiones deben demostrar una lectura íntegra anterior o posterior, incluso si cambian retiro, actividad o selector. Con futuras fuentes externas, cada puerto devuelve el corte y alcance acreditados. Un resultado externo debe corresponder al mismo corte lógico o permanecer indeterminado. No mantener transacciones SQLite abiertas esperando I/O de red.
- SQLite v4 ofrece tablas, índices y relaciones suficientes para la opción inicial. No materializar calendarios. Reusar lecturas por ficha/ID e historial en R1. Justificar cualquier índice futuro con plan de consulta y evidencia dirigida. No se propone v5, Redis para agendas ni RabbitMQ. Si existiera caché M02 más adelante, los cambios M03 requerirían su invalidación revisada bajo ADR-010/011. [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)

### D04 · Autoridad, suficiencia y precedencia ratificadas

OBS01 prueba la identidad y el esquema de la base, composición, procedencia interna, alcance y vigencia de una acreditación para proteger un PUT de horario. Su inventario y manifestaciones operativas sirven como antecedentes para identificar fuentes y verificar procedencia. Una acreditación vigente carece de mandato para afirmar disponibilidad pública a un corte, probar ocupaciones o descartar incompatibilidades para cada bloque. R2 consulta el historial y la procedencia de configuración, sin usar la decisión `autorizarEfecto` ni modificar acreditaciones. El vencimiento o revocación de OBS01 no borra programación persistida. Tampoco habilita desactivar recursos M03.

Para una futura afirmación positiva, se exige prueba de cobertura del bloque entero `[inicio, fin)`, incluso el tramo de medianoche, del recurso y de todos los espacios dependientes comprobados bajo PC-04. Vincular cada aportación a fuente, revisión, corte y vigencia, con universo de escritores e integraciones, proyección exhaustiva o exclusión explícitamente acreditada, y control de invalidación. Debe haber coherencia entre reservas confirmadas, restricciones operativas, relaciones espaciales y fuentes externas conciliadas. Retenciones se incorporan solo si su política llega a ratificarse y sus efectos quedan cubiertos. Sin prueba espacial, dos IDs distintos no implican independencia. Una tabla vacía o M05 ausente no acredita cobertura.

| Estado | Significado y evidencia | Ante faltantes o conflicto |
|---|---|---|
| `libre` | Compatibilidad concluyente a un corte. Todas las coberturas temporales, espaciales y de fuentes aplicables están acreditadas, vigentes y coherentes, sin impedimento. | Ante cualquier falta pertinente, `indeterminado`. |
| `reservado` | Impedimento comprobado y atribuible inequívocamente a reserva confirmada autenticada por la futura autoridad M05, con recurso, periodo y vínculo espacial aplicables. | Una afirmación de pago, solicitud o coordinación no basta. Si subsiste un impedimento acreditado sin atribución singular, `impedido`. |
| `bloqueado` | Impedimento comprobado y atribuible inequívocamente a restricción operativa vigente, autorizada y efectiva para ese ámbito. | Un cierre semanal no crea un bloque y una anotación sin autoridad deja `indeterminado`. |
| `impedido` | Incompatibilidad concluyente por una regla ratificada, o impedimento concluyente con varias atribuciones acreditadas o sin categoría singular sustentada. | Fuentes incompletas ajenas al hecho probado no lo deshacen. Una contradicción pertinente sobre su fundamento produce `indeterminado`. |
| `indeterminado` | Falta de evidencia, cobertura parcial, vigencia insuficiente, cortes no comparables o contradicción pertinente legible. | Nunca reemplazar por `libre` ni confundir con cierre. Un fallo técnico estructural produce 503. |

Orden ratificado, derivado de D5 y de la atribución de AG-03 en demo. Validar entrada y visibilidad, cargar configuración, rechazar fallo técnico y separar contradicción pertinente o corte incoherente antes de evaluar cualquier conclusión. Con impedimento concluyente y evidencia suficiente para atribuir una sola categoría, usar `reservado` o `bloqueado`. Con causa genérica o atribuciones no singulares, usar `impedido`. Un faltante que cuestiona la validez del impedimento obliga a `indeterminado`. Solo la suficiencia completa sin impedimento llega a `libre`. No hay desempate por prioridad de reserva frente a mantenimiento. Aplicar esta precedencia al incorporar futuras fuentes ratificadas. La lectura es observacional y puede quedar obsoleta al responder. La confirmación futura revalida bajo PC-05/N04.

Contratos futuros de Aplicación propuestos, cada uno limitado al recurso, relaciones espaciales, extremos civiles y corte. M05 ofrece reservas confirmadas y, si se ratifican, retenciones por separado. Una capacidad posterior de restricciones ofrece bloqueos efectivos y evidencia de autoridad. Un puerto de relaciones aporta exclusividad o incompatibilidades verificadas. Fuentes externas se conectan solo mediante adaptadores conciliados con identidad y revisión. Las respuestas distinguen evidencias de efecto, cobertura acreditada, cobertura insuficiente y fallo técnico. R2 inicial puede representar la ausencia conocida de fuentes mediante configuración sin evaluador operativo, conservando la indeterminación. No crear adaptadores de resultado positivo constante ni usar fixtures como fuente real.

Un bloqueo de mantenimiento necesita una capability propia antes de escribir restricciones. Debe ratificar emisor, alcance, vigencia, revisiones, auditoría, concurrencia y protección de compromisos. Día cerrado es resultado de programación; un bloqueo operativo se superpone a bloques generados. No suprime los que se muestran al cliente.

### D05 · Contrato HTTP ratificado

`GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`, público mediante HTTPS, sin sesión. `recursoId` es el identificador global estable de M03, canónico `^[A-Za-z0-9_-]{1,64}$`, transmitido sin codificación equivalente. Una fecha civil gregoriana de cuatro dígitos, exacta y única, sin parámetros ajenos, cuerpo ni campos de identidad. Las rutas sin coincidencia fuera de esta operación siguen el enrutamiento normal. Las fechas civiles se interpretan en `America/Lima`. No se propone horizonte comercial arbitrario. Si una jornada extrema requiere un fin civil fuera del rango del DTO, responde 503 sin truncar ni fabricar extremos. El pasado consultable carece de elegibilidad de reserva.

| HTTP | Resultado |
|---|---|
| 200 | Agenda pública con DTO saneado, incluso sin bloques. |
| 400 | `solicitud_invalida` para ID, fecha o query no canónicos, repetidos o ajenos, o cuerpo declarado mediante Content-Length positivo o Transfer-Encoding en GET. |
| 404 | `cancha_no_encontrada` indistinguible para inexistencia, inactividad, ficha no publicada, vínculo ausente o categoría/modalidad fuera de alcance. La agenda HTTPS acota así su superficie. La demo conserva su 400 histórico para ciertas modalidades publicadas. |
| 405 | `metodo_no_permitido` y `Allow: GET`. HEAD sin cuerpo. |
| 503 | `servicio_no_disponible` ante fallo de lectura, corrupción o imposibilidad de conformar el snapshot; sin lista parcial. |

Respuesta JSON UTF-8 con objetos cerrados y `Cache-Control: no-store` para agenda y ficha, incluso en errores. No usar respuestas condicionales ni ETag para reutilizar disponibilidad posterior al corte. El DTO distingue estructura válida y falta semántica.

| Campo | Tipo y regla |
|---|---|
| `establecimientoId`, `recursoId` | Identificadores públicos, obligatorios. |
| `fecha`, `referenciaTemporal` | Fecha solicitada YYYY-MM-DD y literal `America/Lima`. |
| `consultadaEn` | Date-time RFC 3339 UTC, instante del snapshot obtenido del reloj de aplicación. |
| `estadoConfiguracion` | `generada` con 1–24 bloques ordenados, `cerrada` con []; `indeterminada` con [] y `motivoConfiguracion`. |
| `motivoConfiguracion` | Solo para `indeterminada`; enum `horario_ausente`, `sin_revision_aplicable`, `procedencia_no_acreditada`. |
| `bloques[]` | Objetos cerrados con `bloqueId`, `inicio: {fecha,hora}`, `fin: {fecha,hora}` y `estadoDisponibilidad`. HH:00; cada bloque indivisible de 60 minutos. |
| `estadoDisponibilidad` | Enum de los cinco valores de D04 con degradación inicial descrita en D01. |

El bloqueId usa la clave estable de R1 y representa un identificador público derivado del recurso y comienzo civil, no una fila privada ni ID de revisión. Los bloques de arrastre se listan por fecha civil de inicio, preservando revisión del día de apertura. Un día sin intervalos propios puede tener arrastre. No devolver revisiones privadas, propietarios, clientes, pagos, textos libres ni acreditaciones. Consultar no crea compromisos ni garantiza disponibilidad posterior. Estado, nombres y datos referenciales proceden de ficha/recurso cuando corresponda. La agenda no duplica tarifa ni ubicación.

Ejemplos OpenAPI a preparar en Apply: jornada 07:00–23:00 con 16 bloques indeterminados, jornada cerrada, horario ausente, cruce 23:00–00:00 con fin al día siguiente y errores 400/404/405/503. Esquemas `oneOf` para configuración, extremos e identificadores cerrados, operación pública `security: []`, sin requestBody. Contar métodos, no rutas. La ficha cambia documentación y ejemplos, sin añadir operación; agenda agrega una, total propuesto 22/23. Preservar equivalencia estructural del resto de rutas y esquemas HTTPS, y conservar Swagger y contratos demo.

### D06 · UI-C04 y ratificación

Se leyó el README e inspeccionó UI-C04 V2 escritorio del ZIP cuyo contenido local se denomina `UrbanPulse-UIUX-V1-Complemento-M04.zip`, SHA-256 `ec11f1067811df8d66f4ce3b6a030e017ca64ceee004533fab53525dd72944f1`. La captura muestra selectores de ficha, cancha y fecha, 16 celdas con extremos y estados, tarifa por confirmar y reserva deshabilitada. El contrato cubre esos datos de consulta. Sus colores y estados son ilustrativos. No se adopta una tarificación de reserva ni se cambia frontend.

## Risks / Trade-offs

- La publicación de inventario y horario aplica los campos y guardas ratificados. Los recursos anteriores a v4 pueden verse en ficha elegible, con agenda indeterminada si no se acredita procedencia.
- La proyección en la ficha es compatible en forma. La UI HTTPS vigente aún no muestra la lista; UI-C04 tiene un cambio separado.
- Una agenda con todos los bloques indeterminados puede ser menos útil para decidir un horario. Es la degradación coherente con las fuentes disponibles. Documentar esta limitación y mantener PC-05 abierto.
