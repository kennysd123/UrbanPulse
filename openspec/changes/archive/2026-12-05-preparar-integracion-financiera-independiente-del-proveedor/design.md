# Design

## Context

M08-R1 fija obligación, importe y receptor, abre el intento con una guarda de unicidad y aplica una sola vez desde evidencia acreditada. En `backend/src/pagos/aplicacion/gestion-pagos.ts`, `recuperar` ya consulta fuera de la transacción y vuelve a autorizar antes de persistir. `ProveedorPagos` declara `iniciar`, `consultar` y `verificarNotificacion`. El producto todavía carece de despacho montado, recepción HTTP financiera y DDL operativo de M08. Los nuevos contratos se añaden alrededor de esas operaciones para preservar sus guardas.

En el laboratorio, el OAuth y la lectura de perfil devolvieron HTTP 200 y coincidencia de vendedor A en Perú. El intercambio solicitó modo de prueba y la respuesta omitió `live_mode`. Identidad sintética acreditada y ambiente financiero no acreditado son hechos compatibles. No hubo dos receptores vinculados ni ejecución de SB02–SB12. No se adopta ninguna inferencia sobre Orders, Preferences, idempotencia remota o Yape. El handoff saneado queda fuera de Git.

## Goals / Non-Goals

**Goals**

- Probar de extremo a extremo interno el ciclo de autorización, preparación, despacho, consulta, conciliación y aplicación sobre SQLite temporal. Aislar los contratos del proveedor de los casos de negocio.
- Conservar DF-M08 ya ratificadas y los invariantes R1. Verificar recuperabilidad bajo interrupción, no duplicación local y tratamiento explícito de la incertidumbre.

**Non-Goals**

- Activación de cobros, callbacks, OAuth, firmas concretas, SDK, secretos, DDL operativo, nueva versión SQLite, cron, cola, reserva, retención o frontend. La capa de Presentación y OpenAPI mantienen la interfaz existente. Ningún actor de producto puede alcanzar el simulador ni aplicar sus resultados.

## Decisions

### Puerto interno y frontera experimental

| Contrato candidato | Entrada y salida |
| --- | --- |
| Preparar despacho | Identidad/rol efectivo, derecho sobre operación R1, intento existente, asociación versionada del receptor y clave del comando. Devuelve referencia opaca estable y decisión de elegibilidad. Usa obligaciones ya fijadas, sin aceptar importes del cliente ni recalcular tarifas. |
| Iniciar en proveedor | Recibe correlación, versión del vínculo, receptor, entorno, importe PEN y clave remota ya persistida. Devuelve como máximo un rastro de comunicación o una observación, que puede ser pendiente o incierta. Identificadores externos de sesión y pago son distintos cuando existen. Un rastro de sesión no es verificación financiera. |
| Consultar y normalizar | Consulta al adaptador autorizado del mismo vínculo y entorno. Devuelve evidencia acreditada, pendiente, incierto o indisponible. Contrasta intento, operación, correlación, receptor, importe, moneda y estado. Puede conservar discrepancias como incidencias, sin convertirlas en aprobación. |
| Autenticar señal | Una notificación entra como dato no confiable. El único doble en R2A acredita autenticidad por resultado del verificador de pruebas, separado del contenido. Una señal aceptada permite reconsultar. Ni la señal ni una bandera declarada por su emisor autorizan aplicar. |

La capa de Dominio sigue pura. Aplicación coordina la unidad de trabajo, las autorizaciones y los puertos. Infraestructura añade almacenamiento modular temporal para metadatos nuevos si es necesario y reusa `RepositorioPagosSql`. Un arnés bajo `backend/test-m08` compone el doble determinista, con casos parametrizados por intento y controles de barrera para reproducir carreras. Sus resultados siguen etiquetados como experimentales. Separar credenciales y DTO del eventual proveedor. Un checkout alojado futuro puede necesitar devolver una URL autorizada mediante un contrato propio; el núcleo actual no requiere esa salida pública.

### Identidad, vínculo y observación del ambiente

La identidad del actor propietario se acredita por la autoridad de UrbanPulse. La asociación de prueba describe proveedor, identidad remota, entorno esperado, versión y vínculo con el propietario. Mantener por separado consentimiento, disponibilidad de acceso, identidad remota observada, identidad sintética, acreditación del ambiente financiero, autorización para operar y revocación. El doble representa esas señales con datos sintéticos y pruebas tanto positivas como negativas. Un token disponible, su prefijo o una etiqueta de cuenta de prueba dejan el ambiente sin acreditar en ausencia de evidencia autoritativa.

Para permitir un despacho del arnés, comprobar autorización vigente, coincidencia del receptor, perfil experimental y evidencia del ambiente experimental del arnés. Antes de adquirir la guardia de despacho, una revocación o cambio de versión obliga a detenerlo. Una revocación posterior al paso de control puede coexistir con una comunicación en vuelo. Bloquear nuevas operaciones y conservar la versión histórica, el vínculo y la investigación del intento. La resolución histórica autorizada espera evidencia del mismo vendedor y entorno o queda pendiente. Un vínculo renovado jamás reasigna la obligación ni sustituye el receptor de una operación incierta.

### Despacho, interrupción y conciliación

| Paso | Frontera y comportamiento |
| --- | --- |
| Preparado | Usar el intento de R1 y su guarda de un único intento con posible efecto. Una unidad de trabajo adquiere el derecho de despacho para ese intento, fija correlación y clave remota, e inscribe un único marcador durable de emisión posible. Las solicitudes concurrentes ven el mismo estado y no despachan de nuevo. |
| Después del commit | Solo la adquisición ganadora invoca el adaptador, sin transacción SQLite abierta. La confirmación de recepción, si llega, se persiste con historial. Un fallo anterior al commit equivale a no adquirir la guarda. Tras el commit, una interrupción admite tanto que la llamada ocurrió como que aún no ocurrió. |
| Respuesta perdida o indisponible | Ante la ambigüedad, conservar el marcador del mismo intento y entrar a recuperación. Las consultas usan el mismo vínculo, IDs conocidos y correlación. Un resultado vacío, timeout o error técnico deja el caso recuperable. Este corte propone **consulta sin reenvío automático** después de adquirir la guarda. |
| Resultado validado | Volver a verificar correlación y contexto autorizado y usar `acreditar`, `recuperar` y `aplicar` de R1 o sus mismas invariantes. Un replay devuelve el resultado durable. Una nueva consulta deliberada tiene su propia identidad de comando y conserva el mismo intento. Solo un rechazo definitivo acreditado y las guardas previas permiten un nuevo intento. |
| Aprobado tardío o contradictorio | Conservar el hecho acreditado, vincular la incidencia y dejar visible la necesidad de conciliación. Una contradicción no sobrescribe el hecho previo ni aplica dos veces. El doble puede representar dos confirmaciones externas distintas, registrando diferencia entre dos resultados remotos y una sola aplicación local. Cualquier aplicación en R2A va a un destino sintético autorizado. |

Alternativas de despacho. Un reenvío automático con la misma clave podría recuperar disponibilidad cuando exista garantía remota acreditada por proveedor, endpoint, cuenta y ventana. Se difiere porque en este corte esa garantía no está validada. Usar solo consulta puede dejar casos abiertos durante más tiempo, incluso cuando el proceso murió antes de enviar. La hipótesis elegida conserva el rastro sin autorizar otra emisión. La activación futura de workers, mecanismos de entrega confiable o programación queda fuera del cambio.

Para señales del arnés, verificar primero la autenticidad y reconsultar fuera de SQLite. Persistir deduplicación e incidencia junto con el resultado normalizado si procede. Cuando la consulta quede incierta, el mismo recurso seguirá siendo recuperable. Eventual reentrega se contrasta con identidad de evento y pago externo. Aprovechar restricciones de R1 sobre pago, obligación y aplicación. No se amplía el alcance de Redis/RabbitMQ de ADR-010/011.

### CF01, CF02, M05, M06 y DevOps

| Área | Contrato o archivos compartidos | Frontera de R2A |
| --- | --- | --- |
| SQLite y OBS01 | `backend/src/piloto/infraestructura/base-https.ts`, `backend/src/disponibilidad/infraestructura/autoridad-piloto-m04.ts`, `autoridad-cf01.ts`, `politica-operativa-piloto.ts`, `backend/src/app-acreditaciones-m04.ts` | SQLite operativa v5. Ensayar sobre copias temporales con el mismo criterio de `backend/test-m08/compatibilidad-cf01.test.ts`. Preservar la base original, las marcas, `application_id`, `user_version`, esquemas y escritores. La huella de una composición futura se verifica y reacredita según el protocolo antes de habilitar escrituras. Ninguna versión global se reserva. |
| Condiciones y versión | `backend/src/reservas/aplicacion/`, `backend/src/disponibilidad/aplicacion/`, `backend/src/pagos/aplicacion/puertos.ts` | CF02/M05 conservan autoridad sobre oferta, tarifa, disponibilidad, retención y expiración. M06 acredita cotización aceptada de eventos. Proponer referencia opaca con versión y correlación con la obligación existente. Retención vencida o pérdida de disponibilidad no borra pago aprobado ni crea otra obligación. El resultado queda conciliable y la confirmación sigue a cargo de M05 con PC-05/N04 pendiente. Solo fixtures de autoridad en R2A. |
| HTTPS y OpenAPI | `backend/src/app-usuarios.ts`, `backend/src/app-demo-establecimientos.ts`, `backend/src/usuarios/presentacion/swagger-usuarios.ts`, `backend/src/disponibilidad/presentacion/openapi-cf01.ts` | Cero endpoints nuevos porque preparación y confirmación experimental se ejercen por puertos internos. Comparar OpenAPI y Swagger de HTTPS/demo con la base y preservar P16/P18. Todo endpoint futuro requiere contrato, registro y prueba de documentación. |
| Configuración y dependencias | `backend/package.json`, lockfiles, `backend/tsconfig.json`, `backend/scripts/run-tests.mjs`, `scripts/test-cf01-m08-r1.ps1`, `.github/workflows/ci.yml`, `Dockerfile`, `fly.toml` | Reusar suite local con SQLite temporal y sin secretos/servicios de proveedor. Mantener CI, runtime y dependencias. Las futuras pruebas remotas deberán ir en un carril segregado, con autorización, entorno y credenciales controladas. El laboratorio Windows, DPAPI y ngrok no forman parte de la composición. |

Inventario previsto de escrituras en Apply: `backend/src/pagos/aplicacion/puertos.ts` y `gestion-pagos.ts`, los archivos de Dominio/Infraestructura de M08 estrictamente necesarios para vínculo y despacho, y pruebas/fixtures en `backend/test-m08/`. Ubicaciones candidatas, sin firmas ni carpetas obligatorias. Las demás rutas de la tabla son superficies de coordinación y regresión. Si cambia esa delimitación, volver a revisión antes de intervenir otro frente.

### Matriz de verificación y trazabilidad

| Requisito | Trazabilidad | Prueba local de R2A | Puerta externa |
| --- | --- | --- | --- |
| Preparación del despacho financiero | RF11, N06/N07 | Clave igual y contenido igual o distinto, concurrencia con conexiones independientes, versión y total inmutables, sin duplicar obligación | SB02, SB07–SB09 para comportamiento real |
| Elegibilidad del vínculo de receptor | RF11/RF18, N05/N07 | Identidad sintética sin ambiente, credencial sin autorización, receptor incorrecto, revocación previa y durante un intento | SB01, SB02, SB10 |
| Recuperación de despacho incierto | RF11/RF19, N06/N08 | Fallos antes y después del commit, timeout con/sin efecto simulado, reapertura, búsqueda vacía, rechazo definitivo y bloqueo de despacho nuevo | SB07–SB09 |
| Notificación y verificación independiente | RF18/RF19, N05/N06/N08 | Señal inválida, reconsulta e importe/moneda/receptor incongruentes, mismo evento y eventos distintos, resultado tardío contradictorio | SB05–SB06, SB10–SB12 |
| Simulación aislada y aplicación separada | RF12/RF19, N03/N04/N08 | Pendiente, aprobación, rechazo, indisponibilidad, contención por aplicación, aprobación sin disponibilidad o aceptación, ausencia de montaje y red del proveedor | SB03–SB04, SB11–SB12 y confirmación operativa posterior N04 S08/S09 |

## Risks / Trade-offs

- **Dos cobros remotos.** La unicidad SQLite restringe el efecto local. Para futuro proveedor se requiere acreditar reuso de sesión, deduplicación del cargo, búsqueda y recuperación, incluyendo ventana y alcance de clave.
- **Evidencia de ambiente incompleta.** El resultado observado en SB01 mantiene cerradas B y D. Antes de cualquier R2B se requiere evidencia autoritativa de ambiente financiero, dos vendedores vinculados, checkout y receptor acreditados y autorización independiente. La identidad o un 200 aislados carecen de esa fuerza.
- **Contradicción con planificación.** El plan maestro vigente condiciona M08-R2 a proveedor/receptor y mantiene pendiente el DDL operativo. La división R2A/R2B se propone para aislar diseño implementable sin proveedor y conservar toda la condición en R2B. Los textos consolidados no se sustituyen en Propose.
- **Evidencia CI y despliegue.** El GET público a `/healthz` devolvió HTTP 200 y estado ok el 05/12/2026. GitHub reportó el run 47536168615 exitoso para el ancestro `b8c213a` y ninguna ejecución `push` para el HEAD local `af1ad6c` en la consulta realizada. El handoff integrado acredita verificación local, con alcance propio. Salud pública y CI previo carecen de evidencia sobre M08-R2A. [Run publicado](https://github.com/kennysd123/UrbanPulse/actions/runs/47536168615) · [Salud de la demo](https://urbanpulse-demo.fly.dev/healthz).

## Incorporación futura del adaptador real

La futura revisión debe acreditar Checkout Pro y la variante efectiva del contrato de creación y consulta para Perú, así como el receptor por operación en Split 1:1. Los campos observados en el perfil y en OAuth sirven para separar identidad, consentimiento y ambiente dentro del adaptador. La omisión de `live_mode` conserva la clasificación incierta. No hay payload verificado de creación de pagos u órdenes en la transferencia.

Antes de una integración real, acreditar el ambiente y vincular ambos vendedores (SB01–SB02), validar el checkout y los medios efectivos, incluido Yape cuando corresponda (SB03–SB04), verificar autenticación y reentrega de notificaciones (SB05–SB06) y demostrar recuperación, búsqueda y deduplicación por endpoint y cuenta (SB07–SB09). Acreditar además recuperación y consulta histórica con renovación o revocación según corresponda (SB10), devoluciones y conciliación de liquidación (SB11–SB12). El mapeo orienta la futura revisión y mantiene los casos sandbox en su expediente original. El diseño de negocio, la activación y la integración remota requieren sus propias autorizaciones.

## Open Questions

Ratificar para Apply la regla conservadora de **una emisión autorizada local por intento y solo consulta tras ambigüedad**, incluida la retención del caso cuando el proceso cayó entre commit y envío. Ratificar también el alcance **solo arnés y DDL temporal** y que los contratos de receptor se prueben con clasificación de ambiente independiente, sin elegir almacenamiento de credenciales ni versión operativa. Son decisiones candidatas de este corte. La incorporación real y la coordinación de condiciones operativas quedan sujetas a otro expediente y evidencia.
