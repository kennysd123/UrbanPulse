# Design

## Context

La [propuesta](proposal.md) selecciona cinco precisiones temporales para la capability existente. LB-4 corresponde a la [spec principal R2](../../specs/confirmacion-consistente/spec.md), de 15 580 bytes y SHA-256 `f102063b869f8c73f44c9f9a8d873a81d664adb26850aa11517ee4a2f08f2e65`. La [aprobación histórica de R2 y Pre-Sync](../formalizar-contratos-confirmacion-mvp/approval.md) y la creación controlada del destino exacto respaldan su procedencia. El expediente PC-04 registra las elecciones humanas conversacionales y la evaluación **CON OBSERVACIONES**. El change R2.1 aporta antecedentes conceptuales. Las cinco unidades del [delta](specs/confirmacion-consistente/spec.md) quedan en estado Propuesta.

## Goals / Non-Goals

- **Objetivos.** Delimitar el resultado de la comparación temporal y distinguir solicitud inicial, completitud posterior, aceptación de condiciones y evaluación de confirmación. Conservar la selección propia de cada modalidad.
- **Exclusiones.** Acreditación espacial, ocupación efectiva, preparación, desmontaje, liberación, día completo, permisos, emisión y efectos contractuales, mecanismos de concurrencia, contratos operativos, estados adicionales y cambios financieros o de infraestructura. Se aplican las exclusiones detalladas en la [propuesta](proposal.md).

## Decisions

Estas decisiones son semánticas candidatas para revisión. Los identificadores A y EA son referencias de análisis.

| Unidad | Precisión y frontera | Alternativa examinada |
|---|---|---|
| A-01 | Adyacencia e intersección se determinan sobre los periodos que efectivamente se comparan. El resultado temporal por sí solo deja abierta la disponibilidad de N04. | T2 incluiría ambos extremos y haría coincidir periodos contiguos. T3 exigiría reglas entre convenciones distintas. T1 permite contigüidad y respeta duraciones variables. |
| A-02 | `America/Lima` fija el significado funcional común. Una referencia sin aclarar no acredita comparabilidad. | Aceptar horas ambiguas permitiría comparar textos con significados distintos. La referencia común puede aplicarse sin prescribir campos, formatos, bibliotecas o almacenamiento. |
| A-03 | El periodo completo requiere extremos explícitos, fechas y horas comparables y orden positivo. En cancha la selección de fecha y bloque aporta los extremos configurados. En karaoke el intervalo que cruza medianoche requiere fecha final explícita. | Inferir un día o invertir los extremos podría cambiar el periodo solicitado. Se mantiene la necesidad de datos explícitos y el tratamiento operativo queda pendiente. |
| A-04 | La fecha mínima de RF07 inicia la solicitud junto con personas y servicios. La completitud horaria pertenece a una etapa posterior y la solicitud conserva los efectos de N02. | Exigir horario completo al registrar restringiría solicitudes admitidas por RF07. Interpretar una fecha aislada como contratación del día introduciría P04-07. |
| A-05 | Antes de iniciar la evaluación destinada a determinar si procede confirmar, el periodo debe estar completo, ser válido y corresponder a las condiciones aceptadas dentro de UrbanPulse. Si difiere del aceptado, falta aceptación correspondiente para ese periodo. Las consultas preliminares durante la coordinación se rigen por N02. La precondición de A-05 deja abierto el orden técnico de las verificaciones de N03 y N04. | Equiparar completitud con aceptación o trasladar la aceptación a otro periodo omitiría la correspondencia. El mecanismo de aceptación, su representación y la gestión de cambios quedan en PC-01/09. |

### Modalidades

| Modalidad | Selección o solicitud vigente | Aplicación de las precisiones |
|---|---|---|
| Cancha · F-01 | Recurso, fecha y bloque configurado de duración variable. Reserva directa. | A-01 compara los extremos del bloque. A-03 conserva el bloque y su fecha. EA-01 y la frontera EA-07. |
| Karaoke · F-02 | Sala, fecha e intervalo. Reserva directa. | A-01/A-02 permiten comparar intervalos válidos. A-03 exige fecha final explícita en cruces de medianoche. EA-02/04 y la frontera EA-07. |
| Salón · F-03 | Solicitud, revisión y coordinación con los datos de RF07. | A-04 admite horario inicial parcial. A-05 exige el periodo completo correspondiente a las condiciones aceptadas antes de evaluar confirmación. EA-06/08/12. |
| Recreo · F-04 | Solicitud de evento privado sobre el ambiente o espacio definido por el propietario. | A-04/A-05 se aplican a esa unidad. La fecha de solicitud carece por sí sola de efecto de exclusividad sobre el establecimiento o el día. EA-06/08/12. |

Los flujos F-01–F-04 y los hechos diferenciados de Solicitud y Reserva conservan su alcance. El diseño interno sitúa la coordinación en las responsabilidades existentes de Reservas, Solicitudes y Disponibilidad, con Recursos para la selección configurada. Se preservan el monolito modular, las cuatro capas y las fronteras de ADR-003/004, ADR-010/011 y ADR-012. [Flujos](../../../Doc/03-diseño-software/03-flujos-de-reserva.md) · [Estados y transiciones](../../../Doc/03-diseño-software/02-estados-y-transiciones.md) · [Diseño interno](../../../Doc/03-diseño-software/diseño-interno/diseño-interno-de-modulos.md) · [Catálogo ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)

### Trazabilidad

| Unidad | Elección o antecedente | Relación con fuentes vigentes |
|---|---|---|
| A-01 | D01/T1 expresos. CA-05 aporta un antecedente conceptual sobre extremos. | RN-01–RN-03 identifican las selecciones por modalidad. N04/S08–09 aportan el contexto de disponibilidad e incompatibilidad, con PC-04/05 abiertos. |
| A-02 | D03 expresa `America/Lima`. P04-05 precisa comparabilidad. | RC05 establece el contexto geográfico de Huamanga. La zona procede de D03. |
| A-03 | D02, aclaración §14.2 y P04-05 expresan completitud por etapa, orden y fecha final explícita. | RN-01–RN-03 y N01 respaldan los datos de selección. HU03/RF04 y HU04/RF06 son asociaciones contextuales. |
| A-04 | Aclaración D02 §14.2 y P04-05 expresan admisión horaria parcial al inicio. | HU05 → RF07 es explícito para la solicitud de evento. RF07 y RN-05 fijan el mínimo. DF-01 y RN-06 delimitan el recreo. N02/S04 conservan los efectos de coordinación. |
| A-05 | Aclaración D02 §14.2 y el alcance humano G4 respaldan la correspondencia temporal candidata. | DF-02/03, RN-09–RN-11 y N03/S06 respaldan aceptación interna y guardas. N04/S09 conserva disponibilidad al confirmar. HU05/HU08 y RF07/RF10/RF12 son contexto para DF-02, cuya cobertura detallada sigue pendiente. |

El vínculo entre una precisión temporal y una norma vigente se limita a lo documentado en cada fila. Se conservan los niveles de aprobación de las RN y las relaciones documentadas de HU/RF/DA. [Expediente PC-04, §§4–5, 7, 14.2 y 15.2](../../../decision-workspace/PC-04-decisiones-y-antecedentes.md) · [HU](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RF](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [RC y DF](../../../Doc/01-analisis-de-sistema/05-restricciones.md) · [RN y PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) · [Antecedente conceptual](../modelo-reservas-confirmacion-consistente/specs/confirmacion-consistente/spec.md)

### Escenarios

| EA | Unidad | Contexto y actuación | Resultado que se revisa | Fuente y frontera |
|---|---|---|---|---|
| EA-01 | A-01 | Comparar bloques válidos contiguos de cancha. | El extremo común carece de solapamiento. | D01/T1, C05/C07. Resultado temporal. |
| EA-02 | A-01 | Comparar intervalos válidos de karaoke con intersección interior. | Se identifica el tramo de cruce. | D01, C06/C11. La comparación no decide la compatibilidad física. |
| EA-03 | A-03 | Evaluar separadamente extremos iguales e invertidos. | Ambos periodos son inválidos. | P04-05, C18/C29. Sin corrección por inferencia. |
| EA-04 | A-03 | Evaluar un cruce de medianoche con y sin fecha final explícita. | La primera variante puede satisfacer la condición temporal. La segunda queda incompleta. | D02, P04-05, C08/C09. Sin sumar un día. |
| EA-05 | A-02 | Intentar comparar con referencia ambigua o contradictoria. | Comparabilidad sin acreditar mientras falte aclaración. | D03, C21. Sin contrato de entrada. |
| EA-06 | A-04 | Registrar solicitud inicial de evento con mínimos RF07 y horario parcial. | Las horas faltantes no impiden por sí solas registrar. | RF07, §14.2, C10. Se conservan N01/N02. |
| EA-07 | A-03/A-04 | Revisar la frontera de selección directa incompleta. | El bloque o intervalo requerido por su modalidad sigue siendo exigible. | N01/S01, RN-02/03 y §15.2. Referencia de frontera sin escenario nuevo. |
| EA-08 | A-05 | Completar el periodo con extremos válidos durante la coordinación, sin aceptación interna del cliente. | El periodo satisface la validez temporal y falta la aceptación correspondiente si se pretende evaluar la confirmación. | §14.2, DF-02 y N02/S04. Sin transición adicional. |
| EA-09 | A-05 | Revisar la frontera de periodo completo sin aceptación. | La aceptación sigue siendo necesaria. | N03/S06 cubre la guarda general y EA-08 la completitud posterior. Sin escenario duplicado. |
| EA-10 | A-05 | Revisar un periodo aceptado con disponibilidad sin acreditar. | Sigue faltando una guarda de confirmación. | Regresión por referencia a N03/N04, S09 y, cuando corresponda, N08/S17. |
| EA-11 | A-05 | Revisar el efecto de un cambio tras una consulta favorable. | La consulta previa carece de efecto de garantía para confirmar. | Regresión por referencia a N02/S03, N04/S09 y C01/C17. Sin decidir cómo tramitar el cambio. |
| EA-12 | A-05 | Confrontar un periodo evaluado distinto del que consta en las condiciones aceptadas. | La aceptación anterior no acredita el periodo evaluado. | §14.2, DF-02 y mandato G4. Sin decidir versionado, reapertura o reprogramación. |

## Risks / Trade-offs

- Extender adyacencia a disponibilidad o liberación física → limitar el resultado al par comparado y revisar EA-10/11 contra R2.
- Hacer uniforme la selección de cancha y karaoke o exigir horas completas al registrar un evento → revisar F-01–F-04, RF07 y EA-04/06/07.
- Trasladar una aceptación a otro periodo → revisar EA-08/12 y citar N03/S06 para la guarda ya vigente.
- Arrastrar CA-05 completo, CA-07 u otros antecedentes → cotejar cada obligación nueva con A-01–A-05. La nota de N04 sobre extremos pendientes se conserva íntegra durante G4. G5/G6 deben revisar su convivencia con la propuesta y cualquier edición de N04 requiere alcance adicional.
- Confundir revisión documental con aprobación o ejecución → vincular la revisión a huellas y registrar cada puerta en [approval.md](approval.md).

## Open Questions

- **G5/G6.** Tratamiento de la nota histórica de N04 y revisión de la convivencia de deltas para un destino futuro. Cualquier incorporación requiere revisar el texto y autorizar la operación sobre el destino exacto.
- **Fases posteriores.** PC-01/09 conservan el contrato de aceptación y el tratamiento de cambios. PC-03 conserva el iniciador. P04-04 conserva la comunicación operativa y P04-05 el tratamiento operativo de datos incompletos o inválidos y cambios de configuración. PC-05 conserva el mecanismo concurrente y PC-11 los permisos. RF13 y las demás materias excluidas conservan sus estados. Estas decisiones quedan fuera del núcleo A-01–A-05.
