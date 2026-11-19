# Registro complementario de ejecución de G7-F9 R4

## 1. Identificación y alcance

| Campo | Valor |
|---|---|
| Change | `definir-evaluador-interno-disponibilidad-cancha` |
| Capability | `evaluacion-interna-disponibilidad-cancha` |
| Revisión normativa | R4, con las aprobaciones históricas R1–R3 preservadas según sus asientos |
| Rama | `codex/modelo-reservas-confirmacion-consistente` |
| HEAD de referencia | `20856bdb6bc493b78eb27e16d6d575359011778b` |
| Naturaleza | Evidencia posterior de implementación y Verify del evaluador interno sintético de cancha |
| Estado | Pendiente de aprobación humana de cierre |

Este registro se apoya en `G7-F9-R4-TASK-EXECUTION-AUDIT-01`, `G7-F9-R4-POST-COMMIT-CONFORMANCE-REMEDIATION-01` y `G7-F9-R4-POST-COMMIT-CORRECTIVE-COMMIT-01`. Las tareas se transcriben desde [tasks.md](tasks.md) y se cotejan con la [spec R4][spec] y el [diseño aprobado en su alcance][design].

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

La auditoría estática de `a5824bd` identificó los hallazgos. Las pruebas aisladas de la remediación reprodujeron compatibilidad con un testigo de alcance fuera de corte, impedimento apoyado en un límite con acreditación colgante, rechazo de un hecho de límite bien formado y una excepción al preparar una delimitación truncada. En `20856bd` se acreditan ámbito, procedencia y corte de `alcanceRef`, se verifican los límites y el fundamento derivado de los testigos utilizados, y se rechazan estructuras ilegibles antes de preparar periodos o invocar Dominio. El contrato, el puerto, el núcleo temporal, README y los artefactos normativos quedaron fuera del correctivo.

## 4. Matriz de las diez tareas

Las transcripciones preservan el marcador original como texto literal. La clasificación se aplica a la evidencia disponible. La aceptación formal de cada tarea se mantiene pendiente.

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
| Pruebas y comprobaciones | [Pruebas de Dominio][pruebas-dominio] de selección, bloque repetido, pureza, alcance fuera de corte, límite colgante, fundamentos afectados y contradicción pertinente frente a impedimento. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` acredita B2 y el testigo de alcance B4 y añade las regresiones. |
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
| Pruebas y comprobaciones | 152 aprobadas. Aserciones de determinismo con entradas congeladas, privacidad, duplicados, permutaciones de faltantes y efectos, y variantes B4 A–J junto con Aplicación. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` completa las regresiones y variantes pendientes de la auditoría dentro del alcance autorizado. |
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
| Pruebas y comprobaciones | [Pruebas de Aplicación][pruebas-aplicacion] confirman cero llamadas ante entrada inválida, una adquisición válida, rechazo técnico antes de preparar y distinción semántica de límites legibles. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` alinea la guarda con `datos.limite` y valida delimitaciones parciales antes de preparar. |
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
| Pruebas y comprobaciones | 41 pruebas propias aprobadas. Dobles verifican excepción, cardinalidad y tipo de la pareja, discriminantes, referencia legible colgante, periodo sin acreditar y desacuerdo con el testigo. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | `20856bd` añade las regresiones estructurales y sus contrapartes semánticas. |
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
| Pruebas y comprobaciones | Revisión estática de la sección sintética y de sus límites. La adquisición única está respaldada por las [pruebas de Aplicación][pruebas-aplicacion]. |
| Implementación inicial | `a5824bd` |
| Evidencia del correctivo | Ninguno en README. |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L3. La expresión sobre exhaustividad continúa pendiente de revisión. |
| Recomendación para cierre formal | Mantener el cierre pendiente hasta ajustar la expresión o aceptar la limitación expresamente. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 4.1

```text
- [ ] 4.1 Ejecutar, bajo autorización de implementación, comprobación TypeScript y suite canónica vigente más las dos pruebas nuevas según la configuración; contrastar con línea base 346/342/4/0 sin asumirla ejecutada en esta preparación y reportar omisiones/fallos reales. Verificar regresión de A-01–A-05 sin modificar su núcleo.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | Diseño §§2 y 7, y regresión A-01–A-05 |
| Archivo y función o artefacto | [Inventario canónico][tsconfig] y pruebas preexistentes del [núcleo temporal][temporal], [solicitud de evento][registro-evento] y [precondiciones de evento][precondicion-evento]. |
| Pruebas y comprobaciones | Compilación y corridas UTC según la sección 5. Las pruebas de regresión cubren adyacencia, cruce, ambigüedad, duración, medianoche y condiciones temporales de evento. `346/342/4/0` es la línea base histórica, con el orden total, aprobadas, omitidas y fallidas. |
| Implementación inicial | `a5824bd` incorpora las pruebas iniciales. |
| Evidencia del correctivo | `20856bd` versiona los archivos tal como se verificaron en la remediación. |
| Clasificación técnica | **Implementada y verificada con limitación documentada** |
| Limitaciones | L1 y L2. El núcleo temporal preexistente conserva sus blobs. |
| Recomendación para cierre formal | Aceptar la ejecución con las omisiones documentadas o solicitar una verificación complementaria. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

### 4.2

```text
- [ ] 4.2 Cotejar implementación contra los seis requisitos y todos los escenarios, revisar dependencias entre capas, contratos y las ocho rutas; entregar Verify y revisión Git con `git diff --check`, índice y archivos nuevos por separado. Detenerse ante cambios de alcance o falta de aprobación renovada. No ejecutar staging, commit, push, Sync o Archive por esta tarea. Incluir el cotejo B4.1–B4.4 y sus diez escenarios adicionales, sin modificar la precedencia ni las asociaciones B1/B2/B3 ajenas a esta precisión.
```

| Campo | Evidencia |
|---|---|
| Norma aplicable | D1–D6, B4.1–B4.4 y diseño §§4–7 |
| Archivo y función o artefacto | [Spec][spec], [diseño][design], [evaluador][evaluador], [caso de uso][consulta] y las ocho rutas técnicas de la sección 3. |
| Pruebas y comprobaciones | Cotejo 69/69, revisión de las dependencias entre capas, revisión Git de los tres commits y aserciones B4 A–J en [Dominio][pruebas-dominio] y [Aplicación][pruebas-aplicacion]. `git diff --check` correcto. |
| Implementación inicial | `a5824bd` para la implementación inicial. |
| Evidencia del correctivo | `20856bd` para los hallazgos funcionales y regresiones de la remediación. |
| Clasificación técnica | **Pendiente de verificación o aceptación adicional** |
| Limitaciones | Verify favorable para la remediación. L1–L6 permanecen registrados y el cierre integral exige revisar el alcance de variantes de cada tarea. |
| Recomendación para cierre formal | Mantener pendiente la aceptación transversal hasta la revisión humana del expediente y sus límites. |
| Casilla original | `[ ]`, en [tasks.md](tasks.md). |

## 5. Resultados de Verify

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

## 6. Limitaciones

| ID | Limitación |
|---|---|
| L1 — Windows | Se omitieron cuatro [pruebas SQLite de Solicitudes][sqlite] por restricciones de creación de enlaces simbólicos. Quedaron sin ejecutar el rechazo de un enlace válido hacia dentro del repositorio, el rechazo de un enlace roto, la aceptación de un enlace válido hacia fuera y el rechazo de un enlace roto usado como ancestro. Son límites de la regresión de rutas de Solicitudes. |
| L2 — Node.js | Verify usó Node `24.14.0`. El [backend declara `24.22.3`][package]. |
| L3 — README | Sigue pendiente ajustar «validación estructural exhaustiva» a lo efectivamente verificado. [README.md][readme] conserva el texto anterior. |
| L4 — Dependencias G5/G6-B | `openspec/specs/confirmacion-consistente/spec.md` y `openspec/changes/precisar-periodos-temporales-pc-04/approval.md` siguen sin seguimiento. Sus dependencias incluyen los expedientes de `precisar-periodos-temporales-pc-04`, `formalizar-contratos-confirmacion-mvp`, `modelo-reservas-confirmacion-consistente` y `decision-workspace/PC-04-decisiones-y-antecedentes.md`. Un checkout limpio carece de esos destinos locales sin seguimiento. Véanse las referencias de [proposal.md](proposal.md). |
| L5 — Alcance sintético | La evidencia cubre evaluación en memoria y adquisición mediante dobles. No existe integración operativa, persistencia de disponibilidad, confirmación de reservas ni garantía de snapshot concurrente. |
| L6 — Cobertura de variantes | El 69/69 mide correspondencia con los escenarios enumerados y las aserciones ejecutadas. La evidencia de variantes se limita a los casos comprobados. |

## 7. Estado OpenSpec

[tasks.md](tasks.md) conserva **0/10 casillas marcadas**. El estado técnico describe lo implementado. Verify identifica pruebas, comprobaciones y sus límites. El estado documental se lee en `tasks.md` y el change permanece abierto. El cierre requiere una decisión humana separada. La creación del registro carece de efecto automático sobre las casillas y el cierre.

## 8. Decisiones pendientes

- Revisar la expresión de exhaustividad del README y autorizar cualquier ajuste por separado.
- Aceptar formalmente cada tarea con sus límites. Decidir después si corresponde una revisión autorizada de ejecución que actualice las casillas y siga vinculada a los bytes de R4 conservados en `d3fe65b`.
- Resolver o aceptar expresamente la limitación de las referencias G5/G6-B y de sus dependencias transitivas.
- Decidir por separado la publicación mediante push, la revisión de destinos para Sync y el eventual Archive tras el cierre humano.
- Iniciar G7-F10 únicamente mediante autorización independiente.

## 9. Conclusión

El evaluador interno sintético de G7-F9 R4 dispone de evidencia de Verify favorable para el alcance probado y de un commit correctivo local cotejado. Las limitaciones anteriores forman parte de la evidencia. El change permanece pendiente de revisión y aceptación de cierre y el resultado tiene alcance sintético.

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
