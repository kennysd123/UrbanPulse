# Revisión del change

- Change: `formalizar-contratos-confirmacion-mvp`.
- Capability: `confirmacion-consistente`.
- Estado metodológico: **Propuesta normativa en preparación; pendiente de revisión humana**.
- Revisión candidata: R1 documental, 09/11/2026, America/Lima. Los hashes de los seis artefactos se entregan en el informe externo; el hash de este registro se calcula después de su última escritura, sin autorreferencia.
- Aprobación normativa: **ninguna**. Las fuentes funcionales tienen sus niveles propios; esta redacción y sus escenarios no están aprobados como spec vigente.
- Evidencia del responsable: autorización limitada «URBANPULSE — SPRINT 02 — AUTORIZACIÓN LIMITADA — CREACIÓN DE PROPOSE NORMATIVO INDEPENDIENTE», recibida en el encargo actual. Solo creación/desarrollo documental de Propose y entrega para revisión; no se copia la conversación privada ni se inventa firma o resolución posterior.
- Validación técnica: `openspec validate formalizar-contratos-confirmacion-mvp --strict --no-interactive`, 09/11/2026, salida 0; `check-sdd.ps1`, salida 0. Comprobaciones documentales dirigidas sin hallazgos; no equivale a aprobación semántica.
- Apply: **sin autorización; no ejecutado**.
- Verify funcional limpio: no ejecutado ni acreditado; no hay implementación de producto en este change.
- Sync: **sin autorización; no ejecutado**; requiere comparación de ambos changes con la spec vigente y aprobación explícita del destino revisado.
- Cierre/Archive: **sin autorización; no ejecutado**; este change no resuelve el cierre del original.
- Git: **sin autorización** para add/staging, commit, push o PR; no se ejecutan esas operaciones.
- PC-01–PC-12, RF13 y DH-12–DH-16: **abiertos**, sin cierre por esta propuesta.
- Handoff local: sin actualización por prohibición expresa de este mandato.

## Revisión del antecedente original

Se contrastó [approval original](../modelo-reservas-confirmacion-consistente/approval.md) antes de crear el nuevo scaffold: constan las aprobaciones conceptuales de Propose R2.1 y documentales de Bloques A/B/C. El seguimiento posterior actualizó solo las doce casillas del tasks original; se usa su hash vigente, sin reemplazar el hash histórico R2.1. Ninguna aprobación original aprueba normativamente este nuevo delta ni autoriza Sync íntegro del original.

| Artefacto original | SHA-256 vigente cotejado antes de escribir |
|---|---|
| proposal.md | `7a0468ca5a3bed61e91baa96a7c0cc626aef15e256836e85037ead539c1a89d0` |
| design.md | `e5be6bbe33de5e5e8f219f35f1b0410979a3ea62a01849979e36dfa2e08d698b` |
| specs/confirmacion-consistente/spec.md | `d85ba89827071b4fcd309dd4e3109f1e7383e2a5db2c9003fcefeb9fd7875340` |
| tasks.md, seguimiento posterior A/B/C | `3833831dad53fd18bdbf4366fddc3592c72bb31ce00ddcd6ced4b8194666dae6` |
| desarrollo-conceptual.md, Bloque A | `4f5556ca1b6ec7403ccbf7869230a36c2957fdcb583c1c936c613182c70f763d` |
| recuperacion-financiera-conceptual.md, Bloque B | `ca9cee858471dd5a713d2879007beb6b9b525fc99d91b83dc1ccbba5cdc2d3b4` |
| verificacion-conceptual.md, Bloque C | `fcb7e0a7c90a30d88c59bbff563610c3c06e20cce1a675facdcc6cb4978c0b26` |

También se capturaron los hashes originales de `.openspec.yaml` (`5fd2cc7d290b25cf909218418df74e542dd2eb03ebf67a63a38a9bee04d94037`) y `approval.md` (`24c0112f6ef1a80f0063bd4c882f0c31f4e3994587f0d1d44d0cdc3dd72c578f`) para comprobar integridad de los nueve archivos. Los hashes identifican bytes, no son firmas humanas.

## Convivencia y decisiones abiertas

Ambos changes afectan la misma capability. No existe aislamiento automático de deltas y el conceptual original no está autorizado para Sync íntegro. Una futura sincronización requiere comparar ambos con la spec entonces vigente y revisar el destino; extraer parte de un CA no sincroniza el CA íntegro. El nuevo change no resuelve Archive del original. Se conservan hashes y significado histórico de R2.1 y A/B/C; Sync y Archive continúan sin autorización.

Se respetan ADR-001–009 y los alcances acotados ADR-010/011, cuatro capas, ocho módulos, REST y relacional sin motor. ADR-012 sigue propuesta; Mercado Pago Marketplace Split 1:1 candidato sin validación/integración aprobada. PC-01–12, RF13 y DH-12–16 permanecen abiertos, con contratos físicos, concurrencia, idempotencia operativa, recuperación, proveedor, retención, conciliación/devolución/contracargos y liquidación pendientes. No se selecciona tecnología ni se hereda aprobación normativa de los CA históricos.

## Historial

- 09/11/2026: precondiciones cotejadas; rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`, índice sin diferencias staged y original preexistente sin seguimiento. Specs principales vacías y nombre libre. Scaffold creado exclusivamente mediante `openspec new change formalizar-contratos-confirmacion-mvp`.
- 09/11/2026: preparada R1 documental para revisión: diez requisitos, 27 escenarios y matriz de extracción parcial de quince CA más complementos respaldados. Tareas exclusivamente documentales de revisión posterior, todas pendientes; sin aprobación ficticia ni fase siguiente automática.
- 09/11/2026: Validate estricto y check-sdd correctos; comprobados 28 enlaces locales con nombres exactos, sin anclas aplicables, seis tablas coherentes, diez requisitos/27 escenarios WHEN/THEN, quince filas CA y cobertura de los 27 escenarios en la matriz. Ocho tareas pendientes. Diff/check del árbol versionado e índice sin diagnósticos; seis nuevos revisados también con no-index/check. Comparación SHA-256: 80 archivos versionados, nueve originales y handoff intactos; HEAD e índice idénticos al inicio. Revisión semántica dirigida sin contradicciones internas identificadas en el alcance; sin parser/render Markdown completo, pruebas de producto, concurrencia, proveedor o Verify funcional. La validación no cambia el estado de propuesta pendiente ni concede otra autorización.

## Artefactos candidatos para revisión humana

| Artefacto nuevo | SHA-256 R1 |
|---|---|
| [.openspec.yaml](.openspec.yaml) | `309e6764c826c3fc6250bcce33b56b7e44adebafc76c7df25f058663d6de4299` |
| [proposal.md](proposal.md) | `2a26ba5fc46841a0cb1a43599a91246a297382115a971b54a5ad5d6cfccfbb15` |
| [design.md](design.md) | `630d2aeffdc4688ab9df89c528e0c32ad87365b15a9009215bf4fcb16d557f18` |
| [specs/confirmacion-consistente/spec.md](specs/confirmacion-consistente/spec.md) | `dfef040b38e4466924a6bf1450f121dd7c5c8dddd72ca3fa450d50979044758f` |
| [tasks.md](tasks.md) | `78c4460d2dd08d574468dd73ddf7c440b1a583963c55a1e309592a20c764d42d` |

El informe externo de entrega incluye además el hash final de approval.md y el inventario de los seis nuevos. Cualquier modificación posterior exige recalcular los hashes afectados y revisar su coherencia; no hay aprobación humana del contenido por el hecho de registrar estas huellas.


## Historial — preparación documental R2 (09/11/2026, America/Lima)

- Autorización limitada: preparar R2 para corregir H-01; no constituye aprobación normativa de R1 ni R2. R2 queda pendiente de revisión humana. Se conserva íntegramente el registro anterior.
- Precondiciones: leídos AGENTS.md, SDD.md, reglas OpenSpec, artefactos y auditoría normativa independiente de Antigravity del 09/11/2026 (dictamen B, conforme con correcciones menores, H-01–H-05). Seis hashes R1 y siete hashes vigentes del original coincidentes; también conservados sus otros dos archivos. Rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`, sin diferencias staged ni modificaciones inesperadas; ambos changes preexistentes sin seguimiento.
- H-01: corrección atendida documentalmente mediante sustitución exclusiva de WHEN/THEN de S12, con título intacto. Se evalúa iniciar la operación y se impide habilitar cobro sin vinculación financiera válida; no se introducen mecanismos, permisos ni capacidades del proveedor. N01–N10 y los otros 26 escenarios se conservan. Respaldo: N05 y RN-19, DF-06/RC07; sin adoptar ADR-012 ni validar al proveedor candidato.
- H-02: observación no bloqueante conservada; S07 permanece compuesto y sin dividir.
- H-03: la aprobación de DF-02 no completa la formalización detallada HU/RF, que sigue pendiente.
- H-04: ambos changes afectan `confirmacion-consistente`; no existe aislamiento semántico automático. Sync y Archive siguen sin autorización y requieren revisión humana propia de destinos y antecedentes.
- H-05: las ocho tareas permanecen pendientes y sin marcar.
- SHA-256 histórico R1 de spec.md: `dfef040b38e4466924a6bf1450f121dd7c5c8dddd72ca3fa450d50979044758f`. SHA-256 candidato R2 de spec.md: `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91`. SHA-256 histórico R1 de approval.md: `881066a8e52fda2b86d68e2a70aba4a3b86dc949d7e60ec443e3ad787539ea91`; su nuevo hash se entrega externamente tras esta escritura, sin autorreferencia.
- Alcance conservado: proposal.md, design.md, tasks.md y .openspec.yaml intactos; change original y specs principales intactos. PC-01–PC-12, RF13 y DH-12–DH-16 abiertos. Sin Apply, Sync, Archive, implementación, actualización de handoff, add/staging, commit, push ni PR. Las validaciones y la comparación R1/R2 se entregan como evidencia técnica externa; no son aprobación humana ni pruebas funcionales.

## Aprobación humana formal de Propose normativo R2 — línea base normativa propuesta

- Fecha del registro: 09/11/2026, zona horaria America/Lima.
- Change: `formalizar-contratos-confirmacion-mvp`.
- Capability: `confirmacion-consistente`.
- Decisión expresa del responsable: **aprobada formalmente la revisión normativa Propose R2 como línea base normativa para este change**, exclusivamente en el contenido exacto identificado por los seis SHA-256 comprobados antes de este registro.
- Evidencia: mandato humano explícito «URBANPULSE — SPRINT 02 — REGISTRO FORMAL DE APROBACIÓN NORMATIVA — PROPOSE R2 — AUTORIZACIÓN EXCLUSIVA PARA ACTUALIZAR APPROVAL.MD». Se registra su decisión y alcance sin inventar firma ni copiar conversaciones privadas.
- Alcance aprobado: **diez requisitos N01–N10 y veintisiete escenarios S01–S27**, con la corrección de S12 incorporada en R2.
- Rama comprobada: `codex/modelo-reservas-confirmacion-consistente`; HEAD: `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`. Sin diferencias versionadas ni staged antes del registro; ambos changes preexistentes sin seguimiento.

### Identificación exacta de la revisión aprobada

| Artefacto R2 | SHA-256 comprobado antes del registro |
|---|---|
| .openspec.yaml | `309e6764c826c3fc6250bcce33b56b7e44adebafc76c7df25f058663d6de4299` |
| proposal.md | `2a26ba5fc46841a0cb1a43599a91246a297382115a971b54a5ad5d6cfccfbb15` |
| design.md | `630d2aeffdc4688ab9df89c528e0c32ad87365b15a9009215bf4fcb16d557f18` |
| specs/confirmacion-consistente/spec.md | `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91` |
| tasks.md | `78c4460d2dd08d574468dd73ddf7c440b1a583963c55a1e309592a20c764d42d` |
| approval.md, estado previo al registro | `cbd8f44a028bfc9b7cf2797f9a66d088bbf1ba54bf82cba3641fea30ab6ed502` |

El hash previo de approval.md es una precondición cotejada; cambiará exclusivamente por esta entrada. No identifica el archivo después del registro ni pretende autorreferencia. Los hashes identifican bytes y no constituyen firmas criptográficas del responsable.

Hash anterior de spec R1, como antecedente: `dfef040b38e4466924a6bf1450f121dd7c5c8dddd72ca3fa450d50979044758f`. Hash de spec R2 aprobado: `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91`.

La diferencia R1 → R2 registrada en el historial es la corrección exclusiva de WHEN/THEN de **S12 — Receptor de la operación**, conservando su título: se evalúa iniciar la operación y se exige vinculación financiera válida aplicable, impidiendo habilitar el cobro si es inexistente o inválida. Se mantiene al propietario como receptor, sin recaudación y redistribución manual por UrbanPulse ni liquidación presumida por aprobación. El historial conserva N01–N10 y los otros 26 escenarios; no se adoptan mecanismos ni capacidades del proveedor mediante esta corrección.

### Auditoría normativa y tratamiento de hallazgos

Antecedente: auditoría normativa independiente de Antigravity del 09/11/2026, dictamen B, «conforme con correcciones menores», referida en el historial de preparación R2 de este archivo. Esta entrada remite a ese antecedente; no declara una nueva auditoría independiente ejecutada en esta sesión.

| Hallazgo | Estado y tratamiento conservados |
|---|---|
| H-01 | Atendido documentalmente en R2 mediante corrección de S12. |
| H-02 | Observación no bloqueante; S07 permanece compuesto, sin dividir. |
| H-03 | Formalización HU/RF detallada de DF-02 todavía pendiente. |
| H-04 | Coexisten dos changes sobre la misma capability; sin aislamiento automático ni autorización Sync/Archive. |
| H-05 | Las ocho tareas documentales permanecen sin marcar. |

La aprobación de R2 no convierte observaciones pendientes en decisiones cerradas ni autoriza actualizar las casillas.

### Alcance normativo y decisiones abiertas

Se reconocen exclusivamente las obligaciones funcionales extraídas de RF/DF/DP/RN/ADR vigentes, conservando los niveles individuales de sus fuentes: modalidades diferenciadas, guardas conjuntas, compatibilidad bajo concurrencia, verificación backend y aplicación única, contexto financiero fijado, evidencia sin confirmación e incertidumbre, pendiente contractual y recepción posterior separada. Se respetan ADR-001–009 y los alcances acotados de ADR-010/011, cuatro capas, ocho módulos, REST y persistencia relacional sin motor seleccionado; Redis solo fichas públicas reconstruibles y RabbitMQ solo sus invalidaciones técnicas.

**No se adoptan por inferencia** IntentoReserva/P1 como modelo definitivo; P2 como mecanismo transaccional obligatorio; cardinalidades conceptuales por intento o solicitud; intervalos semiabiertos como decisión definitiva; restricción general a ambientes independientes; automatismo de eventos; política contractual V1/V2; PEN/céntimos como representación física obligatoria; protocolo de recuperación financiera; motor de base de datos, ORM, cloud o proveedor financiero.

Permanecen abiertos **PC-01–PC-12, RF13 y DH-12–DH-16**. **ADR-012 continúa propuesta**; Mercado Pago Marketplace Split 1:1 permanece candidato pendiente de validación, sin integración ni producción aprobadas. Integración del proveedor, concurrencia física, idempotencia operativa, políticas de conciliación/devolución, responsables, contracargos, recuperación y liquidación efectiva requieren decisiones y evidencias posteriores. Una aprobación financiera aislada no confirma ni acredita liquidación; devolución financiera no aprueba cancelación RF13.

### Estado vigente, preservación y prohibiciones

El contenido exacto de **Propose R2 queda aprobado como línea base normativa para este change**. Esto no significa que la spec principal de OpenSpec esté sincronizada o vigente: `openspec/specs/confirmacion-consistente/spec.md` todavía no existe y no se crea ni actualiza mediante este registro. Las expresiones anteriores de «pendiente» o «ninguna aprobación normativa» se conservan como historial de revisiones previas; esta entrada registra exclusivamente la decisión humana actual.

El change original conserva su **línea base conceptual R2.1 y Bloques A/B/C aprobados documentalmente**. Se cotejaron sus siete hashes vigentes con su approval.md, usando tasks.md en la revisión de seguimiento posterior a A/B/C; también se verificaron los hashes de sus otros dos archivos contra el inventario previo registrado en este archivo. Sus nueve archivos permanecen intactos. La presente aprobación normativa no registra nuevas aprobaciones sobre el conceptual, no autoriza sincronizar íntegramente su delta ni resuelve su archivo o cierre.

Se conserva íntegramente el contenido anterior de approval.md y su historial. Los otros cinco artefactos R2, las ocho casillas pendientes, Doc/, openspec/specs/ y el handoff local quedan protegidos. No se introducen nuevas propuestas ni se resuelven contradicciones o decisiones pendientes por inferencia.

**Sin autorización para Apply, Sync, Archive, implementación, código o modelos físicos, cierre del change, modificación de specs principales, marcado de tareas, actualización de handoff, git add/staging, commit, push o PR.** No se ejecutó ni se acredita Verify funcional limpio, pruebas de producto, integración o garantía física concurrente. Validate estricto y check-sdd son controles técnicos y no sustituyen esas evidencias ni amplían permisos.

Tras el registro y sus comprobaciones corresponde **detenerse**, sin iniciar automáticamente la siguiente fase. Cualquier continuación exige autorización humana posterior, independiente y específica.

## Aceptación documental y seguimiento — Bloque 1 (09/11/2026, America/Lima)

- Change: `formalizar-contratos-confirmacion-mvp`; capability: `confirmacion-consistente`.
- Decisión humana: el responsable acepta la evidencia documental de las tareas **1.1–1.4** del Propose normativo **R2**, con sus observaciones y límites, y autoriza exclusivamente marcar esas cuatro casillas y añadir esta entrada histórica.
- Evidencia de la decisión: mandato explícito «URBANPULSE — SPRINT 02 — ACEPTACIÓN DOCUMENTAL Y SEGUIMIENTO — BLOQUE 1», recibido después de la entrega de las cuatro matrices de revisión en este chat. Se registra la decisión saneada, sin inventar firma ni copiar conversaciones privadas.
- Revisión exacta: [spec R2](specs/confirmacion-consistente/spec.md), SHA-256 `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91`, diez requisitos N01–N10 y 27 escenarios S01–S27, incluida la corrección de S12.
- Precondiciones comprobadas: seis hashes normativos coincidentes con el mandato y los registros de R2; aprobación humana formal de R2 presente; ocho casillas pendientes; siete hashes vigentes del original cotejados con su aprobación y otros dos archivos conservados. La evidencia aceptada corresponde a esa misma spec R2; no se detectaron modificaciones inesperadas.
- Git al inicio: rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`; sin diferencias versionadas ni staged, con quince archivos preexistentes sin seguimiento entre ambos changes. Las entradas del índice se conservan.

### Resultados documentales aceptados

| Tarea | Dictamen aceptado | Evidencia y alcance |
|---|---|---|
| 1.1 | CONFORME CON OBSERVACIONES | Matriz de N01–N04 y S01–S09: modalidades, aceptación interna, consulta sin retención, guardas conjuntas y compatibilidad concurrente. No decide cardinalidades, extremos temporales ni independencia espacial. |
| 1.2 | CONFORME CON OBSERVACIONES | Matriz de N03/N05–N08, S05/S07 y S10–S20: verificación backend, aplicación única, receptor, contexto fijado, evidencia e incertidumbre; corrección S12 presente. Sin P1/P2 ni protocolo financiero adoptado. |
| 1.3 | CONFORME | Matriz de N09–N10 y S21–S27: fórmula DP-04, cero sin recepción ficticia, recepción completa positiva separada, autorización, unicidad activa e historial. Distingue pendiente contractual, recepción declarada y saldo aún por recibir sin sustituir DP-04 ni adoptar diseño físico DH-11. |
| 1.4 | CONFORME CON OBSERVACIONES | Matriz de quince CA y dos complementos independientes: cobertura N01–N10/S01–S27, fuentes oficiales, fragmentos diferidos y condiciones PC/DH. Ningún CA íntegro se declara aprobado o sincronizado; R2 no sustituye R2.1 ni inventa relaciones HU/RF/DA. |

Fuentes oficiales contrastadas en la evidencia aceptada:

- [Requisitos funcionales](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), sección 1, RF04/06/07/10/11/12/14/18/19/20 y secciones 4–6.
- [Restricciones y decisiones](../../../Doc/01-analisis-de-sistema/05-restricciones.md), sección 2 RC07/RC10, sección 3 DF-01–06, sección 4 DP-01–12 y sección 5.
- [Reglas de negocio](../../../Doc/03-diseño-software/01-reglas-de-negocio.md), RN-02–19/RN-24/25, condiciones de confirmación, invariantes y PC-01–12.
- [Historias de usuario](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md), HU09 criterios 1–8, HU10, HU14 criterios 1–7 y precisiones de cobertura.
- [Catálogo ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) y [drivers](../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md), tabla de orígenes DA01–DA08; [matriz normativa](design.md) y antecedentes conceptuales citados allí.

La revisión aceptada incluyó Validate estricto y check-sdd correctos, 28 enlaces locales con nombres exactos, ocho tablas coherentes, diez requisitos y 27 pares WHEN/THEN, cobertura de los 27 escenarios en la matriz y cotejo de hashes/Git. Son controles documentales dirigidos; no hubo parser/renderizado Markdown completo ni pruebas de producto, financieras, concurrentes, de seguridad, integración o recuperación. La revisión no acredita capacidades del proveedor ni liquidación efectiva y no registra Verify funcional limpio.

### Observaciones del Bloque 1 que permanecen abiertas

Los identificadores **B1-H01–B1-H05** corresponden exclusivamente a la revisión documental del Bloque 1 aceptada ahora. No renumeran, sustituyen ni cierran los H-01–H-05 de la auditoría independiente anterior.

| ID | Severidad conservada | Observación y condición |
|---|---|---|
| B1-H01 | Baja | S07 sigue compuesto; aprobación aislada, incertidumbre, rechazo y ausencia de verificación/aplicación necesitarán cobertura diferenciada en pruebas posteriores autorizadas. |
| B1-H02 | Media; pendiente conocido | DF-02 continúa pendiente de formalización detallada HU/RF. Su aprobación funcional y el respaldo DF/RN no completan esa cobertura. |
| B1-H03 | Baja | El estado de aprobación vigente se interpreta mediante la entrada posterior de aprobación formal R2 de este archivo; se conservan las declaraciones históricas de pendiente sin corregirlas. |
| B1-H04 | Media; seguimiento futuro | Ambos changes comparten capability y no tienen aislamiento semántico automático. Un futuro Sync exige comparar ambos deltas y revisar y autorizar su destino concreto. |
| B1-H05 | Baja; formato | La línea en blanco final de approval.md detectada en la revisión previa no justifica modificar su historial. Todos los bytes anteriores a esta entrada se conservan, incluida esa separación. |

### Seguimiento autorizado y hashes

- [tasks.md](tasks.md), SHA-256 anterior: `78c4460d2dd08d574468dd73ddf7c440b1a583963c55a1e309592a20c764d42d`.
- tasks.md, SHA-256 nuevo: `ef31401177c7a245fefe37cdfe3483c1ce38a984799b19a744edc8196f60ea52`. Cambian exclusivamente cuatro caracteres: `[ ]` a `[x]` en 1.1–1.4; el resto de bytes y descripciones permanece idéntico.
- approval.md, SHA-256 previo a esta adición: `1f9729c440fb71b3aa8f06575d0164b7674bdfac5ab142f85897f7ef77ecf226`. Su hash posterior se entrega externamente en la respuesta, sin autorreferencia.
- Estado vigente: **4/8 tareas marcadas** por aceptación documental expresa; **2.1, 2.2, 2.3 y 3.1 permanecen pendientes**. Las declaraciones anteriores de ocho pendientes pertenecen a su momento histórico. Registrar esta aceptación no completa automáticamente ninguna otra casilla.

### Límites conservados y detención

Esta aceptación documental no constituye autorización normativa adicional, no altera la aprobación de Propose R2 ni sustituye la línea base conceptual R2.1 o las aprobaciones documentales A/B/C. Los cuatro artefactos normativos restantes y los nueve archivos conceptuales permanecen protegidos; no se modifican documentos oficiales, specs principales ni handoff.

Se respetan ADR-001–009 y los alcances acotados de ADR-010/011, las cuatro capas, ocho módulos, REST y persistencia relacional sin motor seleccionado. PC-01–PC-12, RF13 y DH-12–DH-16 permanecen abiertos; ADR-012 continúa propuesta. No se adoptan P1/P2, proveedor ni tecnología por inferencia. Mercado Pago Marketplace Split 1:1 conserva su carácter de candidato pendiente de validación.

**Sin autorización para Apply, Sync, Archive, cierre del change, implementación, código, pruebas de producto, actualización del handoff, git add/staging, commit, push o PR.** La autorización actual levanta exclusivamente la restricción anterior de marcar 1.1–1.4 y añadir esta entrada. Validaciones y casillas no amplían permisos ni cierran observaciones. Tras las comprobaciones y entrega corresponde detenerse para revisión humana, sin iniciar otra fase.

## Aceptación documental y seguimiento — Bloque 2

- Fecha del registro: 09/11/2026, zona horaria America/Lima.
- Change: `formalizar-contratos-confirmacion-mvp`; capability: `confirmacion-consistente`.
- Revisión exacta: Propose normativo **R2**, diez requisitos N01–N10 y 27 escenarios S01–S27, incluida la corrección de S12; [spec R2](specs/confirmacion-consistente/spec.md), SHA-256 `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91`. Se mantiene la aprobación normativa formal registrada anteriormente y la aceptación documental del Bloque 1.
- Decisión humana limitada: el responsable acepta los resultados documentales del Bloque 2 con sus observaciones y límites, y autoriza exclusivamente marcar 2.2 y 2.3 y añadir esta entrada histórica. Evidencia: mandato explícito «URBANPULSE — SPRINT 02 — ACEPTACIÓN DOCUMENTAL Y SEGUIMIENTO — BLOQUE 2», posterior a la entrega del informe revisable en este chat. No se inventan firmas ni aprobaciones adicionales.
- Precondiciones comprobadas antes de escribir: AGENTS.md, SDD.md y reglas OpenSpec leídos; dos changes esperados; aprobación formal R2 y aceptación del Bloque 1 presentes; 4/8 casillas marcadas; evidencia del Bloque 2 leída; seis hashes normativos exigidos coincidentes y siete hashes conceptuales vigentes cotejados con su approval.md, más sus otros dos archivos conservados. Sin modificaciones inesperadas respecto de la revisión del Bloque 2.
- Git al inicio: rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`; sin diferencias versionadas ni staged; quince archivos preexistentes sin seguimiento entre ambos changes. Las entradas del índice se preservan.

### Resultados documentales aceptados

| Tarea | Decisión aceptada | Evidencia, tratamiento y límite |
|---|---|---|
| 2.1 | **NO APLICABLE** | No existe corrección expresamente solicitada y pendiente identificada; H-01 está atendido en S12. No se ejecuta corrección, no se crea R3 y la casilla permanece sin marcar. Se mantiene R2 intacta. |
| 2.2 | **CONFORME documentalmente** | Validate estricto y no interactivo y check-sdd.ps1 con salida 0; diez requisitos, 27 pares WHEN/THEN, quince filas CA y dos complementos, cobertura S01–S27; 37 enlaces locales y diez tablas normativas comprobados. Se acepta la evidencia y se marca la casilla, sin atribuir pruebas funcionales ni Verify limpio. |
| 2.3 | **CONFORME documentalmente, con riesgos y observaciones** | Siete hashes conceptuales vigentes coincidentes con su aprobación, nueve archivos originales y seis normativos conservados; fuentes oficiales e índice intactos. Se acepta la evidencia y se marca la casilla, conservando el riesgo de convivencia de deltas y las fronteras arquitectónicas. |

La evidencia aceptada es el informe de evaluación y verificación documental del Bloque 2 entregado en este chat, con matrices de controles, hashes, fronteras y hallazgos B2-H01–B2-H03. Incluye `openspec validate formalizar-contratos-confirmacion-mvp --strict --no-interactive` y `./scripts/check-sdd.ps1`, ambos con salida 0; `git diff --check` y `git diff --cached --check`, salida 0; revisión separada de los archivos sin seguimiento y comprobación de ausencia de la spec principal. En el original se comprobaron además 94 enlaces locales y 35 tablas. No se detectaron destinos locales rotos ni incoherencias de columnas; cero fragmentos/anclas aplicables. La comparación de 80 versionados, quince archivos de los changes y handoff no detectó alteraciones durante esa revisión.

Son verificaciones estructurales y documentales dirigidas. No hubo parser/renderizado Markdown completo ni pruebas de producto, concurrencia, finanzas, seguridad, proveedor o recuperación; no se declara Verify funcional limpio ni se acreditan capacidades del proveedor, integración, cobros, devoluciones o liquidación. La auditoría independiente se examinó mediante el tratamiento de sus observaciones en approval.md y el informe auxiliar R2, sin recuperar nuevamente su transcript íntegro ni ejecutar otra auditoría independiente. Los controles posteriores de este registro se entregan separadamente con sus resultados y limitaciones.

### Hallazgos del Bloque 2 conservados

| ID | Severidad | Evidencia y tratamiento conservados |
|---|---|---|
| B2-H01 | Media | Ambos changes afectan `confirmacion-consistente`; el conceptual original contiene elementos diferidos y no está autorizado para Sync íntegro. Validate, 12/12 conceptual y carpetas separadas no aíslan su semántica. Un futuro Sync exige comparar ambos deltas con la spec entonces vigente, revisar el destino concreto y obtener autorización humana específica; Archive requiere cierre humano propio. No se ejecutan simulaciones mutantes. |
| B2-H02 | Baja | Las expresiones históricas de propuesta pendiente se interpretan mediante la aprobación formal R2 y los seguimientos posteriores. Se conserva íntegramente el historial anterior; no se armonizan cabeceras ni se crea R3 por esta observación. Cualquier corrección textual futura requiere autorización. |
| B2-H03 | Baja | El approval conceptual conserva sus 29 líneas CRLF (81–109) y 179 LF, sin normalizar, preservando sus hashes. La revisión no-index con core.autocrlf=false informó whitespace asociado a CR; con core.autocrlf=true vigente no informó whitespace y advirtió conversión LF→CRLF. No se modifica el archivo ni la configuración; cualquier normalización requiere autorización y nuevas huellas. |

S07 permanece compuesto y requerirá pruebas diferenciadas en un alcance posterior autorizado. La formalización detallada HU/RF de DF-02 continúa pendiente. PC-01–PC-12, RF13 y DH-12–DH-16 siguen abiertos. Se respetan ADR-001–009 y los límites de ADR-010/011: cuatro capas, ocho módulos, REST, persistencia relacional sin motor seleccionado, Redis solo fichas públicas reconstruibles y RabbitMQ solo sus invalidaciones técnicas. ADR-012 sigue propuesta y Mercado Pago Marketplace Split 1:1 candidato pendiente de validación. P1/P2, cardinalidades, extremos temporales, independencia, automatismo, versiones, representación monetaria y protocolos físicos/financieros continúan diferidos; no se adoptan mediante esta aceptación.

### Seguimiento autorizado y hashes

- [tasks.md](tasks.md), SHA-256 anterior: `ef31401177c7a245fefe37cdfe3483c1ce38a984799b19a744edc8196f60ea52`.
- tasks.md, SHA-256 posterior: `43be6433ba2317966aca47bacae4b1b0c16d8ef74b8a6bcd5840ecace0468c70`. Cambian exclusivamente dos caracteres: `[ ]` → `[x]` en 2.2 y 2.3; descripciones y demás bytes se conservan.
- approval.md, SHA-256 previo a esta adición: `d4d4103044271d4b45bb2af03ed212bb6af87c51056cfd15ac593c674a4b057b`. Su nuevo hash se calcula externamente después del registro y se entrega en la respuesta, sin autorreferencia. Los hashes identifican bytes, no firmas.
- Estado físico vigente: **6/8 tareas marcadas**: 1.1–1.4, 2.2 y 2.3. **2.1 permanece sin marcar, declarada NO APLICABLE**, sin ejecutarse como corrección. **3.1 permanece sin marcar y pendiente de decisión humana independiente**. El estado CLI 6/8 no acredita implementación funcional, cierre ni permiso Sync.

### Límites y detención

Se conserva byte a byte el historial previo de approval.md. Este mandato levanta exclusivamente la restricción anterior de marcar 2.2 y 2.3 y añadir esta entrada. No modifica la aprobación normativa R2, no crea R3 ni aprueba nuevas decisiones técnicas; tampoco sustituye la línea base conceptual R2.1 o sus aprobaciones documentales A/B/C. Los otros cuatro artefactos normativos, los nueve conceptuales, documentos oficiales, specs principales y handoff permanecen protegidos.

**Sin autorización para Apply, Sync, Archive, cierre, implementación, integraciones, migraciones, pagos, pruebas de producto, actualización del handoff, git add/staging, commit, push o PR.** La resolución humana 3.1, cualquier discusión sobre Sync y el tratamiento del change conceptual requieren mandatos posteriores separados. Tras verificar y entregar este registro corresponde detenerse, sin iniciar otra fase.

## Resolución humana de revisión documental — Propose normativo R2

- Fecha del registro: 09/11/2026, zona horaria America/Lima.
- Change: `formalizar-contratos-confirmacion-mvp`; capability: `confirmacion-consistente`.
- Decisión humana expresa: el responsable acepta el resultado de la revisión documental del Bloque 2, manteniendo íntegramente sus riesgos y observaciones, y autoriza exclusivamente registrar la finalización de la revisión documental de Propose R2 y marcar 3.1.
- Evidencia: mandato explícito «URBANPULSE — SPRINT 02 — RESOLUCIÓN HUMANA FINAL — TAREA DOCUMENTAL 3.1 — AUTORIZACIÓN LIMITADA DE REGISTRO Y SEGUIMIENTO». Se registra su alcance saneado, sin inventar firma ni copiar conversaciones privadas.
- Revisión exacta: [spec R2](specs/confirmacion-consistente/spec.md), SHA-256 `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91`, diez requisitos N01–N10 y 27 escenarios S01–S27, con S12 corregido.
- Se **ratifica la aprobación normativa formal ya registrada de Propose R2**; esta resolución no crea otra aprobación de requisitos ni modifica su contenido. Se conservan la aceptación documental de 1.1–1.4 (Bloque 1) y de 2.2–2.3 (Bloque 2), con sus límites y observaciones.
- **2.1 permanece NO APLICABLE y sin marcar**: no hay corrección solicitada pendiente; no se altera su descripción ni se crea R3. **3.1 queda completada documentalmente por esta decisión humana**, sin inferirla de validaciones o casillas.
- Resultado: **7/8 casillas físicas marcadas y 7/7 tareas aplicables completadas**: 1.1–1.4, 2.2–2.3 y 3.1. La revisión documental está terminada; el change no se declara implementado, sincronizado, archivado ni cerrado.

### Precondiciones y evidencia contrastada

Antes de escribir se leyeron AGENTS.md, SDD.md, las reglas de openspec/config.yaml, los artefactos normativos y los registros de aprobación pertinentes, junto con el handoff local como antecedente. Se ejecutó start-session.ps1 con este change. Rama: `codex/modelo-reservas-confirmacion-consistente`; HEAD: `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`. Sin diferencias versionadas ni staged; quince archivos preexistentes sin seguimiento entre ambos changes, sin modificaciones inesperadas. Las entradas del índice se preservan.

Se comprobaron los seis SHA-256 normativos exigidos, incluidos los hashes previos de tasks.md y approval.md; aprobación normativa formal R2 y aceptaciones documentales de Bloques 1 y 2 presentes; seis casillas marcadas y dos sin marcar. Los siete hashes conceptuales vigentes coinciden con su approval.md, usando el tasks posterior a A/B/C; se inventariaron sus nueve archivos, incluidos scaffold y approval, para conservarlos byte a byte. Se cotejaron los límites con las fuentes oficiales de restricciones, RN/PC y catálogo ADR y se capturó la integridad de los archivos versionados y del handoff. La spec principal `openspec/specs/confirmacion-consistente/spec.md` no existe.

La evidencia documental aceptada sigue siendo la registrada en las entradas anteriores de Bloques 1 y 2: matrices de revisión, cobertura de requisitos/escenarios/CA y complementos, trazabilidad, hashes, controles y hallazgos. En esta sesión, antes del registro, `openspec validate formalizar-contratos-confirmacion-mvp --strict --no-interactive`, `./scripts/check-sdd.ps1`, `git diff --check` y `git diff --cached --check` finalizaron con salida 0. Los controles posteriores de integridad, enlaces, tablas, Markdown dirigido, whitespace, archivos sin seguimiento y estado CLI se entregan con sus resultados fuera de este historial, sin atribuirles una aprobación adicional.

Son evidencias documentales y estructurales; no se ejecuta ni acredita Verify funcional, pruebas de producto, concurrencia, seguridad, finanzas, proveedor, integración o recuperación. Tampoco se acredita renderizado/parser Markdown completo, cobro, devolución, liquidación ni capacidad real del proveedor. No se declara una nueva auditoría independiente.

### Observaciones y pendientes conservados

- **H-02 y B1-H01:** S07 permanece compuesto; requiere pruebas diferenciadas posteriores autorizadas. No se divide ni se considera probado.
- **B1-H02:** la formalización detallada HU/RF de DF-02 sigue pendiente; su aprobación funcional no completa esa cobertura.
- **B2-H01 y B1-H04:** ambos deltas afectan `confirmacion-consistente`; no hay aislamiento semántico automático. El conceptual no está autorizado para Sync íntegro. Un futuro Sync requiere análisis específico de coexistencia, comparación de ambos deltas con la spec entonces vigente y autorización independiente sobre el destino exacto revisado.
- **B2-H02 y B1-H03:** el estado vigente se interpreta mediante el historial posterior de aprobación R2 y seguimientos; se preservan las cabeceras y expresiones históricas.
- **B2-H03:** se conservan sin normalizar los saltos CRLF/LF históricos del approval conceptual y sus hashes. **B1-H05:** también se preserva la separación histórica de este approval.
- Se mantiene el tratamiento histórico de H-01–H-05 sin renumerarlos ni cerrar observaciones por esta resolución: H-01 atendido en S12; H-02 abierto; H-03 sobre cobertura DF-02 y H-04 sobre coexistencia conservados; H-05 describe las ocho tareas pendientes en su momento histórico. Su evolución documental se interpreta mediante las entradas posteriores.
- **PC-01–PC-12, RF13 y DH-12–DH-16 permanecen abiertos. ADR-012 continúa propuesta.** P1/P2, automatismos, cardinalidades, modelos físicos, protocolos de recuperación, extremos temporales, independencia espacial, versiones y representación monetaria permanecen diferidos.
- El proveedor financiero sigue sin adoptarse ni validarse: Mercado Pago Marketplace Split 1:1 es candidato. Contratos, concurrencia física, idempotencia operativa, retención, vinculación/revocación, permisos, recuperación, conciliación/devolución, responsables, contracargos y liquidación requieren decisiones y evidencias propias.

### Seguimiento y hashes

- [tasks.md](tasks.md), SHA-256 anterior: `43be6433ba2317966aca47bacae4b1b0c16d8ef74b8a6bcd5840ecace0468c70`.
- tasks.md, SHA-256 nuevo: `903b35e79323e8bf150f89c979687b633cb345b5676ca439fb1a07026b905c75`. Se sustituye exclusivamente un carácter de la casilla 3.1: `[ ]` → `[x]`; descripciones, 2.1 y demás bytes intactos.
- approval.md, SHA-256 previo: `b4e1f0f59046fdde3512781df84e552de37a7406224dc1c8de4a8785148a1846`. Su nuevo SHA-256 externo se calcula después de esta adición y se entrega en la respuesta final, sin autorreferencia. Los hashes identifican bytes, no firmas humanas.
- Se conserva byte a byte todo el historial previo de approval.md; esta sección es la única adición. Los cuatro artefactos normativos restantes, los nueve conceptuales, fuentes oficiales, specs principales y handoff quedan intactos.

### Estados y permisos posteriores

| Plano | Estado vigente y límite |
|---|---|
| A. Propose R2 | Aprobado normativamente por decisión humana existente, ratificada; sin nueva aprobación de requisitos. |
| B. Revisión documental de Propose R2 | Completada mediante esta resolución humana; 7/7 tareas aplicables de ocho casillas físicas. |
| C. Verify funcional | No ejecutado ni acreditado. |
| D. Sync | No autorizado ni ejecutado; sin spec principal creada. |
| E. Archive/cierre | No autorizado ni ejecutado. |
| F. Implementación/Apply | No autorizada ni ejecutada. |

Se respetan ADR-001–009 y los alcances acotados ADR-010/011: monolito modular, cuatro capas, ocho módulos, REST, relacional sin motor, Redis solo fichas públicas reconstruibles y RabbitMQ solo sus invalidaciones técnicas. No se incorporan propuestas nuevas ni se resuelven pendientes por inferencia.

La autorización se agota en tasks.md (solo 3.1) y esta adición histórica. **Sin Apply, Sync, Archive, implementación, código, migraciones, endpoints, pagos, modificación de documentos oficiales o specs principales, actualización de handoff, git add/staging, commit, push, merge o PR.** Siete tareas aplicables completadas no autorizan otra fase. Tras los controles y la entrega corresponde **detenerse para revisión humana**, sin iniciar automáticamente ninguna continuación.

## Aprobación humana del destino normativo exacto — Pre-Sync

- Fecha del registro: 09/11/2026, zona horaria America/Lima (UTC-05:00).
- Change de procedencia: `formalizar-contratos-confirmacion-mvp`; capability: `confirmacion-consistente`.
- Decisión humana expresa: **el responsable aprueba exclusivamente el texto documental exacto de la futura spec principal**, identificado a continuación, para una posible sincronización posterior. No autoriza su creación ni escritura.
- Evidencia: mandato explícito «URBANPULSE — SPRINT 02 — APROBACIÓN HUMANA DEL TEXTO DESTINO EXACTO — SIN AUTORIZACIÓN DE SYNC», recibido después de la auditoría previa y de la revisión final del destino en este chat. Se registra su decisión y alcance saneados, sin inventar firma ni copiar conversaciones privadas.
- Destino previsto: `openspec/specs/confirmacion-consistente/spec.md`.
- SHA-256 aprobado y nuevamente comprobado en memoria: `f102063b869f8c73f44c9f9a8d873a81d664adb26850aa11517ee4a2f08f2e65`.
- Serialización aprobada: **UTF-8 sin BOM, saltos LF y exactamente un LF final; 15 580 bytes, 182 líneas**. El hash identifica exclusivamente el contenido Markdown, sin cercas de código ni informe.
- Contenido: diez requisitos N01–N10 y veintisiete escenarios S01–S27. Sus cuerpos completos, títulos y WHEN/THEN permanecen idénticos a la [spec normativa R2](specs/confirmacion-consistente/spec.md), SHA-256 `0f87eea98441bf7a444a3fb851e82680d8088e3150a806af2a4ee29d20447e91`, incluida la corrección de S12.
- Esta decisión aprueba el destino exacto y sus adaptaciones editoriales; **no registra una segunda aprobación normativa de Propose R2**, no crea R3 ni modifica la aprobación existente.

### Adaptaciones editoriales y fidelidad aprobadas

Se autorizan exclusivamente estas tres diferencias respecto del archivo delta R2:

1. `# Spec Delta` pasa a `# confirmacion-consistente Specification`.
2. `## ADDED Requirements` pasa a `## Requirements`.
3. Se sustituye el Purpose histórico por el Purpose exacto del borrador verificado, con procedencia normativa R2 y enlaces relativos corregidos. Su texto aprobado es:

> Definir las obligaciones funcionales verificables de confirmación consistente y separación financiera para el MVP, respaldadas por fuentes oficiales sin adoptar mecanismos pendientes. N01–N10 y S01–S27 son referencias locales de esta capability, no nuevos RF ni sustitutos de CA-01–CA-15 históricos. Procedencia: [delta normativo R2](../../changes/formalizar-contratos-confirmacion-mvp/specs/confirmacion-consistente/spec.md); véase su [trazabilidad](../../changes/formalizar-contratos-confirmacion-mvp/design.md).

Los enlaces del párrafo anterior están expresados para el **destino previsto**, no para este approval.md: resuelven allí a la spec y al design del change normativo. Para consultar desde este registro: [spec R2](specs/confirmacion-consistente/spec.md) y [design](design.md). Un futuro movimiento o Archive podría afectar los enlaces del destino y las referencias entre changes; requiere revisión separada, sin rutas de archivo inventadas ni correcciones automáticas.

Las adaptaciones no añaden obligaciones. La sección completa de requisitos fue comparada en bytes UTF-8 con R2: diez bloques idénticos, cada N y S una sola vez y 27 pares WHEN/THEN íntegros. Se conservan las 31 apariciones normativas de SHALL; la única aparición eliminada del archivo completo pertenece a la explicación histórica del Purpose. No se incorpora ningún CA completo como obligación adicional ni se adoptan sus concreciones diferidas.

### Resultados de revisión y hallazgos conservados

Antecedentes revisables entregados en este chat: auditoría previa a Sync, dictamen **APTO PARA REVISIÓN HUMANA DEL DESTINO**, con adaptación editorial explícita; revisión final independiente del borrador recuperado, dictamen **DESTINO EXACTO APTO PARA APROBACIÓN**. La presente entrada registra la decisión humana posterior; no declara una nueva auditoría independiente ni convierte controles documentales en pruebas funcionales.

| Hallazgo | Severidad conservada | Riesgo u observación que permanece |
|---|---|---|
| AS-01 | Alta; operación futura | Ambos changes afectan la misma capability; títulos diferentes permiten incorporar ambos conjuntos y arrastrar obligaciones conceptuales diferidas. |
| AS-02 | Media | Copiar literalmente el Purpose R2 conserva estado histórico y enlace incorrecto desde el destino; la adaptación aquí aprobada no autoriza escribirla. |
| AS-03 | Media | Archive puede sincronizar specs; 12/12 conceptual y 7/7 aplicables normativas no autorizan archivo ni sustituyen puertas humanas. |
| AS-04 | Media; pendiente conocido | La formalización detallada HU/RF de DF-02 continúa pendiente; no se completa por esta aprobación. |
| AS-05 | Baja | S07 sigue compuesto; requerirá pruebas diferenciadas en un alcance posterior autorizado. |
| AS-06 | Baja | Archive o movimientos futuros pueden alterar enlaces de procedencia y referencias mutuas. |
| AS-07 | Baja; documental | Las cabeceras y expresiones históricas se interpretan mediante aprobaciones posteriores; no se armonizan ni reescriben. |
| FD-01 | Media | El Sync estándar prescribe el Purpose original y difiere del texto aprobado; ejecución y adaptación requieren decisión posterior específica. |
| FD-02 | Alta; riesgo futuro | Sincronizar el conceptual podría añadir quince CA bajo nombres diferentes, ampliando obligaciones. |
| FD-03 | Baja | Los enlaces actuales del destino requieren revisión separada si se mueven o archivan los changes. |
| FD-04 | Baja; conocido | S07 se conserva por fidelidad a R2; no se considera probado. |
| FD-05 | Media; conocido | DF-02 mantiene pendiente su cobertura detallada HU/RF. |

No se cierran estos hallazgos ni pendientes por inferencia. Aprobar la solución editorial de destino no acredita ejecución ni elimina los riesgos de sincronización y archivo.

### Precondiciones comprobadas y límites posteriores

Antes de añadir esta entrada se leyeron AGENTS.md, SDD.md y reglas OpenSpec, se ejecutó start-session y se contrastaron los registros y antecedentes pertinentes. Rama: `codex/modelo-reservas-confirmacion-consistente`; HEAD: `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f`. Sin diferencias versionadas ni staged; quince archivos preexistentes sin seguimiento. Se comprobaron seis hashes normativos vigentes, aprobación formal R2 y revisión documental 7/7 aplicables, con 2.1 NO APLICABLE y sin marcar; nueve archivos conceptuales, fuentes versionadas, handoff e índice conservados. Se recuperó el borrador auditado y se recalcularon su hash y tamaño exactos. La spec principal continúa ausente.

SHA-256 de approval.md previo a esta adición: `1b3e49ea9ea9f4df3c6444ea08b294e51f1fc7e9e884cbf702bf982c5315053d`; longitud previa: 41 256 bytes. Se preserva íntegramente ese prefijo histórico. El nuevo hash se entrega externamente tras la escritura, sin autorreferencia; hashes no son firmas humanas.

El workflow Sync local de OpenSpec 1.13.1 es conducido por agente y prescribe copiar el Purpose del delta al crear una spec nueva. No debe ejecutarse automáticamente cuando su resultado difiera del texto aprobado. **Un procedimiento futuro deberá recibir autorización humana posterior, separada y específica para escribir exactamente el destino aprobado y verificar su SHA-256 después de la escritura.** Aprobar contenido no autoriza adaptación automática, escritura, Sync ni Archive.

No se aprueba íntegramente el change conceptual ni se autoriza Sync de ninguno de los dos changes. P1/P2, cardinalidades, intervalos semiabiertos, independencia espacial obligatoria, automatismo de eventos, versiones V1/V2, representación monetaria y protocolos físicos/financieros permanecen diferidos. PC-01–PC-12, RF13 y DH-12–DH-16 siguen abiertos; no se eliminan pendientes de DF-02. ADR-012 continúa propuesta; Mercado Pago Marketplace Split 1:1 es candidato, sin proveedor ni integración adoptados. Se respetan ADR-001–009 y los límites de ADR-010/011, cuatro capas, ocho módulos, REST y relacional sin motor.

**Sin autorización para crear o modificar specs principales, Apply, Sync, Archive, cierre, implementación, código, pagos, migraciones o endpoints; sin git add/staging, commit, push, merge o PR.** No se acredita Verify funcional, concurrencia, integración, recuperación ni liquidación. No se alteran tasks, spec, proposal, design, scaffold, change conceptual, documentos oficiales o handoff. Los controles posteriores se entregan con resultados y limitaciones; no amplían permisos. Tras registrar, comprobar y entregar corresponde detenerse, sin iniciar otra fase.
