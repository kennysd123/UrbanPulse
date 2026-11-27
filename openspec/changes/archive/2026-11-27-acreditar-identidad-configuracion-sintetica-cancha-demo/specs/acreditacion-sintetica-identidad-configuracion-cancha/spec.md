# acreditacion-sintetica-identidad-configuracion-cancha Specification

## Purpose

Permitir que la demo local adquiera desde SQLite un `PaqueteEvidencias<EntradaPeriodo>` en `naturaleza: "sintetica"` con identidad completa de recurso, bloques configurados existentes y acreditación sintética explícita y verificable (corte, versiones, concesiones, vigencias y cobertura de bloques), manteniendo desconocidas las evidencias espaciales y de ocupaciones y sin fabricar acreditaciones por relleno.

## ADDED Requirements

### Requirement: Prohibición de acreditaciones ficticias, integridad referencial y justificación explícita en SQLite

El adaptador SHALL implementar `PuertoEvidenciasDisponibilidadCancha` conservando intactos los contratos de [G7-F9](../../../../specs/evaluacion-interna-disponibilidad-cancha/spec.md), [G7-F10](../../../../specs/consulta-interna-bloques-configurados-cancha/spec.md) y [G7-F11](../../../../specs/integracion-bloques-evaluador-cancha/spec.md). Solo SHALL emitir `coherencia.estado = "acreditada"`, `HechoSintetico`, `ConcesionSintetica`, `UniversoSintetico` o `Respaldo` cuando existan registros explícitos y estructuralmente válidos en las tablas sintéticas de la demo vinculados a claves primarias existentes de recursos y configuraciones. Ante corte retirado (`activo = 0`), ausencia de corte activo, falta o incompatibilidad de la fuente de control en el manifiesto del corte o ausencia de testigos sintéticos, SHALL degradar sin inventar concesiones, revisiones ni vigencias de relleno. Cualquier inconsistencia referencial huérfana, colisión de identificadores entre tablas o fecha civil imposible en registros leídos SHALL producir `fallo-tecnico` (`contrato-de-evidencia-invalido`).

#### Scenario: Corte ausente, retirado o sin acreditación suficiente en su manifiesto

- **WHEN** existen el recurso y su revisión única en `demo_recursos_establecimiento` y `demo_configuraciones_cancha`, pero en variantes separadas no existe corte sintético, el único corte registrado está retirado (`activo = 0`), falta la entrada de `fuente_control_id` en `demo_versiones_corte_sintetico_cancha` o figura con una revisión distinta de `revision_control`
- **THEN** el adaptador emite `coherencia: { estado: "no-acreditada", causa: "cobertura-de-revisiones-insuficiente" }` (o `"revisiones-incompatibles"` en la cuarta variante) sin fabricar referencias de corte, y `consultarDisponibilidadCancha` devuelve `no-determinable` (`vision-no-coherente`)

#### Scenario: Concesión de otro recurso o retirada, vigencia inválida y desfase respecto del corte

- **WHEN** existe un corte sintético activo válido, pero en variantes separadas el testigo referencia una concesión perteneciente a otro `recurso_id` (o a otro `emisor_id`, `fuente_id` o `revision`), la concesión está `retirada`, la vigencia está `retirado` o su intervalo no cubre el bloque seleccionado (incluido un cruce de medianoche cuya vigencia o ámbito termina antes del fin del día siguiente), o la pareja `(fuente_id, revision)` del testigo o concesión no figura con la misma versión en `demo_versiones_corte_sintetico_cancha`
- **THEN** el adaptador traslada fielmente los hechos, concesiones y ámbitos leídos sin repararlos ni sustituirlos, y `consultarDisponibilidadCancha` rechaza la acreditación devolviendo `no-determinable` según la precedencia de G7-F9 (`recurso-sin-acreditar`, `configuracion-desconocida`, `evidencia-contradictoria` o `vision-no-coherente`)

#### Scenario: Inconsistencia referencial huérfana, colisión de identificadores o fecha no gregoriana

- **WHEN** por manipulación externa con `PRAGMA foreign_keys = OFF` o datos corruptos un testigo referencia una `concesion_id` inexistente, colisionan identificadores de hechos/inventarios entre tablas o una columna temporal contiene una fecha no gregoriana como `2025-02-29`
- **THEN** el adaptador devuelve `fallo-tecnico` (`contrato-de-evidencia-invalido`) sin emitir `PaqueteEvidencias`

### Requirement: Identidad completa y mapeo explícito de modalidad sin inferencia

El adaptador SHALL recuperar `recurso_id`, `establecimiento_id` y `modalidad` desde `demo_recursos_establecimiento` sin modificar `PuertoLecturaBloquesCancha`. SHALL mapear exclusivamente `"gras_sintetico"` a `"cancha"` (preservando equivalencia estricta con G7-F10), `"karaoke_box"` y `"karaoke"` a `"karaoke"`, `"salon"` a `"salon"` y `"recreo"` a `"recreo"`, sin deducir modalidad por nombre, identificador ni categoría del establecimiento. Un literal de modalidad no reconocido acompañado de testigo de identidad SHALL tratarse como `fallo-tecnico` (`contrato-de-evidencia-invalido`).

#### Scenario: Modalidad distinta de cancha acreditada sintéticamente

- **WHEN** el corte sintético activo es coherente y un recurso con `modalidad = "karaoke_box"` (o `"salon"` / `"recreo"`) posee testigo de identidad y concesión sintética vigentes en el corte
- **THEN** `consultarDisponibilidadCancha` alcanza la Etapa 4 y devuelve `fuera-de-alcance` (`modalidad-no-incluida`) sin consultar ni requerir configuración de bloques de cancha

#### Scenario: Recurso inexistente o sin testigo de identidad

- **WHEN** el corte sintético activo es coherente y el recurso solicitado no existe en `demo_recursos_establecimiento`, o existe pero carece de testigo de identidad sintético
- **THEN** el adaptador emite `recurso` como `desconocida` (`ausente` o `sin-acreditacion` respectivamente) y `consultarDisponibilidadCancha` devuelve `no-determinable` (`recurso-sin-acreditar`)

### Requirement: Configuración persistida, semántica estricta de cobertura de bloques y resultados condicionados

Para recursos de cancha, el adaptador SHALL reutilizar las validaciones de bloques de G7-F10 (`consultarBloquesConfiguradosCancha`). SHALL preservar la distinción entre revisión inexistente (`0` filas en `demo_configuraciones_cancha` → `configuracion: desconocida (ausente)`), revisión sin testigo (`sin-acreditacion`), lectura parcial acreditada (`cobertura_bloques = "parcial"`, incluso sin filas de bloques) y revisión acreditada con `cobertura_bloques = "completa"` (incluida una revisión vacía acreditada con `0` bloques), sin interpretar jamás una consulta sin filas como cobertura completa por defecto. Para proyectar `cobertura.estado = "completa"`, SHALL exigir explícitamente `inventario_id` y `universo_id` en el testigo y que el inventario, universo y afirmación `cobertura` compartan exactamente la misma identidad (`recurso_id`), fecha, `revision`, `fuente_id`, `emisor_id`, corte y `concesion_id` con `habilita_inventario_bloques = 1`; si `cobertura_bloques = "completa"` carece de autorización de inventario en esa concesión, SHALL degradar `configuracion` a `desconocida (sin-acreditacion)`. Con `>1` revisiones SHALL emitir siempre `configuracion: contradictoria` sin seleccionar ninguna.

#### Scenario: Distinción entre revisión inexistente, revisión vacía sin respaldo, parcial y completa sin respaldo suficiente

- **WHEN** se evalúan separadamente: (a) `0` revisiones en `demo_configuraciones_cancha`, (b) `1` revisión sin bloques y sin testigo, (c) `1` revisión sin bloques con testigo válido `cobertura_bloques = "parcial"`, y (d) `1` revisión (con o sin bloques) cuyo testigo declara `cobertura_bloques = "completa"` pero su concesión tiene `habilita_inventario_bloques = 0`
- **THEN** en (a) `configuracion` es `desconocida (ausente)` y en (b) y (d) es `desconocida (sin-acreditacion)`, devolviendo `consultarDisponibilidadCancha` `no-determinable` (`configuracion-desconocida`, Etapa 5) incluso si `revisionSeleccionada` difiere; mientras que en (c) `configuracion` es `conocida` con `bloques: []` y `cobertura: "parcial"`, devolviendo `no-determinable` (`seleccion-desactualizada`, Etapa 6) si `revisionSeleccionada` difiere y `no-determinable` (`configuracion-desconocida`, Etapa 8 rama no completa) cuando `revisionSeleccionada` coincide; ninguna variante acredita cobertura completa ni permite obtener `compatible-segun-evidencia`

#### Scenario: Múltiples revisiones con testigo en una de ellas

- **WHEN** una cancha acreditada tiene dos revisiones `r1` y `r2` para la misma fecha civil y existe un testigo sintético completo registrado para `r1`
- **THEN** el adaptador no selecciona `r1`, emite `configuracion: { estado: "contradictoria", referencias: ["r1", "r2"] }` y `consultarDisponibilidadCancha` devuelve `no-determinable` (`evidencia-contradictoria`)

#### Scenario: Selección desactualizada, extremos distintos y bloque coincidente incluido cruce de medianoche

- **WHEN** corte, identidad de cancha y revisión única (incluido un bloque que cruza medianoche `23:00–01:00` con ámbito y vigencia suficientes hasta el día siguiente) están acreditados sintéticamente en SQLite con `espacial` y `ocupaciones` en `desconocida (no-inicializada)`
- **THEN** con `revisionSeleccionada` distinta devuelve `no-determinable` (`seleccion-desactualizada`, Etapa 6); con misma revisión y extremos distintos devuelve `entrada-invalida` (`seleccion-no-corresponde-al-bloque`, Etapa 9); con extremos exactos devuelve `no-determinable` (`cobertura-de-ocupaciones-insuficiente`, Etapa 10); y si el `bloqueId` no figura incluso en una revisión vacía con `cobertura_bloques = "completa"` válida, devuelve `no-determinable` (`configuracion-desconocida`, Etapa 8) sin emitir `impedido` ni `compatible-segun-evidencia`

### Requirement: Coherencia transaccional real en SQLite y degradación obligatoria ante lectura externa

En su vía principal directa sobre `DatabaseSync`, el adaptador SHALL ejecutar todas las lecturas de corte, concesiones, identidad, configuración, bloques y testigos de forma síncrona dentro de una única transacción de lectura SQLite (`BEGIN DEFERRED` cerrada siempre con `ROLLBACK` en `finally`), cuya instantánea queda fijada en el primer `SELECT` ejecutado dentro de la transacción y aísla los `SELECT` siguientes frente a escrituras concurrentes de otras conexiones sin depender de `PRAGMA data_version` dentro de la instantánea. En la vía opcional con `PuertoLecturaBloquesCancha` externo, el adaptador SHALL comprobar `PRAGMA data_version` y `total_changes()` (antes del puerto externo y al fijar la instantánea de metadatos) y contrastar existencia del recurso, identidad (`recursoId`), modalidad (`cancha` frente a `otra`), `fecha` y conjunto de `revisiones` (y bloques si es única) entre ambas lecturas; no SHALL interpretar `data_version` sin cambios como prueba de instantánea común, degradando siempre a evidencia no acreditada (`coherencia: "no-acreditada"` con causa `"cambio-detectado"`, `"revisiones-incompatibles"` o `"cobertura-de-revisiones-insuficiente"` según corresponda).

#### Scenario: Aislamiento de instantánea en WAL y degradación de la vía opcional con puerto externo

- **WHEN** en un archivo SQLite real en modo `WAL` la vía directa fija la instantánea en el primer `SELECT` mientras una segunda conexión confirma un cambio concurrente antes de los `SELECT` restantes; y en variantes separadas de la vía opcional con puerto externo: (a) otra conexión confirma un cambio entre ambas lecturas (`data_version` cambia), (b) el puerto externo entrega revisiones o estado discordantes con `db` sin cambio de `data_version`, y (c) el puerto externo coincide con `db` sin cambio de `data_version`
- **THEN** la vía directa completa todos sus `SELECT` observando íntegramente la instantánea previa y cierra con `ROLLBACK` sin escrituras; mientras que las tres variantes de la vía externa degradan a `coherencia: "no-acreditada"` con causas respectivas `"cambio-detectado"`, `"revisiones-incompatibles"` y `"cobertura-de-revisiones-insuficiente"`, devolviendo `consultarDisponibilidadCancha` `no-determinable` (`vision-no-coherente`)
