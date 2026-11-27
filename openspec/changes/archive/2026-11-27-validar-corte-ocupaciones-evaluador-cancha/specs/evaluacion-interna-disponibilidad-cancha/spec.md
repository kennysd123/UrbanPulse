# evaluacion-interna-disponibilidad-cancha Specification Delta

## MODIFIED Requirements

### Requirement: D4 — Visión lógica coherente

El conjunto utilizado SHALL corresponder a una visión lógica verificable de configuración, evidencia espacial, ocupaciones y restricciones. SHALL cubrir las revisiones de evidencia positiva y negativa y sus respaldos. Una hora o números de revisión aislados no SHALL acreditar coherencia. Si la visión necesaria no se acredita, no SHALL emitirse compatibilidad ni impedimento desde datos mezclados.

Precisión R2 B1/B2: el manifiesto SHALL coincidir con el corte sintético estructurado y las versiones de todas las fuentes usadas, incluidos universos vacíos, concesiones, testigos de límites y separación. Identidades duplicadas o versiones incompatibles no SHALL resolverse eligiendo una parte favorable. El corte no SHALL presentarse como mecanismo concurrente de producción.

Precisión BLQ-2: cuando `paquete.ocupaciones` esté en estado `'conocida'`, el evaluador de Dominio SHALL comprobar la pertenencia exacta de `(fuenteId, revision)` al único corte activo también sobre el respaldo exterior de `ocupaciones` (y sus hechos, referencias y concesiones resolubles), sobre los respaldos de las coberturas de clase declaradas `'completa'` o `'no-aplicable'` (incluidos sus hechos de inventario, universos, concesiones, referencias y afirmaciones `cobertura` pertinentes) y sobre los efectos `'conocida'` durante la Etapa 8 de bloque ausente. Cuando una concesión referenciada exista en el paquete, su pertenencia al corte SHALL verificarse antes de clasificar su estado `'retirada'` o falta de capacidad como mera insuficiencia. Estas comprobaciones no SHALL adelantarse indiscriminadamente a la Etapa 2 ni impedir que prevalezcan las Etapas 1–7, la Etapa 9 o una contradicción pertinente.

Vigente: ADR-008/009 y guardas de disponibilidad; nuevo: contrato de lectura conjunta y validación puntual en Etapas 8 y 10. Mecanismo transaccional o por revisiones, motor y participación operativa de escritores pendientes. No resuelve PC-05.

#### Scenario: Conjunto coherente

- **WHEN** el manifiesto cubre las fuentes y sus revisiones compatibles, incluidas ausencias y respaldos
- **THEN** el evaluador puede utilizar el conjunto para resolver las demás condiciones

#### Scenario: Cambio durante lectura

- **WHEN** la adquisición detecta un cambio que impide acreditar una visión conjunta
- **THEN** se devuelve no determinable por visión no coherente, sin elegir una porción favorable

#### Scenario: Ausencia sin revisión

- **WHEN** el manifiesto enumera filas existentes pero no respalda una fuente vacía decisiva
- **THEN** no se acredita coherencia suficiente para compatibilidad

#### Scenario: BLQ-2 Caso 5 — Bloque ausente con evidencias de ocupación fuera de corte

- **WHEN** identidad y configuración completa acreditadas en el corte `"r1"` no contienen el `bloqueId` seleccionado y no existen contradicciones previas, pero en variantes separadas dentro de `ocupaciones` `'conocida'` declara revisión `"r2"` fuera del corte `"r1"`: (a) el respaldo, hecho, universo o concesión de una cobertura `'completa'` o `'no-aplicable'`, (b) el respaldo exterior de `ocupaciones` o su concesión, o (c) un efecto `'conocida'` o su concesión
- **THEN** en (a), (b) y (c) el evaluador detiene la evaluación en la Etapa 8 y devuelve `no-determinable` con `motivos: ["vision-no-coherente"]`, sin emitir `impedido` (`bloque-no-configurado`)

#### Scenario: BLQ-2 Caso 6 — Efecto coincidente en la misma cancha junto a cobertura o contenedor fuera de corte

- **WHEN** el bloque seleccionado existe con extremos exactos en `"r1"` y un efecto `'conocida'` íntegramente acreditado en `"r1"` cruza temporalmente la selección sobre la misma cancha (sin contradicciones pertinentes), pero otra cobertura `'completa'`/`'no-aplicable'` o el respaldo exterior de `ocupaciones` declara una `(fuenteId, revision)` fuera del corte `"r1"`
- **THEN** el evaluador intercepta el desfase en la Etapa 10 y devuelve `no-determinable` con `motivos: ["vision-no-coherente"]`, impidiendo emitir `impedido` (`uso-incompatible`) en la Etapa 11

#### Scenario: BLQ-2 Caso 7 — Efecto coincidente en otra cancha sin evidencia espacial junto a cobertura fuera de corte

- **WHEN** el bloque seleccionado existe con extremos exactos en `"r1"`, `espacial` está desconocida (`no-inicializada`), existe un efecto `'conocida'` válido en `"r1"` sobre otra cancha `C2` con cruce temporal con la selección, y una cobertura `'completa'`/`'no-aplicable'` o el respaldo exterior de `ocupaciones` declara revisión `"r2"` fuera del corte `"r1"`
- **THEN** el evaluador resuelve en la Etapa 10 devolviendo `no-determinable` con `motivos: ["vision-no-coherente"]`, antes de clasificar insuficiencia espacial en la Etapa 12

#### Scenario: BLQ-2 Caso 9 — Concesión insuficiente junto a desfase de corte en coberturas

- **WHEN** el bloque seleccionado existe con extremos exactos en `"r1"` y sin contradicciones previas (con o sin efecto válido coincidente en la misma cancha), evaluando por separado: (a) una misma cobertura `'completa'` cuya concesión carece de autoridad para inventario o está `'retirada'` y además el respaldo o la concesión declara revisión `"r2"` fuera del corte `"r1"`, y (b) una cobertura A en `"r2"` fuera de corte coexistiendo en cualquier orden con otra cobertura B en `"r1"` cuya concesión carece de autoridad o cuya cobertura es `'desconocida'`
- **THEN** en (a) y en (b) el evaluador prioriza la incoherencia de corte en la Etapa 10 y devuelve `no-determinable` con `motivos: ["vision-no-coherente"]`, sin degradarla a `cobertura-de-ocupaciones-insuficiente` ni a `evidencia-espacial-insuficiente`

### Requirement: D5 — Conclusiones y precedencia

La capability SHALL distinguir compatible según evidencia, impedido y no determinable, separados de entrada inválida, modalidad fuera de alcance y fallo técnico. SHALL aplicar la precedencia: entrada intrínsecamente inválida; fallo de adquisición o paquete mal formado; recurso no acreditado; modalidad excluida; configuración desconocida o incoherente; revisión desactualizada; bloque ausente según cobertura; extremos distintos del bloque existente; contradicción o incoherencia relevante; impedimento concluyente; insuficiencia restante; compatibilidad. Un impedimento no SHALL ocultar contradicción sobre su fundamento ni error técnico. La evaluación pura no SHALL usar reloj, I/O o persistencia ni modificar entradas. Las salidas no SHALL revelar datos privados de terceros ni garantizar reserva futura.

Precisión R2: la estructura ilegible de testigos o faltantes SHALL producir fallo técnico antes de evaluar semántica; un registro legible sin respaldo suficiente o con contenido contradictorio SHALL conservarse como no acreditado/contradictorio y no borrarse para obtener compatibilidad. D6 mantiene el rechazo de bloqueId repetido antes de clasificar bloque ausente, conforme a la precedencia de design. No se añaden resultados ni estados de Reserva.

Precisión BLQ-2: la verificación en Dominio del respaldo exterior de `ocupaciones` y de los respaldos de coberturas `'completa'` y `'no-aplicable'` SHALL conservar la precedencia de las Etapas 1–7 y 9–13. En la Etapa 10 SHALL prevalecer `evidencia-contradictoria` sobre `vision-no-coherente` con independencia del orden de efectos o clases. El evaluador SHALL impedir `impedido` (`uso-incompatible`) en la Etapa 11 cuando concurra contradicción pertinente o incoherencia de corte. En la Etapa 12 SHALL conservar las reglas de suficiencia espacial y proyección exhaustiva de inventarios. No SHALL adelantarse indiscriminadamente a las Etapas 8 o 10 la igualdad exhaustiva entre miembros del inventario de clase y efectos proyectados, ni transformarse respaldos o testigos ausentes (`insuficiente`) en contradicciones.

Precisión BLQ-2 R3 para la Etapa 8. Ante un bloque ausente y sin una prioridad anterior aplicable, el evaluador SHALL verificar primero la cobertura declarada de bloques y la integridad del inventario que acredita la ausencia. Si la cobertura o el respaldo del inventario son insuficientes, SHALL devolver `no-determinable` con `configuracion-desconocida` en esa guarda previa. Si el inventario es contradictorio o está fuera de corte, SHALL conservarse el motivo propio que resulte de su validación, `evidencia-contradictoria` o `vision-no-coherente`, respectivamente.

Solo tras acreditar el inventario de bloques SHALL ejecutarse el diagnóstico de ocupaciones exigido por D4 en esta etapa. En el diagnóstico posterior, `evidencia-contradictoria` SHALL prevalecer sobre `vision-no-coherente`. Ambos motivos SHALL preceder a la eventual `configuracion-desconocida` por insuficiencia posterior y al retorno concluyente. El evaluador SHALL emitir `impedido` con motivo `bloque-no-configurado` únicamente cuando no queden anomalías pertinentes sin resolver y se cumplan las demás guardas normativas sobre faltantes, cobertura y efectos de ámbito desconocido.

Vigente: N02/N03/N04 y protección según responsabilidad. Nuevo: resultados, precedencia y pureza observable del alcance sintético, con protección puntual BLQ-2 sobre Etapas 8 y 10. No crea estados de Reserva; autenticidad operativa y PC-11 permanecen pendientes.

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

#### Scenario: BLQ-2 Caso 1 — Selección desactualizada prevalece sobre corte de ocupaciones incoherente

- **WHEN** identidad y configuración de cancha están acreditadas en `"r1"` pero `entrada.bloque.revisionSeleccionada` es `"r0"`, aunque el contenedor, una cobertura `'completa'` o un efecto de `ocupaciones` declare revisión `"r2"` fuera del corte `"r1"`
- **THEN** la evaluación termina en la Etapa 6 devolviendo `no-determinable` con `motivos: ["seleccion-desactualizada"]`, sin adelantarse `vision-no-coherente` a la Etapa 2

#### Scenario: BLQ-2 Caso 2 — Extremos distintos prevalecen sobre corte de ocupaciones incoherente

- **WHEN** el bloque seleccionado existe en la configuración acreditada `"r1"` con extremos `09:00–10:00`, la entrada solicita ese `bloqueId` con extremos `09:00–10:30`, y el contenedor, una cobertura o un efecto de `ocupaciones` declara revisión `"r2"` fuera del corte `"r1"`
- **THEN** la evaluación termina en la Etapa 9 devolviendo `entrada-invalida` con `causas: ["seleccion-no-corresponde-al-bloque"]`, sin sustituirla por `no-determinable`

#### Scenario: BLQ-2 Caso 3 — Configuración ausente o contradictoria prevalece sobre corte de ocupaciones incoherente

- **WHEN** la identidad de cancha está acreditada en `"r1"` y `ocupaciones` contiene una cobertura o respaldo exterior en `"r2"` fuera de corte, evaluando por separado: (a) `paquete.configuracion` desconocida (ausente o sin acreditación), y (b) `paquete.configuracion` contradictoria (o con `bloqueId` repetido en la Etapa 7)
- **THEN** en (a) termina en la Etapa 5 con `no-determinable` (`motivos: ["configuracion-desconocida"]`) y en (b) termina en la Etapa 5 o Etapa 7 con `no-determinable` (`motivos: ["evidencia-contradictoria"]`), antes de evaluar `ocupaciones`

#### Scenario: BLQ-2 Caso 4 — Efecto contradictorio prevalece sobre desfase de cobertura

- **WHEN** identidad, configuración y bloque coincidente están acreditados en `"r1"`, una cobertura `'completa'` o el contenedor declara revisión `"r2"` fuera de corte, y coexiste en cualquier orden un efecto `'contradictoria'` pertinente (o un efecto `'conocida'` con vigencia `'retirado'` o `efectoId` duplicado)
- **THEN** la evaluación resuelve en la Etapa 10 devolviendo `no-determinable` con `motivos: ["evidencia-contradictoria"]`, preservando la precedencia de contradicción sobre `vision-no-coherente`

#### Scenario: BLQ-2 R3 Etapa 8.1 — Inventario insuficiente y ocupaciones sin anomalías

- **WHEN** se alcanza la Etapa 8 por bloque ausente, el inventario de bloques solo presenta insuficiencia de respaldo y las ocupaciones no presentan contradicción pertinente ni desfase de corte
- **THEN** la guarda previa devuelve `no-determinable` con `motivos: ["configuracion-desconocida"]`

#### Scenario: BLQ-2 R3 Etapa 8.2 — Inventario insuficiente y ocupación fuera de corte

- **WHEN** se alcanza la Etapa 8 por bloque ausente, el inventario de bloques solo presenta insuficiencia de respaldo y una evidencia pertinente de ocupación está fuera de corte
- **THEN** la guarda previa devuelve `no-determinable` con `motivos: ["configuracion-desconocida"]` antes del diagnóstico de ocupaciones

#### Scenario: BLQ-2 R3 Etapa 8.3 — Inventario insuficiente y ocupación contradictoria

- **WHEN** se alcanza la Etapa 8 por bloque ausente, el inventario de bloques solo presenta insuficiencia de respaldo y las ocupaciones presentan una contradicción pertinente
- **THEN** la guarda previa devuelve `no-determinable` con `motivos: ["configuracion-desconocida"]` antes del diagnóstico de ocupaciones

#### Scenario: BLQ-2 R3 Etapa 8.4 — Inventario acreditado y ocupación fuera de corte

- **WHEN** se alcanza la Etapa 8 por bloque ausente, la cobertura y el inventario de bloques están acreditados y el diagnóstico de ocupaciones detecta un desfase pertinente de corte sin contradicción prevalente
- **THEN** el evaluador devuelve `no-determinable` con `motivos: ["vision-no-coherente"]`

#### Scenario: BLQ-2 R3 Etapa 8.5 — Inventario acreditado y ocupación contradictoria

- **WHEN** se alcanza la Etapa 8 por bloque ausente, la cobertura y el inventario de bloques están acreditados y el diagnóstico de ocupaciones detecta una contradicción pertinente, aunque también exista un desfase de corte
- **THEN** el evaluador devuelve `no-determinable` con `motivos: ["evidencia-contradictoria"]`

#### Scenario: BLQ-2 R3 Etapa 8.6 — Inventario acreditado sin anomalías de ocupación

- **WHEN** se alcanza la Etapa 8 por bloque ausente, la cobertura y el inventario de bloques están acreditados, el diagnóstico de ocupaciones no detecta anomalías pertinentes y las demás guardas normativas se cumplen
- **THEN** el evaluador devuelve `impedido` con `motivo: "bloque-no-configurado"`

#### Scenario: BLQ-2 Caso 8 — Cobertura contradictoria prevalece sobre desfase del contenedor

- **WHEN** identidad, configuración y bloque coincidente están acreditados en `"r1"`, el respaldo exterior de `ocupaciones` declara revisión `"r2"` fuera del corte `"r1"`, y una cobertura `'completa'` o `'no-aplicable'` en `"r1"` (sea en la primera o en la última `ClaseEfecto`) presenta contradicción intrínseca de miembros entre universo e inventario, duplicados internos en miembros, discordancia de aplicabilidad, ámbito válido corto, vigencia `'retirado'` o colisión de evidencia
- **THEN** con independencia de la clase afectada, la evaluación resuelve en la Etapa 10 devolviendo `no-determinable` con `motivos: ["evidencia-contradictoria"]` antes de `vision-no-coherente`

#### Scenario: BLQ-2 Caso 10 — Controles positivos sin desfase con y sin ocupación coincidente

- **WHEN** el corte `"r1"` es coherente con identidad, configuración, bloque coincidente, respaldo exterior de `ocupaciones` y las cinco coberturas `'completa'`/`'no-aplicable'`, manteniendo `espacial` en `desconocida (no-inicializada)`, y se evalúan por separado: (a) cero efectos registrados, (b) un efecto `'conocida'` válido en `"r1"` con cruce sobre la misma cancha (incluso si el inventario de clase permanece vacío o si el respaldo exterior apunta a un `hechoId` inexistente en `"r1"` conforme a `R2 A1` y `H5.4`), y (c) el mismo conjunto coherente de (a) pero con evidencia espacial válida e independiente
- **THEN** en (a) termina en la Etapa 12 con `no-determinable` (`motivos: ["evidencia-espacial-insuficiente"]`), en (b) termina en la Etapa 11 con `impedido` (`motivo: "uso-incompatible"`), y en (c) termina en la Etapa 13 con `compatible-segun-evidencia`
