# Nota de procedencia documental L4 — UrbanPulse G7-F9 R4

## 1. Identificación y naturaleza

- **Proyecto** UrbanPulse.
- **Change** `definir-evaluador-interno-disponibilidad-cancha`, expediente G7-F9 R4.
- **Rama de referencia** `codex/modelo-reservas-confirmacion-consistente`.
- **HEAD de referencia** `b51956b7af1e07b87090542820c0a000de432a32`.
- **Estado** Borrador de nota informativa de procedencia, no normativa. L4 abierta.

La nota documenta los antecedentes recuperados y los límites pendientes de consulta desde Git. Las aprobaciones R2, G5, G6-B y R4 conservan la autoridad y el alcance de sus asientos. El expediente R4 sigue siendo la referencia del evaluador interno sintético. Véase el [acta R4](approval.md).

## 2. Alcance de la recuperación documental

La cadena cotejada es **R2/LB-4 → G5-R1 → G6-B → G7-F9**. El commit `b51956b7af1e07b87090542820c0a000de432a32`, con padre `0eb898ee8976b22e1dcab0a6b87de297339ad0e7`, incorporó exactamente ocho archivos nuevos conservando los bytes auditados. El diferencial es **+1178 / −0**. El contenido suma **141 842 bytes**. El parche de **145 457 bytes** tiene SHA-256 `08245ED20A93D9619159002EB94022A7BC6ADD368921AD1A2885CE8F29CFF461`.

El [registro de ejecución](execution-record.md) conserva el estado de L4 anterior al commit P1. Esta nota documenta el estado del árbol posterior al commit.

## 3. Inventario de los ocho P1

El commit abreviado `b51956b` corresponde al SHA completo de la sección 2. Se verificaron la presencia en el árbol, los bytes de los blobs Git y su SHA-256 frente al inventario de `G7-F9-R4-L4-P1-COMMIT-01`.

| ID | Ruta relativa al repositorio | Función | Bytes | SHA-256 del blob | Commit | Estado en HEAD |
|---|---|---|---:|---|---|---|
| P1-01 | `openspec/specs/confirmacion-consistente/spec.md` | Spec consolidada G6-B | 22748 | `72B83A905CEF291A7FD152BA4280955126CDD73B95CE5B3329C2405943128279` | `b51956b` | Presente |
| P1-02 | `openspec/changes/precisar-periodos-temporales-pc-04/approval.md` | Acta de aprobación G5 e incorporación G6-B | 10112 | `B86A62CCF5939BE474EF7B6548966CE509C4E86C55A8BF694CE77A3683C6B2C9` | `b51956b` | Presente |
| P1-03 | `openspec/changes/precisar-periodos-temporales-pc-04/specs/confirmacion-consistente/spec.md` | Delta temporal aprobado G5-R1 | 6855 | `E8A3518C89E6E5310345993F9AB5E47FD4889D8CBA27167432B22C7D7E3C5AE7` | `b51956b` | Presente |
| P1-04 | `openspec/changes/precisar-periodos-temporales-pc-04/proposal.md` | Alcance y exclusiones G5-R1 | 4533 | `0FE95601247A052CA04192881CD05E62679864B31D501A0F2BD08A9C47D13499` | `b51956b` | Presente |
| P1-05 | `openspec/changes/precisar-periodos-temporales-pc-04/design.md` | Diseño y trazabilidad G5-R1 | 11519 | `931C8B575D55CF45632D56218E672C48A33B5046EE2A5556C945DB2015D98BC4` | `b51956b` | Presente |
| P1-06 | `openspec/changes/formalizar-contratos-confirmacion-mvp/approval.md` | Acta de aprobación R2 y destino LB-4 | 49983 | `16BC8771B42BC7DC105F82A5808AB46213A1A4E0ABE7EBCD187442ACACDF9377` | `b51956b` | Presente |
| P1-07 | `openspec/changes/formalizar-contratos-confirmacion-mvp/specs/confirmacion-consistente/spec.md` | Delta normativo N01–N10 y S01–S27 | 15502 | `0F87EEA98441BF7A444A3FB851E82680D8088E3150A806AF2A4EE29D20447E91` | `b51956b` | Presente |
| P1-08 | `openspec/changes/formalizar-contratos-confirmacion-mvp/design.md` | Diseño y trazabilidad normativa R2 | 20590 | `630D2AEFFDC4688AB9DF89C528E0C32AD87365B15A9009215BF4FCB16D557F18` | `b51956b` | Presente |

## 4. Destinos directos recuperados

| Origen en G7-F9 | Destino relativo al repositorio | Identificador del blob Git | Procedencia | Resolución desde HEAD |
|---|---|---|---|---|
| [Propuesta](proposal.md), línea 24, y [spec R4](specs/evaluacion-interna-disponibilidad-cancha/spec.md), línea 7 | `openspec/specs/confirmacion-consistente/spec.md` | `94505a9f50f024a30b3ab672e3c472a1903d5551` | P1-01. Texto consolidado aprobado e incorporado en G6-B a partir de LB-4 y el delta G5-R1. | Resuelve. [Spec G6-B](../../specs/confirmacion-consistente/spec.md) |
| [Propuesta](proposal.md), línea 25 | `openspec/changes/precisar-periodos-temporales-pc-04/approval.md` | `aaf74152bc48dad31dac6a13fdcdd4177c9ba0b7` | P1-02. Registra la aprobación humana del Paquete A temporal y la incorporación controlada G6-B. | Resuelve. [Acta temporal](../precisar-periodos-temporales-pc-04/approval.md) |

Los dos destinos se recuperaron desde el árbol Git. Los identificadores Git de esta tabla y los SHA-256 de la sección 3 identifican los mismos blobs mediante mecanismos distintos.

## 5. Antecedentes transitivos excluidos

Las ocho rutas de esta tabla existen en la copia local y sus tamaños y huellas se cotejaron allí. Las rutas se muestran como texto porque faltan en el HEAD de referencia. Las líneas de origen corresponden a los blobs P1 de la sección 3.

| Destino relativo al repositorio | Origen P1 | Clase | Función histórica | Bytes locales | SHA-256 local | Estado local | Estado en HEAD | Razón de exclusión del mínimo | Consecuencia | Decisión pendiente |
|---|---|---|---|---:|---|---|---|---|---|---|
| `decision-workspace/PC-04-decisiones-y-antecedentes.md` | P1-04 línea 21 y P1-05 línea 45 | T4 | Antecedente conversacional de D01–D03, T1 y aclaraciones temporales. | 186467 | `7195C4482A6B4CF3982DA23BE081F2DDD049A8FC2A8102E70F133970DDB86240` | Sin seguimiento | Ausente | El texto aprobado se acredita con actas y deltas P1. | Se pierde la consulta de la fuente conversacional desde HEAD. | Decidir si su procedencia y privacidad permiten publicar el expediente o una referencia saneada. |
| `openspec/changes/precisar-periodos-temporales-pc-04/.openspec.yaml` | P1-02 línea 6 | T2 | Metadato del scaffold G5. | 40 | `B8F20DEF63A86AE4075C5499FF9ED413265D8704692A8493712424DC3F28D8E3` | Sin seguimiento | Ausente | No aporta reglas temporales. | El enlace del acta al scaffold no resuelve desde HEAD. | Decidir si se preservará el metadato histórico. |
| `openspec/changes/formalizar-contratos-confirmacion-mvp/.openspec.yaml` | P1-06 línea 50 | T2 | Metadato del scaffold R2. | 40 | `309E6764C826C3FC6250BCCE33B56B7E44ADEBAFC76C7DF25F058663D6DE4299` | Sin seguimiento | Ausente | La aprobación y el texto R2 están acreditados en P1. | El metadato citado no se puede inspeccionar desde HEAD. | Decidir si se preservará el metadato histórico. |
| `openspec/changes/formalizar-contratos-confirmacion-mvp/proposal.md` | P1-06 línea 51 y P1-08 línea 5 | T3 | Motivación de la extracción normativa R2. | 4547 | `2A26BA5FC46841A0CB1A43599A91246A297382115A971B54A5AD5D6CFCCFBB15` | Sin seguimiento | Ausente | El acta, delta y diseño R2 recogen la evidencia necesaria. | La motivación original queda fuera del árbol Git. | Decidir si se conserva como referencia histórica separada. |
| `openspec/changes/formalizar-contratos-confirmacion-mvp/tasks.md` | P1-06 líneas 54, 174, 220, 265 | T2 | Seguimiento documental del expediente R2. | 3491 | `903B35E79323E8BF150F89C979687B633CB345B5676CA439FB1A07026B905C75` | Sin seguimiento | Ausente | El acta registra la secuencia y las huellas de seguimiento. | Sus revisiones operativas no se pueden cotejar desde HEAD. | Decidir si se publicará el historial operativo con su procedencia. |
| `openspec/changes/modelo-reservas-confirmacion-consistente/approval.md` | P1-06 línea 20 y P1-08 línea 5 | T2 | Acta conceptual de R2.1 y bloques A/B/C. | 31821 | `24C0112F6EF1A80F0063BD4C882F0C31F4E3994587F0D1D44D0CDC3DD72C578F` | Sin seguimiento | Ausente | El acta R2 delimita el alcance normativo que utiliza G7-F9. | El asiento conceptual de origen no se puede consultar desde HEAD. | Decidir si se preservará como antecedente conceptual. |
| `openspec/changes/modelo-reservas-confirmacion-consistente/design.md` | P1-08 línea 5 | T3 | Diseño y matriz conceptual de R2.1. | 25407 | `E5BE6BBE33DE5E5E8F219F35F1B0410979A3EA62A01849979E36DFA2E08D698B` | Sin seguimiento | Ausente | Las reglas temporales se acreditan con G5/G6-B. | La matriz histórica no se puede recorrer desde HEAD. | Decidir si se conserva para consulta conceptual. |
| `openspec/changes/modelo-reservas-confirmacion-consistente/specs/confirmacion-consistente/spec.md` | P1-05 línea 45 y P1-08 línea 5 | T3 | Delta conceptual CA-01–CA-15, incluido el antecedente temporal CA-05. | 17211 | `D85BA89827071B4FCD309DD4E3109F1E7383E2A5DB2C9003FCEFEB9FD7875340` | Sin seguimiento | Ausente | El delta aprobado G5 y la spec G6-B fijan el texto temporal aplicable. | No se puede consultar CA-05 desde HEAD siguiendo ese enlace. | Decidir si se publica el delta como antecedente conceptual sin incorporarlo a la spec principal. |

## 6. Dependencias recursivas

El recorrido de enlaces Markdown de la revisión P1 alcanza **21 rutas**. La revisión cotejó el mismo alcance en la copia local y lo distribuye en ocho P1 presentes en HEAD, ocho destinos inmediatos excluidos y cinco destinos adicionales del expediente `openspec/changes/modelo-reservas-confirmacion-consistente/`.

- `proposal.md`
- `tasks.md`
- `desarrollo-conceptual.md`
- `recuperacion-financiera-conceptual.md`
- `verificacion-conceptual.md`

Las cinco rutas adicionales son antecedentes conceptuales disponibles solo en local. El total describe los enlaces alcanzables. La conformidad normativa se coteja con el texto aprobado, sus actas y sus huellas.

## 7. Comprobación de equivalencia normativa

A partir de los blobs versionados se retiró **en memoria** el bloque A-01–A-05 de G6-B y se restituyó la línea histórica de N04 desde el delta R2. El resultado coincidió con LB-4, de **15 580 bytes**, SHA-256 `F102063B869F8C73F44C9F9A8D873A81D664ADB26850AA11517EE4A2F08F2E65`. Los cuerpos de N01–N10 y S01–S27 coincidieron literalmente con el delta R2.

El bloque A-01–A-05 y sus diez escenarios coincide literalmente con el delta G5-R1. La oración de N04 incorporada en G6-B coincide con el texto del acta y se conservan las guardas y los escenarios S08/S09. G6-B contiene **15 requisitos y 37 escenarios**.

G5 aprobó el Paquete A temporal en el alcance registrado. G6-B aprobó la incorporación de ese bloque y la sustitución exacta de la oración de N04. PC-04, P04-05 y PC-05 permanecen abiertos. La equivalencia documental no concede nuevas aprobaciones sobre permisos, ocupación efectiva, espacios compartidos o mecanismos de concurrencia. Véanse las actas [R2](../formalizar-contratos-confirmacion-mvp/approval.md) y [G5/G6-B](../precisar-periodos-temporales-pc-04/approval.md).

## 8. Tratamiento de tasks.md G5

| Versión de `openspec/changes/precisar-periodos-temporales-pc-04/tasks.md` | Bytes | SHA-256 | Verificación |
|---|---:|---|---|
| Histórica G5-R1 | 2894 | `07BEFBEBFE99A971D921D79AA191D7AA62DD847D9A5592FD15BDDDEBA6131387` | Huella registrada en el acta G5, líneas 45, 68 y 88, y en RD-019. Los bytes de esta revisión no se verificaron ni se reconstruyeron. |
| Operativa local | 2904 | `65B00CCEE17B70EC04C42A01333B8A8031A70DC770DCDCBD0DA6239EB5109A4D` | Tamaño y SHA-256 cotejados en el archivo local. RD-019 identifica esta revisión posterior y sus cinco casillas marcadas. |

La referencia local a RD-019 consta en `decision-workspace/PC-04-suplemento-de-decisiones-018-019.md`, línea 23, ausente de HEAD. El archivo operativo debe identificarse como revisión posterior. Ambas versiones quedan fuera de la incorporación.

## 9. Reproducibilidad y límites

| Nivel | Estado | Alcance |
|---|---|---|
| A | Recuperado | Los dos destinos directos de G7-F9 y la cadena documental esencial R2/G5/G6-B se comprueban desde el árbol Git de referencia. |
| B | Pendiente | Los enlaces transitivos históricos de la sección 5 siguen apuntando a destinos fuera de HEAD. La consulta exhaustiva de antecedentes desde un checkout limpio queda pendiente. |
| C | No autorizado | Publicación remota, aprobación normativa adicional, Sync, Archive y aceptación formal de tareas requieren decisiones independientes. |

Esta nota identifica los enlaces ausentes y sus límites. Su registro no convierte esos destinos en enlaces válidos desde HEAD.

## 10. Riesgos y decisiones pendientes

- **Ocho destinos excluidos.** Decidir qué referencias se preservarán como antecedentes locales y cuáles requieren evidencia publicable. El expediente PC-04 requiere una decisión de publicación sobre su procedencia conversacional.
- **Versiones de tareas.** Conservar la diferencia entre `tasks.md` G5 histórico y operativo en cualquier incorporación posterior.
- **Autoridad de R2.1.** Conservar el carácter conceptual de ese expediente. Su publicación como antecedente requiere distinguirlo de la norma aprobada.
- **OpenSpec.** La validación estricta previa sobre la copia local completa informó que Archive rechazaría el delta R2 porque N04 ya existe en la spec principal. Los ocho P1 no acreditan un expediente completo para Sync o Archive.
- **Privacidad y aceptación.** Revisar privacidad antes de publicar documentos históricos. El responsable debe decidir expresamente el nivel de reproducibilidad aceptable y el tratamiento de las exclusiones antes de resolver L4.
- **Otras limitaciones.** L1 conserva cuatro omisiones SQLite por enlaces simbólicos en Windows. L2 conserva la diferencia de Node/npm. L3 conserva la precisión histórica del README. L5 delimita el alcance sintético en memoria. L6 limita la evidencia a las variantes comprobadas. Véase el [registro de ejecución](execution-record.md).

## 11. Dictamen documental

| Criterio | Estado |
|---|---|
| Dependencias directas | Recuperación acreditada desde HEAD. |
| Cadena normativa mínima | Recuperación acreditada dentro del alcance P1. |
| Todos los enlaces transitivos | Reproducibilidad no acreditada. |
| Nota de procedencia | Borrador pendiente de revisión humana. |
| L4 | Abierta hasta decisión expresa. |
| G7-F9 | Abierto. |
| Tareas G7-F9 | 0/10 casillas marcadas. [Tareas](tasks.md) |
