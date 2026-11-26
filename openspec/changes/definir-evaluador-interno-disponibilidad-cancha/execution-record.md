# Registro complementario de ejecución de G7-F9 R4

## 1. Identificación y alcance

| Campo | Valor |
|---|---|
| Change | `definir-evaluador-interno-disponibilidad-cancha` |
| Capability | `evaluacion-interna-disponibilidad-cancha` |
| Revisión normativa | R4, con las aprobaciones históricas R1–R3 preservadas según sus asientos |
| Rama | `codex/modelo-reservas-confirmacion-consistente` |
| Commit técnico REM08 de referencia | `a9011815c4dc59f0b4b50dff0999e3f1c642ecba` |
| HEAD de referencia para la decisión L4 | `3ac4f40115573543fb928c28deb0f72c193789a5` |
| Naturaleza | Evidencia posterior de implementación y Verify del evaluador interno sintético de cancha |
| Estado | Pendiente de aprobación humana de cierre |

Este registro se apoya en `G7-F9-R4-TASK-EXECUTION-AUDIT-01`, `G7-F9-R4-POST-COMMIT-CONFORMANCE-REMEDIATION-01` y `G7-F9-R4-POST-COMMIT-CORRECTIVE-COMMIT-01`. Las tareas se transcriben desde [tasks.md](tasks.md) y se cotejan con la [spec R4][spec] y el [diseño aprobado en su alcance][design].

La actualización `G7-F9-R4-EXECUTION-RECORD-UPDATE-02` conserva ese antecedente e incorpora `G7-F9-R4-EXECUTION-RECORD-COMMIT-01`, `G7-F9-R4-README-PRECISION-COMMIT-01`, `G7-F9-R4-TASK-ACCEPTANCE-REMEDIATION-02` y `G7-F9-R4-TASK-ACCEPTANCE-REMEDIATION-02-COMMIT-01`.

La actualización `G7-F9-R4-EXECUTION-RECORD-UPDATE-05-DRAFT-01` conserva todos los antecedentes previos e incorpora REM05 y la corrección temporal B1.2 versionadas en `765c80ba1e4c7b02c9d3e568530c3e44ea2dc46c`.

La actualización `G7-F9-R4-EXECUTION-RECORD-UPDATE-06-DRAFT-01` incorpora la auditoría de aceptación posterior a REM05, la reproducción y la corrección REM06, y el Verify histórico del contenido técnico versionado en `29df35f`.

El borrador `G7-F9-R4-EXECUTION-RECORD-UPDATE-07-DRAFT-01` documenta la auditoría posterior a REM06, la reproducción REM07, las dos correcciones técnicas, su revisión de staging, el commit local `01f9161` y el Verify ejecutado antes de ese commit. La aceptación de tareas sigue pendiente de revisión independiente.

El borrador `G7-F9-R4-EXECUTION-RECORD-UPDATE-08-DRAFT-01` incorpora la auditoría posterior a REM07 y anterior a REM08, la reproducción y corrección de H7.1 y H7.2, el staging técnico, el commit local `a901181` y su Verify previo. La cadena verificada en Git es `01f9161` (REM07 técnico) → `3b7a4a1` (UPDATE-07 documental) → `a901181` (REM08 técnico).

El borrador `G7-F9-R4-L4-DECISION-RECORD-DRAFT-01` registra en la sección 6 la aceptación limitada de L4 emitida por el responsable.

El complemento de la sección 10 actualiza la trazabilidad al corte `c0e759424e51ac41b0d1dec59bb2480b0f898bba`. Las afirmaciones de las secciones 2 a 9 sobre coincidencia con el expediente R4 original, verificaciones pendientes y 0/10 tareas describen los cortes históricos de sus asientos. Para el estado operativo de `tasks.md`, Verify, aceptación y pendientes de cierre, véase la sección 10.

## 2. Integridad normativa

Las rutas de esta tabla son relativas al directorio del change. Los seis archivos coinciden byte a byte con el expediente de `d3fe65b`. Las huellas identifican el expediente R4 preservado. La de `approval.md` corresponde al registro acumulado que contiene los asientos R1–R4.

| Ruta | SHA-256 |
|---|---|
| [.openspec.yaml](.openspec.yaml) | `B75D296D3B54880B00A14FD17257D690F593CD5D3DB17201D597C19528A9F905` |
| [approval.md](approval.md) | `7B0E3F2C48D13962585B239F8240A8E0B277046E37156D26779B0691F1F24CEA` |
| [design.md](design.md) | `82343B2E2E4BD5DAA812014E41498665FC00C3B2E2054525203C7C9E0B66334D` |
| [proposal.md](proposal.md) | `883EAC2058619306D11A511C5342263D2CE3E3DB7AB6FF14D78EC58E685C26D4` |
| [specs/evaluacion-interna-disponibilidad-cancha/spec.md][spec] | `A6C379F4AE6DB38C8CAAB992672CEA1E4201F56F2D6B8F43AF8A40AEB2ACB742` |
| [tasks.md](tasks.md) | `0DFE5106CAB4DF195CC7EB008E87717206044CD663ED970E9210E571640A6D56` |

Los documentos normativos y los asientos de R1–R4 quedaron intactos. Las cabeceras históricas se interpretan junto con el asiento de aprobación aplicable. Este registro documenta ejecución y conserva la revisión R4. Quedan fuera de su alcance R5, una nueva aprobación normativa y la aprobación de cierre.

La [spec R4][spec] enumera seis requisitos y 69 escenarios. Los 59 escenarios anteriores reúnen 29 de R1, 20 de R2 y 10 de B3. R4 añade diez de B4 en D2.

| Requisito | Alcance trazado | Tareas relacionadas |
|---|---|---|
| D1 | Selección exacta de cancha, fecha, bloque, revisión y extremos | 1.1–1.3, 2.2–2.3, 4.1–4.2 |
| D2 | Evidencia espacial, asignaciones y alcance. B4.1–B4.4 y B4 A–J | 1.1–1.3, 2.2–2.3, 4.2 |
| D3 | Cobertura de ocupaciones e impedimentos, pertinencia de faltantes y respaldos. B1/B2/B3 | 1.1–1.3, 2.2–2.3, 4.2 |
| D4 | Visión lógica coherente, corte y respaldo de evidencias. Adquisición compuesta | 1.1–1.3, 2.1–2.3, 4.2 |
| D5 | Resultados, precedencia, pureza y distinción entre estructura y semántica | 1.1–1.3, 2.1–2.3, 4.1–4.2 |
| D6 | Configuración explícita por recurso y fecha, cobertura y unicidad de bloque | 1.1–1.3, 2.2–2.3, 4.1–4.2 |

Las tareas 3.1 y 3.2 corresponden a la integración y documentación de la sección 7 del [diseño][design].

## 3. Historial de implementación

| Commit local | Padre directo | Finalidad e inventario |
|---|---|---|
| `d3fe65bf1c5b30c49eeaedab1e862c840900c38b` | `64b17ecf006ea8ae7cee4c71c8e44de4855e0153` | Versionó las seis altas documentales de la sección 2. |
| `a5824bd315fc23ee65c0f2bb5015f0308888af6f` | `d3fe65bf1c5b30c49eeaedab1e862c840900c38b` | Incorporó el [contrato de Dominio][contrato], el [evaluador][evaluador], el [puerto compuesto][puerto], el [caso de uso][consulta] y los dos archivos de pruebas de [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion]. Modificó [tsconfig.json][tsconfig] y [README.md][readme]. |
| `20856bdb6bc493b78eb27e16d6d575359011778b` | `a5824bd315fc23ee65c0f2bb5015f0308888af6f` | Modificó únicamente el [evaluador][evaluador], el [caso de uso][consulta] y sus pruebas de [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion]. Incorporó las correcciones confirmadas por el Verify de remediación. |
| `483d1d48edd95b8cd7cab703d7e5b6aa72c18fb1` | `20856bdb6bc493b78eb27e16d6d575359011778b` | Versionó únicamente la línea base de [execution-record.md](execution-record.md), con la evidencia del Verify anterior. |
| `25edf5a481bba6d4e80a2a11cf0783e969014662` | `483d1d48edd95b8cd7cab703d7e5b6aa72c18fb1` | Modificó únicamente [backend/README.md][readme], con una adición y una eliminación. Sustituyó «validación estructural exhaustiva» por una descripción limitada a las guardas y las variantes efectivamente probadas. |
| `ed60c1988883c794a0d4713a4d0126a5c397bd99` | `25edf5a481bba6d4e80a2a11cf0783e969014662` | Modificó únicamente el [evaluador][evaluador], el [caso de uso][consulta] y sus pruebas de [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion], con 274 inserciones y 10 eliminaciones. Corrigió B1.7, B3.3 y D5 y añadió regresiones positivas, negativas y de invariancia. |
| `3f56cc9b1b21f6ad25c695b44c473f0c733e643f` | `ed60c1988883c794a0d4713a4d0126a5c397bd99` | Actualizó el registro de ejecución con la segunda remediación y su Verify. |
| `dc940fbbe4cd134568634b5026e010572d339521` | `3f56cc9b1b21f6ad25c695b44c473f0c733e643f` | Tercera remediación y corrección B1.4. Modificó el [evaluador][evaluador], el [caso de uso][consulta] y sus pruebas de [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion], con 267 inserciones y 61 eliminaciones. Acreditó la concordancia del efecto y su fundamento, exigió `cruce-mismo-uso`, completó las guardas estructurales y limitó la preparación a las cinco claves de cobertura. |
| `dfeeb10432a044ec13774d700dfea0f99558eebd` | `dc940fbbe4cd134568634b5026e010572d339521` | Incorporó REM03, B1.4 y su Verify al registro complementario. |
| `427e5594bcd69870a2dbb0b25c4934b7adba74a5` | `dfeeb10432a044ec13774d700dfea0f99558eebd` | `fix(disponibilidad): corregir acreditacion e inventarios R4`. Versionó H3.1–H3.5 y la corrección posterior B1.5/D3 en cuatro archivos. |
| `50a2708c393a70c8ff0acc25c167f8f5fb349ff7` | `427e5594bcd69870a2dbb0b25c4934b7adba74a5` | Incorporó REM04 y B1.5/D3 al registro complementario [execution-record.md](execution-record.md). |
| `765c80ba1e4c7b02c9d3e568530c3e44ea2dc46c` | `50a2708c393a70c8ff0acc25c167f8f5fb349ff7` | `fix(disponibilidad): corregir acreditacion REM05 y B1.2 R4`. Versionó H4.1–H4.5 y la corrección temporal B1.2 en cuatro archivos (`+275 / −6`). |
| `df1ee9dcaf69ea78ee3c09990b0b119761391dce` | `765c80ba1e4c7b02c9d3e568530c3e44ea2dc46c` | Versionó únicamente el registro de REM05 y B1.2. |
| `29df35fbcc855f5f31e925e3fc93cd1cfc1ba247` | `df1ee9dcaf69ea78ee3c09990b0b119761391dce` | `fix(disponibilidad): corregir acreditacion y validaciones REM06 R4`. Versionó H5.1–H5.6, once reproducciones y tres regresiones en cuatro archivos técnicos (`+237 / −22`). |
| `e5250539cd0683670760c69eeabb3b390fd9b513` | `29df35fbcc855f5f31e925e3fc93cd1cfc1ba247` | Versionó únicamente el registro documental UPDATE-06 con la evidencia histórica de REM06. |
| `01f91613980ae7a961fc75e557fcdf9cf9a9c90f` | `e5250539cd0683670760c69eeabb3b390fd9b513` | Versionó H6.1–H6.4 y el correctivo complementario H6.3 en cuatro archivos técnicos (`+300 / −13`). |

La auditoría estática de `a5824bd` identificó los hallazgos. Las pruebas aisladas de la remediación reprodujeron compatibilidad con un testigo de alcance fuera de corte, impedimento apoyado en un límite con acreditación colgante, rechazo de un hecho de límite bien formado y una excepción al preparar una delimitación truncada. En `20856bd` se acreditan ámbito, procedencia y corte de `alcanceRef`, se verifican los límites y el fundamento derivado de los testigos utilizados, y se rechazan estructuras ilegibles antes de preparar periodos o invocar Dominio. El contrato, el puerto, el núcleo temporal, README y los artefactos normativos quedaron fuera del correctivo.

La revisión de aceptación posterior a la primera remediación identificó tres hallazgos adicionales. Las pruebas negativas los reprodujeron antes del parche. `ed60c19` coteja el hecho acreditado con el `hechoId` de la referencia de incompatibilidad y su `efectoId` con el efecto evaluado (B1.7), comprueba colisiones de `evidenciaId` entre respaldos pertinentes (B3.3) y rechaza discriminantes y variantes de efecto ilegibles antes de preparar períodos (D5). La precisión del README pertenece al commit documental `25edf5a`.

### REM04 — inventario y acreditación

Las huellas SHA-256 se recalcularon sobre los blobs de `427e5594` y coinciden con los archivos del Verify previo al commit.

| Archivo | Inserciones | Eliminaciones | SHA-256 |
|---|---:|---:|---|
| [Evaluador de Dominio][evaluador] | 108 | 88 | `7323E1306490C1B356DC55CD394455941AC137EEF930DC1EBB8311AD15EFD1A0` |
| [Caso de uso de Aplicación][consulta] | 12 | 15 | `5889301A0F934B7DCEFA0FC8252E2A09E997CE42EFAED5CC73F684E6EF03894E` |
| [Pruebas de Dominio][pruebas-dominio] | 280 | 18 | `5D7F865287E5C8200B1F02198B7F15337C0762A95AF3FD832D01F6E5FCFB6D1F` |
| [Pruebas de Aplicación][pruebas-aplicacion] | 65 | 30 | `A8003EA52484B7F81C6B6C048738E431C16A5357648602AB6FC13767C9398282` |
| **Total** | **465** | **151** | |

En la reproducción anterior al parche pasaron 23 de los 47 casos dirigidos y fallaron 24. Tras el correctivo pasaron los 47.

| Hallazgo | Regla comprobada y efecto |
|---|---|
| H3.1 · Identidad (B1.1/D5) | El evaluador coteja `recursoId`, `establecimientoId` y `modalidad` con el hecho acreditado antes de decidir sobre modalidad o bloque. Un desacuerdo produce contradicción. Dos declaraciones concordantes de `karaoke` conservan el resultado de modalidad excluida. |
| H3.2 · Coherencia (B1.4/B1.8/D4) | Las revisiones declaradas deben coincidir exactamente con los pares de fuente y revisión del corte, en cualquier orden. Se detectan duplicados y se verifica la procedencia de las referencias de mecanismo y coherencia. |
| H3.3 · Concesión (B1.2–B1.7) | Se verifica el ámbito de la concesión que acredita el hecho. Una concesión de C2 carece de alcance para sustentar un impedimento de C1. Un segundo candidato con acreditación válida puede sustentar el impedimento. |
| H3.4 · Inventarios (B1.5/B3/B4.4) | Los bloques se enumeran por `bloqueId`, las relaciones por los identificadores de los hechos espaciales seleccionados y relacionados pertinentes, y las ocupaciones por `hechoId`. Deben coincidir los miembros del universo, el inventario y la afirmación. Antes de excluir un candidato se contrastan hecho, efecto, recurso, clase, período y respaldo. Se conservaron los controles B2, B3.3 y B4 y la precedencia D5. |
| H3.5 · Guardas (D5) | Aplicación comprueba la estructura interna de los períodos y las cardinalidades obligatorias, incluidas las versiones del corte y las clases de la concesión. Una estructura inválida produce fallo técnico antes de preparar. Duración cero, ambigüedad y extremos parciales legibles conservan su tratamiento semántico. |

### Corrección adicional B1.5/D3

La primera inspección de staging REM04 detectó discordancia entre la cobertura exterior, la aplicabilidad del universo y el estado del inventario. El staging se detuvo antes de ejecutar `git add`. La reproducción dirigida dio 8 aprobadas y 8 fallidas. Tras la corrección, `completa` exige universo `aplica` e inventario `enumerado`, que puede tener cero miembros. La cobertura `no-aplicable` exige universo `no-aplica`, inventario `no-aplicable` y miembros vacíos. Un conjunto vacío por sí solo no acredita la no aplicabilidad. Las declaraciones contradictorias devuelven `no-determinable / evidencia-contradictoria`. Pasaron los 16 casos, con cero fallidos y cero omitidos.

### Adecuación de fixtures y expectativas

- **Datos históricos de Dominio.** `crearPaqueteBase` incluye el hecho seleccionado `h-esp-c1` en universo, inventario y afirmación. `prepararC2Independiente` incluye ambos hechos espaciales, el hecho de ocupación de C2 y su concesión y criterio con ámbito C2. Los escenarios B4 A–J conservan sus expectativas sobre acreditación espacial con los datos corregidos.
- **Controles históricos.** En `Scenario: Modalidad excluida`, la identidad exterior y el hecho declaran `karaoke`. En `Scenario: R2 J1`, el inventario identifica el hecho adyacente por `h-ef-adj` y conserva la expectativa de ausencia de cruce. Los inventarios G y H duplican los identificadores de hechos pertinentes para seguir probando la contradicción por duplicidad.
- **Expectativa modificada.** En `Scenario: R2 I2` se copió la procedencia del hecho antes de cambiar su revisión. Así se aísla un hecho en r2 fuera del corte r1. La expectativa pasó de `evidencia-contradictoria` a `vision-no-coherente` conforme a D4.
- **Observadores de Aplicación.** Las guardas también leen los extremos de los períodos. El observador cuenta ahora el primer recorrido con `map` de las concesiones en la preparación, de modo que la lectura de una guarda no falsee la aserción de cero preparaciones.
- **Pruebas dirigidas nuevas.** Seis variantes espaciales REM04 aíslan la consulta de relaciones de la de ocupaciones. Se acepta la pareja de hechos en ambos órdenes y se comprueba contradicción con solo el recurso C2, con cualquiera de los hechos omitido o con una mezcla de recurso y hecho. Estas variantes aplican la normativa R4 aprobada.

### REM05 y B1.2 — inventario y acreditación

El commit técnico `765c80ba1e4c7b02c9d3e568530c3e44ea2dc46c` (padre directo `50a2708c393a70c8ff0acc25c167f8f5fb349ff7`, mensaje `fix(disponibilidad): corregir acreditacion REM05 y B1.2 R4`) versiona únicamente los cuatro archivos técnicos verificados, con cuatro huellas SHA-256 coincidentes con sus blobs:

| Archivo | Inserciones | Eliminaciones | SHA-256 |
|---|---:|---:|---|
| [Evaluador de Dominio][evaluador] | 27 | 2 | `3FAFCFFCB41578054537A43A3293DEBC7A5A1CE2189E77FB149631C2093FDC58` |
| [Caso de uso de Aplicación][consulta] | 8 | 4 | `9CC48641F0E8A7BE0FE072C3CD8CB00076F868F976697398DA60792243A4C6B8` |
| [Pruebas de Dominio][pruebas-dominio] | 164 | 0 | `9BC0CFF6E74F3F3593AAC878A20B1374E0CA42EFEE04DC2AD736EB031E4A2E23` |
| [Pruebas de Aplicación][pruebas-aplicacion] | 76 | 0 | `2FB2A5019DDBFA5DC09B961D8300E14B2A466594DFC5B80515C0F6C821CB6BEB` |
| **Total** | **275** | **6** | |

| Hallazgo / Corrección | Regla comprobada y efecto |
|---|---|
| H4.1 · Concesión | `verificarRespaldo` exige concesión pertinente al recurso, uso (`mismoRecursoUso`) y período del hecho (`ambitoCubre`), sin habilitar por concesiones ajenas. |
| H4.2 · Configuración parcial | El paso 13 impide concluir `compatible-segun-evidencia` cuando `coberturaConfiguracion.estado === "parcial"` y devuelve `no-determinable / configuracion-desconocida`. |
| H4.3 · Unicidad de universos | El inventario de cobertura rechaza universos duplicados por clave normativa y ámbito (`contradictorio`). |
| H4.4 · Catálogos cerrados | Aplicación restringe `modalidad` al catálogo cerrado (`cancha`, `karaoke`, `salon`, `recreo`) y `uso` a `"cancha"` antes de preparar períodos. |
| H4.5 · Cardinalidad espacial | Aplicación exige `unidadesUso.length > 0` en hechos espaciales antes de preparar períodos. |
| B1.2 · Cobertura temporal del hecho | `verificarRespaldo` comprueba `ambitoCubre(hecho.ambito, periodoAcreditado)` antes de decidir modalidad en `identidad` (D5), devolviendo `insuficiente` (`recurso-sin-acreditar`) cuando no cubre el tramo; para `configuracion` e `inventario` con `hecho.ambito.periodo` válido conserva `"contradictorio"` conforme a las expectativas históricas de R4. |

La reproducción B1.2 previa al correctivo registró **1 PASS y 1 FAIL** (el hecho de identidad con `karaoke` fuera del período seleccionado devolvía indebidamente `fuera-de-alcance / modalidad-no-incluida`). Tras la corrección B1.2, el par registró **2 PASS y 0 FAIL**, conservando las 39 pruebas REM05 y las regresiones históricas REM01–REM04.

### REM06 — auditoría, reproducción y corrección

`G7-F9-R4-TASK-ACCEPTANCE-REVIEW-05` auditó las diez tareas después de REM05+B1.2 y antes de REM06. Clasificó cuatro tareas A (1.1, 2.1, 3.1 y 3.2), una B (4.1) y cinco C (1.2, 1.3, 2.2, 2.3 y 4.2). La auditoría reprodujo defectos funcionales en Dominio (1.2) y Aplicación (2.2) que impedían proponer un Verify de conformidad limpio (4.2). Las pruebas existentes de Dominio (1.3) y Aplicación (2.3) pasaban, pero carecían de aserciones que detectaran las variantes aisladas descritas abajo. La clasificación se conserva como antecedente; la aceptación formal sigue pendiente.

`G7-F9-R4-REM06-REPRODUCTION-01` añadió once pruebas entre los dos archivos de pruebas y mantuvo intacto el código de producción durante esa fase. TypeScript pasó. Los cuatro controles positivos y el par B1.2 pasaron. Las siete variantes negativas fallaron, incluidas las dos omisiones de entrada de H5.5. Esos siete FAIL corresponden a la reproducción previa al correctivo. El Verify final se registra por separado en la sección 5. [Pruebas de Dominio][pruebas-dominio] · [Pruebas de Aplicación][pruebas-aplicacion]

| Hallazgo y criterio R4 | Defecto reproducido | Corrección versionada |
|---|---|---|
| H5.1 · D1/D5, B1.2–B1.3 | La identidad C1 concordante como `karaoke` devolvía `fuera-de-alcance` aunque el hecho y su concesión declararan ámbito C2. | Antes de decidir modalidad, el ámbito del hecho de identidad debe corresponder al recurso seleccionado. Se mantienen la pertinencia de la concesión y la cobertura temporal B1.2. |
| H5.2 · D4/D5, B1.4/B1.8 | La referencia de acreditación en `r2` fuera del corte `r1` permitía decidir modalidad. | La verificación compartida de respaldos coteja procedencia, corte y fuente del hecho para las referencias de criterio, acreditación y vigencia. La revisión fuera de corte devuelve `no-determinable / vision-no-coherente`. |
| H5.3 · D2/B4 | Con las asignaciones C1–C2 acreditadas, el ámbito exterior C2 permitía compatibilidad para C1. | El ámbito exterior debe concordar con la asignación seleccionada y cubrir la selección. Se incorpora a los ámbitos de la prueba de separación sin alterar la comprobación de la pareja B4. |
| H5.4 · D3/D5, B1.1/B1.5 | Un `ocupaciones.respaldo.hechoId` inexistente permitía compatibilidad cuando los inventarios por clase eran suficientes. | Antes de concluir compatibilidad se acredita el inventario seleccionado por el respaldo exterior, con su ámbito y proyección, además de las cinco coberturas por clase. El control se aplica después de resolver contradicciones de efectos e impedimentos concluyentes, conforme a D5. |
| H5.5 · D5, paso 1 | Omitir `fecha` u omitir `periodoSeleccionado` producía `TypeError`, con cero adquisiciones. | Aplicación verifica la estructura de ambos campos antes de comparar fechas o invocar el núcleo temporal. Ambas omisiones devuelven `entrada-invalida / estructura`, con cero adquisiciones y preparaciones. |
| H5.6 · D5, paso 2, y B1.5 | El universo con miembros `[""]` pasaba la guarda y alcanzaba la preparación. | Aplicación rechaza identificadores de miembros vacíos o compuestos solo por espacios. Devuelve `fallo-tecnico / contrato-de-evidencia-invalido` con una adquisición y cero preparaciones. |

Las tres regresiones adicionales cubren un impedimento concluyente y una contradicción de efecto ante un respaldo exterior colgante, y un miembro de universo compuesto solo por espacios. Se preservaron las once reproducciones originales, REM05+B1.2 y las regresiones históricas REM01–REM04 sin modificar sus expectativas.

La auditoría de `G7-F9-R4-REM06-COMMIT-01` cotejó los blobs de `29df35fbcc855f5f31e925e3fc93cd1cfc1ba247` con el contenido verificado. El parche versionado coincide con el revisado en staging, con SHA-256 `527b437d8b35830d2480ee7a1855b579d82c0009d74fbc7363e98d98e099f149`.

| Archivo | Inserciones | Eliminaciones | SHA-256 del blob |
|---|---:|---:|---|
| [Evaluador de Dominio][evaluador] | 49 | 21 | `9AA7E7E49977429EBAA49DA3086A8EF295A4FC6F3FD9910AC377C00B8D8956A7` |
| [Caso de uso de Aplicación][consulta] | 10 | 1 | `F60851D8D1F73B6D4928083CF13309601BB55BC736E86B68B3314713E19B8D72` |
| [Pruebas de Dominio][pruebas-dominio] | 100 | 0 | `7065BB575FFB1695D063FDA11C1D6F39FC9DE22CD1F5BADBF0310757603380D1` |
| [Pruebas de Aplicación][pruebas-aplicacion] | 78 | 0 | `0F8505A7BADF2C1A57CEA090DA6A8AD3D3D241216863443CB07D44E5E55B3CA7` |
| **Total** | **237** | **22** | |

### REM07 — auditoría posterior a REM06 y reproducción

`G7-F9-R4-TASK-ACCEPTANCE-REVIEW-06` auditó las diez tareas sobre REM06. Propuso A para 1.1, 2.1, 3.1 y 3.2, B para 4.1 y C para 1.2, 1.3, 2.2, 2.3 y 4.2. La distribución de **4 A, 1 B y 5 C** corresponde a esa auditoría técnica. La aceptación formal sigue reservada al responsable. La revisión identificó cuatro grupos H6.1–H6.4 con cinco variantes negativas iniciales. La reproducción añadió dos variantes de identificadores compuestos solo por espacios.

`G7-F9-R4-REM07-REPRODUCTION-01` incorporó 14 pruebas en [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion]. Pasaron siete controles positivos y fallaron intencionalmente las siete variantes negativas porque el código previo devolvía los resultados de la columna «Reproducción». También pasaron las 14 pruebas REM06 y el par B1.2. La corrida dirigida anterior al correctivo registró **23 PASS, 7 FAIL y 0 SKIP**.

### REM07 — correcciones y revisión de staging

`G7-F9-R4-REM07-TECHNICAL-CORRECTION-01` aplicó los correctivos de la tabla. Las 14 pruebas originales pasaron tras esa intervención.

| Hallazgo y criterio | Reproducción | Corrección |
|---|---|---|
| H6.1 · B1.2–B1.3 y D5 | Una referencia de acreditación con ámbito C2 para un hecho de identidad C1 permitía decidir modalidad excluida. | Antes de decidir modalidad, el evaluador exige concordancia entre el ámbito de acreditación, el hecho y el recurso seleccionado. Conserva la pertinencia de la concesión, la cobertura temporal B1.2 y los controles de procedencia y corte. |
| H6.2 · B1.5 y B4.4 | Un universo de relaciones `no-aplica` coexistía con inventario `enumerado` y permitía concluir compatibilidad. | Exige concordancia de aplicabilidad entre universo e inventario de relaciones y conserva el cotejo de miembros y proyección y los vacíos válidos. |
| H6.3 · B2 y D5 | Con un impedimento acreditado de C1 y un cruce acreditado de C2, la evidencia espacial desconocida permitía concluir `impedido`. | La primera corrección hizo que un cruce pertinente con evidencia espacial desconocida devolviera `no-determinable / evidencia-espacial-insuficiente`. El correctivo complementario amplió el control a la falta de acreditación efectiva de separación descrita abajo. |
| H6.4 · Guardas estructurales y D5 | Un identificador vacío o de solo espacios en `datos.miembros` o `elementosIds` llegaba a la preparación. | Aplicación comparte la guarda entre miembros de universo, hechos de inventario y afirmaciones de cobertura. Devuelve fallo técnico por contrato de evidencia inválido antes de preparar períodos y conserva las colecciones vacías válidas. |

`G7-F9-R4-REM07-STAGING-01` se detuvo antes de preparar cambios. Con evidencia espacial `conocida` y sin la referencia de alcance que acreditaba la separación de C2, el paso 11 todavía devolvía `impedido / uso-incompatible` en ambos órdenes de efectos.

`G7-F9-R4-REM07-H6.3-CORRECTIVE-01` reprodujo ese resultado antes de corregirlo. El paso 11 pasó a utilizar los motivos que ya calcula el análisis espacial para cruces acreditados de otros recursos. Solo concluye el impedimento si el cruce pertinente queda resuelto. Conserva el impedimento cuando hay independencia acreditada, separación temporal acreditada o ausencia de cruce pertinente, y mantiene la precedencia de contradicciones e incoherencias del paso 10. El paso 12 devuelve insuficiencia espacial o dependencia fuera del alcance según la evidencia. Las ocho pruebas complementarias de Dominio elevaron REM07 de 14 a 22 pruebas y comprobaron ambos órdenes en los siete casos con dos efectos. [Evaluador][evaluador] · [Pruebas de Dominio][pruebas-dominio]

`G7-F9-R4-REM07-STAGING-02` revisó H6.1–H6.4 y el Verify histórico del correctivo. Preparó únicamente las cuatro rutas técnicas, con igualdad byte a byte entre el índice y los archivos de trabajo. El índice contenía el parche de **18 599 bytes** con SHA-256 `27F42C293A131EA0622665DC67B4B3716AFBE8A7A6FEE7F96199726DED8391E4`.

### REM07 — commit técnico local

`G7-F9-R4-REM07-COMMIT-01` se detuvo por una denegación de permisos al crear `.git/index.lock`. El diagnóstico posterior identificó la restricción de escritura del ejecutor. `G7-F9-R4-REM07-COMMIT-02` completó un único commit con permiso puntual del ejecutor y el índice ya auditado. Se conservaron las ACL y la selección del índice. La operación fue local.

El commit `01f91613980ae7a961fc75e557fcdf9cf9a9c90f`, con padre `e5250539cd0683670760c69eeabb3b390fd9b513`, quedó en `codex/modelo-reservas-confirmacion-consistente` con el mensaje `fix(disponibilidad): corregir acreditacion y precedencia REM07 R4`. El parche versionado coincide con el de STAGING-02 en bytes y SHA-256. La auditoría verificó los cuatro blobs, `git diff --check HEAD^ HEAD` con código `0`, el índice vacío y el árbol rastreado limpio.

| Archivo | Inserciones | Eliminaciones | SHA-256 del blob |
|---|---:|---:|---|
| [Evaluador de Dominio][evaluador] | 18 | 9 | `491ADEC7F3F171EC62BDB863AC8D2803FFC54D1075975FBDC6273E5C7C26C5AB` |
| [Caso de uso de Aplicación][consulta] | 7 | 4 | `CFDC08A68268861D84A972E66F2DEDF94FE79AAD88696D3E7568E9330356F3E7` |
| [Pruebas de Dominio][pruebas-dominio] | 198 | 0 | `8ACF240983216B8DE0F3864E01C0571ED85ABE5A725B9C2EF96E9706A912246C` |
| [Pruebas de Aplicación][pruebas-aplicacion] | 77 | 0 | `29103CD0A4F2A25A4711D0F681332F0834782B4302D91D41747336F8241282AE` |
| **Total** | **300** | **13** | |

### REM08 — auditoría posterior a REM07 y reproducción

El encargo de actualización identifica `G7-F9-R4-TASK-ACCEPTANCE-REVIEW-07` como la auditoría posterior a REM07 y anterior a REM08. Su clasificación histórica figura en la sección 7. Los hallazgos cambiaron el fundamento de las cinco tareas C respecto de REVIEW-06.

| Hallazgo | Comportamiento previo reportado | Expectativa cotejada con R4 |
|---|---|---|
| H7.1 — B2/D5 | Un efecto acreditado de C1 coexistía con otro efecto desconocido sin ámbito acreditado. La insuficiencia quedaba registrada, pero el paso 11 devolvía `impedido / uso-incompatible` antes de que el paso 12 la evaluara. | `no-determinable / cobertura-de-ocupaciones-insuficiente`. B2 considera pertinente el efecto cuando falta un ámbito que permita demostrar su ajenidad. |
| H7.2 — B4/D5 | La guarda validaba el tipo de cada miembro y la cardinalidad de `unidadesUso`. `[""]` y `["  "]` llegaban a preparación y a la comparación espacial, que devolvía `compatible-segun-evidencia`. | `fallo-tecnico / contrato-de-evidencia-invalido` con una adquisición y cero preparaciones. Para cadenas de solo espacios se aplica el criterio ya usado en otras colecciones de identificadores. |

`G7-F9-R4-REM08-REPRODUCTION-01` reportó nueve pruebas nuevas en [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion]. Antes de corregir, pasaron seis controles y fallaron tres aserciones de reproducción de manera intencional. H7.1 reprodujo el impedimento en ambos órdenes. H7.2 reprodujo la compatibilidad tanto con el identificador vacío como con el de solo espacios. El control `[]` ya devolvía fallo técnico y los controles válidos conservaron su resultado. La corrida histórica dirigida registró 386 regresiones aprobadas, incluidas las 22 de REM07, también confirmadas por un filtro separado de 22/22. Las corridas previas a la corrección quedan fuera del total canónico posterior.

### REM08 — correcciones y revisión de staging

- **H7.1.** El [evaluador][evaluador] acumula `hayEfectoDeAmbitoDesconocido` durante el recorrido de efectos. Consulta la señal al decidir el paso 11 y conserva el motivo de insuficiencia de ocupaciones en el paso 12. El paso 10 mantiene la prioridad de contradicciones e incoherencias. Se conservan el tratamiento espacial H6.3 y los impedimentos acreditados ante faltantes cuya ajenidad está demostrada.
- **H7.2.** El [caso de uso][consulta] reutiliza `esArregloDeIdentificadores` y conserva la cardinalidad mínima de `unidadesUso`. Rechaza miembros vacíos y de solo espacios antes de preparar periodos, sin normalizar los identificadores válidos.

`G7-F9-R4-REM08-TECHNICAL-CORRECTION-01` reportó nueve pruebas REM08 aprobadas tras el correctivo, con las expectativas originales. `G7-F9-R4-REM08-STAGING-01` cotejó las cuatro rutas y reportó igualdad byte a byte entre el índice y el árbol de trabajo.

### REM08 — commit técnico local

`G7-F9-R4-REM08-COMMIT-01` registró un único commit técnico local, sin operaciones remotas. Git confirma `a9011815c4dc59f0b4b50dff0999e3f1c642ecba` en `codex/modelo-reservas-confirmacion-consistente`, con padre directo `3b7a4a1ea5515121a4bf4b36b239d44d1186473b` (UPDATE-07 documental) y mensaje `fix(disponibilidad): corregir precedencia y unidades REM08 R4`. El parche versionado de **9 451 bytes** coincide con el staging autorizado mediante SHA-256 `9451C93700A2DC3D42F4BA9769A3343097082D9A4CD80B6B44FE2B0E6007FC22`. La actualización documental cotejó los cuatro blobs directamente con Git.

| Archivo | Inserciones | Eliminaciones | SHA-256 del blob |
|---|---:|---:|---|
| [Evaluador de Dominio][evaluador] | 10 | 3 | `3D347B62324EE4FA515DD9584B7F65CBC743E2A25B7768199F12A10AD35C31BC` |
| [Caso de uso de Aplicación][consulta] | 1 | 1 | `CBB95233B7AE751404DF2A193CD638AF1DB8FF435EB402250A7986910FA4E9A7` |
| [Pruebas de Dominio][pruebas-dominio] | 88 | 0 | `B62236CF2E27A5F8328B83ECFAF5E9C4F49AA63D29E65C7F62EC9EB076C62B6E` |
| [Pruebas de Aplicación][pruebas-aplicacion] | 37 | 0 | `384424371C75AC80DA3086588CD51CF8A16AD25F754A25485C8CCD2E7B8C80EE` |
| **Total** | **136** | **4** | |

## 4. Matriz de las diez tareas

Las diez transcripciones conservan los criterios y marcadores originales, junto con su matriz histórica de ejecución. La sección 7 recoge las clasificaciones posteriores a REM06 y REM07, y la reevaluación pendiente después de REM08. La aceptación formal corresponde al responsable.

### 1.1

```text
- [ ] 1.1 Crear `backend/src/disponibilidad/dominio/contrato-evaluacion-cancha.ts` con entrada, evidencia preparada, revisiones y resultados discriminados; incluir el catálogo cerrado B1, base/testigos/concesiones/universos sintéticos y Faltante delimitado B2 de design 3.1–3.2 y el respaldoInventario explícito B3 de 3.4. Verificar correspondencia D1–D6, ausencia de dependencia de Aplicación/Infraestructura y cobertura de tipos mediante las pruebas previstas y comprobación TypeScript futura. No incorporar expresiones ejecutables ni nuevos archivos. Precisar B4.1–B4.4 sin campos nuevos: los dos respaldos espaciales usan igualdad-con-testigo y la clase alcance aplica huellas-disjuntas a la pareja exacta.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D1–D6 y diseño §§3.1–3.5 |
| Archivo y función o artefacto | [Contrato de Dominio][contrato]. Declaraciones `Afirmacion`, `Faltante`, `BaseSintetica`, `PaqueteEvidencias` y `ResultadoPuroCancha`. |
| Pruebas y comprobaciones | TypeScript y [B4 A/G][pruebas-dominio] respaldan la pareja de dos hechos y la distinción entre `alcance` y `criterio`. La revisión de imports confirma la dependencia exclusiva del núcleo de Dominio. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | Ninguno en el contrato. |
| Clasificación técnica | **Completada verificable** |
| Limitaciones | La evidencia acredita la definición de tipos. El comportamiento se verifica en 1.2 y 2.2. |
| Recomendación para cierre formal | Proponer aceptación de la definición de tipos. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 1.2

```text
- [ ] 1.2 Crear `backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts` reutilizando el núcleo temporal; aplicar B1.1–B1.8 y B2.1–B2.4 con el vínculo, cardinalidad y conflictos de inventario B3.1–B3.4, derivar fundamento del candidato sin aceptar dependencias arbitrarias y comprobar todos los faltantes. Verificar selección exacta, precedencia del design, rechazo de bloqueId repetido incluso idéntico, suficiencia, contradicciones, privacidad y pureza con la tarea 1.3; prosa/booleanos aislados nunca acreditan evidencia. Aplicar B4: verificar el hecho seleccionado con el respaldo exterior y espacioEvaluadoRef, el hecho de otroRecursoId con relacion.respaldo, y la pareja exacta de alcanceRef; comprobar ambos respaldos y cobertura de relaciones por separado, conservando B2/B3 y D5.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D1–D6, B1/B2/B3 y B4.1–B4.4 |
| Archivo y función o artefacto | [Evaluador][evaluador]. `evaluarDisponibilidadCancha`, `verificarLimiteFaltante`, `examinarFaltantes` y `evaluarEvidenciaEspacial`. |
| Pruebas y comprobaciones | [Pruebas de Dominio][pruebas-dominio] de selección, bloque repetido, pureza, alcance fuera de corte, límite colgante, fundamentos afectados y contradicción pertinente frente a impedimento. La segunda remediación comprueba el vínculo exacto de `hechoId` y `efectoId`, las colisiones pertinentes y sus permutaciones, y la precedencia de la contradicción sobre un impedimento válido. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` acredita B2 y el testigo de alcance B4 y añade las regresiones. `ed60c19` comprueba el vínculo B1.7 y las colisiones B3.3 mediante `hayColisionDeEvidencia`, con repetición idéntica admitida y sin elegir por orden. |
| Evidencia de `dc940fb` | H1 coteja el recurso, clase y extremos del efecto con su hecho y verifica ámbito, fuente, revisión y corte del fundamento. B1.4 exige `cruce-mismo-uso`. Las 174 pruebas de Dominio incluyen regresiones de B1.7, B3.3, B2, B4 y precedencia D5. |
| Evidencia de `427e5594` | H3.1–H3.4 cotejan identidad y corte, ámbito de concesión e inventarios por tipo de hecho. B1.5/D3 exige concordancia entre cobertura, universo e inventario. |
| Evidencia de `765c80ba` | H4.1–H4.3 y B1.2 completan concesión pertinente, rechazo de compatibilidad con configuración parcial, unicidad de universos por clave normativa y cobertura temporal de `hecho.ambito.periodo` en `verificarRespaldo` antes de decidir modalidad (D5). |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L5 y L6. Verify favorable para la remediación y las variantes ejecutadas. |
| Recomendación para cierre formal | Revisar la evidencia y aceptar expresamente el alcance probado antes del cierre. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 1.3

```text
- [ ] 1.3 Crear `backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts` con fixtures globalmente sintéticos para los 29 escenarios R1 conservados y las variantes pertinentes de los veinte escenarios R2 A–J, más los casos adicionales del design: adyacencia, cruce, contención, medianoche inválida, respaldos no resolubles y determinismo. Cubrir inventarios incompletos, concesiones, vigencia, revisión, independencia, límites desconocidos, impactos sobre fundamento y pruebas de separación; variar orden de efectos/faltantes. Verificar ejecución sin I/O de Dominio, sin mutación de entradas congeladas ni datos privados en resultados. Añadir los diez escenarios B3 A–J y sus variantes: ausencia, referencias colgantes, respaldos compatibles/incompatibles, dos afirmaciones, duplicidad, concesión retirada, revisión/identidad/universo distintos, vacío válido y dependencia del respaldo en B2; verificar invariancia al orden y colisiones de evidenciaId sin selección implícita. La matriz conjunta con 2.3 debe conservar los 59 escenarios anteriores y cubrir los diez B4 adicionales y todas sus variantes, sin contar fixtures como autenticidad operativa. Añadir los diez escenarios B4 A–J y sus variantes: dos asignaciones acreditadas/disjuntas, falta de acreditación de cada una, recurso o pareja incorrectos, criterios de respaldo/alcance incorrectos, unidades compartidas, periodos/revisiones incoherentes e inventario incompleto. Comprobar invariancia al orden de la pareja y los resultados semánticos esperados.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D1–D6 y diseño §§3.3–3.5 y 7 |
| Archivo y función o artefacto | [Pruebas de Dominio][pruebas-dominio]. `crearPaqueteBase`, `prepararC2Independiente`, `prepararFaltanteAcreditado` y suite «Remediación R4 — Dominio». |
| Pruebas y comprobaciones | 152 aprobadas. Aserciones de determinismo con entradas congeladas, privacidad, duplicados, permutaciones de faltantes y efectos, y variantes B4 A–J junto con Aplicación. El nuevo Verify obtuvo 161 aprobadas en Dominio, incluidas 9 nuevas de identidad exacta, precedencia, colisiones, repetición idéntica, pertinencia y permutaciones. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` completa las regresiones y variantes pendientes de la auditoría dentro del alcance autorizado. `ed60c19` añade las regresiones dirigidas de B1.7 y B3.3 en [Dominio][pruebas-dominio]. |
| Evidencia de `dc940fb` | Nueve regresiones H1 y cuatro B1.4 distinguen insuficiencia, contradicción y visión incoherente. El criterio correcto acredita el impedimento. El criterio de igualdad aislado da insuficiencia. Un segundo efecto válido sustenta el impedimento en ambos órdenes. Pasaron las 174 pruebas de Dominio. |
| Evidencia de `427e5594` | Las 38 pruebas originales REM04 de Dominio y las 16 adicionales B1.5/D3 elevan el total de 174 a 228 aprobadas. |
| Evidencia de `765c80ba` | Las suites REM05 de Dominio (H4.1–H4.3 y complementaria de universos) y las 2 pruebas B1.2 elevan el total de 228 a 253 aprobadas en Dominio. |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L5 y L6. Las aserciones corresponden a fixtures sintéticos. |
| Recomendación para cierre formal | Aceptar la cobertura ejecutada en conjunto con 2.3 tras revisar las variantes y sus límites. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 2.1

```text
- [ ] 2.1 Crear `backend/src/disponibilidad/aplicacion/puerto-evidencias-disponibilidad-cancha.ts` con contrato de paquete recibido y fallo técnico separado; verificar que admita dobles y que no reutilice el puerto público de catálogo ni exponga escrituras.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D4–D5 y diseño §§1, 3 y 6 |
| Archivo y función o artefacto | [Puerto compuesto][puerto]. `PuertoEvidenciasDisponibilidadCancha.obtener` y `FalloTecnico`. |
| Pruebas y comprobaciones | [Dobles de Aplicación][pruebas-aplicacion] comprueban una adquisición, los argumentos recibidos y el fallo tipado. La interfaz expone una sola operación de lectura. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | Ninguno en el puerto. |
| Clasificación técnica | **Completada verificable** |
| Limitaciones | El puerto se verifica con dobles en el alcance sintético. |
| Recomendación para cierre formal | Proponer aceptación del contrato de adquisición sintética. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 2.2

```text
- [ ] 2.2 Crear `backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts` con validación previa de entrada, una adquisición, validación estructural runtime de todas las variantes B1/B2 y el campo B3 opcional en la forma recibida pero obligatorio para acreditar cobertura, preparación de todos sus periodos y traducción de excepciones; verificar con 2.3 que no se conviertan fallos en fuentes vacías ni contradicciones semánticas en disponibilidad. Referencias colgantes, desacuerdos de contenido y periodos legibles no acreditados deben llegar a la clasificación semántica, sin fallback textual R1. Para B4, conservar la forma existente de alcance: criterio fijo por discriminante, sin campo nuevo; distinguir referencia resuelta de clase incorrecta de discriminante o pareja estructuralmente ilegibles.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D4–D5, B1/B2, B3 y B4.3 |
| Archivo y función o artefacto | [Caso de uso][consulta]. `consultarDisponibilidadCancha`, `validarEstructuraPaquete`, `validarLimiteFaltante`, `validarFaltantes` y `prepararPaquete`. |
| Pruebas y comprobaciones | [Pruebas de Aplicación][pruebas-aplicacion] confirman cero llamadas ante entrada inválida, una adquisición válida, rechazo técnico antes de preparar y distinción semántica de límites legibles. La segunda remediación confirma el rechazo de discriminantes ilegibles antes de preparar períodos y conserva el resultado semántico de los controles legibles. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` alinea la guarda con `datos.limite` y valida delimitaciones parciales antes de preparar. `ed60c19` rechaza discriminantes de relación ilegibles, estados de efecto inválidos y variantes desconocida o contradictoria mal formadas. |
| Evidencia de `dc940fb` | La guarda compartida de `Evidencia<T>` exige los campos de cada variante. La validación de coherencia exige causa o revisiones no vacías según su estado. El caso de uso rechaza estructuras inválidas antes de preparar períodos, recorre solo las cinco claves normativas y conserva la clasificación semántica de evidencia legible. |
| Evidencia de `427e5594` | H3.5 verifica la estructura de los períodos y las cardinalidades obligatorias antes de preparar. Los controles legibles llegan a clasificación semántica. |
| Evidencia de `765c80ba` | H4.4–H4.5 aplican catálogos cerrados de `modalidad` y `uso` (`"cancha"`) y cardinalidad no vacía de `unidadesUso` antes de preparar períodos. |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L5 y L6. La evidencia de guardas se acota a las estructuras y variantes probadas. |
| Recomendación para cierre formal | Aceptar expresamente la remediación estructural y la evidencia de 2.3 antes del cierre. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 2.3

```text
- [ ] 2.3 Crear `backend/test/disponibilidad/aplicacion/consultar-disponibilidad-cancha.test.ts` con dobles explícitos; verificar entrada inválida sin llamada, fallo/excepción, paquete mal formado, periodo legible no acreditado, revisiones incoherentes, procedencia sintética, privacidad y ausencia de efectos persistentes. Completar la matriz de los 59 escenarios anteriores con 1.3, especialmente H2, B3 B y fallos de adquisición; contrastar tipos/discriminantes inválidos con testigos legibles insuficientes o contradictorios y comprobar una adquisición sin escrituras. Cubrir las variantes estructurales B4 B/C/F/G frente a sus variantes legibles insuficientes o contradictorias, incluidas ausencia de campos obligatorios, tipos y cardinalidad de la pareja. La matriz conjunta con 1.3 debe cubrir 69 escenarios: 59 preservados y diez B4.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D4–D5, R2 H2, B3 B y B4 B/C/F/G |
| Archivo y función o artefacto | [Pruebas de Aplicación][pruebas-aplicacion]. `desconvertirPeriodos` y suite «Remediación R4 — Aplicación». |
| Pruebas y comprobaciones | 41 pruebas propias aprobadas. Dobles verifican excepción, cardinalidad y tipo de la pareja, discriminantes, referencia legible colgante, periodo sin acreditar y desacuerdo con el testigo. El nuevo Verify obtuvo 53 propias aprobadas, incluidas 12 nuevas de D5 con discriminantes ilegibles, variantes mal formadas y controles semánticos admitidos. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` añade las regresiones estructurales y sus contrapartes semánticas. `ed60c19` añade las regresiones dirigidas de D5 en [Aplicación][pruebas-aplicacion], incluido el rechazo previo a la preparación. |
| Evidencia de `dc940fb` | Las 19 regresiones H2 incluyen negativos estructurales con cero accesos de preparación, controles semánticos positivos y una propiedad auxiliar nula que queda fuera del recorrido. Pasaron las 72 pruebas propias de Aplicación. |
| Evidencia de `427e5594` | Las nueve pruebas propias REM04 de H3.5 comprueban el rechazo previo a preparación y la regresión de casos semánticos legibles. Pasaron las 81 pruebas propias de Aplicación. |
| Evidencia de `765c80ba` | Las 16 pruebas propias REM05 de Aplicación (H4.4–H4.5 y complementaria de modalidad) elevan las propias de 81 a 97 aprobadas (350 en corrida por archivo al recargar las 253 de Dominio). |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L5 y L6. La importación del archivo de Dominio suma registros repetidos en las corridas por archivo. |
| Recomendación para cierre formal | Revisar y aceptar la cobertura conjunta de 1.3 y 2.3 y su conciliación. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 3.1

```text
- [ ] 3.1 Añadir únicamente las seis rutas nuevas a `backend/tsconfig.json`, conservando entradas y opciones previas; verificar comprobación TypeScript y correspondencia del inventario canónico con dos archivos de prueba adicionales, sin glob sobre residuos compilados.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | Diseño §7 |
| Archivo y función o artefacto | [tsconfig.json][tsconfig]. Lista explícita `files`, que añade seis rutas, incluidas dos de pruebas. |
| Pruebas y comprobaciones | TypeScript correcto y suite canónica ejecutada a partir de la lista explícita de 20 archivos, con compilación fuera del checkout. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | Ninguno en la configuración. El Verify de remediación comprobó el inventario. |
| Clasificación técnica | **Completada verificable** |
| Limitaciones | La versión de Node de la ejecución consta en L2. |
| Recomendación para cierre formal | Proponer aceptación del inventario y la comprobación de compilación. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 3.2

```text
- [ ] 3.2 Actualizar únicamente `backend/README.md` para documentar evaluación interna sintética, ejecución autorizada de pruebas y limitaciones; verificar que no anuncie endpoint, disponibilidad operativa, confirmación o selección de motor.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | Diseño §§6–7 |
| Archivo y función o artefacto | [README.md][readme]. Sección «Evaluador Interno de Disponibilidad de Cancha G7-F9». |
| Pruebas y comprobaciones | Revisión estática de la sección sintética y de sus límites. La adquisición única está respaldada por las [pruebas de Aplicación][pruebas-aplicacion]. El diferencial de `25edf5a` coteja la sustitución puntual y conserva el alcance sintético. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `25edf5a` resuelve la observación documental con una adición y una eliminación en [README.md][readme]. |
| Clasificación técnica | **Implementada y verificada en su alcance documental. Aceptación pendiente de reevaluación** |
| Limitaciones | L3 fue una observación histórica sobre la expresión de exhaustividad. Quedó corregida documentalmente en `25edf5a`. La redacción vigente limita la afirmación a las guardas y variantes probadas. |
| Recomendación para cierre formal | Reevaluar la aceptación documental con el texto corregido y someter la decisión al responsable. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 4.1

```text
- [ ] 4.1 Ejecutar, bajo autorización de implementación, comprobación TypeScript y suite canónica vigente más las dos pruebas nuevas según la configuración; contrastar con línea base 346/342/4/0 sin asumirla ejecutada en esta preparación y reportar omisiones/fallos reales. Verificar regresión de A-01–A-05 sin modificar su núcleo.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | Diseño §§2 y 7, y regresión A-01–A-05 |
| Archivo y función o artefacto | [Inventario canónico][tsconfig] y pruebas preexistentes del [núcleo temporal][temporal], [solicitud de evento][registro-evento] y [precondiciones de evento][precondicion-evento]. |
| Pruebas y comprobaciones | Compilación y corridas UTC según la sección 5. Las pruebas de regresión cubren adyacencia, cruce, ambigüedad, duración, medianoche y condiciones temporales de evento. `346/342/4/0` es la línea base histórica, con el orden total, aprobadas, omitidas y fallidas. La segunda remediación volvió a compilar TypeScript y usó el inventario explícito de 20 archivos en UTC. Registró 556 aprobadas en conjunto y 717 por archivo, con 0 fallidas y 4 omitidas por modalidad. |
| Implementación inicial | `a5824bd` incorpora las pruebas iniciales. |
| Evidencia del correctivo | `20856bd` versiona los archivos tal como se verificaron en la remediación. Los cuatro blobs de `ed60c19` coinciden con los del contenido verificado en la segunda remediación. |
| Evidencia de `dc940fb` | El Verify en UTC registró 589 aprobaciones brutas conjuntas, 588 aprobadas conciliadas y 762 por archivo, con 0 fallidas y 4 omitidas. Se identificaron 174 cargas repetidas de Dominio. TypeScript y OpenSpec estricto pasaron. L1 y L2 siguen pendientes de decisión. |
| Evidencia de `427e5594` | El Verify integral de REM04 y B1.5/D3 registró 651 aprobadas únicas y cuatro omitidas en UTC. TypeScript y OpenSpec estricto pasaron. Persisten L1 y L2. |
| Evidencia de `765c80ba` | El Verify histórico posterior a REM05 y B1.2 registró 692 PASS únicos, 0 FAIL y 4 SKIP en UTC, con TypeScript, OpenSpec estricto, `check-sdd.ps1` y regresiones A-01–A-05 conservados. Persisten L1 y L2. |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L1 y L2. El núcleo temporal preexistente conserva sus blobs. |
| Recomendación para cierre formal | Decidir expresamente sobre las cuatro omisiones y la diferencia de Node/npm de L1 y L2, o solicitar una verificación complementaria. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 4.2

```text
- [ ] 4.2 Cotejar implementación contra los seis requisitos y todos los escenarios, revisar dependencias entre capas, contratos y las ocho rutas; entregar Verify y revisión Git con `git diff --check`, índice y archivos nuevos por separado. Detenerse ante cambios de alcance o falta de aprobación renovada. No ejecutar staging, commit, push, Sync o Archive por esta tarea. Incluir el cotejo B4.1–B4.4 y sus diez escenarios adicionales, sin modificar la precedencia ni las asociaciones B1/B2/B3 ajenas a esta precisión.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D1–D6, B4.1–B4.4 y diseño §§4–7 |
| Archivo y función o artefacto | [Spec][spec], [diseño][design], [evaluador][evaluador], [caso de uso][consulta] y las ocho rutas técnicas de la sección 3. |
| Pruebas y comprobaciones | Cotejo 69/69, revisión de las dependencias entre capas, revisión Git de los tres commits y aserciones B4 A–J en [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion]. `git diff --check` correcto. Antes del segundo parche se reprodujeron el vínculo de incompatibilidad a otro hecho, la colisión pertinente de evidencia y los discriminantes o variantes ilegibles que llegaban a semántica. Las 21 pruebas dirigidas pasaron tras corregirlos. El segundo Verify obtuvo 556 aprobadas, 0 fallidas y 4 omitidas en UTC conjunto y 69/69 correspondencias. Se revisó el diferencial técnico de cuatro rutas. |
| Implementación inicial | `a5824bd` para la implementación inicial. |
| Evidencia del correctivo | `20856bd` para los hallazgos funcionales y regresiones de la remediación. `ed60c19` versiona las correcciones B1.7, B3.3 y D5 y sus regresiones, con huellas coincidentes con el Verify. |
| Evidencia de `dc940fb` | Se reprodujeron y corrigieron H1, H2 y, por separado, B1.4. Pasaron los 28 controles H1/H2 y los cuatro B1.4. El cotejo cubrió las cuatro rutas del diferencial versionado (+267 / −61), las 69/69 correspondencias R4 y la conciliación de las dos modalidades de ejecución. |
| Evidencia de `427e5594` | Las reproducciones previas H3.1–H3.5 y B1.5/D3, sus correcciones y las adecuaciones justificadas de fixtures constan en la sección 3. Pasaron las regresiones REM03 y REM04 y las 16 adicionales B1.5/D3. Se cotejaron 69/69 escenarios enumerados, las seis huellas normativas y las cuatro rutas versionadas (+465 / −151). La auditoría de aceptación posterior está pendiente. |
| Evidencia de `765c80ba` | Incorpora REM05 (H4.1–H4.5) y B1.2 en cuatro rutas versionadas (`+275 / −6`), con 692 PASS únicos, 0 FAIL y 4 SKIP, conservando regresiones REM01–REM04 y REM05. La auditoría posterior a REM05 se registra en la sección 3. |
| Clasificación técnica | **Pendiente de verificación o aceptación adicional** |
| Limitaciones | Verify favorable en el alcance probado. L1 y L2 requieren decisión. L4, L5 y L6 conservan los límites históricos, sintéticos y de variantes. L3 se conserva como antecedente corregido en `25edf5a`. |
| Recomendación para cierre formal | Reevaluar 4.2 con los Verify de REM03/B1.4 y REM04/B1.5/D3, el diferencial versionado y las limitaciones vigentes. La aceptación formal queda pendiente. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

## 5. Resultados de Verify

### Verify anterior al primer commit correctivo

Resultados del Verify de remediación **anterior** al commit `20856bd`. Los cuatro blobs versionados se cotejaron con los SHA-256 del contenido verificado. El commit y la preparación de este registro reutilizaron la evidencia de ejecución.

| Verificación | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Regresiones dirigidas | 52 | 0 | 0 |
| Dominio G7-F9 | 152 | 0 | 0 |
| Aplicación G7-F9, pruebas propias | 41 | 0 | 0 |
| Suite conjunta UTC | 535 | 0 | 4 |
| Suite por archivo UTC, 20 archivos del inventario de TypeScript | 687 | 0 | 4 |

La ejecución por archivo vuelve a cargar las **152 pruebas de Dominio** al importar los fixtures desde Aplicación. `687 − 535 = 152`. El cotejo de archivo, línea, nombre y resultado dio las mismas 539 identidades únicas en ambas modalidades, incluidas las cuatro omisiones. Esta conciliación corresponde a la remediación. La diferencia de una prueba en los recuentos de la auditoría histórica sigue sin respaldo para reconstruirla.

- **Matriz R4:** 69/69 escenarios enumerados cotejados con pruebas aprobadas. B4 A–J incluyen las variantes pendientes identificadas para la remediación, con aserciones sobre resultados completos.
- **TypeScript:** compilación correcta con el inventario explícito de [tsconfig.json][tsconfig].
- **OpenSpec:** validación estricta correcta en el Verify. La validación documental al crear este registro se informa por separado de las pruebas funcionales.

### Verify de la segunda remediación — B1.7/B3.3/D5

El Verify se ejecutó antes del commit `ed60c19`. Las cuatro huellas SHA-256 de los blobs versionados coinciden con las del contenido verificado. La actualización de este registro reutiliza esa evidencia histórica.

| Verificación | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Regresiones dirigidas | 21 | 0 | 0 |
| Dominio G7-F9 | 161 | 0 | 0 |
| Aplicación G7-F9, pruebas propias | 53 | 0 | 0 |
| Suite canónica UTC conjunta | 556 | 0 | 4 |
| Suite canónica UTC por archivo | 717 | 0 | 4 |

Antes del parche, fallaron 15 casos negativos y pasaron 6 controles. Tras el parche, pasaron los 21 casos dirigidos. La suite conjunta añadió 21 aprobaciones frente al Verify anterior. La diferencia entre las modalidades equivale a 161 cargas repetidas de Dominio al importar fixtures en Aplicación: `717 − 556 = 161`. Ambas modalidades registraron las mismas 560 identidades únicas, incluidas cuatro omisiones. Las cuatro pruebas SQLite de L1 quedaron sin ejecutar y los casos G7-F9 se ejecutaron sin omisiones.

- **Entorno:** Node `24.14.0` y npm `11.9.0` usados. Node `24.22.3` y npm `11.19.1` declarados por el [backend][package].
- **TypeScript:** compilación correcta con el inventario explícito de [tsconfig.json][tsconfig].
- **OpenSpec:** validación estricta correcta en ese Verify.
- **Correspondencias R4:** 69/69 escenarios enumerados. D1 6/6, D2 14/14, D3 35/35, D4 3/3, D5 6/6 y D6 5/5.

### Verify de REM03 y corrección B1.4

Las reproducciones y el Verify final precedieron a `dc940fb`. Con las expectativas finales, el código anterior falló en 19 de los 28 casos H1/H2. En la reproducción posterior de B1.4, el caso aislado con `igualdad-con-testigo` devolvió indebidamente un impedimento. Tras exigir `cruce-mismo-uso`, ese caso devolvió `no-determinable` por `cobertura-de-ocupaciones-insuficiente`.

| Verificación | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| H1/H2 antes de REM03 | 9 | 19 | 0 |
| H1/H2 después de REM03 | 28 | 0 | 0 |
| B1.4 antes de corregir | 3 | 1 | 0 |
| B1.4 después de corregir | 4 | 0 | 0 |
| Dominio G7-F9 | 174 | 0 | 0 |
| Aplicación G7-F9, propias | 72 | 0 | 0 |
| UTC conjunta, conteo bruto | 589 | 0 | 4 |
| UTC conjunta, conteo conciliado | 588 | 0 | 4 |
| UTC por archivo | 762 | 0 | 4 |

Los 589 registros aprobados de la salida conjunta incluyen una entrada del ejecutor por el archivo de Dominio. La conciliación identificó 588 casos aprobados únicos y cuatro omitidos, 592 casos únicos en total. La importación de fixtures desde Aplicación repitió 174 pruebas de Dominio en la corrida por archivo. Así, `762 − 174 = 588`. El aumento respecto de las 556 aprobadas de la segunda remediación corresponde a 32 pruebas nuevas. Las cuatro omisiones fueron pruebas SQLite de Solicitudes en Windows. Todos los casos G7-F9 se ejecutaron.

Se usaron Node `24.14.0` y npm `11.9.0`, frente a Node `24.22.3` y npm `11.19.1` declarados. Pasaron la compilación TypeScript y la validación estricta OpenSpec. El cotejo de escenarios enumerados dio D1 6/6, D2 14/14, D3 35/35, D4 3/3, D5 6/6 y D6 5/5. Las cuatro huellas versionadas coincidieron con las del contenido verificado. El commit reutilizó esta evidencia sin repetir las suites.

### Verify integral posterior a REM04 y B1.5/D3

Esta ejecución precedió al commit `427e5594`. El commit y la actualización documental reutilizan sus resultados. Los grupos se superponen y sus aprobaciones no se suman.

| Comprobación | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| B1.5/D3 dirigida | 16 | 0 | 0 |
| REM04 H3.1–H3.5 | 47 | 0 | 0 |
| REM03 H1/H2/B1.4 | 32 | 0 | 0 |
| Dominio G7-F9 | 228 | 0 | 0 |
| Aplicación G7-F9, propias | 81 | 0 | 0 |
| UTC conjunta, bruta | 652 | 0 | 4 |
| UTC conjunta, conciliada | 651 | 0 | 4 |
| UTC por archivo | 879 | 0 | 4 |

La salida conjunta bruta incluye una entrada adicional del ejecutor. La ejecución por archivo recarga 228 pruebas de Dominio al importar los fixtures desde Aplicación. Ambas modalidades concilian a **655 identidades funcionales**, con `879 − 228 = 651` aprobadas, cero fallidas y cuatro omitidas. El incremento respecto a REM03 fue de `651 − 588 = 63`, correspondientes a las 47 pruebas REM04 y las 16 adicionales B1.5/D3.

La compilación TypeScript y OpenSpec estricto pasaron en ese Verify. El cotejo D1–D6 cubrió 69/69 correspondencias enumeradas. Se usaron Node/npm `24.14.0 / 11.9.0` frente a `24.22.3 / 11.19.1` declarados.

### Verify integral posterior a REM05 y B1.2

Esta evidencia corresponde al Verify histórico posterior al correctivo B1.2 sobre los cuatro archivos versionados en `765c80ba` (no es una ejecución nueva posterior al commit). Los grupos dirigidos se superponen y sus aprobaciones no se suman.

| Comprobación | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| B1.2 antes de corregir | 1 | 1 | 0 |
| B1.2 después de corregir | 2 | 0 | 0 |
| Dominio G7-F9 (incluye REM01–REM04, REM05 y B1.2) | 253 | 0 | 0 |
| Aplicación G7-F9, propias | 97 | 0 | 0 |
| Aplicación G7-F9, corrida por archivo (recarga Dominio) | 350 | 0 | 0 |
| Suite integral UTC conjunta (20 archivos, conteo bruto) | 945 | 0 | 4 |
| Suite integral UTC por archivo (20 archivos, conteo bruto) | 945 | 0 | 4 |
| Suite integral UTC conciliada (identidades únicas) | 692 | 0 | 4 |

- **Conciliación `945 − 253 = 692`:** tanto la ejecución conjunta como la suma por archivo sobre los 20 archivos `.test.js` de `backend/dist/test/` arrojan **949 resultados brutos** (**945 PASS, 0 FAIL, 4 SKIP**), porque `consultar-disponibilidad-cancha.test.js` importa y recarga las **253 pruebas de Dominio** además de sus **97 pruebas propias de Aplicación** (`253 + 97 = 350`). Al descontar esas 253 cargas repetidas de Dominio se obtienen **696 identidades funcionales únicas** (`949 − 253 = 696`): **692 PASS funcionales únicos** (`945 − 253 = 692`), **0 FAIL** y **4 SKIP** (las cuatro omisiones SQLite en Windows). El incremento respecto a REM04 (`651` → `692`) corresponde a las 39 pruebas REM05 y las 2 pruebas B1.2 (`651 + 41 = 692`).
- **Comprobaciones complementarias:** TypeScript (`tsc -p backend/tsconfig.json` y `tsc --noEmit -p backend/tsconfig.json`) sin errores; `openspec validate 'definir-evaluador-interno-disponibilidad-cancha' --strict --no-interactive` válido; `./scripts/check-sdd.ps1` correcto; regresiones temporales A-01–A-05 conservadas según la evidencia histórica.

### Verify integral de REM06

El Verify se ejecutó sobre el contenido técnico posteriormente versionado en `29df35f`. La revisión de staging repitió la corrida dirigida de 16 casos y el commit reutilizó la evidencia histórica. Este borrador documenta esas ejecuciones previas al commit. Los grupos de la tabla se superponen.

| Comprobación en UTC | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Reproducciones originales REM06 tras corregir | 11 | 0 | 0 |
| Regresiones adicionales REM06 | 3 | 0 | 0 |
| Corrida dirigida REM05, H4.1–H4.5, B1.2 y REM06 | 60 | 0 | 0 |
| Corrida dirigida REM06 y B1.2 durante la revisión de staging | 16 | 0 | 0 |
| Dominio G7-F9 | 262 | 0 | 0 |
| Aplicación G7-F9, propias | 102 | 0 | 0 |
| Archivo de Aplicación con recarga de Dominio | 364 | 0 | 0 |
| Regresiones temporales A-01–A-05 | 103 | 0 | 0 |
| Suite canónica conjunta, 20 archivos, conteo bruto | 707 | 0 | 4 |
| Suite canónica por archivo, 20 archivos, conteo bruto | 968 | 0 | 4 |
| Suite canónica conciliada, identidades funcionales únicas | **706** | **0** | **4** |

El ejecutor aislado devolvió `spawn EPERM` antes de cargar las pruebas. Las corridas válidas utilizaron `--test-isolation=none`. En la corrida conjunta, la comparación con la importación directa de los 20 archivos identificó una entrada adicional del ejecutor por el archivo de Dominio. En la corrida por archivo, Aplicación volvió a cargar las 262 pruebas de Dominio.

- Conjunta: `707 PASS brutos − 1 entrada adicional del ejecutor = 706 PASS únicos`.
- Por archivo: `968 PASS brutos − 262 recargas de Dominio = 706 PASS únicos`.
- Evolución desde REM05+B1.2: `692 + 11 + 3 = 706`.

Pasaron la compilación TypeScript, `tsc --noEmit`, la validación estricta de OpenSpec, `check-sdd.ps1` y `git diff --check`. El cotejo histórico cubrió los 69 escenarios enumerados: D1 6/6, D2 14/14, D3 35/35, D4 3/3, D5 6/6 y D6 5/5. Se verificaron las fronteras entre Dominio y Aplicación, y pasaron los controles de pureza, determinismo y entradas congeladas. El cotejo acredita los escenarios y las variantes comprobados.

### Verify integral de REM07

El Verify de `G7-F9-R4-REM07-H6.3-CORRECTIVE-01` se ejecutó antes del commit `01f9161` sobre los cuatro archivos técnicos que luego se versionaron con las mismas huellas. El staging y el commit reutilizaron esa evidencia. Los grupos de la tabla se superponen.

| Comprobación en UTC | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| REM07, 14 originales y 8 complementarias | 22 | 0 | 0 |
| Regresiones dirigidas ampliadas | 273 | 0 | 0 |
| Dominio G7-F9 | 278 | 0 | 0 |
| Aplicación G7-F9, propias | 108 | 0 | 0 |
| Dominio recargado desde Aplicación | 278 | 0 | 0 |
| Regresiones temporales A-01–A-05 | 103 | 0 | 0 |
| Suite canónica conjunta, 20 archivos, conteo bruto | 729 | 0 | 4 |
| Suite canónica por archivo, 20 archivos, conteo bruto | 1006 | 0 | 4 |
| Suite canónica conciliada, identidades funcionales únicas | **728** | **0** | **4** |

Tras el `spawn EPERM` histórico con el aislamiento predeterminado, las corridas canónicas usaron `--test-isolation=none`. La importación directa de los 20 archivos confirmó una entrada adicional del ejecutor en la conjunta. En la corrida por archivo, Aplicación recargó las 278 pruebas de Dominio. La conciliación es `729 − 1 = 1006 − 278 = 728`. Frente a las 706 pruebas únicas de REM06, REM07 añadió 22 (14 originales y ocho complementarias). Las corridas dirigidas quedan fuera de la suma canónica. Las cuatro omisiones SQLite corresponden a L1.

Pasaron la compilación TypeScript, `tsc --noEmit`, OpenSpec estricto, `check-sdd.ps1`, `git diff --check` y los controles de pureza, determinismo y entradas congeladas. Se cotejaron los 69 escenarios enumerados por D1–D6 (6/6, 14/14, 35/35, 3/3, 6/6 y 5/5). Estos resultados corresponden a la ejecución anterior al commit.

### Verify integral de REM08

`G7-F9-R4-REM08-TECHNICAL-CORRECTION-01` reportó el Verify posterior a la corrección y anterior a `a901181`. El staging y el commit reutilizaron esa evidencia. Los grupos de la tabla se superponen.

| Comprobación en UTC | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| REM08 | 9 | 0 | 0 |
| REM07 | 22 | 0 | 0 |
| Dominio G7-F9 | 283 | 0 | 0 |
| Aplicación G7-F9, propias | 112 | 0 | 0 |
| Disponibilidad, funcionales únicas | 395 | 0 | 0 |
| Regresiones temporales A-01–A-05 | 103 | 0 | 0 |
| Suite canónica conjunta, 20 archivos, conteo bruto | 738 | 0 | 4 |
| Suite canónica por archivo, 20 archivos, conteo bruto | 1020 | 0 | 4 |
| Importación directa de los 20 archivos, funcionales únicas | **737** | **0** | **4** |

El aislamiento predeterminado produjo `spawn EPERM` antes de cargar pruebas. Las corridas del ejecutor utilizaron `--test-isolation=none`. La importación directa identificó una entrada adicional del ejecutor en la conjunta. La ejecución por archivo recargó las 283 pruebas de Dominio desde Aplicación. La conciliación es `738 − 1 = 1020 − 283 = 737`. La evolución fue de 706 aprobaciones únicas en REM06 a 728 en REM07 y 737 en REM08. El incremento de nueve corresponde a las pruebas REM08. Las corridas dirigidas de disponibilidad y temporales están comprendidas en la canónica.

El informe previo registró resultados favorables de compilación TypeScript, `tsc --noEmit`, OpenSpec estricto, `check-sdd.ps1`, `git diff --check`, pureza, determinismo, entradas congeladas y regresiones REM01–REM07. Se cotejaron los **69 escenarios D1–D6** (6/6, 14/14, 35/35, 3/3, 6/6 y 5/5). El Verify integral corresponde a la ejecución previa al commit.

## 6. Limitaciones

| ID | Limitación |
|---|---|
| L1 — Windows | Se omitieron cuatro [pruebas SQLite de Solicitudes][sqlite] por restricciones de creación de enlaces simbólicos. Quedaron sin ejecutar el rechazo de un enlace válido hacia dentro del repositorio, el rechazo de un enlace roto, la aceptación de un enlace válido hacia fuera y el rechazo de un enlace roto usado como ancestro. Son límites de la regresión de rutas de Solicitudes. **Estado:** pendiente de aceptación humana expresa. |
| L2 — Node/npm | El Verify anterior usó Node `24.14.0` frente a `24.22.3` declarado. La segunda remediación usó Node `24.14.0` y npm `11.9.0` frente a Node `24.22.3` y npm `11.19.1` declarados por el [backend][package]. Los Verify de REM03, REM04 y REM05+B1.2 mantuvieron esa diferencia. **Estado:** pendiente de decisión sobre aceptación o verificación complementaria. |
| L3 — README | El README anterior afirmaba «validación estructural exhaustiva» y se había solicitado limitarla a lo verificado. **Corregida documentalmente en `25edf5a`.** La [redacción vigente][readme] elimina esa afirmación y se ciñe a las guardas y variantes probadas. La evidencia se limita a los casos comprobados. |
| L4 — Dependencias G5/G6-B | **Estado vigente: aceptación expresa limitada a la trazabilidad normativa mínima para el cierre local de G7-F9 R4.** Los dos destinos normativos directos están en Git. Los límites de reproducibilidad y las exclusiones aceptadas constan en el asiento de esta sección y en la [nota de procedencia L4](l4-provenance-note.md). |
| L5 — Alcance sintético | La evidencia cubre evaluación en memoria y adquisición mediante dobles. No existe integración operativa, persistencia de disponibilidad, confirmación de reservas ni garantía de snapshot concurrente. **Estado:** limitación inherente al alcance aprobado. |
| L6 — Cobertura de variantes | La segunda remediación amplió las pruebas de B1.7, B3.3 y D5. REM03 añadió las variantes H1 y H2 y el aislamiento del criterio B1.4. REM04 añadió H3.1–H3.5 y B1.5/D3. REM05 y B1.2 añadieron H4.1–H4.5 y la cobertura temporal del hecho en `verificarRespaldo`. Las 69/69 correspondencias miden los escenarios enumerados y las aserciones ejecutadas. La evidencia se limita a las variantes comprobadas. **Estado:** límite de evidencia que se debe considerar en la aceptación formal. |

Los párrafos siguientes conservan el estado de las limitaciones registrado en cada Verify histórico. En el registro REM08 versionado en `0eb898ee8976b22e1dcab0a6b87de297339ad0e7`, L4 describía la ausencia en Git de la spec principal de confirmación y del acta G5/G6-B enlazadas desde [proposal.md](proposal.md). También identificaba como antecedentes locales los expedientes temporales, normativos y conceptuales y el expediente PC-04.

REM06 mantuvo las cuatro omisiones de L1 y el entorno efectivo de L2, Node/npm `24.14.0 / 11.9.0` frente a `24.22.3 / 11.19.1` declarados. Las catorce pruebas REM06 amplían las variantes ejercitadas dentro de L6. Se conservan la precisión histórica del README (L3), las referencias G5/G6-B sin seguimiento (L4) y el alcance sintético en memoria (L5).

REM07 conserva L1–L6. El Verify mantuvo las cuatro omisiones SQLite y el entorno efectivo Node/npm `24.14.0 / 11.9.0` frente a `24.22.3 / 11.19.1` declarados. L1, L2 y L4 siguen pendientes de decisión. Se mantiene la corrección histórica del README (L3) y el alcance sintético en memoria (L5). Las 22 pruebas REM07 amplían las variantes verificadas dentro de L6.

REM08 mantiene L1–L6. El Verify reportó las mismas cuatro omisiones SQLite de L1 y Node/npm efectivos `24.14.0 / 11.9.0` frente a `24.22.3 / 11.19.1` declarados (L2). L1, L2 y L4 siguen pendientes de decisión. Se conservan la precisión del README (L3) y el alcance sintético en memoria (L5). Las nueve pruebas REM08 amplían únicamente las variantes comprobadas (L6).

### Decisión expresa sobre L4 — alternativa A

El responsable de UrbanPulse aprobó expresamente la alternativa A de `G7-F9-R4-L4-DECISION-PROPOSAL-01`. La decisión **acepta L4 exclusivamente para la trazabilidad normativa mínima del cierre local de G7-F9 R4**, con base en la evidencia versionada hasta `3ac4f40115573543fb928c28deb0f72c193789a5`. La evaluación `G7-F9-R4-L4-ACCEPTANCE-ASSESSMENT-01` sustenta el dictamen técnico previo a esa decisión humana.

El commit P1 `b51956b7af1e07b87090542820c0a000de432a32` recuperó en Git la [spec principal G6-B](../../specs/confirmacion-consistente/spec.md) y el [acta G5/G6-B](../precisar-periodos-temporales-pc-04/approval.md), los dos destinos normativos directos de G7-F9. La cadena R2/LB-4 → G5-R1 → G6-B → G7-F9 es verificable desde el árbol de referencia. Los ocho archivos P1 conservan sus identidades auditadas. La [nota de procedencia versionada](l4-provenance-note.md) identifica los antecedentes excluidos y los límites del cotejo.

El responsable aceptó que los ocho destinos transitivos inmediatos, los cinco antecedentes recursivos y los bytes históricos de `tasks.md` G5 queden fuera del alcance exigido. La reproducibilidad exhaustiva de los enlaces históricos y la operación íntegra de los expedientes G5/R2 quedan fuera de la decisión. La publicación remota, Sync y Archive conservan sus autorizaciones independientes.

La decisión mantiene el alcance de las aprobaciones normativas existentes. La aceptación de la tarea 4.2 y de las demás tareas sigue pendiente de decisión individual. G7-F9 permanece abierto con **0/10 tareas marcadas**. L1, L2, L5 y L6 conservan su tratamiento independiente. L3 conserva su estado histórico.

## 7. Estado OpenSpec

[tasks.md](tasks.md) conserva **0/10 casillas marcadas** y el change permanece abierto.

1. Una tarea **técnicamente implementada** tiene cambios atribuibles a un commit identificado.
2. Una tarea **con evidencia suficiente para proponer aceptación** requiere cotejar sus criterios con Verify y revisar sus limitaciones.
3. Una tarea **formalmente aceptada** requiere una decisión expresa del responsable sobre la evidencia revisada.

La auditoría de aceptación anterior a `dc940fb` propuso A para 1.1, 2.1, 3.1 y 3.2, B para 4.1 y C para 1.2, 1.3, 2.2, 2.3 y 4.2. La última propuesta previa a REM04 conserva esa distribución. La auditoría posterior a REM05 y anterior a REM06, registrada en la sección 3, mantuvo esa distribución con la evidencia de ese momento. REVIEW-06, posterior a REM06, mantuvo **4 A / 1 B / 5 C** para las mismas tareas y con la evidencia registrada en la sección 3.

Según el encargo de actualización, `G7-F9-R4-TASK-ACCEPTANCE-REVIEW-07` se realizó después de REM07 y antes de REM08. Su resultado histórico fue **4 A / 1 B / 5 C**, igual en número a REVIEW-06, con fundamentos distintos para las tareas C por los hallazgos H7.1 y H7.2.

| Tarea | Categoría histórica REVIEW-07 |
|---|---|
| 1.1 | A |
| 1.2 | C |
| 1.3 | C |
| 2.1 | A |
| 2.2 | C |
| 2.3 | C |
| 3.1 | A |
| 3.2 | A |
| 4.1 | B |
| 4.2 | C |

[tasks.md](tasks.md) conserva **0/10 tareas formalmente aceptadas**. Las correcciones H7.1 y H7.2 aportan evidencia nueva para reevaluar 1.2, 1.3, 2.2, 2.3 y 4.2. Su clasificación queda pendiente de una auditoría independiente posterior a REM08 que examine la trazabilidad y las limitaciones.

## 8. Decisiones pendientes

- Someter este borrador de registro de la decisión L4 a revisión humana. Su staging y commit documentales requieren autorizaciones separadas.
- Autorizar por separado la auditoría independiente posterior a REM08 para reevaluar las diez tareas con la evidencia de `a901181`, la clasificación histórica de REVIEW-07, la aceptación limitada de L4 y las demás limitaciones vigentes.
- Decidir si se aceptan L1 y L2 o se requiere una verificación complementaria.
- Emitir la aceptación formal por tarea. Decidir después si corresponde una actualización autorizada de las casillas de `tasks.md` y vincularla con los bytes R4 de `d3fe65b`.
- Decidir por separado la publicación mediante push, la revisión de destinos para Sync y el eventual Archive tras el cierre humano.
- Iniciar G7-F10 únicamente mediante autorización independiente.

## 9. Conclusión

REM03 y B1.4 están versionadas en `dc940fb`. REM04 y B1.5/D3 están versionadas en `427e5594` (registro en `50a2708c`). REM05 y B1.2 están versionadas en `765c80ba` con el Verify histórico de la sección 5 (**692 PASS únicos, 0 FAIL, 4 SKIP**). REM06 está versionado en `29df35f` con **706 PASS funcionales únicos, 0 FAIL y 4 SKIP** en su Verify histórico. REM07 está versionado en `01f9161`, incluido el correctivo complementario H6.3, con **728 PASS funcionales únicos, 0 FAIL y 4 SKIP** en su Verify histórico.

REM08 está versionado en `a901181`, después de UPDATE-07 (`3b7a4a1`). Su Verify previo registró **737 PASS funcionales únicos, 0 FAIL y 4 SKIP**. REVIEW-07 conserva su condición de antecedente anterior a REM08.

El responsable aceptó L4 para la trazabilidad normativa mínima del cierre local. G7-F9 permanece abierto, con **0/10 tareas marcadas** y ninguna tarea formalmente aceptada. Quedan pendientes la revisión de este borrador, la autorización de la auditoría independiente posterior a REM08 y las decisiones sobre L1 y L2. El marcado de tareas, la publicación, Sync, Archive y G7-F10 conservan sus autorizaciones independientes.

## 10. REM09–REM12, Verify complementario y aceptación de tareas

### 10.1. Remediaciones y revisiones técnicas

Las fechas y horas de la tabla corresponden a los commits locales del 26/11/2026, America/Lima. Los conteos funcionales se obtienen de los TAP y las revisiones citadas. Cada remediación modificó el evaluador de Dominio y los dos archivos de pruebas de Dominio y Aplicación.

| Evento y hora del commit | Commit y padre directo | Evidencia y resultado |
|---|---|---|
| REM09, 03:05:36 | `eae889c08c91f4b45475da348b14a7fe596ae3f0`, padre `eaaac16cefa458c0ee15b338c063bca0c3304038` | B4 rechaza unidades de uso repetidas dentro de cualquiera de las dos asignaciones. Once casos nuevos. Verify Windows, 748 PASS funcionales únicos, 0 FAIL y 4 SKIP. REVIEW-09 recomendó 6 A / 1 B / 3 C e identificó la variante de inventario vacío acreditado. |
| REM10, 08:53:56 | `1dbe933a768e455c170706e5aabd76ba2d80fe83`, padre `eae889c08c91f4b45475da348b14a7fe596ae3f0` | D2 comprueba la unicidad de unidades de la asignación seleccionada también con inventario de relaciones vacío acreditado. Las repeticiones producen `no-determinable / evidencia-contradictoria`. Ocho casos nuevos. Verify Windows, 756 PASS funcionales únicos, 0 FAIL y 4 SKIP. REVIEW-10 recomendó 7 A / 1 B / 2 C e identificó el efecto desconocido sin ámbito. |
| REM11, 09:33:02 | `4078b2ddb7bb07c432a267472400a9db15436acd`, padre `1dbe933a768e455c170706e5aabd76ba2d80fe83` | En la etapa 8, un efecto desconocido sin ámbito impide concluir `bloque-no-configurado`. Se conserva el impedimento cuando la ausencia está acreditada y la evidencia acredita la ajenidad de los efectos aplicables al cotejo. Ocho casos nuevos. Verify Windows, 764 PASS funcionales únicos, 0 FAIL y 4 SKIP. REVIEW-11 recomendó 7 A / 1 B / 2 C e identificó una ruta distinta para contradicciones pertinentes. |
| REM12, 11:08:45 | `452eda180573ed97a796f5c2378e915bfbba5ca4`, padre `4078b2ddb7bb07c432a267472400a9db15436acd` | B2/B3.4 y D5 examinan las contradicciones pertinentes al fundamento de la ausencia antes de concluir impedimento o insuficiencia. Se conserva la ajenidad acreditada. Los TAP de reproducción registraron 12 fallos y cuatro controles aprobados entre ambas capas. El commit incorpora las 16 reproducciones y tres controles adicionales. El Verify final figura en §10.2. |

Los resultados cubren el evaluador sintético y sus regresiones. La restricción Windows de L1 persistió en las corridas históricas. Las cifras de los grupos dirigidos se superponen con la canónica.

### 10.2. Verify Windows y Verify WSL Ubuntu aislado

| Entorno y referencia | Runtime y TypeScript | TAP bruto, PASS / FAIL / SKIP | Pruebas funcionales únicas, PASS / FAIL / SKIP |
|---|---|---|---|
| Windows nativo, Verify tras REM12, `verify.tap` | Node `v24.14.0`, npm `11.9.0`, TypeScript `5.9.3` | 784 / 0 / 4 | 783 / 0 / 4 |
| WSL Ubuntu aislado, exportación Git de `468a213c2233f3980bc8608a4ed6c8df13474847`, `wsl-canonical.tap` | Node `v24.22.3`, npm `11.19.1`, TypeScript `5.9.3` | 788 / 0 / 0 | 787 / 0 / 0 |

Ambos TAP canónicos muestran 788 entradas de tipo `test` y 68 suites. La conciliación descuenta un PASS del ejecutor por el archivo de Dominio previamente importado por Aplicación. Quedan 787 pruebas funcionales en cada entorno. En Windows, cuatro casos SQLite SEC-02 se omitieron por los permisos de creación de enlaces simbólicos. El registro de un intento Windows separado, con la salida compilada fuera de la estructura del repositorio, registró 14 fallos. Los totales de la tabla corresponden a la corrida canónica posterior.

La ejecución aislada en WSL usó los 20 archivos canónicos, `TZ=UTC` y `--test-isolation=none`. REVIEW-13 registra TypeScript conforme y regresiones A-01–A-05 y REM08–REM12 aprobadas. `wsl-sec02.tap` registra 34 PASS dirigidos, entre ellos los cuatro SEC-02 ejecutados con enlaces simbólicos reales. La corrida dirigida se superpone con la canónica. L1 quedó verificada en WSL y la restricción de Windows nativo persiste. L2 quedó verificada en WSL con las versiones exactas declaradas y las versiones de Windows se conservaron. La evidencia de WSL corresponde a Linux y deja pendiente cualquier afirmación de equivalencia completa con Windows nativo.

### 10.3. Revisiones y aceptación formal versionada

El lote A cita REVIEW-12, que sustentó la aceptación de las ocho tareas de las secciones 1 a 3 y mantuvo 4.1 y 4.2 en B por L1/L2, según el cotejo posterior de REVIEW-13. La copia íntegra de REVIEW-12 queda pendiente de incorporar como referencia verificable. REVIEW-13, sobre `468a213`, elevó 4.1 y 4.2 a A después del Verify aislado en WSL. Registró 10 A / 0 B / 0 C y cotejó D1–D6, los 69 escenarios, fronteras entre capas, contratos, regresiones y verificaciones OpenSpec, SDD y Git. Las recomendaciones técnicas y la aceptación del responsable corresponden a asientos distintos.

| Lote y fecha de commit, America/Lima | Commit y padre directo | Estado versionado |
|---|---|---|
| A, 26/11/2026 11:31:37 | `468a213c2233f3980bc8608a4ed6c8df13474847`, padre `452eda180573ed97a796f5c2378e915bfbba5ca4` | 8/10. Se marcan 1.1–1.3, 2.1–2.3 y 3.1–3.2 en `tasks.md`, +8/−8. |
| B, 26/11/2026 14:24:34 | `c0e759424e51ac41b0d1dec59bb2480b0f898bba`, padre `468a213c2233f3980bc8608a4ed6c8df13474847` | 10/10. Se marcan 4.1 y 4.2 en `tasks.md`, +2/−2. |

Los lotes cambiaron únicamente las diez casillas. El `tasks.md` de seguimiento en `c0e7594` tiene SHA-256 `8BE24CDA28EA7FEC3E8E2468A1D56D9182F282372FD43C3E4CDCD4B0E894E707`. La tabla de §2 identifica los bytes del expediente original en `d3fe65b`, incluido el `tasks.md` con 0/10. Las otras cinco fuentes R4 y los ocho artefactos P1 conservan sus bytes.

### 10.4. Límites y estado previo al cierre

La aprobación normativa R4 y la implementación versionada en `a5824bd315fc23ee65c0f2bb5015f0308888af6f` están acreditadas, pero el mandato original Apply R4 no pudo localizarse en las fuentes consultadas y requiere cotejo o decisión del responsable antes del cierre. El asiento R4 de [approval.md](approval.md) deja constancia de que Apply requería una autorización separada.

Se cotejaron los informes de REVIEW-09 a REVIEW-11, REVIEW-13 y los TAP de Windows y WSL. Para REVIEW-12 se dispone de la referencia del lote A y del cotejo de REVIEW-13. El informe independiente de diagnóstico L1/L2 y los informes completos de corrección, staging y commit de REM12 quedan pendientes de recuperación. Para esos puntos se conserva la evidencia directa disponible en Git y en los resultados de prueba.

L3 conserva la precisión documental de README versionada en `25edf5a`. L4 conserva la aceptación expresa limitada a la trazabilidad normativa mínima local. L5 limita la evidencia a evaluación sintética en memoria y adquisición mediante dobles, sin fuentes operativas, persistencia de disponibilidad, rutas públicas nuevas, reservas reales ni pagos. L6 limita la evidencia a los escenarios y variantes comprobados.

PC-04, P04-05, PC-05 y PC-11 continúan abiertos. RF13 sigue pendiente y ADR-012 sigue propuesta. Estos asuntos corresponden a decisiones de alcance operativo. El cierre humano de G7-F9, la eventual revisión de destinos de Sync, Archive, la publicación y el inicio de G7-F10 conservan sus puertas separadas. G7-F9 permanece abierto.

### 10.5. Estado de acreditación del mandato Apply R4

**Estado al 26/11/2026: autorización previa Apply R4 no verificable.**

El expediente acredita la aprobación normativa R4 del 18/11/2026, vinculada a sus huellas originales, así como la implementación sintética versionada, las remediaciones REM09–REM12, las verificaciones Windows/WSL y la aceptación formal de las diez tareas.

Sin embargo, las búsquedas documentales efectuadas no permitieron localizar un mandato original independiente que acredite la autorización previa para iniciar Apply de R4. Los permisos recuperados de R1, R2 y R3 tienen alcances propios y no se extienden automáticamente a R4.

Esta situación constituye una **brecha de acreditación documental**. No demuestra por sí misma que nunca existiera una autorización, pero tampoco permite tenerla por concedida.

Conforme a las puertas vigentes del SDD, una decisión documental actual no sustituye retroactivamente el mandato previo. Hasta recuperar y cotejar evidencia original suficiente, o establecer mediante un procedimiento formal aplicable una vía normativamente válida, la puerta Apply R4 permanece sin acreditar y G7-F9 debe continuar abierto.

Este asiento no modifica la conformidad técnica del evaluador sintético, los resultados de Verify ni las diez aceptaciones versionadas. Tampoco autoriza cierre, Sync, Archive, publicación, despliegue ni inicio de G7-F10.

**Referencia:** `G7-F9-R4-APPLY-AUTHORIZATION-GATE-REVIEW-01`. Fecha de documentación: 26/11/2026. Se conservan las limitaciones L1–L6 y la recuperación parcial de informes auxiliares.

### 10.6. Recuperación y acreditación de la autorización Apply R4

El 26/11/2026, el cotejo independiente `G7-F9-R4-APPLY-AUTHORIZATION-CROSS-VERIFICATION-01` recuperó la fuente primaria. La subsección 10.5 documentó correctamente que la autorización previa era no verificable con las fuentes disponibles en aquel corte y se conserva como antecedente histórico.

El mandato humano `G7-F9-R4-APPLY-IMPLEMENTATION-01` consta en la conversación Antigravity `c5c821b2-3552-4195-b0ce-8452f7415a86`, en `.system_generated/logs/transcript_full.jsonl`, línea 60, `step_index: 59`, con `source: USER_EXPLICIT` y `type: USER_INPUT`. Se emitió el `2026-11-18T22:51:17Z` (18/11/2026, 17:51:17 America/Lima). La huella SHA-256 `B47A02090D2C2CCCB5B1FF55025C181F2FC1C92210DA4B6DB027BF7D6A7B9CC1` se calculó sobre los 6720 bytes originales de la línea JSONL, excluido el terminador de línea y sin reserializar la entrada.

El mandato identifica el change `definir-evaluador-interno-disponibilidad-cancha` y autoriza expresamente Apply conforme a las aprobaciones R1–R4. Las cinco huellas del mensaje se cotejaron con los blobs del expediente R4 en `d3fe65bf1c5b30c49eeaedab1e862c840900c38b`.

| Artefacto | SHA-256 cotejado |
|---|---|
| `approval.md` | `7B0E3F2C48D13962585B239F8240A8E0B277046E37156D26779B0691F1F24CEA` |
| `proposal.md` | `883EAC2058619306D11A511C5342263D2CE3E3DB7AB6FF14D78EC58E685C26D4` |
| `design.md` | `82343B2E2E4BD5DAA812014E41498665FC00C3B2E2054525203C7C9E0B66334D` |
| `spec.md` | `A6C379F4AE6DB38C8CAAB992672CEA1E4201F56F2D6B8F43AF8A40AEB2ACB742` |
| `tasks.md original de R4` | `0DFE5106CAB4DF195CC7EB008E87717206044CD663ED970E9210E571640A6D56` |

El alcance comprende los incrementos A–E, los seis archivos nuevos y dos modificaciones de [tasks.md](tasks.md), D1–D6, B1–B4 y los 69 escenarios normativos. Se limita al evaluador interno sintético de cancha en memoria.

El 18/11/2026, en America/Lima, la aprobación documental se emitió a las 17:44:58 y el mandato Apply a las 17:51:17. La primera llamada de escritura registrada fue a las 17:54:18 y la primera creación confirmada a las 17:54:55, **3 minutos y 38 segundos** después de la autorización.

El mandato independiente `G7-F9-R4-TECHNICAL-COMMIT-01` consta en la conversación local `01a1f1ba-b6f7-7cc2-be56-c16f71554d9e`, turno `01a1f1f6-5272-7c03-b94f-3f598207370b`, mensaje humano `01a1f1f6-52da-7883-a6f0-ed63badd0314`. Fue emitido el 18/11/2026 a las 23:00:14 America/Lima y autorizó exclusivamente el commit técnico local de las ocho rutas ya preparadas. El commit `a5824bd315fc23ee65c0f2bb5015f0308888af6f`, de las 23:00:59, coincide con el padre, las rutas y las ocho huellas exigidas. El mandato Apply R4 excluía expresamente staging, commit, push, Sync y Archive.

**La autorización humana previa Apply R4 queda acreditada documentalmente.** Este asiento registra la recuperación posterior de evidencia y carece de efectos retroactivos. G7-F9 continúa abierto hasta una decisión humana separada de cierre. Sync, Archive, publicación y el inicio de G7-F10 siguen sin autorización. Se conservan L1–L6 con sus restricciones.

[spec]: specs/evaluacion-interna-disponibilidad-cancha/spec.md
[design]: design.md
[contrato]: ../../../backend/src/disponibilidad/dominio/contrato-evaluacion-cancha.ts
[evaluador]: ../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts
[puerto]: ../../../backend/src/disponibilidad/aplicacion/puerto-evidencias-disponibilidad-cancha.ts
[consulta]: ../../../backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts
[pruebas-dominio]: ../../../backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts
[pruebas-aplicacion]: ../../../backend/test/disponibilidad/aplicacion/consultar-disponibilidad-cancha.test.ts
[temporal]: ../../../backend/test/disponibilidad/dominio/periodo-temporal.test.ts
[registro-evento]: ../../../backend/test/solicitudes/aplicacion/registrar-solicitud-evento.test.ts
[precondicion-evento]: ../../../backend/test/reservas/aplicacion/evaluar-precondicion-temporal-evento.test.ts
[tsconfig]: ../../../backend/tsconfig.json
[readme]: ../../../backend/README.md
[sqlite]: ../../../backend/test/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.test.ts
[package]: ../../../backend/package.json
