# Spec Delta

## Purpose

Especificar el comportamiento candidato de una evaluación interna sintética de disponibilidad de cancha, basada en selección exacta y evidencia suficiente y coherente, sin acreditar operación real ni confirmación.

**R4 CANDIDATA — no aprobada.** Precisa exclusivamente B4: los respaldos de asignaciones espaciales y su asociación con la comprobación de independencia. SHALL expresa el contrato candidato de esta revisión. [approval.md](../../approval.md) conserva las aprobaciones R1/R2/R3 vinculadas solo a sus huellas originales; no aprueba R4. Este encargo no autoriza Apply ni registrar aprobación. Fuentes y propósito en [proposal R1 preservada](../../proposal.md); reglas B1/B2/B3 conservadas y precisión B4.1–B4.4 en [design](../../design.md). Se preserva por referencia [confirmacion-consistente](../../../../specs/confirmacion-consistente/spec.md), sin duplicar A-01–A-05 ni N01–N10. D1–D6 son etiquetas locales de decisión, no nuevos RF/ADR/PC. Se conservan íntegros los 59 escenarios anteriores y se añaden diez escenarios B4 A–J: 69 escenarios y seis requisitos.

## ADDED Requirements

### Requirement: D1 — Selección exacta de cancha

Para esta capability interna sintética, el evaluador SHALL limitarse a cancha, fecha civil inicial explícita y bloque exacto de la configuración aplicable, sin crear, recortar, concatenar, desplazar ni sustituir la selección. Una revisión seleccionada no SHALL autorizar configuración obsoleta. SHALL conservar la fecha final explícita al cruzar medianoche y la ausencia de corrección implícita por referencia al mínimo temporal vigente. No SHALL asignar, retener o confirmar.

Vigente: RN-02, HU03/RF03, HU07/RF09 y A-01–A-03; HU03/RF04 contextual. Nuevo: alcance exclusivo y correspondencia exacta por revisión. Dependencias: D2–D6; otras modalidades, compuestos y reserva real excluidos.

#### Scenario: Bloque exacto

- **WHEN** se selecciona un bloque 09:00–10:30 con identidad, fecha y revisión aplicables y evidencia completa sin impedimentos
- **THEN** la evaluación conserva esos extremos y concluye compatible según evidencia

#### Scenario: Fecha distinta

- **WHEN** la fecha de entrada no coincide con la fecha inicial del periodo seleccionado
- **THEN** se devuelve entrada inválida antes de adquirir evidencia

#### Scenario: Medianoche explícita

- **WHEN** un bloque configurado comienza a las 23:00 y termina a la 01:00 con fechas explícitas consecutivas
- **THEN** se respeta su fecha inicial como fecha de selección y se evalúa sin añadir ni modificar fechas

#### Scenario: Selección desactualizada

- **WHEN** la configuración aplicable acreditada tiene revisión distinta de la seleccionada
- **THEN** se devuelve no determinable por selección desactualizada antes de clasificar la existencia del bloque en la nueva revisión

#### Scenario: Extremos distintos

- **WHEN** el bloque existe en la misma revisión pero la selección tiene extremos distintos
- **THEN** se devuelve entrada inválida por selección no correspondiente, sin sustituir extremos

#### Scenario: Modalidad excluida

- **WHEN** la identidad acreditada corresponde a karaoke, salón o recreo
- **THEN** se devuelve fuera de alcance, sin aplicar reglas de cancha

### Requirement: D2 — Evidencia espacial suficiente

Para emitir compatibilidad en la selección inicial, el evaluador SHALL exigir evidencia espacial con ámbito, relaciones pertinentes, fundamento, procedencia, revisión y vigencia resolubles. No SHALL inferir independencia por IDs distintos, booleanos o listas vacías. Dependencias espaciales relevantes sin acreditar SHALL impedir la conclusión favorable. Una interferencia compartida no SHALL habilitar una evaluación general de recursos compartidos en este alcance.

Precisión R2 B1: la independencia SHALL sustentarse en asignaciones sintéticas completas de unidades de uso para ambos recursos y periodos pertinentes, acreditadas y vigentes en el mismo corte, cuya intersección sea vacía. Una referencia resuelta, una nota o una relación declarada independiente no SHALL sustituir esta comprobación. Unidades compartidas conservan el resultado de dependencia fuera del alcance, sin implementar gestión espacial operativa.

Precisión R4 B4: el respaldo exterior de la evidencia espacial SHALL acreditar el hecho del recurso seleccionado, idéntico al identificado por `espacioEvaluadoRef`; el respaldo de cada relación SHALL acreditar el hecho espacial de su `otroRecursoId`. Ambos SHALL seleccionar el criterio `igualdad-con-testigo` y satisfacer sus respectivas concesiones sintéticas, vigencia, ámbito, periodos y corte B1. El `alcanceRef` SHALL resolver una afirmación `alcance` cuyos `hechosEspaciales` sean exactamente esos dos hechos acreditados, sin duplicados y sin depender del orden. Su clase SHALL aplicar el criterio fijo `huellas-disjuntas` a los conjuntos completos de unidades de uso; no se añade un campo de criterio ni se sustituye la pareja por IDs de recursos o una referencia de criterio aislada. La cobertura del inventario de relaciones SHALL acreditarse separadamente conforme a B1.5/B3. Unidades compartidas, acreditación insuficiente o contradicción pertinente no SHALL permitir afirmar independencia ni seleccionar una versión favorable. Se conserva la distinción entre insuficiencia/contradicción semántica y estructura inválida, la precedencia D5 y las dependencias B2 cuando la separación sustenta un impedimento. No SHALL acreditarse autoridad operativa real.

Para los diez escenarios B4 siguientes se supone una ocupación de otro recurso coincidente con la selección, independencia necesaria para la conclusión y ausencia de otro impedimento concluyente. Las demás condiciones son suficientes salvo la variación indicada; no se altera la precedencia D5.

Vigente: RN-13/N04 y PC-04 abierto. Nuevo: contrato de suficiencia espacial. HU07/RF09 aporta contexto de gestión; autoridad y criterios operativos pendientes PC-11. Fixtures no acreditan realidad física.

#### Scenario: Independencia respaldada

- **WHEN** la evidencia espacial sintética cubre el ámbito y acredita independencia pertinente, y las demás condiciones son suficientes
- **THEN** la ocupación de otra cancha independiente no impide por sí sola la conclusión compatible

#### Scenario: Relación desconocida

- **WHEN** una relación necesaria para la selección no tiene respaldo suficiente
- **THEN** se devuelve no determinable y no se presume independencia

#### Scenario: Lista vacía sin respaldo

- **WHEN** no hay relaciones registradas pero falta fundamento de cobertura
- **THEN** no se emite compatibilidad

#### Scenario: Dependencia compartida

- **WHEN** la selección requiere resolver una interferencia de espacio compartido fuera del alcance inicial
- **THEN** se devuelve no determinable por dependencia fuera del alcance, sin inventar su resolución

#### Scenario: B4 A — Dos asignaciones acreditadas y disjuntas

- **WHEN** el respaldo exterior acredita la asignación de C1 y el de la relación la de C2 mediante igualdad-con-testigo, alcanceRef identifica exactamente ambos hechos, sus unidades completas son disjuntas y periodos, corte e inventario de relaciones son suficientes
- **THEN** se devuelve compatible según evidencia; intercambiar el orden de hechosEspaciales no cambia la conclusión ni acredita disponibilidad real

#### Scenario: B4 B — Asignación seleccionada sin acreditación

- **WHEN** la evidencia espacial seleccionada está desconocida por sin-acreditacion, o en otra variante su respaldo legible tiene acreditacionRef no resoluble, aunque la asignación de C2 esté acreditada
- **THEN** se devuelve no determinable por evidencia espacial insuficiente, sin heredar el respaldo de C2; omitir un campo obligatorio de un respaldo presente produce fallo técnico como variante estructural distinta

#### Scenario: B4 C — Asignación del otro recurso sin acreditación

- **WHEN** el respaldo de la relación es legible pero su acreditacionRef no resuelve, o su concesión seleccionada está retirada, aunque la asignación de C1 esté acreditada
- **THEN** se devuelve no determinable, sin inferir independencia ni sustituir la concesión; omitir relacion.respaldo o darle un tipo incorrecto produce fallo técnico como variante estructural distinta

#### Scenario: B4 D — Respaldo dirigido al recurso incorrecto

- **WHEN** relacion.otroRecursoId identifica C2 pero relacion.respaldo.hechoId identifica una asignación de C1 o C3, en variantes separadas con estructura legible
- **THEN** se devuelve no determinable por contradicción del vínculo, sin buscar otra asignación para reparar la relación

#### Scenario: B4 E — Alcance distinto de los hechos respaldados

- **WHEN** alcanceRef resuelve una afirmación alcance cuya pareja sustituye uno de los hechos acreditados por otro hecho, o repite el mismo hecho en ambas posiciones
- **THEN** se devuelve no determinable por contradicción semántica, aunque los hechos elegidos indebidamente tengan unidades disjuntas

#### Scenario: B4 F — Criterio incorrecto del respaldo espacial

- **WHEN** el criterioRef del respaldo exterior o el de la relación resuelve una regla conocida distinta de igualdad-con-testigo, incluida huellas-disjuntas, en variantes separadas
- **THEN** se devuelve no determinable porque no se acredita la asignación; una regla con discriminante desconocido produce fallo técnico como variante estructural distinta

#### Scenario: B4 G — Criterio incorrecto de alcance

- **WHEN** alcanceRef resuelve una afirmación criterio con regla igualdad-con-testigo, o incluso una referencia criterio suelta con regla huellas-disjuntas, en lugar de la afirmación alcance que identifica la pareja
- **THEN** se devuelve no determinable por clase resuelta contradictoria; alcance usa huellas-disjuntas como criterio fijo de su clase, sin un campo configurable nuevo; discriminante desconocido o hechosEspaciales de tipo/cardinalidad ilegibles produce fallo técnico en variantes separadas

#### Scenario: B4 H — Asignaciones con unidades compartidas

- **WHEN** ambas asignaciones y la pareja están acreditadas pero sus conjuntos completos de unidades de uso tienen intersección no vacía
- **THEN** se devuelve no determinable por dependencia fuera del alcance, sin afirmar independencia ni resolver recursos compartidos aunque la relación se declare independiente

#### Scenario: B4 I — Periodos o revisiones espaciales incoherentes

- **WHEN** una de las asignaciones no abarca el periodo pertinente, su vigencia no lo cubre o su periodo legible queda no acreditado, y en variantes separadas su respaldo o testigo usa una revisión incompatible con el corte
- **THEN** se devuelve no determinable; la insuficiencia temporal impide acreditar independencia y la revisión incompatible impide acreditar visión coherente, sin elegir una versión favorable ni recortar periodos

#### Scenario: B4 J — Inventario de relaciones incompleto

- **WHEN** las dos asignaciones están acreditadas y son disjuntas pero falta el respaldoInventario de la cobertura de relaciones, o su proyección omite un miembro del universo en otra variante
- **THEN** se devuelve no determinable conforme a B1.5/B3; los dos respaldos espaciales no sustituyen la prueba de cobertura del conjunto pertinente

### Requirement: D3 — Cobertura de ocupaciones e impedimentos

Para emitir compatibilidad, el evaluador SHALL exigir cobertura acreditada de todas las clases pertinentes de ocupaciones e impedimentos para recurso, uso y periodo. SHALL distinguir vacío completo, cobertura parcial, fuente no inicializada y fuente desconocida. No SHALL presumir inexistentes compromisos por canales externos. Completitud y no aplicabilidad SHALL requerir fundamento resoluble, no una marca aislada. La evidencia desconocida no SHALL convertirse en disponibilidad.

Precisión R2 B1: cada afirmación SHALL identificar su clase y sujeto, recurso/uso/periodo, testigo estructurado, procedencia y revisión. Su contenido SHALL coincidir con el testigo, una concesión sintética habilitada para emisor/fuente/clase/ámbito y vigencia suficiente. Cobertura completa SHALL comparar universo declarado, inventario y proyección exacta; no aplicabilidad SHALL exigir universo no aplicable e inventario vacío. Referencia resuelta o texto no vacío no SHALL demostrar estas condiciones. Una restricción sin concesión pertinente no SHALL constituir impedimento acreditado. La validez resultante es interna al paquete sintético; no prueba autoridad, exhaustividad o autenticidad operativas.

Precisión R2 B2: cada faltante SHALL identificar clase y delimitación desconocida o estructurada. La delimitación acotada SHALL enumerar exhaustivamente sus ámbitos y posibles impactos sobre selección, hechos, referencias y fuentes, respaldados por un testigo. Para excluirlo de un impedimento, SHALL comprobarse conjuntamente que no puede afectar su fundamento ni las pruebas de separación y que todos sus ámbitos están temporalmente separados o espacialmente independientes según D2. Recurso o clase distintos no SHALL bastar. Sin esa demostración, el faltante SHALL tratarse como pertinente y el candidato no será concluyente. Contradicciones que afectan vigencia, revisión o fundamento SHALL impedir usar ese candidato. Con varios candidatos SHALL exigirse al menos uno concluyente frente a todos los faltantes pertinentes, sin alterar las etapas previas de D5. La ajenidad a un impedimento no SHALL convertirse en cobertura global ni autorizar compatibilidad.

Vigente: disponibilidad válida exigida por N03/N04 y repositorios ADR-008. Nuevo: contrato de cobertura. Fuente operativa, mantenimiento y canales externos pendientes; no se crean cargas manuales, cancelaciones o integraciones. HU03/RF03 directo; HU07/RF09 contextual para configuración.

Precisión R3 B3: una afirmación de cobertura SHALL seleccionar explícitamente el respaldo de su inventario exacto. El respaldo SHALL vincular ese hecho con criterio de proyección exhaustiva, acreditación, concesión sintética para inventario y vigencia suficientes para su ámbito, fuente/revisión y corte; SHALL verificarse además universo, inventario y proyección según B1.5. Su ausencia representable o una referencia colgante legible SHALL impedir acreditar cobertura; tipos/discriminantes incorrectos SHALL producir fallo técnico. No SHALL repararse la selección mediante búsqueda de otro respaldo. Evidencias distintas compatibles sobre el mismo inventario pueden coexistir; identidades duplicadas o afirmaciones incompatibles no SHALL deduplicarse ni resolverse por orden, fecha o votación. El respaldo válido elegido no SHALL ocultar insuficiencias o contradicciones pertinentes del mismo inventario. Las dependencias B2 SHALL incluir inventario, respaldo y referencias, concesión, universo y fuentes utilizados, también cuando sustentan bloque-no-configurado. Los respaldos directos ya existentes de CoberturaClase conservan su selección y quedan sujetos a los mismos controles de consistencia.

#### Scenario: Vacío acreditado

- **WHEN** todas las clases pertinentes tienen cobertura completa o no aplicabilidad respaldada y la fuente coherente no contiene efectos
- **THEN** el vacío puede sustentar compatibilidad si las demás condiciones se cumplen

#### Scenario: Fuente parcial

- **WHEN** no hay efectos devueltos pero la cobertura es parcial o no inicializada
- **THEN** se devuelve no determinable para una conclusión favorable

#### Scenario: Canal externo no cubierto

- **WHEN** el recurso puede tener compromisos externos relevantes cuya cobertura es desconocida
- **THEN** no se concluye compatibilidad

#### Scenario: Impedimento con faltante ajeno

- **WHEN** hay un impedimento concluyente coherente y se demuestra que el faltante no afecta su fundamento ni ámbito
- **THEN** se devuelve impedido sin afirmar cobertura completa global

#### Scenario: Contradicción sobre impedimento

- **WHEN** el fundamento del aparente impedimento contiene una contradicción relevante
- **THEN** su carácter concluyente queda invalidado y se devuelve no determinable

#### Scenario: R2 A1 — Ocupación acreditada de la misma cancha

- **WHEN** un efecto de C1 09:30–10:00 coincide con la selección 09:00–10:30 y su testigo, concesión, vigencia y corte son válidos, sin faltantes pertinentes
- **THEN** se devuelve impedido por uso incompatible, sin confirmar ni retener

#### Scenario: R2 A2 — Ocupación sin acreditación

- **WHEN** el mismo efecto de A1 carece de concesión resoluble y no existe otro impedimento concluyente
- **THEN** se devuelve no determinable; no se usa como ocupación acreditada ni se borra para concluir compatibilidad

#### Scenario: R2 B1 — Ocupación espacialmente independiente

- **WHEN** un efecto coincidente afecta C2, las asignaciones completas y vigentes de C1 y C2 usan conjuntos disjuntos y todas las demás coberturas son suficientes
- **THEN** se devuelve compatible según evidencia, sin inferir independencia de los IDs

#### Scenario: R2 B2 — Independencia sin testigo

- **WHEN** el efecto de C2 coincide temporalmente pero falta su asignación espacial completa
- **THEN** se devuelve no determinable; declarar independencia en texto no sustituye el testigo

#### Scenario: R2 C1 — Faltante separado con evidencia

- **WHEN** hay un impedimento íntegro de C1 y un faltante acotado de C2 cuyo testigo acredita separación espacial y ausencia de impactos sobre el fundamento y las pruebas de separación
- **THEN** se devuelve impedido sin declarar completa la cobertura del faltante

#### Scenario: R2 C2 — Faltante de recurso sin independencia

- **WHEN** hay un aparente impedimento de C1 y un faltante coincidente de C2 cuya independencia no se acredita
- **THEN** se devuelve no determinable; la diferencia de recurso o clase no demuestra ajenidad

#### Scenario: R2 D1 — Faltante demostrado ajeno

- **WHEN** un faltante delimitado pertenece a un recurso espacialmente independiente y sus posibles objetivos no afectan selección, fundamento, fuentes usadas ni testigos de separación de un impedimento válido
- **THEN** se devuelve impedido; la excepción solo acredita ese impedimento y no compatibilidad global

#### Scenario: R2 D2 — Faltante que afecta el fundamento

- **WHEN** el mismo faltante espacialmente separado puede afectar la vigencia del efecto o una fuente del fundamento decisivo
- **THEN** se devuelve no determinable, aunque las unidades de uso sean disjuntas

#### Scenario: R2 E1 — Vigencia acreditada

- **WHEN** el único testigo del efecto coincidente está vigente en el corte y su vigencia cubre todo el periodo del efecto, con el resto suficiente
- **THEN** se devuelve impedido por uso incompatible

#### Scenario: R2 E2 — Vigencia contradictoria

- **WHEN** un testigo respalda el impedimento y otro del mismo hecho y corte lo declara retirado
- **THEN** se devuelve no determinable, sin elegir la versión favorable

#### Scenario: R2 F1 — Cobertura vacía contrastada

- **WHEN** universo aplicable, inventario y proyección están vacíos y coinciden en consulta, ámbito, fuente y revisión, con las demás condiciones suficientes
- **THEN** el vacío puede sustentar compatible según evidencia, sin demostrar exhaustividad operativa

#### Scenario: R2 F2 — Cobertura completa sin demostración

- **WHEN** una cobertura marcada completa no tiene universo resoluble o su proyección omite un miembro del universo
- **THEN** se devuelve no determinable, sin equiparar la marca con completitud

#### Scenario: R2 G1 — Restricción con concesión sintética

- **WHEN** una restricción coincidente tiene testigo vigente y concesión habilitada para emisor, fuente, clase de hecho y ámbito
- **THEN** se devuelve impedido únicamente según evidencia sintética

#### Scenario: R2 G2 — Restricción sin autoridad pertinente

- **WHEN** la concesión de una restricción está ausente, retirada o abarca otro ámbito, sin otro impedimento concluyente
- **THEN** se devuelve no determinable; no se concede autoridad al actor por su identificación

#### Scenario: R2 H1 — Consistencia sintética sin autenticidad real

- **WHEN** un paquete globalmente sintético satisface todas las comprobaciones internas, sin efectos incompatibles
- **THEN** se devuelve compatible según evidencia sin afirmar autenticidad operativa, disponibilidad real o confirmación

#### Scenario: R2 H2 — Estructura frente a semántica

- **WHEN** se compara un paquete legible con referencia colgante pertinente y otro con un campo estructural de tipo incorrecto
- **THEN** el primero produce no determinable y el segundo fallo técnico; ninguno produce compatibilidad

#### Scenario: R2 I1 — Fuentes y ausencias en el corte

- **WHEN** todos los testigos y universos usados, incluidas ausencias, límites y separación, coinciden con el único corte y manifiesto
- **THEN** se evalúan las demás condiciones sin atribuir al corte garantía concurrente real

#### Scenario: R2 I2 — Fuente fuera de revisión

- **WHEN** un efecto o testigo necesario usa r2 pero el manifiesto y corte de su fuente usan r1
- **THEN** se devuelve no determinable por visión no coherente, aunque exista cruce temporal

#### Scenario: R2 J1 — Impedimento sin cruce

- **WHEN** un efecto válido de C1 empieza a las 10:30 y la selección termina a las 10:30, con cobertura restante suficiente
- **THEN** se devuelve compatible según evidencia por adyacencia semiabierta

#### Scenario: R2 J2 — Cruce y periodo no acreditado

- **WHEN** se cambia el inicio del efecto anterior a 10:29 manteniendo respaldo suficiente, y en una variante separada su periodo queda sin acreditar
- **THEN** la variante con cruce devuelve impedido; la variante sin periodo acreditado devuelve no determinable

#### Scenario: B3 A — Cobertura con respaldo explícito válido

- **WHEN** una afirmación de cobertura seleccionada identifica un inventario único y un respaldo explícito válido con criterio de proyección, concesión para inventario, vigencia, ámbito y corte coincidentes, y universo/inventario/proyección coinciden
- **THEN** la cobertura puede sustentar compatible según evidencia si las demás condiciones son suficientes; localizar inventarioId por sí solo no habría bastado

#### Scenario: B3 B — Ausencia, referencia colgante y estructura inválida

- **WHEN** se evalúan variantes de una cobertura necesaria sin respaldoInventario, con un respaldo completo cuya acreditacionRef no resuelve, y con un respaldo presente de tipo incorrecto
- **THEN** las dos primeras variantes producen no determinable por cobertura insuficiente; la tercera produce fallo técnico antes de la semántica; no se busca otro respaldo para reparar la seleccionada

#### Scenario: B3 C — Respaldo dirigido a otro inventario

- **WHEN** la afirmación identifica I1 pero su respaldo explícito contiene hechoId I2 aunque I2 tenga evidencia válida
- **THEN** se devuelve no determinable por contradicción del vínculo; no se redirige la cobertura ni se hereda el respaldo exterior

#### Scenario: B3 D — Concesión retirada o no aplicable

- **WHEN** el respaldo del inventario selecciona una concesión retirada, o en variantes separadas una concesión que no incluye clase inventario o no cubre el ámbito
- **THEN** se devuelve no determinable; otra concesión habilitada no sustituye la explícitamente seleccionada

#### Scenario: B3 E — Revisión incompatible del respaldo

- **WHEN** el respaldo explícito del inventario declara r2 pero el hecho o corte requerido declara r1
- **THEN** se devuelve no determinable por incoherencia de revisión; no se elige una acreditación de otra revisión por orden o fecha

#### Scenario: B3 F — Respaldos y afirmaciones compatibles

- **WHEN** dos afirmaciones con ref distintos sobre el mismo inventario tienen respaldos distintos válidos, igual consulta/ámbito/procedencia/proyección y concesiones pertinentes compatibles, con las demás condiciones suficientes
- **THEN** puede devolverse compatible según evidencia usando la afirmación seleccionada; permutar las listas no cambia el resultado y no se combinan respaldos ni se vota

#### Scenario: B3 G — Evidencia pertinente incompatible

- **WHEN** junto al respaldo válido seleccionado existe otro respaldo pertinente que selecciona una concesión retirada, o una segunda afirmación del mismo inventario discrepa en contenido, o el universo declarado discrepa del inventario en variantes separadas
- **THEN** se devuelve no determinable; el respaldo seleccionado no oculta el conflicto y no se busca otro universo; una referencia de universo no resoluble produce insuficiencia en vez de una reparación automática

#### Scenario: B3 H — Inventario vacío respaldado

- **WHEN** un inventario enumerado vacío tiene respaldo explícito válido, universo aplicable vacío y proyección vacía concordantes, con las demás clases suficientes
- **THEN** el vacío puede sustentar compatible según evidencia, sin inferir no aplicabilidad ni autenticidad operativa

#### Scenario: B3 I — Identidades duplicadas

- **WHEN** hay dos hechos de inventario con el mismo hechoId, incluso idénticos, o dos referencias de cobertura con el mismo ref en una variante separada
- **THEN** se devuelve no determinable por duplicación semántica; no se deduplica ni se selecciona la primera entrada

#### Scenario: B3 J — Faltante sobre el respaldo de la ausencia

- **WHEN** la configuración aparentemente completa no contiene el bloque y un faltante acotado puede afectar el inventario, su referencia de cobertura, acreditación, vigencia o fuente usados para demostrar esa ausencia
- **THEN** se devuelve no determinable y no bloque-no-configurado concluyente; la separación espacial del faltante no elimina esa dependencia de B2

### Requirement: D4 — Visión lógica coherente

El conjunto utilizado SHALL corresponder a una visión lógica verificable de configuración, evidencia espacial, ocupaciones y restricciones. SHALL cubrir las revisiones de evidencia positiva y negativa y sus respaldos. Una hora o números de revisión aislados no SHALL acreditar coherencia. Si la visión necesaria no se acredita, no SHALL emitirse compatibilidad ni impedimento desde datos mezclados.

Precisión R2 B1/B2: el manifiesto SHALL coincidir con el corte sintético estructurado y las versiones de todas las fuentes usadas, incluidos universos vacíos, concesiones, testigos de límites y separación. Identidades duplicadas o versiones incompatibles no SHALL resolverse eligiendo una parte favorable. El corte no SHALL presentarse como mecanismo concurrente de producción.

Vigente: ADR-008/009 y guardas de disponibilidad; nuevo: contrato de lectura conjunta. Mecanismo transaccional o por revisiones, motor y participación operativa de escritores pendientes. No resuelve PC-05.

#### Scenario: Conjunto coherente

- **WHEN** el manifiesto cubre las fuentes y sus revisiones compatibles, incluidas ausencias y respaldos
- **THEN** el evaluador puede utilizar el conjunto para resolver las demás condiciones

#### Scenario: Cambio durante lectura

- **WHEN** la adquisición detecta un cambio que impide acreditar una visión conjunta
- **THEN** se devuelve no determinable por visión no coherente, sin elegir una porción favorable

#### Scenario: Ausencia sin revisión

- **WHEN** el manifiesto enumera filas existentes pero no respalda una fuente vacía decisiva
- **THEN** no se acredita coherencia suficiente para compatibilidad

### Requirement: D5 — Conclusiones y precedencia

La capability SHALL distinguir compatible según evidencia, impedido y no determinable, separados de entrada inválida, modalidad fuera de alcance y fallo técnico. SHALL aplicar la precedencia: entrada intrínsecamente inválida; fallo de adquisición o paquete mal formado; recurso no acreditado; modalidad excluida; configuración desconocida o incoherente; revisión desactualizada; bloque ausente según cobertura; extremos distintos del bloque existente; contradicción o incoherencia relevante; impedimento concluyente; insuficiencia restante; compatibilidad. Un impedimento no SHALL ocultar contradicción sobre su fundamento ni error técnico. La evaluación pura no SHALL usar reloj, I/O o persistencia ni modificar entradas. Las salidas no SHALL revelar datos privados de terceros ni garantizar reserva futura.

Precisión R2: la estructura ilegible de testigos o faltantes SHALL producir fallo técnico antes de evaluar semántica; un registro legible sin respaldo suficiente o con contenido contradictorio SHALL conservarse como no acreditado/contradictorio y no borrarse para obtener compatibilidad. D6 mantiene el rechazo de bloqueId repetido antes de clasificar bloque ausente, conforme a la precedencia de design. No se añaden resultados ni estados de Reserva.

Vigente: N02/N03/N04 y protección según responsabilidad. Nuevo: resultados, precedencia y pureza observable del alcance sintético. No crea estados de Reserva; autenticidad operativa y PC-11 permanecen pendientes.

#### Scenario: Compatibilidad completa

- **WHEN** entrada válida y evidencia completa, coherente y sin impedimentos satisfacen todas las condiciones
- **THEN** se devuelve compatible según evidencia, sin retener ni confirmar

#### Scenario: Entrada inválida y puerto fallido

- **WHEN** la entrada es intrínsecamente inválida aunque el puerto fallaría si se invocara
- **THEN** se devuelve entrada inválida sin llamar al puerto

#### Scenario: Fallo de adquisición

- **WHEN** el puerto falla o lanza excepción
- **THEN** se devuelve fallo técnico sin interpretar datos parciales como evidencia adquirida

#### Scenario: Paquete mal formado

- **WHEN** el puerto devuelve una estructura inválida que contiene un aparente impedimento
- **THEN** se devuelve fallo técnico y no se invoca la evaluación semántica

#### Scenario: Recurso no acreditado

- **WHEN** la evidencia no acredita identidad del recurso consultado
- **THEN** se devuelve no determinable, sin deducir modalidad

#### Scenario: Privacidad y pureza

- **WHEN** se repite la evaluación con el mismo paquete sintético y efectos que contienen referencias internas
- **THEN** se obtiene el mismo resultado sin mutación, escrituras ni divulgación de referencias, personas o importes ajenos

### Requirement: D6 — Configuración explícita por recurso y fecha

La configuración SHALL identificar explícitamente recurso, fecha, revisión y bloques con extremos completos, sin generar bloques desde horarios comerciales, duración uniforme o recurrencias no resueltas. La ausencia de bloque SHALL distinguirse según cobertura completa o parcial. Dentro de una revisión de configuración del recurso y fecha, cada bloqueId SHALL ser único; cualquier repetición SHALL rechazarse como contradicción semántica, incluso con datos idénticos, sin deduplicación silenciosa. Cambios no SHALL alterar selección o compromisos automáticamente.

Vigente: RN-02 y A-01–A-03. Nuevo: configuración explícita y unicidad estricta de bloqueId, pendiente de aprobación. Gestión real, vigencia de cambios sobre compromisos y permisos siguen pendientes; HU07/RF09 y HU03/RF03.

#### Scenario: Duraciones variables

- **WHEN** la configuración explícita contiene bloques 09:00–10:00 y 10:00–11:30 con IDs únicos
- **THEN** ambos se evalúan con sus extremos propios; adyacencia se interpreta con el núcleo vigente

#### Scenario: Bloque ausente con cobertura completa

- **WHEN** en la revisión aplicable y coherente la configuración completa no contiene el bloque seleccionado
- **THEN** se devuelve impedido por bloque no configurado

#### Scenario: Bloque ausente con cobertura parcial

- **WHEN** el bloque no aparece pero la configuración es parcial
- **THEN** se devuelve no determinable, sin acreditar inexistencia

#### Scenario: Horario comercial insuficiente

- **WHEN** solo se dispone del horario de atención y no de configuración reservable
- **THEN** no se generan bloques y la configuración queda desconocida

#### Scenario: Identificador repetido

- **WHEN** la revisión contiene dos entradas con el mismo bloqueId aunque tengan extremos idénticos
- **THEN** se rechaza el conjunto como evidencia contradictoria y se devuelve no determinable, sin deduplicar
