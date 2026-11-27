# Design

## Context

- **G7-F9** ([evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts), [consultar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts)) exige superar en orden estricto D4 (corte y visión acreditados, Etapa 2), identidad acreditada (Etapa 3), modalidad (Etapa 4) y configuración acreditada (Etapas 5–9) antes de alcanzar espacio y ocupaciones (Etapa 10+).
- **G7-F10** ([consultar-bloques-configurados-cancha.ts](../../../backend/src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.ts), [repositorio-bloques-configurados-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.ts)) lee `demo_recursos_establecimiento` (PK `(recurso_id)`), `demo_configuraciones_cancha` (PK `(recurso_id, fecha_inicio, revision)`) y `demo_bloques_configurados_cancha` (PK `(recurso_id, fecha_inicio, revision, bloque_id)`), pero su puerto omite `establecimiento_id` y colapsa otras modalidades en `"otra"`.
- **G7-F11** ([adaptador-evidencias-bloques-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/adaptador-evidencias-bloques-cancha-sql.ts)) se detiene en Etapa 2 (`vision-no-coherente`) por carecer de corte y concesiones sintéticas.

## Goals / Non-Goals

- **Goals:**
  - Recuperar identidad completa (`recurso_id`, `establecimiento_id`, `modalidad`) desde `demo_recursos_establecimiento` sin modificar el contrato de G7-F10.
  - Definir cinco tablas SQLite aditivas mínimas y normalizadas para metadatos sintéticos (corte, versiones, concesiones y testigos de identidad/configuración) con integridad referencial verificada frente a las claves primarias existentes.
  - Precisar el comportamiento real de `BEGIN DEFERRED`, la fijación de instantánea SQLite, `ROLLBACK` y el alcance real de `PRAGMA data_version`.
- **Non-Goals:**
  - No crear tablas de ocupaciones, compromisos externos, restricciones operativas ni unidades espaciales.
  - No modificar contratos ni código de G7-F9, G7-F10, G7-F11 ni las specs principales.
  - No resolver PC-04, P04-05, PC-05, PC-11, RF13 ni ADR-012.

## 1. Coherencia transaccional real en SQLite (`node:sqlite` / `DatabaseSync`)

La revisión empírica del motor `node:sqlite` (`DatabaseSync`) establece las siguientes garantías y límites exactos, corrigiendo el uso impropio de `PRAGMA data_version` dentro de una instantánea abierta:

1. **Cuándo se fija la instantánea de lectura:**
   - `BEGIN DEFERRED` por sí sola no adquiere bloqueos ni fija instantánea al ejecutarse.
   - **La instantánea se fija exactamente al ejecutar la primera sentencia de lectura (`SELECT` o `PRAGMA` que lea páginas de la base)** dentro de la transacción y se mantiene fija para todos los `SELECT` subsiguientes de esa conexión hasta `ROLLBACK` (o `COMMIT`).
   - Terminar siempre en `finally { db.exec("ROLLBACK"); }` libera la marca/bloqueo de lectura y garantiza que ninguna escritura accidental pueda confirmarse. Si `db` ya tenía una transacción abierta previamente, `BEGIN DEFERRED` lanza error y el repositorio devuelve `fallo-tecnico` (`lectura-fallida`) sin cerrar una transacción ajena.
2. **Comportamiento ante escrituras concurrentes desde otra conexión:**
   - **Modo `journal_mode = DELETE` (por defecto en SQLite):** si otra conexión confirma *antes* del primer `SELECT` tras `BEGIN DEFERRED`, el lector fija su instantánea sobre el estado nuevo completo. Una vez ejecutado el primer `SELECT`, la conexión lectora retiene un bloqueo `SHARED` y cualquier intento de `UPDATE`/`INSERT`/`COMMIT` desde otra conexión falla con `SQLITE_BUSY` (`errcode: 5, database is locked`) hasta que el lector ejecute `ROLLBACK`.
   - **Modo `journal_mode = WAL`:** el primer `SELECT` fija una marca de lectura (*end mark*) en el WAL. Otra conexión **sí puede confirmar** transacciones mientras el lector sigue abierto, pero todos los `SELECT` posteriores del lector dentro de esa transacción siguen observando íntegramente la instantánea previa al commit concurrente, sin mezclar filas antiguas y nuevas.
3. **Por qué `PRAGMA data_version` NO cambia dentro de una instantánea fija y cuándo SÍ detecta `cambio-detectado`:**
   - Dentro de una transacción con instantánea ya fijada (p. ej. en `WAL`), `PRAGMA data_version` devuelve el **mismo entero** antes y después de que otra conexión confirme cambios, actualizándose recién después de `ROLLBACK`. Usarlo dentro de la instantánea abierta es inoperante, y compararlo tras `ROLLBACK` invalidaría falsamente una lectura `WAL` que fue 100% consistente.
   - **Diseño corregido en R2:**
     - **Vía directa por defecto (`new RepositorioEvidenciasSinteticasCanchaSql(db)`):** ejecuta **todas** las consultas SQLite (corte, versiones, concesiones, identidad, cabeceras/bloques de configuración y testigos) de forma **síncrona y consecutiva** dentro de `BEGIN DEFERRED ... ROLLBACK`, sin `await` intermedios, y entrega las filas ya capturadas en esa instantánea a un adaptador en memoria para `consultarBloquesConfiguradosCancha` (reutilizando todas las validaciones de G7-F10 sobre la misma instantánea). Aquí SQLite garantiza que no hay mezcla entre tablas; si una escritura previa desfasó `demo_configuraciones_cancha` respecto del manifiesto del corte, G7-F9 devuelve `vision-no-coherente` por desfase de versión en el corte.
     - **Vía con puerto externo opcional (`new RepositorioEvidenciasSinteticasCanchaSql(db, puertoBloquesExterno)`):** como `await puertoBloquesExterno.leer(...)` ocurre fuera de la transacción síncrona de `db`, esta vía **no dispone de una instantánea común ni de un protocolo de versiones compartido** (conforme a D4 de G7-F9: coincidencias aisladas de revisión o `PRAGMA data_version` sin cambios no prueban una instantánea común, máxime cuando `data_version` solo detecta commits de *otras* conexiones). Por tanto, el repositorio:
       1. Lee `dvAntes = PRAGMA data_version` y `tcAntes = SELECT total_changes()` fuera de transacción antes del `await` externo, valida la respuesta externa mediante `consultarBloquesConfiguradosCancha` y abre `BEGIN DEFERRED ... ROLLBACK` en `db` comparando `dvInstantanea` / `tcInstantanea` y contrastando existencia del recurso, identidad (`recursoId`), modalidad (`cancha` frente a `otra`), `fecha` y conjunto de `revisiones` (y bloques si es única) contra lo leído en `db`.
       2. Si `dvInstantanea !== dvAntes` o `tcInstantanea !== tcAntes`, emite `coherencia: { estado: "no-acreditada", causa: "cambio-detectado" }`.
       3. Si no hubo cambio de contadores pero discrepan identidad, recurso, modalidad, fecha, revisiones o bloques entre el puerto externo y `db`, emite `coherencia: { estado: "no-acreditada", causa: "revisiones-incompatibles" }`.
       4. Aun cuando los contadores no cambien y los datos observados coincidan, **degrada siempre a evidencia no acreditada**: `coherencia: { estado: "no-acreditada", causa: "cobertura-de-revisiones-insuficiente" }` y `recurso`/`configuracion` sin respaldos acreditados (`ausente`, `no-inicializada`, `sin-acreditacion` o `contradictoria` según lo observado), devolviendo `consultarDisponibilidadCancha` `no-determinable` (`vision-no-coherente`).
   - **Cómo se probará sin simular garantías irreales:** usando **dos conexiones `DatabaseSync` reales** sobre un archivo SQLite temporal (fuera del repositorio, limpiado en `t.after`): (a) en `WAL`, abriendo la instantánea lectora o intercalando un commit real desde la segunda conexión para verificar tanto el aislamiento de la instantánea fija como la detección real de `cambio-detectado` cuando media lectura externa sin instantánea compartida; y (b) en `DELETE`, verificando el bloqueo `SHARED` (`SQLITE_BUSY`) durante la lectura abierta. Nada de esto acredita ni sustituye **PC-05**.

## 2. Modelo aditivo de cinco tablas e integridad referencial (DDL vs. Código vs. Dominio G7-F9)

Las **cinco tablas siguen plenamente justificadas** porque representan cardinalidades y ciclos de vida distintos: (1) encabezado de corte (`activo = 0/1`), (2) manifiesto `1:N` de versiones por fuente en el corte, (3) concesiones sintéticas reutilizables entre identidad/configuración/inventario, (4) testigo `1:1` opcional de identidad por `recurso_id` (indispensable para que recursos sin configuración de cancha como `karaoke_box` acrediten identidad y alcancen `fuera-de-alcance` en Etapa 4) y (5) testigo `1:1` opcional de configuración por `(recurso_id, fecha_inicio, revision)`.

### Contraste de claves primarias existentes y claves foráneas propuestas

| Tabla origen propuesta | Clave primaria / única propia | Clave foránea propuesta (`ON DELETE RESTRICT`) | Clave primaria destino verificada |
|---|---|---|---|
| `demo_cortes_sinteticos_cancha` | `PK (corte_id)` + índice único parcial `(activo) WHERE activo = 1` | — | — |
| `demo_versiones_corte_sintetico_cancha` | `PK (corte_id, fuente_id)` | `FK (corte_id)` | `demo_cortes_sinteticos_cancha(corte_id)` (`PK`) |
| `demo_concesiones_sinteticas_cancha` | `PK (concesion_id)` | `FK (recurso_id)` | `demo_recursos_establecimiento(recurso_id)` (`PK`) |
| `demo_testigos_identidad_sinteticos` | `PK (recurso_id)`, `UNIQUE (hecho_id)` | `FK (recurso_id)` y `FK (concesion_id)` | `demo_recursos_establecimiento(recurso_id)` (`PK`) y `demo_concesiones_sinteticas_cancha(concesion_id)` (`PK`) |
| `demo_testigos_configuracion_sinteticos` | `PK (recurso_id, fecha_inicio, revision)`, `UNIQUE (hecho_id)`, `UNIQUE (inventario_id)`, `UNIQUE (universo_id)` | `FK (recurso_id, fecha_inicio, revision)` y `FK (concesion_id)` | `demo_configuraciones_cancha(recurso_id, fecha_inicio, revision)` (`PK` compuesta en G7-F10) y `demo_concesiones_sinteticas_cancha(concesion_id)` (`PK`) |

> **Corrección clave R1 → R2 en `demo_testigos_configuracion_sinteticos`:** se elimina la columna separada `revision_fuente` de R1. La columna `revision` de la PK compuesta `(recurso_id, fecha_inicio, revision)` es la única revisión usada para el hecho de configuración, el inventario de bloques, el universo y la comparación contra `demo_versiones_corte_sintetico_cancha`, impidiendo por esquema un desfase interno entre la revisión de los bloques en G7-F10 y la revisión declarada por su testigo.

### Separación estricta de invariantes: DDL vs. Código del Adaptador vs. Evaluador G7-F9

| Invariante / Condición | Garantizada por DDL SQLite | Comprobada en Código del Adaptador (`fallo-tecnico` / degradación) | Evaluada por Dominio puro G7-F9 (`no-determinable` / resultado) |
|---|---|---|---|
| Existencia del recurso y de la cabecera `(recurso_id, fecha_inicio, revision)` para todo testigo, y existencia de `corte_id` / `concesion_id` | Sí (`FOREIGN KEY ... ON DELETE RESTRICT` con `PRAGMA foreign_keys = ON`) | Sí, defensa adicional en lectura si la base fue alterada con `foreign_keys = OFF` (`concesion_id` huérfana → `contrato-de-evidencia-invalido`) | — |
| A lo sumo un corte activo (`activo = 1`), unicidad de `(corte_id, fuente_id)` y no vacuidad de strings (`trim`), minutos `0..1439` y orden `fin > inicio` | Sí (`UNIQUE WHERE activo = 1`, `PK`, `CHECK`) | Sí, validación estructural de tipos y formato al hidratar | — |
| Calendario gregoriano real en vigencias y ámbitos (p. ej. rechazar `2025-02-29` que supera `GLOB`) | No (`GLOB` solo valida dígitos) | **Sí (`esFechaCivilValida` / `evaluarPeriodo` → `contrato-de-evidencia-invalido`)** | — |
| Unicidad cruzada entre tablas de `hecho_id` (identidad vs. configuración vs. `inventario_id`) y de `ref` / `evidenciaId` | Solo intra-tabla (`UNIQUE` por tabla y `CHECK inventario_id <> hecho_id` en configuración) | **Sí, conjunto global de IDs antes de emitir paquete (`contrato-de-evidencia-invalido` ante colisión entre tablas)** | También detectada como `evidencia-contradictoria` en G7-F9 |
| Mapeo explícito de `modalidad` (`gras_sintetico` → `cancha`; `karaoke_box`/`karaoke` → `karaoke`; `salon`; `recreo`) | No (`modalidad` es texto abierto en `demo_recursos_establecimiento`) | **Sí (literal no reconocido con testigo → `contrato-de-evidencia-invalido`; sin testigo → `sin-acreditacion`)** | Etapa 4 emite `fuera-de-alcance` si `modalidad !== "cancha"` |
| Corte retirado (`activo = 0`) o corte activo sin `(fuente_control_id, revision_control)` válida en `demo_versiones_corte_sintetico_cancha` | Permitido en DDL para representar cortes históricos/incompletos | **Sí: emite `coherencia: "no-acreditada"` (`cobertura-de-revisiones-insuficiente` o `revisiones-incompatibles`)** | Etapa 2 devuelve `no-determinable` (`vision-no-coherente`) |
| Testigo cuya concesión pertenece a **otro `recurso_id`**, otro `emisor_id`, otra `fuente_id` o `revision`, o está `retirada` | Permitido en DDL (la FK a `concesion_id` solo exige existencia, permitiendo casos negativos reales en SQLite) | Traslada fielmente el hecho y la concesión con sus ámbitos/atributos reales (y exige `habilita_inventario_bloques = 1` para cobertura completa; ver §3) | **Etapas 3 y 5 (`verificarRespaldo`) rechazan y devuelven `recurso-sin-acreditar` o `configuracion-desconocida`** |
| Testigo o concesión cuya `(fuente_id, revision)` no figura o difiere en `demo_versiones_corte_sintetico_cancha` | Permitido en DDL (desacopla evolución de fuentes frente a cortes) | Traslada fielmente las versiones observadas y el manifiesto del corte | **Etapas 3, 5 y 8 (`esVersionValidaEnCorte`) devuelven `vision-no-coherente`** |
| Vigencia `retirado` o intervalo de vigencia/ámbito que no cubre el bloque seleccionado (incluido cruce de medianoche) | Permitido en DDL (siempre que `vigencia_fin > vigencia_inicio`) | Valida que `ambito` de configuración inicie en `(fecha_inicio, 00:00)` y cubra los bloques o traslada los intervalos válidos | **Etapas 3 y 5 devuelven `evidencia-contradictoria` (`retirado` o ámbito corto de configuración) o insuficiencia** |

## 3. Semántica estricta de `cobertura_bloques = "completa"`

1. **Significado en el entorno sintético:** declara explícitamente que el conjunto de filas en `demo_bloques_configurados_cancha` para `(recurso_id, fecha_inicio, revision)` constituye la proyección exhaustiva (`proyeccion-exhaustiva`) del universo sintético aplicable de bloques de esa cancha, fecha civil y revisión, sin afirmar autenticidad ni completitud operativa real.
2. **Prohibición de inferir cobertura completa desde una consulta vacía:**
   - `0` filas en `demo_configuraciones_cancha` → **revisión inexistente** (`configuracion: desconocida (ausente)`).
   - `1` fila en `demo_configuraciones_cancha` (con `0` o `N` bloques) **sin** fila en `demo_testigos_configuracion_sinteticos` → **sin acreditación** (`configuracion: desconocida (sin-acreditacion)`).
   - `1` fila en `demo_configuraciones_cancha` (con `0` o `N` bloques) y testigo con `cobertura_bloques = 'parcial'` (donde DDL exige `inventario_id IS NULL AND universo_id IS NULL`) → **lectura parcial acreditada** (`cobertura: { estado: "parcial", faltantes: [{ faltanteId, clase: "configuracion", delimitacion: { estado: "desconocida" } }] }`).
   - `1` fila en `demo_configuraciones_cancha` con `0` filas de detalle y testigo válido con `cobertura_bloques = 'completa'` → **revisión vacía acreditada** (`bloques: []`, `universo.miembros: []`, `inventario.miembros: []`, `cobertura: { estado: "completa", fundamentoRef }`).
3. **Pertenencia obligatoria a la misma identidad, revisión, fuente, corte y concesión autorizada:**
   - En DDL: `CHECK ((cobertura_bloques = 'completa' AND inventario_id IS NOT NULL AND universo_id IS NOT NULL AND inventario_id <> hecho_id) OR (cobertura_bloques = 'parcial' AND inventario_id IS NULL AND universo_id IS NULL))`.
   - En código: cuando `cobertura_bloques = 'completa'`, el `UniversoSintetico` (`universo_id`), el `HechoSintetico` de clase `"inventario"` (`inventario_id`) y la afirmación `cobertura` con su `respaldoInventario` se emiten usando **exactamente** el mismo `recurso_id`, `fecha_inicio`, `revision`, `fuente_id`, `emisor_id`, `conjunto_id`/`vision_id` del corte activo y la misma `concesion_id` del testigo de configuración.
   - **Guarda contra cobertura completa sin respaldo suficiente:** si el testigo declara `cobertura_bloques = 'completa'`, pero la concesión referenciada tiene `habilita_inventario_bloques = 0` (aunque tenga `habilita_configuracion = 1`), el adaptador **no** proyecta `configuracion: conocida` con cobertura completa sin permiso de inventario, sino que degrada `configuracion` a `{ estado: "desconocida", causa: "sin-acreditacion" }` (impidiendo que incluso cuando el bloque `b1` exista se acepte una configuración cuya declaración de completitud carece de concesión de inventario). Si la concesión pertenece a otro recurso/fuente/revisión/emisor, está `retirada` o fuera del corte, tanto Etapa 5 como Etapa 8 de G7-F9 la rechazan.

## 4. Mapa de avance por etapas de G7-F9 y resultados posibles

Se conserva íntegro el mapa de precedencia:
- **Alcanzables legítimamente:** `entrada-invalida` intrínseca (Etapa 1), `no-determinable` (`vision-no-coherente`, Etapa 2; `recurso-sin-acreditar`, Etapa 3; `configuracion-desconocida` / `evidencia-contradictoria`, Etapa 5), **`fuera-de-alcance` (`modalidad-no-incluida`, Etapa 4)**, **`no-determinable` (`seleccion-desactualizada`, Etapa 6)**, **`entrada-invalida` (`seleccion-no-corresponde-al-bloque`, Etapa 9)** y **`no-determinable` (`cobertura-de-ocupaciones-insuficiente`, Etapa 10 línea 1577)**.
- **No alcanzables en G7-F12 (por precedencia D5 al permanecer `ocupaciones` y `espacial` en `no-inicializada`):** `impedido` (`bloque-no-configurado` en Etapa 8 devuelve `configuracion-desconocida` por líneas 1530–1538, incluso para revisión vacía acreditada con `cobertura_bloques = 'completa'`), `impedido` (`uso-incompatible`), `evidencia-espacial-insuficiente` aislada (línea 1791) y `compatible-segun-evidencia`.

## 5. Archivos definitivos para futuro Apply

1. `backend/src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.ts`
2. `backend/test/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.test.ts`
3. `backend/tsconfig.json` (solo las dos entradas anteriores)

## Risks / Trade-offs & Open Questions

- **Aislamiento de demo:** SQLite, las cinco tablas sintéticas y la lectura `BEGIN DEFERRED ... ROLLBACK` pertenecen exclusivamente a la demo local (`naturaleza: "sintetica"`). No seleccionan motor relacional definitivo ni acreditan disponibilidad real.
- **Pendientes intactos:** **PC-04**, **P04-05**, **PC-05**, **PC-11**, **RF13** y **ADR-012** permanecen abiertos sin bloqueos para este alcance.
