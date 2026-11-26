# Revisión del change — R1

- Estado metodológico: Propuesta documental; PENDIENTE de revisión y aprobación humana.
- Encargo de preparación: G7-F9-OPENSPEC-PREPARATION-01, 17/11/2026; autoriza exclusivamente crear este change documental.
- Rama de preparación: `codex/modelo-reservas-confirmacion-consistente`.
- HEAD base: `64b17ecf006ea8ae7cee4c71c8e44de4855e0153`.
- Artefactos revisables: [proposal](proposal.md), [spec](specs/evaluacion-interna-disponibilidad-cancha/spec.md), [design](design.md) y [tasks](tasks.md).
- Aprobación normativa D1–D6: PENDIENTE.
- Aprobación técnica de esta revisión concreta: PENDIENTE; conformidad previa para diseñar no la sustituye.
- Evidencia de aprobación del responsable: no emitida ni registrada.
- Aprobación Apply: PENDIENTE, sin autorización.
- Validación documental: resultados y SHA-256 de revisión se entregan en el informe de preparación; no son firmas ni hashes de aprobación.
- Verify funcional, pruebas de producto y disponibilidad operativa: no ejecutados ni acreditados.
- Staging/commit: no autorizados. Push/PR: no autorizados.
- Sync: no autorizado. Cierre/Archive: no autorizado.

## Historial

Esta entrada registra únicamente la preparación autorizada de R1, no una decisión humana de aprobación. D1–D6, contratos y unicidad estricta de bloqueId permanecen candidatos. Cualquier edición posterior requiere revisar nuevamente los artefactos y sus huellas antes de aprobar o autorizar Apply.

A-01–A-05 y las aprobaciones G5/G6-B se preservan; no se modifican antecedentes. PC-04, P04-05, PC-05 y PC-11 siguen abiertos; RF13 pendiente y ADR-012 propuesta. Sin fuentes reales, garantía concurrente, nuevos permisos, reserva, retención o pago. Aprobar contenido no autorizará automáticamente implementación ni publicación.

## Aprobación humana de contenido R1 — 17/11/2026, America/Lima

- **Fecha efectiva del registro:** 17/11/2026, zona America/Lima.
- **Autorización y procedencia:** el responsable del proyecto, mediante el encargo expreso `G7-F9-R1-APPROVAL-REGISTRATION-01`, aprobó el contenido de la revisión documental R1 y autorizó exclusivamente registrar esa aprobación en este archivo. Este asiento no atribuye autoridad adicional, firmas digitales ni aprobaciones de terceros.
- **Estado vigente de R1:** contenido normativo y técnico de D1–D6 aprobado por el responsable exclusivamente para el primer evaluador interno sintético de disponibilidad de cancha. Incluye contratos, escenarios, validaciones, precedencia y unicidad estricta de `bloqueId`, con rechazo de cualquier repetición incluso idéntica. La cabecera y el historial anteriores conservan el estado previo; este asiento registra la decisión posterior sin reescribirlos.
- **Identidad de la revisión:** change `definir-evaluador-interno-disponibilidad-cancha`, capability `evaluacion-interna-disponibilidad-cancha`, revisión R1; rama `codex/modelo-reservas-confirmacion-consistente`, HEAD base `64b17ecf006ea8ae7cee4c71c8e44de4855e0153`.

### Artefactos exactos aprobados y verificados antes del registro

| Artefacto | SHA-256 |
|---|---|
| [proposal.md](proposal.md) | `883EAC2058619306D11A511C5342263D2CE3E3DB7AB6FF14D78EC58E685C26D4` |
| [design.md](design.md) | `0D74A4FCD50CC784AD4D330D26A6094EFA11B9806BDA49C7D3220D48EE1DEF29` |
| [specs/evaluacion-interna-disponibilidad-cancha/spec.md](specs/evaluacion-interna-disponibilidad-cancha/spec.md) | `39B4E33FE7ACAA98E46093A6DBC49F9D45F9E3322798A056DC0DE200EF3ED121` |
| [tasks.md](tasks.md) | `5015FC20DB40C1EB2F9022E6D7A550C2DEF02BDDC302BC3094DB1BC6B0A049C7` |

Las cuatro huellas se recalcularon y coincidieron con la autorización antes de escribir. Identifican los bytes aprobados; no son firmas digitales. No se modifica ninguno de esos artefactos ni se marcan tareas. Sus expresiones históricas de pendiente se interpretan mediante este asiento acotado a las huellas indicadas, sin alterar su contenido.

### Alcance conservado y puertas pendientes

- Se conservan íntegramente A-01–A-05 y las aprobaciones G5/G6-B. No se cierran globalmente PC-04, P04-05, PC-05 o PC-11; RF13 continúa pendiente y ADR-012 propuesta.
- Esta aprobación no acredita disponibilidad operativa, fuentes reales, autenticación, pagos, retenciones, reservas ni confirmación concurrente; no adopta motor relacional definitivo ni autoriza G7-F10.
- **Apply sigue pendiente y no autorizado.** Las diez tareas de implementación permanecen pendientes. Pruebas funcionales, Verify y revisión de implementación no se acreditan por este registro.
- Sync, Archive/cierre, staging, commit, push y PR siguen sin autorización. No hay incorporación a specs principales, cambios de backend, README, tsconfig, handoff o expedientes históricos.
- Procedimiento utilizado: [SDD.md](../../../SDD.md), secciones «Flujo y puertas humanas» y «Registro complementario del change»: conservar historial, vincular aprobación humana a revisión exacta y separar contenido aprobado, validación técnica y permiso Apply. La instrucción actual limita la escritura a este registro y excluye expresamente el handoff. No se requiere modificar otro artefacto para registrar esta decisión.
- Cualquier cambio posterior de contenido, alcance o contrato deberá someterse a revisión humana renovada; el presente asiento no aprueba revisiones futuras. La validación OpenSpec posterior y la nueva huella de este archivo se informan en la entrega, sin autorreferencia ni aprobación automática.

## Aprobación humana de contenido R2 — 18/11/2026, America/Lima

- **Fecha efectiva del registro:** 18/11/2026, zona America/Lima.
- **Autorización humana recibida:** el responsable del proyecto aprobó expresamente el contenido documental R2 mediante `G7-F9-R2-APPROVAL-REGISTRATION-01` y autorizó únicamente añadir este asiento. No se atribuyen firmas digitales, credenciales ni aprobaciones de terceros.
- **Identidad exacta:** change `definir-evaluador-interno-disponibilidad-cancha`, capability `evaluacion-interna-disponibilidad-cancha`, revisión R2; rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `64b17ecf006ea8ae7cee4c71c8e44de4855e0153`.
- **Contenido aprobado:** B1 — fundamentos estructurados y verificables mediante testigos sintéticos tipados; B2 — representación y evaluación conservadora de la pertinencia de faltantes. Incluye el catálogo cerrado de afirmaciones, B1.1–B1.8, B2.1–B2.4, los escenarios complementarios A–J y las tareas ajustadas.
- **Conservación de R1:** se mantiene su contrato no modificado, incluidos D1–D6, la precedencia establecida y la unicidad estricta de `bloqueId`, que rechaza repeticiones incluso idénticas. El asiento R1 y todo el historial anterior se conservan íntegros y vinculados a sus huellas originales. R2 se aprueba mediante esta decisión independiente, no por extensión automática de R1.

### Huellas exactas verificadas antes del registro R2

| Artefacto | SHA-256 | Alcance |
|---|---|---|
| [design.md](design.md) | `97E9ABAA93A450A46F1690BFCC326444AB6BB6AA4636F92FE8BAA36D3CF2E042` | R2 aprobada |
| [specs/evaluacion-interna-disponibilidad-cancha/spec.md](specs/evaluacion-interna-disponibilidad-cancha/spec.md) | `3A6F738CF3576B1E563E3365C9D888974759F0D4294C11E4B5C60C5BB7530909` | R2 aprobada |
| [tasks.md](tasks.md) | `9D3610810A49C8936DDFEC91CCD906DAB5EDB65BD4E4385DA1F2A28E85C76765` | R2 aprobada, diez tareas pendientes |
| [proposal.md](proposal.md) | `883EAC2058619306D11A511C5342263D2CE3E3DB7AB6FF14D78EC58E685C26D4` | R1 preservada, propósito conservado |
| approval.md anterior a este asiento | `8872C64E2A4BC1738E203E69BA19F8349F7F946DA703E3FC41E051B3AD793791` | Registro histórico R1 preservado; no es la huella de este archivo ampliado |
| [.openspec.yaml](.openspec.yaml) | `B75D296D3B54880B00A14FD17257D690F593CD5D3DB17201D597C19528A9F905` | Metadatos preservados |

Las seis huellas coincidieron antes de escribir. Se comprobaron seis requisitos, 49 escenarios y diez tareas pendientes; no se modifican los cuatro artefactos normativos ni los metadatos. Las cabeceras de R2 candidata y pendiente conservan el estado previo a esta decisión y se interpretan junto con este asiento posterior, acotado a las huellas indicadas. Las huellas identifican bytes; no constituyen firmas digitales. La nueva huella de approval.md y la validación OpenSpec posterior se informan fuera de este archivo.

### Alcance sintético, limitaciones y puertas pendientes de R2

- La aprobación se limita al evaluador interno sintético. La consistencia interna entre afirmaciones y testigos no demuestra autenticidad ni exhaustividad del mundo real. No acredita disponibilidad operativa, autenticidad de compromisos del establecimiento, autoridad operativa de propietarios, gestión de reservas, retenciones, confirmaciones, pagos, concurrencia productiva ni cumplimiento completo de RF03.
- Se preservan A-01–A-05 y las aprobaciones G5/G6-B. PC-04, P04-05, PC-05 y PC-11 permanecen abiertos; RF13 pendiente y ADR-012 propuesta. No se amplían modalidades ni se inicia G7-F10.
- **Apply e implementación siguen pendientes y sin autorización.** Este asiento no reanuda el encargo de implementación anterior ni acredita pruebas funcionales, Verify de implementación o revisión humana del diferencial de código. Las diez tareas permanecen sin ejecutar.
- Sync, Archive/cierre, staging, commit, push y PR continúan sin autorización. No se actualizan backend, specs principales, expedientes históricos, handoff ni otros artefactos. No se crea R3.
- Cualquier cambio posterior de contenido, alcance o contrato requiere nueva revisión humana de los artefactos exactos. Registrar esta aprobación y validar OpenSpec no autoriza implementación ni publicación automática.

## Aprobación humana de contenido R3 — 18/11/2026, America/Lima

- **Fecha efectiva del registro:** 18/11/2026, zona America/Lima.
- **Autorización humana expresa:** el responsable del proyecto aprobó el contenido documental R3 mediante `G7-F9-R3-APPROVAL-REGISTRATION-01` y autorizó exclusivamente registrar esta decisión en approval.md. No se atribuyen firmas digitales, credenciales ni autoridad o aprobaciones de terceros.
- **Identidad exacta:** change `definir-evaluador-interno-disponibilidad-cancha`, capability `evaluacion-interna-disponibilidad-cancha`, revisión R3; rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `64b17ecf006ea8ae7cee4c71c8e44de4855e0153`.
- **Contenido aprobado:** exclusivamente B3 — respaldo explícito del inventario: B3.1 identidad, criterio y contenido; B3.2 ámbito, concesión, vigencia y corte; B3.3 cardinalidad y tratamiento de conflictos; B3.4 dependencias respecto de B2. Se aprueban también los diez escenarios complementarios B3 A–J y los ajustes asociados de tareas.
- **Conservación:** D1–D6 de R1 y B1/B2 de R2 permanecen sin reabrirse, incluida la precedencia y la unicidad estricta de bloqueId. Los asientos históricos R1/R2 y sus huellas se conservan íntegros; esta aprobación R3 es una decisión expresa independiente, no una extensión automática de aquellas.

### Huellas exactas verificadas antes del registro R3

| Artefacto | SHA-256 | Alcance |
|---|---|---|
| [design.md](design.md) | `8489D5BFF67E3B9C4357E141E2A6FA7E277EC2D74B5C7B7B98A01734B5A58F2B` | R3 aprobada |
| [specs/evaluacion-interna-disponibilidad-cancha/spec.md](specs/evaluacion-interna-disponibilidad-cancha/spec.md) | `5CDC141955E4B2CD33B50D8309217EA0F31070D869EA5DFBBEF83BEC70A62821` | R3 aprobada |
| [tasks.md](tasks.md) | `355498D6436466EE2B90DEE2331828B9E3A3548DB08F83E751071FEE406B624F` | R3 aprobada; diez tareas pendientes |
| [proposal.md](proposal.md) | `883EAC2058619306D11A511C5342263D2CE3E3DB7AB6FF14D78EC58E685C26D4` | Artefacto preservado |
| approval.md anterior a este asiento | `75AE069C475F6677B41485BBCF7114D30C05C942230C5A20353FE3CA5B92C223` | Historial R1/R2 preservado; no es la huella del archivo ampliado |
| [.openspec.yaml](.openspec.yaml) | `B75D296D3B54880B00A14FD17257D690F593CD5D3DB17201D597C19528A9F905` | Metadatos preservados |

Las seis huellas coincidieron antes de escribir. Se comprobaron seis requisitos, 59 escenarios y diez tareas pendientes, con validación OpenSpec estricta satisfactoria. Los cuatro artefactos normativos y los metadatos no se modifican. Sus cabeceras de R3 candidata/no aprobada conservan el estado anterior y se interpretan mediante este asiento posterior, limitado a las huellas indicadas. Las huellas identifican bytes y no constituyen firmas digitales. La validación posterior y la nueva huella de approval.md se informan fuera de este archivo.

### Alcance aprobado, exclusiones y puertas pendientes de R3

- La afirmación de cobertura selecciona explícitamente el respaldo de un inventario exacto. El respaldo es opcional en la estructura recibida, pero obligatorio para acreditar cobertura; no se busca ni sustituye automáticamente otro. Se verifican identidad, fuente, revisión, concesión, vigencia, criterio y corte, además de la correspondencia entre universo, inventario y proyección.
- Los respaldos compatibles pueden coexistir conforme a B3.3; los contradictorios pertinentes impiden acreditar cobertura. IDs duplicados no se deduplican. Los faltantes B2 que afecten el inventario o su acreditación impiden fundamentar conclusiones dependientes. No hay selección por orden, fecha o votación.
- El alcance sigue siendo interno y sintético: la consistencia de testigos no demuestra autenticidad ni exhaustividad operativa, autoridad real de propietarios, disponibilidad real, concurrencia productiva ni cumplimiento completo de RF03. No incorpora fuentes operativas ni nuevas capacidades de reserva, retenciones, confirmaciones o pagos. No constituye cierre de disponibilidad operativa ni evidencia de implementación o pruebas funcionales.
- Se preservan A-01–A-05 y G5/G6-B, D1–D6 y B1/B2. PC-04, P04-05, PC-05 y PC-11 siguen abiertos; RF13 continúa pendiente y ADR-012 propuesta.
- **Apply e implementación siguen pendientes y sin autorización.** Este registro no reanuda encargos anteriores de implementación ni marca tareas ejecutadas. Pruebas, Verify de implementación y revisión humana del diferencial de código siguen pendientes.
- Sync, Archive/cierre, staging, commit, push y PR permanecen sin autorización. No se modifica backend, handoff, expedientes históricos, specs principales ni otros artefactos. No se inicia G7-F10 ni se crea R4 automáticamente.
- Cambios posteriores de contenido, alcance o contrato requieren nueva revisión humana sobre los artefactos exactos. El registro documental y la validación OpenSpec no autorizan Apply ni publicación automática.

## Aprobación humana de contenido R4 — 18/11/2026, America/Lima

- **Fecha efectiva del registro:** 18/11/2026, zona America/Lima.
- **Autorización humana expresa:** el responsable del proyecto aprobó el contenido documental R4 mediante `G7-F9-R4-APPROVAL-REGISTRATION-01` y autorizó exclusivamente registrar esta decisión en approval.md. No se atribuyen firmas digitales, credenciales ni autoridad o aprobaciones de terceros.
- **Identidad exacta:** change `definir-evaluador-interno-disponibilidad-cancha`, capability `evaluacion-interna-disponibilidad-cancha`, revisión R4; rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `64b17ecf006ea8ae7cee4c71c8e44de4855e0153`.
- **Contenido aprobado:** exclusivamente B4 — acreditación individual de asignaciones espaciales y comprobación de independencia mediante `alcanceRef`: B4.1 asignación seleccionada; B4.2 asignación del otro recurso; B4.3 alcance e independencia; B4.4 suficiencia conjunta. Se aprueban también los diez escenarios complementarios B4 A–J y los ajustes asociados de tareas.
- **Conservación:** se conservan las aprobaciones históricas R1, R2 y R3, manteniendo D1–D6 de R1, B1/B2 de R2 y B3 de R3 sin reabrirse, incluida la precedencia establecida y la unicidad estricta de `bloqueId`. Los asientos históricos R1/R2/R3 y sus huellas se conservan íntegros; esta aprobación R4 es una decisión expresa independiente, no una extensión automática de aquellas.

### Huellas exactas verificadas antes del registro R4

| Artefacto | SHA-256 | Alcance |
|---|---|---|
| [design.md](design.md) | `82343B2E2E4BD5DAA812014E41498665FC00C3B2E2054525203C7C9E0B66334D` | R4 aprobada |
| [specs/evaluacion-interna-disponibilidad-cancha/spec.md](specs/evaluacion-interna-disponibilidad-cancha/spec.md) | `A6C379F4AE6DB38C8CAAB992672CEA1E4201F56F2D6B8F43AF8A40AEB2ACB742` | R4 aprobada |
| [tasks.md](tasks.md) | `0DFE5106CAB4DF195CC7EB008E87717206044CD663ED970E9210E571640A6D56` | R4 aprobada; diez tareas pendientes |
| [proposal.md](proposal.md) | `883EAC2058619306D11A511C5342263D2CE3E3DB7AB6FF14D78EC58E685C26D4` | Artefacto preservado |
| approval.md anterior a este asiento | `C9A7B20C56FE03CB824918A8846269C88CB68153B1D8E703EB42A1F0CBA89514` | Historial R1/R2/R3 preservado; no es la huella del archivo ampliado |
| [.openspec.yaml](.openspec.yaml) | `B75D296D3B54880B00A14FD17257D690F593CD5D3DB17201D597C19528A9F905` | Metadatos preservados |

Las seis huellas coincidieron antes de escribir. Se comprobaron seis requisitos, 69 escenarios y diez tareas pendientes, con validación OpenSpec estricta satisfactoria. Los cuatro artefactos normativos y los metadatos no se modifican. Sus menciones históricas de R4 candidata/no aprobada conservan el estado anterior y se interpretan mediante este asiento posterior, limitado a las huellas indicadas. Las huellas identifican bytes y no constituyen firmas digitales. La validación posterior y la nueva huella de approval.md se informan fuera de este archivo.

### Alcance de B4 aprobado, exclusiones y puertas pendientes de R4

- **Acreditación individual y comprobación de independencia B4:**
  - El respaldo exterior de evidencia espacial acredita la asignación del recurso seleccionado.
  - `espacioEvaluadoRef` identifica ese mismo hecho.
  - `relacion.respaldo` acredita la asignación de `otroRecursoId`.
  - Ambos respaldos utilizan `igualdad-con-testigo`.
  - `alcanceRef` identifica exactamente ambas asignaciones.
  - La clase `alcance` aplica el criterio fijo `huellas-disjuntas`.
  - Ambas asignaciones requieren ámbito, vigencia, concesión y corte coherentes.
  - La cobertura del inventario de relaciones se acredita por separado.
  - La ausencia de acreditación o una contradicción pertinente impide concluir independencia.
  - Los espacios compartidos continúan fuera del alcance inicial.
  - No se incorporan campos ni criterios nuevos.
- **Alcance sintético y limitaciones:** la aprobación se limita al evaluador interno sintético. La consistencia entre afirmaciones y testigos no demuestra autenticidad ni exhaustividad del mundo real. No acredita disponibilidad operativa, autenticidad de compromisos del establecimiento, autoridad operativa de propietarios, gestión de reservas, retenciones, confirmaciones, pagos, concurrencia productiva ni cumplimiento completo de RF03. No incorpora fuentes operativas ni nuevas capacidades transaccionales.
- **Preservación:** se preservan A-01–A-05 y las aprobaciones G5/G6-B, D1–D6 de R1, B1/B2 de R2 y B3 de R3. PC-04, P04-05, PC-05 y PC-11 continúan abiertos; RF13 continúa pendiente y ADR-012 propuesta. No se amplían modalidades ni se inicia G7-F10.
- **Puertas pendientes:**
  - **Apply e implementación siguen pendientes y sin autorización.** Este asiento no reanuda ningún encargo de implementación ni marca tareas como ejecutadas. Pruebas, Verify de implementación y revisión humana del diferencial de código permanecen pendientes. Las diez tareas continúan sin ejecutar.
  - Sync, Archive/cierre, staging, commit, push y PR permanecen sin autorización. No se modifica backend, handoff, expedientes históricos, specs principales ni otros artefactos. No se crea R5.
  - Cualquier cambio posterior de contenido, alcance o contrato requiere una nueva revisión humana de los artefactos exactos. El registro documental y la validación OpenSpec no autorizan Apply ni publicación automática.

## Decisión humana de cierre de G7-F9 R4 — 26/11/2026, America/Lima

- **Registro** `G7-F9-R4-HUMAN-CLOSURE-REGISTRATION-01`.
- **Mandato y responsable.** El responsable de UrbanPulse que emitió el mensaje humano `G7-F9-R4-HUMAN-CLOSURE-AUTHORIZATION-01` aprobó expresamente el cierre. La fecha efectiva verificada es el 26/11/2026 a las 17:14:40 America/Lima (`2026-11-26T22:14:40Z`). La referencia saneada es la conversación local `01a219a5-4ae8-7492-9847-3e8a1e9657c5`, turno `01a219ec-d3af-77c0-b748-65456cb40798`, mensaje humano `01a219ec-d416-7a23-839c-6b88963f7358`.
- **Revisión aprobada.** Change `definir-evaluador-interno-disponibilidad-cancha`, revisión R4 y expediente en `28678d780bf220e727dbae6ddfaacc38df552489`. El dictamen `G7-F9-R4-FINAL-CLOSURE-READINESS-REVIEW-01` lo declaró apto con observaciones no bloqueantes.
- **Decisión y alcance.** Se aprueba el cierre humano de G7-F9 R4 exclusivamente para el evaluador interno sintético de disponibilidad de cancha en memoria. El alcance excluye disponibilidad operativa real, persistencia de disponibilidad, concurrencia productiva, confirmación de reservas reales, procesamiento de pagos, despliegue y publicación.
- **Evidencia.** El cierre se fundamenta en las aprobaciones R1–R4, el mandato previo Apply R4, la autorización independiente del commit técnico, D1–D6 y B1–B4, los 69 escenarios normativos, REM09–REM12, la revisión Git conforme y las [10/10 tareas formalmente aceptadas](tasks.md). El [registro de ejecución](execution-record.md) conserva 10.5 como antecedente histórico y 10.6 como asiento de recuperación y acreditación.
- **Tests y Verify.** Windows registró 783 PASS funcionales únicos, 0 FAIL y 4 SKIP. WSL registró 787 PASS funcionales únicos, 0 FAIL y 0 SKIP, con SEC-02 **4/4 PASS**. TypeScript 5.9.3, Verify y la revisión Git quedaron conformes dentro del alcance y los límites del expediente.

### Limitaciones y pendientes conservados

- **L1.** SEC-02 verificadas en WSL, con cuatro omisiones en Windows nativo.
- **L2.** Versiones exactas verificadas en WSL, Node `24.22.3` y npm `11.19.1`.
- **L3.** El README limita sus afirmaciones a las guardas y variantes verificadas.
- **L4.** Aceptación limitada a la [trazabilidad normativa mínima local](l4-provenance-note.md).
- **L5.** Evaluador exclusivamente sintético en memoria.
- **L6.** Cobertura limitada a las variantes verificadas.
- **Asuntos externos.** PC-04, P04-05, PC-05 y PC-11 siguen abiertos, RF13 pendiente y ADR-012 propuesta. REVIEW-12 y los demás informes auxiliares conservan sus limitaciones de recuperación.

### Cierre/Archive y puertas posteriores

- **Decisión humana de cierre.** Aprobada para el alcance sintético indicado.
- **Registro documental.** Incorporado en la copia de trabajo, pendiente de auditoría independiente y versionado. Staging y commit requieren autorizaciones separadas.
- **Operaciones posteriores.** Sync, Archive, push, publicación y despliegue siguen sin autorización. G7-F10 permanece sin iniciar.
