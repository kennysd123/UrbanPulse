# Design

## Context

| Módulo/superficie | Evidencia de la base integrada | Consecuencia |
| --- | --- | --- |
| M01 Usuarios | Acceso y sesión HTTPS, roles y guardas. El demo tiene acreditación separada | Reutilizar principal efectivo de M01. PC-11 sigue abierto fuera del piloto |
| M02 Establecimientos / M03 Recursos | Titularidad, publicación, recursos propios y tarifa referencial en céntimos | Una tarifa publicada no acredita presupuesto, política de adelanto ni vínculo financiero del receptor |
| M04 Disponibilidad | Horarios privados versionados, agenda HTTPS informativa con bloques indeterminados y no reservables, demo separado | Ningún estado financiero convierte un horario en disponible |
| M05 Reservas | Selección multibloque y adquisición experimental, SQLite en fixtures, sin rutas operativas. También precondición temporal de evento | Reutilizar los límites y la evidencia del ensayo. No usar sus filas como reservas, retenciones o autoridad de inicio |
| M06 Solicitudes | Registro y lectura demo, casos contextuales por propietario. Aceptación contractual versionada operativa pendiente | Ninguna solicitud demo puede originar un cobro |
| M08 Pagos | Sin directorio del módulo ejecutable, tablas propias, pasarela ni rutas en backend del commit. RF, DP, RN, ADR-012 y N05–N10 establecen reglas y objetivos | Crear núcleo interno sin duplicar funciones de M05/M06 |
| HTTPS / demo | HTTPS en `backend/src/app-usuarios.ts`, Swagger por configuración y SQLite piloto. Demo en `backend/src/app-demo-establecimientos.ts`, base y fábrica OpenAPI separadas | Cero rutas M08 en ambos perfiles. El handoff acredita 22/23 operaciones HTTPS según el perfil. Volver a comparar en Apply |

## Goals / Non-Goals

- **Objetivos.** Contrato interno durable con aritmética comprobable, autorizaciones explícitas, efectos locales transaccionales y fronteras reutilizables. Ejecutarlo en pruebas de aplicación e integración relacional con bases temporales.
- **Fuera de R1.** Cobro, conexión de vendedores, webhooks, endpoints, retención, reserva efectiva, UI, reembolso, contracargo, recepción manual y resolución productiva de conciliación. Sin activar DDL financiero en bases operativas durante este corte.

## Decisions

### Autoridades y composición

- **Dominio.** Dinero, condiciones fijadas, obligación, operación, intento, evidencia normalizada y aplicación. Sin HTTP, SQLite ni SDK.
- **Aplicación.** Casos de uso, autorización, políticas monetarias, repositorios, reloj, unidad de trabajo y puertos de autoridades/proveedor.
- **Infraestructura.** SQL privado de M08 y adaptadores de composición. Los dobles se importan exclusivamente desde pruebas. La composición válida de R1 es interna de prueba y falla cerrada ante falta de autoridad.
- **Presentación.** Punto reservado para adaptación futura a REST y Swagger. Ningún registro HTTP en R1.

M05 acredita selección y condiciones de la reserva, M06 acredita versión y aceptación interna del evento, M04 evalúa disponibilidad, M01 acredita el actor y M02/M03 suministran titularidad y datos comerciales a la autoridad que arma el contexto. M08 acredita los hechos financieros. Un orquestador en Aplicación, compuesto en el backend, conectará puertos y compartirá la unidad de trabajo cuando el flujo R3 lo requiera. Los módulos no se consultan tablas privadas entre sí ni se importan en ambas direcciones. Una sola máquina financiera opera para las cuatro modalidades. Dividirla por modalidad duplicaría idempotencia y reglas de dinero.

### Contratos internos candidatos

| Operación | Entrada acreditada y salida | Guarda y fallos |
| --- | --- | --- |
| Fijar obligación y crear operación | Principal M01, referencia opaca de proceso emitida por M05/M06, versión esperada, opción disponible y clave. El puerto de contexto resuelve modalidad, cliente, propietario, recurso o espacio, versión de política/tarifa/aceptación, total y política. Devuelve IDs y copia económica inmutable | Titularidad, versión y aceptación cuando corresponda. Sin contexto o con principal ajeno, ningún efecto. La referencia del proceso funciona aun si Reserva nace en otro momento. La relación final queda en PC-02 |
| Abrir intento | Principal cliente, operación propia y clave. Devuelve intento durable y correlación backend | Un intento con posible efecto por operación. Un estado incierto bloquea un intento nuevo, incluso con otra clave. R1 no autoriza despacho |
| Consultar resumen / recuperar | Principal acreditado y operación, o comando autorizado con clave original. Devuelve importes fijados, estados y hechos resumidos | Cliente propio o propietario actualmente autorizado para ese contexto y receptor, con permisos validados por operación. No se concede acceso general a administrador. Sin autoridad o si es ajena, respuesta indistinguible de inexistente para consulta |
| Registrar resultado acreditado | Contexto de servicio reservado, intento y evidencia normalizada del adaptador. Devuelve resultado durable o incidencia | Valida autenticidad por el límite de confianza del adaptador, entorno, correlación, operación, estado, importe, PEN y receptor. Un DTO de navegador no acredita nada. Una discrepancia no habilita aplicación |
| Aplicar pago al sujeto | Contexto interno del orquestador autorizado, operación, pago verificado y destino correlacionado. Devuelve aplicación única o resultado original | Solo aprobado y verificado íntegramente. Un destino diferente o pago distinto contra obligación ya aplicada produce conflicto. En R1 se verifica con un consumidor de prueba. En R3 se exige una frontera común con la confirmación o un protocolo aprobado equivalente |

Puertos propuestos de proveedor. Iniciar con correlación e idempotencia estable, consultar por referencia enviada o ID del proveedor, y verificar una notificación contrastándola en backend. Distinguir respuesta definitiva, pendiente y obtención incierta. R2 define alcance de garantías por proveedor y añade conciliación/devolución con responsabilidades y evidencias propias. Persistir intención y clave antes de una futura llamada externa. Tras resultado incierto o caída, consultar primero. Reusar la misma referencia remota solo con una garantía acreditada de deduplicación; si falta evidencia, conservar la incertidumbre. Nunca mantener una transacción SQLite abierta durante I/O externo.

### Dinero y condiciones comerciales

Propuesta PC-06 para ratificar. Importes enteros exactos de 1 a 9 007 199 254 740 991 céntimos para un total o pago positivo. El límite es técnico de interoperabilidad numérica y no fija un precio comercial ni un límite de proveedor. Multiplicar con aritmética entera ampliada y validar insumos, suma de bloques y resultado antes de convertir o persistir. Rechazar tipos fraccionarios, negativos, divisas distintas de PEN, sumas o conversiones fuera de rango. Porcentajes como 1–10 000 puntos básicos. Redondear una sola vez al céntimo más próximo, mitad hacia arriba. Con total de 101 céntimos al 50 %, adelanto 51, pendiente contractual después de aplicarlo 50. Si el adelanto produce cero o supera el total, rechazar sin corregirlo. Propuesta de borde: permitir que el adelanto iguale el total y resulte saldo cero, manteniendo la opción elegida, sujeto a ratificación. PC-06 conserva pendiente su etiqueta y la revisión bruto/neto. Comisiones/liquidación no alteran el importe contractual.

Gras admite total obligatorio, adelanto obligatorio fijo o porcentual, o elección autorizada entre ambos. Fijar total, adelanto aplicable, modo, opción, importe requerido, PEN, cliente, propietario receptor y versión de condiciones al crear la operación. El modo total exclusivo no requiere adelanto. Si cambian tarifas o políticas, la operación existente conserva su copia. Una petición nueva sobre el mismo proceso requiere autoridad y versión según un contrato posterior. En R1 se rechaza sustituir una obligación existente para ese proceso. Mientras hay incertidumbre o aprobación no se inicia otro cobro. El catálogo nunca recalcula un historial. Antes de aplicación se muestra importe aplicado cero y no se presenta saldo como deuda de una reserva confirmada. Después de aplicación el pendiente contractual es total menos aplicado. RF20 conserva la recepción posterior separada.

DF-M05-01–06 se preservan según el expediente ratificado. M05 conserva la selección multibloque, los 600 segundos acotados a adquisición deliberada, las tarifas diurna/nocturna, los modos de adelanto, la exclusión espacial y las condiciones operativas del incremento propio. M08 recibe un total acreditado, sin tomar posesión de selección, reloj de retención, cálculo de tarifa ni reglas espaciales. En karaoke DF-KARAOKE-01 sigue pendiente, incluidas las alternativas sin anticipo o basadas en consumo. Si una modalidad no aporta obligación positiva ratificada, M08 rechaza el comando de pago. Ello deja intacto el flujo comercial pendiente. En salones y recreos el total y las condiciones deben provenir de la versión efectivamente aceptada dentro de UrbanPulse, con el espacio aplicable para recreos.

### Estados y efectos candidatos

| Hecho | Estados/transiciones admitidos en R1 |
| --- | --- |
| Operación | Identidad durable y copia económica estable. Su resumen proyecta estado de intento y aplicación por separado |
| Intento | `preparado → pendiente`, solo desde evidencia admitida. `preparado/pendiente → incierto` ante confirmación incompleta del resultado. `preparado/pendiente/incierto → aprobado_verificado o rechazado_verificado` con evidencia acreditada. Un duplicado conserva resultado e identidad. Observaciones tardías incompatibles se registran como incidencia y no degradan un terminal |
| Obligación | `pendiente_de_aplicacion → satisfecha_para_confirmar` con aplicación del importe requerido. Si se aplica adelanto puede quedar saldo positivo. Un rechazo definitivo acreditado permite evaluar un intento nuevo separado con nueva clave bajo la misma operación, si no hay otro activo ni una aprobación. Sin autoridad/estado ambiguo no se habilita ese nuevo intento |
| Aplicación | `sin_aplicar → aplicada`, una fila única por pago y obligación, asociada a destino acreditado. Transición separada de la aprobación y sin efecto directo sobre M05/M06 en R1 |
| Reserva / solicitud | Su estado pertenece a M05/M06. R3 exige conjuntamente disponibilidad válida bajo N04, pago requerido verificado y aplicado y aceptación interna en eventos. Si falta una guarda, conservar el pago aprobado y la situación para conciliación, sin inventar cancelación ni devolución |

Un intento preparado que todavía no se despachó y certificado como tal es distinguible del incierto. En R2, antes del I/O se registrará estado durable de despacho por resolver. Si llegan dos resultados autorizados incompatibles, preservar trazas y congelar nuevos efectos mientras se reconcilian. R1 no define resolución de terminal revertido, liquidación ni política de devolución.

### Persistencia, auditoría e idempotencia

| Entidad SQLite candidata | Restricciones e índices |
| --- | --- |
| `m08_obligaciones`, `m08_operaciones` | PK opacas, unicidad de proceso por tipo de autoridad e ID, una operación R1 por obligación, condiciones inmutables, moneda, comprobaciones de entero/rango y coherencia de opción/importe. Índices de consulta por cliente y por propietario/receptor más fecha e ID |
| `m08_intentos` | FK interna, índice único parcial por operación para estados preparados, pendientes, inciertos o aprobados. Referencia backend única y referencia externa única por proveedor, entorno, receptor e ID cuando conste |
| `m08_evidencias`, `m08_aplicaciones` | FK internas y correlación con operación/obligación. Unicidad de evento por proveedor/entorno/receptor/ID si existe, pago externo deduplicado incluso con eventos distintos. Aplicación única por obligación e identidad del pago. Guardas transversales verificadas dentro de la transacción |
| `m08_idempotencia`, `m08_historial` | Unicidad por principal de confianza, tipo de comando, ámbito constante del módulo y clave. Huella de solicitud canónica con versión e IDs. Registro de resultado mínimo durable. Historial de transiciones con secuencia, autor o servicio, fecha backend, causa, correlación y resultado. Índice de incidencia/estado por fecha para recuperación |

La autorización se comprueba también en cada repetición. Una clave idéntica con la misma entrada devuelve el resultado comprometido aun tras reinicio o cambios de tarifa. Con entrada distinta devuelve conflicto. Actores distintos tienen ámbitos independientes, pero las restricciones de negocio globales siguen aplicando. Una segunda clave no vence las guardas de obligación/intento/aplicación. Canonicalizar entradas tipadas, omitir datos del navegador que carezcan de autoridad y comprobar reintento antes de recalcular condiciones vigentes. Serializar escrituras locales con la unidad de trabajo y una transacción corta. Registrar idempotencia, evento auditado y cambio de estado como un solo efecto. Si se pierde la respuesta después del commit, recuperar por clave. Ante fallo previo, rollback completo. Ante contención devolver indisponibilidad técnica si se agota el presupuesto y reintentar conservando clave. [Transacciones SQLite](https://www.sqlite.org/lang_transaction.html) · [Índices parciales](https://www.sqlite.org/partialindex.html) · [Claves foráneas](https://www.sqlite.org/foreignkeys.html).

Usar mínimos datos de negocio y evidencia normalizada. Excluir PAN, CVV, credenciales, tokens de pago, payloads remotos crudos y datos innecesarios del historial y las respuestas. Diferenciar fecha de hecho y de registro. El control de consultas exige principal y titularidad, no solo conocer el ID. La etiqueta de resultado aprobado no promete liquidación.

### REST y OpenAPI

| Corte | Método y ruta | Actores, DTO, validación y respuesta |
| --- | --- | --- |
| R1 | Sin endpoints M08 | Los contratos son internos. Mantener Swagger/UI y OpenAPI de HTTPS y demo sin rutas financieras. La comprobación de contrato verifica su ausencia en ambos perfiles |
| R3, candidato informativo | `GET /api/v1/reservas/{reservaId}/resumen-financiero` | Cliente propio y propietario autorizado. ID opaco, sesión M01, correlación con M05 y pertenencia a M08. 200 con total, opción, importe aplicado, pendiente, intento, aplicación, estado de reserva y recepción declarada separada. 401 sin sesión, 404 no existente o ajena, 503 autoridad indisponible. Consulta segura, sin clave de idempotencia ni escritura |

Ejemplo de futuro OpenAPI para HTTP 200 de adelanto ya aplicado en reserva confirmada: `{"moneda":"PEN","totalCentimos":10000,"opcion":"adelanto","importeAplicadoCentimos":2500,"saldoPendienteCentimos":7500,"intento":"aprobado_verificado","aplicacion":"aplicada","reserva":"confirmada","recepcionPosterior":null}`. El contrato y enum definitivos se revisarán con M05, PC-11 y RF14. Inicio y webhook quedan sin ruta propuesta en R1. Requieren autoridades de negocio/proveedor y contratos de seguridad de R2/R3. Cualquier futura ruta aprobada exige registro y pruebas de correspondencia y ejemplos en Swagger UI/OpenAPI.

### Proveedores y hoja de ruta

- **R1.** Núcleo y puertos, fixture temporal, ausencia de transporte financiero público. El modelo permite registrar estados acreditados mediante pruebas aisladas.
- **R2.** Selección aprobada, vinculación/revocación de receptor, sandbox, verificación backend, webhooks autenticados/idempotentes, conciliación y futura devolución con evidencia. La documentación peruana de Mercado Pago describe OAuth por vendedor, split y límites de reembolso. Culqi documenta cargos, consulta y eventos. Esa evidencia no acredita un flujo marketplace para el propietario en Culqi. Ambos deben demostrar elegibilidad en Perú, PEN y medios aplicables, titular real receptor, comisiones y liquidación, incertidumbre, garantías de idempotencia, devoluciones y contracargos. ADR-012 sigue propuesta. [Mercado Pago Perú](https://www.mercadopago.com.pe/developers/es/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace) · [Culqi API](https://apidocs.culqi.com/).
- **R3.** M05/M04 confirman con PC-05/N04 operativo y M06 acredita términos de eventos. Exponer las consultas autorizadas y RF20 cuando exista reserva confirmada. RF20 requiere saldo completo positivo, propietario actual autorizado, importe, método, fecha, referencia cuando corresponda, autor, hora de registro y una recepción activa con historial. Cero sin recepción. La declaración no altera Reserva ni evidencia electrónica. R2/R3 pueden agruparse si proveedor, receptor y fronteras M05/M06 están ratificados y las pruebas tienen hitos distinguibles. Misma fase de entrega no elimina los requisitos de evidencia.

## Risks / Trade-offs

- Una escritura local serializada simplifica deduplicación bajo concurrencia y limita el rendimiento de escrituras. Medir con conexiones distintas. Esta prueba cubre M08 local, mientras S08/S09 de confirmación requieren M05/M04 reales.
- Generalizar el checkout o intentar “saldar” desde UI ahora permitiría crear obligaciones injustificadas. Los puertos desacoplan el núcleo, con tests que rechazan ausencia de autoridad, resultado no verificado o destinos ajenos.
- RF04/RF11 enuncian elección y DF-M05-04 tiene modos obligatorios. Aplicar la elección solo cuando el dueño la permite en el modelo candidato de gras, y formalizar textos antes de exponer el flujo. DF-M05-02 acredita la política funcional de 600 segundos, mientras N02 prohíbe garantía por consulta y la adopción operativa sigue pendiente en PC-05. El comando futuro deliberado y sus guardas requieren revisión.
- PC-04 espacial, PC-05/N04 y PC-11 siguen abiertos. Estos pendientes bloquean el efecto de confirmación o publicación correspondiente. R1 ejecuta solo casos internos en aislamiento.

## Migration Plan

`backend/src/piloto/infraestructura/base-https.ts` coordina las cuatro migraciones (Usuarios, Establecimientos, Recursos, Disponibilidad), valida identidad de aplicación y actualiza `user_version` bajo la misma escritura. `backend/src/disponibilidad/infraestructura/autoridad-piloto-m04.ts` verifica la versión y la autoridad de composición. `politica-operativa-piloto.ts` mantiene la huella del piloto. Revisarlos conjuntamente. El cambio M05-R1 usó esquema de ensayo en fixtures y conserva v4 operativa.

Preparar DDL modular separado y probarlo sobre v4 temporal con el mecanismo de migraciones existente, sin reservar número global. Antes de Apply, coordinar SHA de arranque, orden de escritores, dueño de integración y lista de archivos compartidos con M03/M04/M05. En el corte que lo active, acordar la secuencia sobre la base vigente, agregando una única entrada por esquema y revisando guardas M04/OBS01. Los puntos de revisión compartidos son el coordinador `base-https.ts`, la composición/configuración en `app-usuarios.ts` y `app-demo-establecimientos.ts`, `usuarios/presentacion/swagger-usuarios.ts` y `solicitudes/presentacion/documentacion-api-demo.ts`, más dependencias `backend/package.json` y `backend/package-lock.json`. R1 conserva el registro HTTP, configuración y dependencias de ejecución existentes.

Antes de activar en otro corte, probar alta limpia, actualización desde copia v4, datos previos preservados, repetición, corrupción/identidad incompatible, rollback ante fallo inducido y concurrencia entre arranques. El rollback de R1 se limita al esquema de pruebas. Para una migración futura comprometida, preparar respaldo verificado y restauración ensayada o corrección hacia adelante según escrituras posteriores. Evitar apuntar binario anterior a una versión que rechaza y descartar cualquier alternativa que elimine hechos financieros.

## Open Questions

Para ratificar con esta revisión antes de Apply: rango técnico, precisión porcentual, regla de redondeo, adelanto igual al total, una obligación R1 por proceso, política de intentos después de rechazo definitivo y alcance interno sin numeración/montaje operativos. El expediente aprobado deberá fijar esas decisiones con huellas. Para cortes posteriores quedan la etiqueta de cero, bruto/neto, vínculo del vendedor, contrato de inicio y aplicación con M05/M06, alcance operativo PC-04/05/11, estrategia de conciliación y políticas de DF-KARAOKE-01. Ninguna entra por inferencia.
