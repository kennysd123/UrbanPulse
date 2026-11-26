# Design

## Context

Véase [proposal.md](proposal.md) para motivación y alcance. La [spec propuesta](specs/confirmacion-consistente/spec.md) contiene diez requisitos y 27 escenarios; no es spec principal aprobada. La única raíz es `openspec/`; el inventario principal inicial está vacío. El [delta R2.1 original](../modelo-reservas-confirmacion-consistente/specs/confirmacion-consistente/spec.md), su [matriz histórica](../modelo-reservas-confirmacion-consistente/design.md) y las [aprobaciones](../modelo-reservas-confirmacion-consistente/approval.md) se leen como antecedentes conceptuales, sin editarlos ni transferir su aprobación.

Antes de crear el scaffold oficial se ejecutaron start-session y check-sdd y se comprobaron rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`, índice sin diferencias staged y nueve archivos preexistentes sin seguimiento del original. Sus siete hashes vigentes coinciden con approval.md: tres artefactos R2.1, tasks en su revisión posterior A/B/C y tres complementos aprobados. También se capturaron hashes de approval y scaffold para comprobar su conservación. El nombre nuevo no existía. Hay aprobación formal conceptual de R2.1 y documental de A/B/C; no aprobación normativa de este nuevo texto.

### Fuentes oficiales exactas para la matriz

Las claves siguientes identifican rutas y secciones concretas; cada celda añade los identificadores exactos dentro de ellas. No son nuevas fuentes ni identificadores funcionales.

| Clave | Fuente y localizador | Nivel y límite |
|---|---|---|
| F1 | [Requisitos funcionales](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), sección 1, filas RF; secciones 4–6 | 19 RF establecidos; RF13 pendiente; DF-02 sin cobertura detallada completa |
| F2 | [Restricciones](../../../Doc/01-analisis-de-sistema/05-restricciones.md), sección 3, tabla DF-01–DF-06 | Decisiones funcionales aprobadas, sin aprobación de mecanismos |
| F3 | [Restricciones](../../../Doc/01-analisis-de-sistema/05-restricciones.md), sección 4, tabla DP-01–DP-12; sección 2, RC07/RC10 | Políticas aprobadas y pagos reales objetivo; precisión/proveedor/operación pendientes |
| F4 | [Reglas de negocio](../../../Doc/03-diseño-software/01-reglas-de-negocio.md), tabla RN-01–RN-24 e incorporación RN-25; apartados Condiciones de confirmación e invariantes, Restricciones del MVP y pendientes contractuales, Invariantes financieras reconciliadas | RN-10/RN-12 derivadas; niveles restantes por fila; PC abiertos |
| F5 | [Catálogo ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md), tabla inicial, secciones 2 y 4–7 | ADR-001–009 adoptadas; ADR-010/011 acotadas; ADR-012 propuesta |
| F6 | [Historias de usuario](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md), HU09 criterios 1–8, HU10, HU14 criterios 1–7 y sección 10 | Origen explícito financiero; HU03/RF04 y HU04/RF06 contextuales |

## Goals / Non-Goals

**Goals:** hacer revisable la extracción parcial mediante resultados observables y escenarios, preservando obligaciones y niveles de aprobación. Relacionar cada requisito y escenario con fuentes y límites conceptuales diferidos, sin convertir revisión documental en prueba de producto.

**Non-Goals:** elegir modelo persistido, contratos REST concretos, transacción, protocolo de recuperación, política de versiones, identidad de comando, mecanismo temporal/espacial, proveedor o representación numérica. No resolver PC ni redactar diseño físico bajo una tarea documental.

## Decisions

### Método de extracción propuesto

Se usa una formulación independiente de resultados y condiciones, en vez de copiar los quince CA completos o editar sus clasificaciones históricas. Copiar el delta íntegro incorporaría concreciones ajenas al mandato; editarlo destruiría el antecedente revisado. N01–N10 y S01–S27 son etiquetas locales para revisar este nuevo texto; no renumeran CA ni cierran huecos HU/RF/DA.

La referencia CA indica antecedente de extracción, nunca origen normativo suficiente. Solo las fuentes oficiales F1–F6 sustentan obligaciones. No se declara ningún CA íntegro sincronizado; no se ejecuta Sync. Los fragmentos sin extracción permanecen en el original, con sus estados y aprobaciones conceptuales históricos.

### Evidencias, resultado exigido y mecanismos pendientes

| Plano | Contenido | Límite |
|---|---|---|
| Evidencia y condiciones evaluadas | Identidad/autorización exigibles; selección de recurso y periodo; contexto fijado; autenticidad, correlación, operación, estado, importe, moneda y receptor; aceptación interna aplicable; disponibilidad válida | Una aprobación o consulta aislada no satisface todas las guardas; vínculo y aceptación detallados conservan pendientes |
| Resultado confirmado exigido | Reserva confirmada reconoce el pago requerido verificado y aplicado una sola vez y cumple conjuntamente las demás guardas, incluida compatibilidad concurrente | No exige aplicación anterior a la creación de Reserva ni orden físico de escrituras; no impone creación al confirmar, Reserva provisional o P1 |
| Mecanismos de implementación | Creación/asociaciones, persistencia, exclusión, coordinación de efectos, idempotencia, contratos proveedor, detección y recuperación | PC-02/05/07/08 abiertos; P2, protocolo recuperable u otras alternativas requieren diseño/revisión propios; ninguna se adopta |

N03 expresa condiciones necesarias del resultado, sin asignar iniciador ni prometer confirmación automática cuando se observen guardas. N04 impone ausencia de confirmaciones incompatibles, sin demostrarla mediante una consulta seguida de escritura, callback o secuencia conceptual. N08 conserva lo conocido y la incertidumbre; no promete localizar una aprobación externa antes de tener evidencia o capacidad real verificada.

### Matriz de extracción CA-01–CA-15

Todas las filas están **pendientes de revisión humana de la redacción nueva**. «Sin extracción» significa que no se formaliza ese criterio; la relación contextual se indica por separado. Las descripciones de CA en esta matriz son resúmenes para comparar; el texto recibido y su clasificación se conservan íntegros en el original.

| Nuevo requisito y escenario | CA R2.1 de origen | Obligación oficial respaldada | Texto reformulado | Fragmento conceptual diferido | PC/DH relacionado | Fuente oficial exacta | Condición de revisión humana |
|---|---|---|---|---|---|---|---|
| N02/S03–S04; N01/S01–S02 como complemento | CA-01: intento sin ocupación | Consulta/solicitud/aceptación no retienen ni confirman; modalidades distintas | Consultar o coordinar no asigna ni garantiza disponibilidad | IntentoReserva durable, propiedad de Reservas, P1 y momento de crear Reserva | PC-02/05; DH-01 | F4 RN-10/RN-12 e INV-03/05 (derivadas); F2 DF-02–04; F5 ADR-003/004 | Revisar que no se adopte entidad ni prohibición universal de reservas no confirmadas |
| N06/S13–S14 | CA-02: repetición de comando | Idempotencia de la misma operación financiera | Reintentos y canales no duplican cobro, aplicación o confirmación por repetición | Identidad genérica de comando, equivalencia semántica, conflicto por contenido, recuperación de intento | PC-02/08/11; DH-01/02/06 | F1 RF11/18/19; F3 DP-12; F4 RN-14; F6 HU09 criterio 4 | Revisar límite financiero; no importar el contrato general de comandos |
| Sin extracción; N01/S01 solo se respalda independientemente | CA-03: máximos por intento/solicitud | Reserva directa sin solicitud obligatoria | N01 conserva modalidad directa; no formula máximos | Máximo una confirmada por intento y por solicitud | PC-02; DH-02 | F1 RF04/06; F2 DF-04; F4 RN-04; no fuente oficial para máximos | Mantener CA-03 diferido completo; N01 no acredita su cumplimiento |
| N03/S05/S07; N06/S13–S14; N08/S20 | CA-04: aplicación inicial única | Pago requerido aplicado una vez; duplicados no duplican efectos; evidencia no se borra | Resultado confirmado reconoce el pago requerido verificado y aplicado una vez | Exactamente una aplicación inicial como cardinalidad estructural, P1/P2, Reserva creada al confirmar y ausencia de provisional | PC-02/05/08; DH-01/02/04 | F1 RF12/19; F3 DP-12; F4 RN-14/15; F6 HU09 criterio 4 | Revisar condición sobre resultado final y separación de movimientos distintos |
| Sin extracción; N04/S08–S09 solo como contexto | CA-05: periodos semiabiertos | Prohibición de incompatibles; selección temporal por modalidad | N04 exige compatibilidad, sin fijar extremos | [inicio, fin), contigüidad sin conflicto, fechas completas como contrato, representación temporal | PC-04/05; DH-03 | F1 RF04/06/12; F2 DF-03/04; F4 RN-02/03/13; sin fuente para extremos semiabiertos | No considerar CA-05 formalizado ni decidir adyacencia/medianoche |
| N04/S08–S09 | CA-06: incompatibilidad concurrente | No coexisten confirmaciones incompatibles aun bajo concurrencia | Ausencia de ambos resultados incompatibles y evidencia del aprobado sin confirmar | Mecanismo de exclusión, prueba física, retención o expiración | PC-04/05; DH-03/04 | F1 RF04/06/12; F2 DF-03/04; F3 DP-12; F4 RN-13; F5 ADR-004 | Revisar obligación; no declarar garantía implementada por aprobar texto |
| Sin extracción; N01/S02 solo se respalda independientemente | CA-07: solo ambientes independientes | Recreo sobre ambiente/espacio definido, sin exclusividad presunta | N01 conserva unidad del recreo, sin limitar todo el modelo a independientes | Prohibición de espacios compuestos, rechazo de publicación y validación de independencia | PC-04/05; DH-03 | F2 DF-01; F4 RN-06; F5 ADR-003; no fuente para restricción absoluta | Mantener CA-07 diferido; no imponer independencia ni aprobar compuestos |
| N01/S02; N02/S04; N03/S06 | CA-08: aceptación de versión exacta | Propietario registra; cliente acepta cotización/condiciones dentro de UrbanPulse | Aceptación interna exigible, distinta de solicitud aceptada y WhatsApp | Identificador de versión, evidencia mínima y esquema de versionado exacto | PC-01/09; DH-05 | F2 DF-02/03; F4 RN-09/10/11; F1 RF12 y sección 5 | Revisar cobertura limitada; formalización HU/RF de DF-02 continúa pendiente |
| N07/S15–S16; N04/S09 | CA-09: V1 frente a V2 | Contexto financiero fijado; disponibilidad válida al confirmar | Cambios posteriores no alteran valores de operación ni garantizan disponibilidad | Continuidad de elegibilidad contractual V1, política V2 y excepciones contractuales | PC-01/05/09/11; DH-05 | F3 DP-03; F1 RF09/11; F4 RN-17/13 | Revisar que fijar valores no apruebe elegibilidad contractual ni automatismo |
| N03/S05–S07; N05/S10–S12 | CA-10: confirmación automática con guardas | Condiciones conjuntas y verificación backend | Solo resultado con pago requerido verificado/aplicado una vez y demás guardas | Automatismo DH-06, iniciador, protocolo sin webhook y resolución de excepciones | PC-03/05/08/11; DH-06 | F1 RF04/06/12/18/19; F2 DF-02–04/06; F3 DP-02/12; F4 RN-14/15/19; F5 ADR-006/007 | Revisar que guardas no se conviertan en obligación de disparar confirmación automática |
| N03/S05/S07; N04/S08; N06/S14 | CA-11: efectos mediante P2 | Resultado confirmado con aplicación única y compatibilidad | Conservar invariantes del resultado, sin prescribir compromiso físico conjunto | Transacción local corta, todo-o-ninguno local, ocupación derivada y P2 | PC-02/05/08; DH-04 | F1 RF12/19; F3 DP-12; F4 RN-13/14/22; F5 ADR-001/002/008 | Revisar que no se imponga orden de escrituras, atomicidad concreta ni rollback |
| N08/S17/S19/S20; N04/S08 | CA-12: aprobación sin Reserva recuperable | Conservar evidencia y trazabilidad sin confirmar ficticiamente | Aprobado sin confirmación preservado; correlación sin evidencia no acredita resultado | Registro previo concreto, detección/consulta garantizada sin webhook, protocolo e incidencias persistidas concretas | PC-02/07/08/10; DH-06/07/10 | F1 RF19; F2 DF-06; F4 RN-15 y PC-07/08; F6 HU09 criterio 7 | Revisar conservación frente a promesa de recuperación y devolución ya ejecutada |
| N08/S18–S19; N06/S13–S14 | CA-13: consulta durable ante commit incierto | Incertidumbre no autoriza nuevo cobro o aplicación duplicada | Conservar incertidumbre/evidencia y no inferir rechazo o devolución | Orden consultar-antes-de-reintentar, identidad de búsqueda y protocolo de commit incierto | PC-05/07/08/10; DH-07 | F1 RF11/18/19; F3 DP-12; F4 RN-14/15 y PC-08 | Revisar ausencia de protocolo concreto y de nuevos estados/transiciones |
| N07/S15–S16; N05/S11–S12 | CA-14: contexto histórico de receptor | Receptor fijado y verificado; fondos del propietario | Conservar receptor esperado sin redirección por cambio posterior | Modelo persistido de vínculo histórico, onboarding/revocación y política poscambio | PC-02/08/11; DH-08 | F1 RF11/18; F2 DF-06; F3 DP-03/RC07; F4 RN-14/17/19 | Revisar conservación; no asumir habilitación vigente o confirmación tras cambio |
| N09/S21–S23; N07/S15 | CA-15: PEN/céntimos y comisiones | Fórmula DP-04; no restar automáticamente comisiones ni aumentar deuda; cero sin recepción ficticia | Pendiente = total − verificado/aplicado, sin representar moneda o precisión obligatorias | PEN, céntimos enteros, bruto/neto definitivo, límites/redondeos y etiqueta de cero | PC-06; DH-09/11 | F3 DP-03/04/08; F4 RN-17/18/24 y PC-06; F1 RF14 | Revisar fórmula y separación de comisión; no adoptar representación o política comercial |

### Complementos con respaldo oficial independiente

Estos complementos cubren el mandato sobre saldo y separación financiera; no se atribuyen artificialmente a un CA íntegro.

| Nuevo requisito y escenario | CA R2.1 de origen | Obligación oficial respaldada | Texto reformulado | Fragmento conceptual diferido | PC/DH relacionado | Fuente oficial exacta | Condición de revisión humana |
|---|---|---|---|---|---|---|---|
| N09/S24; N10/S25–S27 | Sin CA directo; CA-15 solo contexto; DH-11 era fuera del original | Consulta separada, saldo completo positivo, propietario autorizado, unicidad activa e historial | Recepción declarada independiente del pago aplicado, Reserva y liquidación | Procedimiento físico de corrección, revisiones inmutables/revisión actual, etiqueta de cero | PC-02/06/11; DH-11 | F1 RF14/20; F2 DF-05; F3 DP-04–11; F4 RN-16/19/24/25; F6 HU14 criterios 1–7 | Revisar alcance documental completo sin incorporar diseño físico DH-11 |
| N05/S12 | CA-10/14 como contexto, sin equivalencia íntegra | Propietario receptor, sin recaudación/redistribución manual | Operación exige receptor/vínculo válidos sin acreditar liquidación | Integración efectiva, candidato/SDK/checkout, vínculo/revocación operativos | PC-08/11; DH-08 | F2 DF-06; F3 RC07/DP-01; F4 RN-14/19 | Revisar que objetivo de pagos reales no equivalga a capacidad/proveedor validado |

### Fronteras arquitectónicas preservadas

Dominio expresa reglas; Aplicación coordina casos de uso; Presentación recibe operaciones/muestra resultados; Infraestructura implementa repositorios y adaptadores. Dependencias hacia el núcleo, sin Dominio dependiendo de Infraestructura. Reservas/Disponibilidad/Pagos/Solicitudes son responsabilidades funcionales existentes, no nuevas clases o servicios. Se mantienen ocho módulos, REST y persistencia relacional sin motor, conforme ADR-001–008 y RC03/04. Redis/cache-aside solo fichas públicas reconstruibles; RabbitMQ solo invalidaciones técnicas de esas fichas, con consumidor interno. No se usan para evidencia financiera, disponibilidad o reservas; ADR-010/011 no aprueban colas financieras ni Outbox.

Trazabilidad explícita existente: RF04/RF06/RF12 → AC03 → DA02 → ADR-004; RF18 → DA06 → ADR-006; RF11/RF19 → DA08 → ADR-008. RF11/19 son contexto de DA06. RF14/20 tienen origen DA05/DA08 para autorización/persistencia. HU03/RF04 y HU04/RF06 son contextuales; RF02/09/10 sin driver de origen explícito y AC02/07 sin driver/respuesta explícitos. No se cierran esas brechas ni se inventan cadenas para los nuevos requisitos. Fuentes: [drivers](../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md), F1/F5; los EQ mantienen métricas/procedimientos pendientes, sin pruebas acreditadas.

### Coexistencia, diferencias y estado histórico

1. Ambos changes afectan la misma capability `confirmacion-consistente`.
2. El delta conceptual original no está autorizado para Sync íntegro; su aprobación de línea base conceptual no cambia esta restricción.
3. No existe aislamiento automático de deltas: carpetas separadas y Validate no aseguran que solo se sincronice una parte respaldada.
4. Una futura sincronización requiere comparar los dos changes con la spec entonces vigente, revisar solapamientos/nombres/semántica y obtener autorización explícita sobre el destino concreto. `ADDED` refleja inventario vacío actual; deberá reevaluarse si cambia.
5. El nuevo change no resuelve Archive, cierre o tratamiento del delta original.
6. Sync y Archive permanecen sin autorización; tampoco se autoriza Apply o Git.
7. R2.1 y Bloques A/B/C conservan hashes y significado histórico. No se reescriben CA, clasificaciones ni aprobaciones originales; extraer una obligación no declara sincronizado un CA íntegro.

Discrepancia de alcance identificada: R2.1 propone P1/P2, máximos, extremos, independencia, versiones, automatismo y representación monetaria, mientras F2–F5 mantienen sus mecanismos/contratos pendientes. El criterio respaldado para este change es extraer solo la obligación oficial y diferir esos fragmentos. Esto permite Propose sin resolver el diseño; no convierte lo conceptual en decisión oficial ni impugna su aprobación histórica. El original informa 12/12 en CLI, aunque conserva prosa histórica pendiente; approval.md explica ese seguimiento documental. No se corrige ni se interpreta como cierre.

## Risks / Trade-offs

- [Confundir norma candidata y aprobada] → estado pendiente explícito, revisión de hashes y evidencia humana independiente en approval.md; Validate solo verifica estructura.
- [Extraer parte y atribuir Sync íntegro] → matriz de quince CA con fragmentos diferidos, comparación futura contra spec vigente y conservación del original.
- [Exigir pago aplicado antes de crear Reserva] → N03 define el resultado final; evidencias, resultado y mecanismos se distinguen expresamente.
- [Afirmar exclusión/idempotencia/recuperación por escenarios escritos] → escenarios son contratos propuestos, no pruebas ejecutadas; diseño y validación físicos/proveedor separados.
- [Fijación financiera usada como permiso tras cambios] → N07 conserva valores sin resolver elegibilidad contractual, revocación o titularidad.
- [Recepción o aprobación confundida con liquidación] → N05/N08–N10 separan hechos, resumen y evidencia; no se declara dinero liquidado sin prueba.

## Migration Plan

No hay despliegue, migración, rollback de producto o implementación en este Propose. Se entrega revisión normativa para decisión humana; correcciones autorizadas requerirán nueva revisión y hashes. Una aprobación futura de este texto no autoriza automáticamente Apply, Sync, Archive, Git o cierre del original. No se actualiza el handoff por prohibición expresa del mandato actual, que prevalece sobre la pauta general de SDD.

### Pendientes bloqueantes para cualquier alcance posterior dependiente

PC-01–PC-12 permanecen abiertos: cotización/evidencia/versiones; creación/asociaciones; iniciador de eventos; temporalidad/espacios compartidos; garantía concurrente/coordinación; representación monetaria/límites/bruto-neto/cero; aprobados sin confirmación/recuperación; contratos proveedor/idempotencia; cambios/no aceptación; ciclo RF13/devolución; permisos/vínculos/revocación; cobertura HU/RF/DA y evaluación EQ. Conservar DP-04 y saldo completo positivo no reabre su fórmula.

RF13 y DH-12–DH-16 siguen abiertos. Estos últimos no tienen definición individual normativa suficiente en R2.1; no se les asigna contenido inventado. Retención/depuración, política/responsables de conciliación/devolución/contracargos, capacidades efectivas, recuperación y liquidación están pendientes. ADR-012 sigue propuesta y Mercado Pago Marketplace Split 1:1 candidato sin validación/integración aprobadas. Son dependencias que bloquean el trabajo posterior afectado, no preguntas opcionales resueltas por esta entrega.
