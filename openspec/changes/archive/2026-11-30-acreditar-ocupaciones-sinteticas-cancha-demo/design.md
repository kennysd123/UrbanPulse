# Design

## Context

**Estado: `Propose R3` conciliado tras el cierre, sincronización y archivo formal de `BLQ-2` (`URBANPULSE — G7-F13-PROPOSE-R3-DOCUMENT-UPDATE-01`).** Véase [proposal.md](proposal.md) para el alcance y exclusiones, [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md) para el delta normativo y [approval.md](approval.md) para el historial completo R1 → R2 → registro `BLQ-2` → `Propose R3`. El micro-change previo [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/proposal.md) ya fue implementado y verificado (`5d812aad4419a6660aa52d44b9a03ee65dd63d62`), cerrado con aprobación humana (`6edda707d6388e12f25243e4bc682bb41c390fe7`), sincronizado en `D4`/`D5` (`bef2b80eba30058de820cae8f8f90f666335e4ef`) y archivado formalmente (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`). **`Apply` de G7-F13 permanece no autorizado hasta contar con aprobación humana explícita de `Propose R3` y autorización independiente de `Apply`.**

Hechos técnicos y decisiones vigentes que rigen este diseño:
- Contratos y aplicación de [G7-F9](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md): [contrato-evaluacion-cancha.ts](../../../backend/src/disponibilidad/dominio/contrato-evaluacion-cancha.ts) y [consultar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts) permanecen **inmutables byte a byte**; [evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts) y [evaluar-disponibilidad-cancha.test.ts](../../../backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts) también permanecen **inmutables en G7-F13**, tras haber recibido únicamente el ajuste puntual `BLQ-2 R2/R3` cerrado y archivado en [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/design.md) (excepción estrictamente acotada a `DH-G7-F13-01`).
- Artefactos previos inmutables byte a byte (`DH-G7-F13-01`): [consultar-bloques-configurados-cancha.ts](../../../backend/src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.ts) ([G7-F10](../../specs/consulta-interna-bloques-configurados-cancha/spec.md)), [G7-F11](../../specs/integracion-bloques-evaluador-cancha/spec.md) y [repositorio-evidencias-sinteticas-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.ts) ([G7-F12](../../specs/acreditacion-sintetica-identidad-configuracion-cancha/spec.md)).
- En `demo_concesiones_sinteticas_cancha` de G7-F12 (líneas `62–79`), el `CHECK` solo admite capacidades de identidad, configuración e inventario de bloques, por lo que las concesiones de ocupaciones (`"efecto"` e `"inventario"` de ocupaciones) requieren tabla aditiva propia.
- Con [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/design.md) ya implementado, sincronizado y archivado, `evaluarDisponibilidadCancha` protege directamente las Etapas 8 (`líneas 1737–1843`, aplicando la **opción A de `D5`** en `líneas 1753–1771` para acreditar primero el inventario de bloques antes del diagnóstico de ocupaciones) y 10 (`líneas 1963–1975`) frente a incoherencias de corte (`vision-no-coherente`) y contradicciones pertinentes de respaldo (`evidencia-contradictoria`) en `ocupaciones.respaldo` y `ocupaciones.contenido.cobertura[clase]` (`completa`/`no-aplicable`), mientras que G7-F13 mantiene fijo `espacial: { estado: "desconocida", causa: "no-inicializada" }` (`!espacioValido === true` en Etapa 12, línea `2012`) y garantiza en Infraestructura las guardas previas `P1` (`DH-G7-F13-03`) sobre autoridad, vigencia y proyección exhaustiva de miembros en SQLite sin duplicar la máquina de etapas de Dominio (`ADR-002`).

## Goals / Non-Goals

- **Goals:**
  - Especificar `RepositorioOcupacionesSinteticasCanchaSql` y `DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO` (cuatro tablas aditivas), las guardas previas `P1` (`DH-G7-F13-03`), la separación cuatripartita `P2` integrada con la resolución definitiva `BLQ-2 R3`, la reconstrucción temporal `D-1` / `D` / `D+1` (`P4`) y la propagación transaccional en cuatro fases.
  - Conservar la trazabilidad íntegra de la auditoría de diez casos mixtos que fundamentó la elección humana de `BLQ-2` y el rechazo de `BLQ-1`, junto con el cierre archivado de [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/proposal.md).
- **Non-Goals:**
  - No modificar en este change `evaluar-disponibilidad-cancha.ts` (responsabilidad exclusiva del micro-change previo).
  - No diseñar ni persistir `unidadesUso`, relaciones espaciales `B4` ni testigos `limite-faltante` acotados (`DH-G7-F13-02`).
  - No emitir jamás `compatible-segun-evidencia` ni implementar reservas, pagos, retenciones, cancelaciones (`RF13`), endpoints HTTP o políticas operativas reales.

## Decisions

### 1. Frontera modular y reglas exactas de propagación de fallos transaccionales (`DH-G7-F13-01` con excepción limitada `BLQ-2`)

- **Módulo aditivo en G7-F13:** `backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts`, reutilizando en solo lectura `demo_recursos_establecimiento`, `demo_configuraciones_cancha`, `demo_bloques_configurados_cancha` y `DDL_ACREDITACION_SINTETICA_CANCHA_DEMO` (G7-F12), y añadiendo `DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO`.
- **Propagación transaccional verificable (cuatro fases en vía SQLite directa):**
  1. **Apertura fuera del `try`:** `this.db.exec("BEGIN DEFERRED")` se ejecuta antes de abrir `try/finally`. Si falla (p. ej. transacción ajena previamente abierta en la misma conexión o conexión cerrada), lanza excepción **sin ejecutar `ROLLBACK`**, preservando intacta la transacción ajena, y `obtener` devuelve `{ tipo: "fallo-tecnico", causa: "lectura-fallida" }`.
  2. **Fijación de instantánea y lecturas síncronas consecutivas:** el primer `SELECT` (`SELECT_CORTE_ACTIVO`) fija la instantánea de lectura en SQLite (`WAL` aísla de `COMMIT` concurrentes posteriores; `DELETE` retiene bloqueo `SHARED` provocando `SQLITE_BUSY` a escritores concurrentes hasta el `ROLLBACK`). A continuación, sin ningún `await` intermedio, se leen determinísticamente (`COLLATE BINARY ASC`) `versiones_corte`, `recurso_y_bloques`, `testigo_identidad`, `testigo_configuracion`, `contenedor_ocupaciones`, `coberturas_ocupacion`, `efectos_ocupacion`, `concesiones_base` y `concesiones_ocupacion`.
  3. **Error en lectura intermedia (`huboErrorLectura = true`):** el `catch` marca `huboErrorLectura = true` y relanza la excepción primaria; en `finally`, `this.db.exec("ROLLBACK")` se envuelve en un `try/catch` secundario que libera el bloqueo si la transacción seguía activa sin permitir que un fallo secundario del `ROLLBACK` pise el error primario; el método externo traduce el error en `{ tipo: "fallo-tecnico", causa: "lectura-fallida" }` sin construir `PaqueteEvidencias`.
  4. **Fallo en cierre `ROLLBACK` tras lecturas sin error (`huboErrorLectura === false`):** en `finally`, `this.db.exec("ROLLBACK")` se ejecuta **sin silenciar errores**. Si `ROLLBACK` lanza excepción (p. ej. cierre prematuro de la transacción durante la captura), se propaga al exterior devolviendo `{ tipo: "fallo-tecnico", causa: "lectura-fallida" }` e impidiendo devolver evidencia acreditada o degradada sin cierre transaccional acreditado.
- **Vía opcional con `puertoBloquesExterno`:** conserva idéntico contrato a G7-F12 (lectura previa de `PRAGMA data_version` y `total_changes()`, invocación del puerto externo, instantánea `BEGIN DEFERRED ... ROLLBACK` posterior y emisión obligatoria de `coherencia: { estado: "no-acreditada", causa }` con `cambio-detectado`, `revisiones-incompatibles` o `cobertura-de-revisiones-insuficiente`).

### 2. Resolución endurecida de `P3` — Modelo físico revisado en R2 y correspondencia exacta con `PaqueteEvidencias`

#### Corrección documental aplicada en R2 sobre `demo_contenedor_ocupaciones_sinteticas_cancha`

Al auditar el **Caso 8** (*«Desfase del contenedor + discrepancia de una cobertura»*) y `H5.4` ([evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts#L2021-L2068), más `diagnosticarAnomaliasDeOcupaciones` en [líneas 1663–1693](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts#L1663-L1693), y [evaluar-disponibilidad-cancha.test.ts](../../../backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts#L4617-L4651)), se incorporaron a `demo_contenedor_ocupaciones_sinteticas_cancha` (obligatorias cuando `estado_contenedor = 'conocida'` y `NULL` en `'desconocida'`/`'contradictoria'`) las cuatro columnas propias del respaldo exterior: `inventario_respaldo_id`, `fuente_id`, `revision` y `concesion_id` (`FOREIGN KEY (concesion_id) -> demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT`), conservando cuatro tablas aditivas.

#### Demostración constructiva de suficiencia (campo a campo sobre los contratos de G7-F9)

1. **`demo_concesiones_ocupacion_sinteticas_cancha` → `ConcesionSintetica<EntradaPeriodo>`:** reconstruye `concesionId`, `emisorId`, `fuenteId`, `revision`, `clases` (subconjunto no vacío de `["efecto", "inventario"]`), `ambito` y `estado` (`"habilitada" | "retirada"`), soportando tanto `entrada.recursoId` (`cancha-1`) como recursos relacionados (`cancha-2`).
2. **`demo_contenedor_ocupaciones_sinteticas_cancha` → `paquete.ocupaciones` y su `respaldo` exterior (`H5.4`):**
   - `0` filas → `{ estado: "desconocida", causa: "no-inicializada" }`.
   - `>1` filas para `(recurso_id, fecha_consulta)` → contradicción semántica (`ocupaciones: { estado: "contradictoria", referencias }`).
   - `1` fila `'desconocida'` → `{ estado: "desconocida", causa: causa_desconocida }`.
   - `1` fila `'contradictoria'` → `{ estado: "contradictoria", referencias }` sobre `ambitoSeleccion`.
   - `1` fila `'conocida'` → `ocupaciones.ambito` sobre `[D + ambito_inicio_minuto, ambito_fecha_fin + ambito_fin_minuto)` y `ocupaciones.respaldo` (`ev:ocupaciones:contenedor:${contenedor_id}`, `hechoId: inventario_respaldo_id`, `fuenteId: fuente_id`, `revision`) con sus tres `ReferenciaResuelta` propias (`proyeccion-exhaustiva`, `acreditacion -> concesion_id`, `vigencia -> inventario_respaldo_id`).
3. **`demo_coberturas_ocupacion_sinteticas_cancha` → `ocupaciones.contenido.cobertura[clase]`, `UniversoSintetico`, `HechoSintetico(inventario)` y afirmación `cobertura` (`B1.5`, `B3`):**
   - `0` filas → `{ estado: "no-inicializada" }`; `>1` filas → contradicción semántica; `'no-inicializada'`/`'desconocida'` → estado homónimo; `'parcial'` (`DH-G7-F13-02`) → `{ estado: "parcial", faltantes: [{ faltanteId, clase, delimitacion: { estado: "desconocida" } }] }`; `'completa'` o `'no-aplicable'` → emite `UniversoSintetico`, `HechoSintetico` (`clase: "inventario"`), `Respaldo` `ev:ocupaciones:cobertura:${cobertura_id}` con sus tres referencias y la afirmación `ReferenciaResuelta` (`clase: "cobertura"`).
4. **`demo_efectos_ocupacion_sinteticas_cancha` → `ocupaciones.contenido.efectos`, `HechoSintetico(efecto)` e `incompatibilidad` (`D3`):** reconstruye `'desconocida'`, `'contradictoria'` y `'conocida'` (`HechoSintetico` de clase `"efecto"`, `ConcesionSintetica`, `Respaldo` con `cruce-mismo-uso` y referencia `incompatibilidad`).
- **Por qué no se añade una quinta tabla hija para miembros de universo/inventario:** una `FK` sobre miembros impediría representar el escenario negativo obligatorio de miembro inexistente/omitido (`R2 F2` / `B3 G`), mientras que las columnas JSON se validan en dos niveles siguiendo [esquema-establecimientos.sql](../../../backend/src/establecimientos/infraestructura/esquema-establecimientos.sql#L20-L23).

```sql
-- Esquema candidato revisado en Propose R2 (no ejecutado en esta fase)
CREATE TABLE IF NOT EXISTS demo_concesiones_ocupacion_sinteticas_cancha (
  concesion_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0),
  emisor_id TEXT NOT NULL CHECK (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0),
  fuente_id TEXT NOT NULL CHECK (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  habilita_efecto INTEGER NOT NULL CHECK (typeof(habilita_efecto) = 'integer' AND habilita_efecto IN (0, 1)),
  habilita_inventario_ocupaciones INTEGER NOT NULL CHECK (typeof(habilita_inventario_ocupaciones) = 'integer' AND habilita_inventario_ocupaciones IN (0, 1)),
  ambito_fecha_inicio TEXT NOT NULL CHECK (ambito_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_inicio_minuto INTEGER NOT NULL CHECK (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439),
  ambito_fecha_fin TEXT NOT NULL CHECK (ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER NOT NULL CHECK (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439),
  estado TEXT NOT NULL CHECK (typeof(estado) = 'text' AND estado IN ('habilitada', 'retirada')),
  CHECK (habilita_efecto = 1 OR habilita_inventario_ocupaciones = 1),
  CHECK (ambito_fecha_fin > ambito_fecha_inicio OR (ambito_fecha_fin = ambito_fecha_inicio AND ambito_fin_minuto > ambito_inicio_minuto)),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_contenedor_ocupaciones_sinteticas_cancha (
  contenedor_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(contenedor_id) = 'text' AND length(trim(contenedor_id)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_consulta TEXT NOT NULL CHECK (fecha_consulta GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  estado_contenedor TEXT NOT NULL CHECK (typeof(estado_contenedor) = 'text' AND estado_contenedor IN ('conocida', 'desconocida', 'contradictoria')),
  clase_respaldo_exterior TEXT CHECK (clase_respaldo_exterior IS NULL OR clase_respaldo_exterior IN ('compromiso-confirmado', 'compromiso-externo', 'restriccion-operativa', 'efecto-de-recurso-relacionado', 'tiempo-operativo')),
  inventario_respaldo_id TEXT CHECK (inventario_respaldo_id IS NULL OR (typeof(inventario_respaldo_id) = 'text' AND length(trim(inventario_respaldo_id)) > 0)),
  fuente_id TEXT CHECK (fuente_id IS NULL OR (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0)),
  revision TEXT CHECK (revision IS NULL OR (typeof(revision) = 'text' AND length(trim(revision)) > 0)),
  concesion_id TEXT CHECK (concesion_id IS NULL OR (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0)),
  ambito_inicio_minuto INTEGER CHECK (ambito_inicio_minuto IS NULL OR (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439)),
  ambito_fecha_fin TEXT CHECK (ambito_fecha_fin IS NULL OR ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER CHECK (ambito_fin_minuto IS NULL OR (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439)),
  causa_desconocida TEXT CHECK (causa_desconocida IS NULL OR causa_desconocida IN ('ausente', 'no-inicializada', 'sin-acreditacion', 'vigencia-no-acreditada')),
  referencias_conflicto_json TEXT CHECK (referencias_conflicto_json IS NULL OR (typeof(referencias_conflicto_json) = 'text' AND json_valid(referencias_conflicto_json))),
  CHECK (
    (estado_contenedor = 'conocida' AND clase_respaldo_exterior IS NOT NULL AND inventario_respaldo_id IS NOT NULL AND fuente_id IS NOT NULL AND revision IS NOT NULL AND concesion_id IS NOT NULL AND ambito_inicio_minuto IS NOT NULL AND ambito_fecha_fin IS NOT NULL AND ambito_fin_minuto IS NOT NULL AND causa_desconocida IS NULL AND referencias_conflicto_json IS NULL AND (ambito_fecha_fin > fecha_consulta OR (ambito_fecha_fin = fecha_consulta AND ambito_fin_minuto > ambito_inicio_minuto))) OR
    (estado_contenedor = 'desconocida' AND causa_desconocida IS NOT NULL AND clase_respaldo_exterior IS NULL AND inventario_respaldo_id IS NULL AND fuente_id IS NULL AND revision IS NULL AND concesion_id IS NULL AND ambito_inicio_minuto IS NULL AND ambito_fecha_fin IS NULL AND ambito_fin_minuto IS NULL AND referencias_conflicto_json IS NULL) OR
    (estado_contenedor = 'contradictoria' AND referencias_conflicto_json IS NOT NULL AND clase_respaldo_exterior IS NULL AND inventario_respaldo_id IS NULL AND fuente_id IS NULL AND revision IS NULL AND concesion_id IS NULL AND ambito_inicio_minuto IS NULL AND ambito_fecha_fin IS NULL AND ambito_fin_minuto IS NULL AND causa_desconocida IS NULL)
  ),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_coberturas_ocupacion_sinteticas_cancha (
  cobertura_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(cobertura_id) = 'text' AND length(trim(cobertura_id)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_consulta TEXT NOT NULL CHECK (fecha_consulta GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  clase_efecto TEXT NOT NULL CHECK (clase_efecto IN ('compromiso-confirmado', 'compromiso-externo', 'restriccion-operativa', 'efecto-de-recurso-relacionado', 'tiempo-operativo')),
  estado_cobertura TEXT NOT NULL CHECK (estado_cobertura IN ('completa', 'no-aplicable', 'parcial', 'desconocida', 'no-inicializada')),
  inventario_id TEXT UNIQUE CHECK (inventario_id IS NULL OR (typeof(inventario_id) = 'text' AND length(trim(inventario_id)) > 0)),
  estado_inventario TEXT CHECK (estado_inventario IS NULL OR estado_inventario IN ('enumerado', 'no-aplicable')),
  universo_id TEXT UNIQUE CHECK (universo_id IS NULL OR (typeof(universo_id) = 'text' AND length(trim(universo_id)) > 0)),
  aplicabilidad_universo TEXT CHECK (aplicabilidad_universo IS NULL OR aplicabilidad_universo IN ('aplica', 'no-aplica')),
  miembros_universo_json TEXT CHECK (miembros_universo_json IS NULL OR (typeof(miembros_universo_json) = 'text' AND json_valid(miembros_universo_json))),
  miembros_inventario_json TEXT CHECK (miembros_inventario_json IS NULL OR (typeof(miembros_inventario_json) = 'text' AND json_valid(miembros_inventario_json))),
  fuente_id TEXT CHECK (fuente_id IS NULL OR (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0)),
  revision TEXT CHECK (revision IS NULL OR (typeof(revision) = 'text' AND length(trim(revision)) > 0)),
  emisor_id TEXT CHECK (emisor_id IS NULL OR (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0)),
  concesion_id TEXT CHECK (concesion_id IS NULL OR (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0)),
  ambito_inicio_minuto INTEGER CHECK (ambito_inicio_minuto IS NULL OR (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439)),
  ambito_fecha_fin TEXT CHECK (ambito_fecha_fin IS NULL OR ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER CHECK (ambito_fin_minuto IS NULL OR (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439)),
  vigencia_estado TEXT CHECK (vigencia_estado IS NULL OR vigencia_estado IN ('vigente', 'retirado')),
  vigencia_fecha_inicio TEXT CHECK (vigencia_fecha_inicio IS NULL OR vigencia_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_inicio_minuto INTEGER CHECK (vigencia_inicio_minuto IS NULL OR (typeof(vigencia_inicio_minuto) = 'integer' AND vigencia_inicio_minuto BETWEEN 0 AND 1439)),
  vigencia_fecha_fin TEXT CHECK (vigencia_fecha_fin IS NULL OR vigencia_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_fin_minuto INTEGER CHECK (vigencia_fin_minuto IS NULL OR (typeof(vigencia_fin_minuto) = 'integer' AND vigencia_fin_minuto BETWEEN 0 AND 1439)),
  faltante_id TEXT UNIQUE CHECK (faltante_id IS NULL OR (typeof(faltante_id) = 'text' AND length(trim(faltante_id)) > 0)),
  CHECK (
    (estado_cobertura IN ('completa', 'no-aplicable') AND inventario_id IS NOT NULL AND estado_inventario IS NOT NULL AND universo_id IS NOT NULL AND aplicabilidad_universo IS NOT NULL AND inventario_id <> universo_id AND miembros_universo_json IS NOT NULL AND miembros_inventario_json IS NOT NULL AND fuente_id IS NOT NULL AND revision IS NOT NULL AND emisor_id IS NOT NULL AND concesion_id IS NOT NULL AND ambito_inicio_minuto IS NOT NULL AND ambito_fecha_fin IS NOT NULL AND ambito_fin_minuto IS NOT NULL AND vigencia_estado IS NOT NULL AND vigencia_fecha_inicio IS NOT NULL AND vigencia_inicio_minuto IS NOT NULL AND vigencia_fecha_fin IS NOT NULL AND vigencia_fin_minuto IS NOT NULL AND faltante_id IS NULL AND (ambito_fecha_fin > fecha_consulta OR (ambito_fecha_fin = fecha_consulta AND ambito_fin_minuto > ambito_inicio_minuto)) AND (vigencia_fecha_fin > vigencia_fecha_inicio OR (vigencia_fecha_fin = vigencia_fecha_inicio AND vigencia_fin_minuto > vigencia_inicio_minuto))) OR
    (estado_cobertura = 'parcial' AND faltante_id IS NOT NULL AND inventario_id IS NULL AND universo_id IS NULL AND concesion_id IS NULL) OR
    (estado_cobertura IN ('desconocida', 'no-inicializada') AND faltante_id IS NULL AND inventario_id IS NULL AND universo_id IS NULL AND concesion_id IS NULL)
  ),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_efectos_ocupacion_sinteticas_cancha (
  registro_efecto_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(registro_efecto_id) = 'text' AND length(trim(registro_efecto_id)) > 0),
  recurso_consultado_id TEXT NOT NULL CHECK (typeof(recurso_consultado_id) = 'text' AND length(trim(recurso_consultado_id)) > 0),
  fecha_consulta TEXT NOT NULL CHECK (fecha_consulta GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  estado_evidencia TEXT NOT NULL CHECK (estado_evidencia IN ('conocida', 'desconocida', 'contradictoria')),
  efecto_id TEXT CHECK (efecto_id IS NULL OR (typeof(efecto_id) = 'text' AND length(trim(efecto_id)) > 0)),
  clase_efecto TEXT CHECK (clase_efecto IS NULL OR clase_efecto IN ('compromiso-confirmado', 'compromiso-externo', 'restriccion-operativa', 'efecto-de-recurso-relacionado', 'tiempo-operativo')),
  recurso_afectado_id TEXT CHECK (recurso_afectado_id IS NULL OR (typeof(recurso_afectado_id) = 'text' AND length(trim(recurso_afectado_id)) > 0)),
  inicio_fecha TEXT CHECK (inicio_fecha IS NULL OR inicio_fecha GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  inicio_minuto INTEGER CHECK (inicio_minuto IS NULL OR (typeof(inicio_minuto) = 'integer' AND inicio_minuto BETWEEN 0 AND 1439)),
  fin_fecha TEXT CHECK (fin_fecha IS NULL OR fin_fecha GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  fin_minuto INTEGER CHECK (fin_minuto IS NULL OR (typeof(fin_minuto) = 'integer' AND fin_minuto BETWEEN 0 AND 1439)),
  hecho_id TEXT UNIQUE CHECK (hecho_id IS NULL OR (typeof(hecho_id) = 'text' AND length(trim(hecho_id)) > 0)),
  fuente_id TEXT CHECK (fuente_id IS NULL OR (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0)),
  revision TEXT CHECK (revision IS NULL OR (typeof(revision) = 'text' AND length(trim(revision)) > 0)),
  emisor_id TEXT CHECK (emisor_id IS NULL OR (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0)),
  concesion_id TEXT CHECK (concesion_id IS NULL OR (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0)),
  ambito_fecha_inicio TEXT CHECK (ambito_fecha_inicio IS NULL OR ambito_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_inicio_minuto INTEGER CHECK (ambito_inicio_minuto IS NULL OR (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439)),
  ambito_fecha_fin TEXT CHECK (ambito_fecha_fin IS NULL OR ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER CHECK (ambito_fin_minuto IS NULL OR (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439)),
  vigencia_estado TEXT CHECK (vigencia_estado IS NULL OR vigencia_estado IN ('vigente', 'retirado')),
  vigencia_fecha_inicio TEXT CHECK (vigencia_fecha_inicio IS NULL OR vigencia_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_inicio_minuto INTEGER CHECK (vigencia_inicio_minuto IS NULL OR (typeof(vigencia_inicio_minuto) = 'integer' AND vigencia_inicio_minuto BETWEEN 0 AND 1439)),
  vigencia_fecha_fin TEXT CHECK (vigencia_fecha_fin IS NULL OR vigencia_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_fin_minuto INTEGER CHECK (vigencia_fin_minuto IS NULL OR (typeof(vigencia_fin_minuto) = 'integer' AND vigencia_fin_minuto BETWEEN 0 AND 1439)),
  causa_desconocida TEXT CHECK (causa_desconocida IS NULL OR causa_desconocida IN ('ausente', 'no-inicializada', 'sin-acreditacion', 'vigencia-no-acreditada')),
  referencias_conflicto_json TEXT CHECK (referencias_conflicto_json IS NULL OR (typeof(referencias_conflicto_json) = 'text' AND json_valid(referencias_conflicto_json))),
  CHECK (
    (estado_evidencia = 'conocida' AND efecto_id IS NOT NULL AND clase_efecto IS NOT NULL AND recurso_afectado_id IS NOT NULL AND inicio_fecha IS NOT NULL AND inicio_minuto IS NOT NULL AND fin_fecha IS NOT NULL AND fin_minuto IS NOT NULL AND hecho_id IS NOT NULL AND fuente_id IS NOT NULL AND revision IS NOT NULL AND emisor_id IS NOT NULL AND concesion_id IS NOT NULL AND ambito_fecha_inicio IS NOT NULL AND ambito_inicio_minuto IS NOT NULL AND ambito_fecha_fin IS NOT NULL AND ambito_fin_minuto IS NOT NULL AND vigencia_estado IS NOT NULL AND vigencia_fecha_inicio IS NOT NULL AND vigencia_inicio_minuto IS NOT NULL AND vigencia_fecha_fin IS NOT NULL AND vigencia_fin_minuto IS NOT NULL AND causa_desconocida IS NULL AND referencias_conflicto_json IS NULL AND (fin_fecha > inicio_fecha OR (fin_fecha = inicio_fecha AND fin_minuto > inicio_minuto)) AND (ambito_fecha_fin > ambito_fecha_inicio OR (ambito_fecha_fin = ambito_fecha_inicio AND ambito_fin_minuto > ambito_inicio_minuto)) AND (vigencia_fecha_fin > vigencia_fecha_inicio OR (vigencia_fecha_fin = vigencia_fecha_inicio AND vigencia_fin_minuto > vigencia_inicio_minuto))) OR
    (estado_evidencia = 'desconocida' AND causa_desconocida IS NOT NULL AND efecto_id IS NULL AND hecho_id IS NULL AND concesion_id IS NULL AND referencias_conflicto_json IS NULL) OR
    (estado_evidencia = 'contradictoria' AND referencias_conflicto_json IS NOT NULL AND efecto_id IS NULL AND hecho_id IS NULL AND concesion_id IS NULL AND causa_desconocida IS NULL)
  ),
  FOREIGN KEY (recurso_consultado_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (recurso_afectado_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_demo_contenedor_ocupaciones_recurso_fecha
  ON demo_contenedor_ocupaciones_sinteticas_cancha(recurso_id, fecha_consulta);
CREATE INDEX IF NOT EXISTS idx_demo_coberturas_ocupacion_recurso_fecha_clase
  ON demo_coberturas_ocupacion_sinteticas_cancha(recurso_id, fecha_consulta, clase_efecto);
CREATE INDEX IF NOT EXISTS idx_demo_efectos_ocupacion_consulta
  ON demo_efectos_ocupacion_sinteticas_cancha(recurso_consultado_id, fecha_consulta);
```

### 3. Resolución endurecida de `P1` — Guardas previas, colisiones de IDs y validación JSON (`DH-G7-F13-03` bajo `BLQ-2`)

#### 3.1 Registros globales de colisión de identificadores entre tablas

Antes de emitir cualquier `PaqueteEvidencias`, el repositorio mantiene cinco conjuntos globales disjuntos sobre toda la instantánea (G7-F12 + G7-F13):
- **`idsHechos` (`baseSintetica.hechos`):** `testigoIdentidad.hecho_id`, `testigoConfiguracion.hecho_id`, `testigoConfiguracion.inventario_id`, cada `cobertura.inventario_id` y cada `efecto.hecho_id`. Colisión cruzada → `fallo-tecnico ("contrato-de-evidencia-invalido")`.
- **`idsUniversos` (`baseSintetica.universos`):** `testigoConfiguracion.universo_id` y cada `cobertura.universo_id`, exigiendo `idsHechos ∩ idsUniversos = ∅`; colisión → `contrato-de-evidencia-invalido`.
- **`idsConcesiones`:** `demo_concesiones_sinteticas_cancha.concesion_id` y `demo_concesiones_ocupacion_sinteticas_cancha.concesion_id` disjuntos entre ambas tablas (`idsConcesionesBase ∩ idsConcesionesOcupacion = ∅`; colisión → `contrato-de-evidencia-invalido`).
- **`idsFaltantes`, `idsEvidencias` e `idsReferencias`:** `faltante_id` único entre configuración parcial y coberturas parciales; prefijos disjuntos `ev:*` y `ref:*` verificando no colisión con `referencias_conflicto_json` (`contrato-de-evidencia-invalido` si colisionan).

#### 3.2 Validación en dos niveles de columnas JSON (`miembros_universo_json`, `miembros_inventario_json`, `referencias_conflicto_json`)

1. **Nivel estructural (`contrato-de-evidencia-invalido`):** `typeof raw === "string"`, `JSON.parse(raw)` exitoso, `Array.isArray(parsed)` y cada elemento cumple `typeof x === "string" && x.trim().length > 0` ([consultar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts#L57-L59)); además, en `referencias_conflicto_json` se exige `parsed.length >= 1` (`NoVacia<string>`).
2. **Nivel semántico (`evidencia-contradictoria`):** en `miembros_universo` o `miembros_inventario`, strings repetidos (`new Set(m).size !== m.length`), desigualdad `miembros_universo` vs `miembros_inventario` vs `hechosEfectosConocidosDeClase`, o arreglo no vacío bajo `no-aplicable`/`no-aplica` producen contradicción semántica (`no-determinable: ["evidencia-contradictoria"]`).

#### 3.3 Orden determinista de guardas previas en el repositorio con `BLQ-2 R3` archivado

Con `BLQ-2 R3` implementado, sincronizado en `D4`/`D5` (`bef2b80eba30058de820cae8f8f90f666335e4ef`) y archivado en [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/design.md), el repositorio SQLite **no** toca `paquete.coherencia` ante desfases de ocupaciones ni replica la máquina de etapas de Dominio (`ADR-002`):
1. **Unicidad por `(recurso_id, fecha_consulta, clase_efecto)`:** `0` filas → `no-inicializada`; `>1` filas → `ocupaciones: contradictoria` (`evidencia-contradictoria`).
2. **Integridad estructural, gregoriana, JSON Nivel 1, colisiones de IDs y existencia FK de `concesion_id`:** incumplimiento → `fallo-tecnico ("contrato-de-evidencia-invalido")`.
3. **Concordancia de proyección SQLite (`DH-G7-F13-03`):** duplicados internos o desacuerdo entre `miembros_universo`, `miembros_inventario` y `hechosEfectosConocidosDeClase`, discordancia entre `estado_cobertura`, `aplicabilidad_universo` y `estado_inventario`, `ambito` corto o `vigencia_estado = 'retirado'` → contradicción semántica (`evidencia-contradictoria`, evaluada por Dominio en Etapas 8 y 10 tras las guardas previas de cada etapa).
4. **Coherencia con el corte activo (`D4`/`D5` bajo `BLQ-2 R3`):** si `(fuente_id, revision)` de la cobertura, del contenedor, de un efecto `'conocida'` o de su concesión está fuera de `corte.versiones`, **no se degrada a `desconocida` ni se altera `paquete.coherencia`**: se emite fielmente el hecho, universo, concesión y `Respaldo` con su `(fuente_id, revision)` real, y el evaluador de Dominio resuelve según `D5`: en Etapa 8 (opción A, líneas `1753–1771`) verifica primero el inventario de bloques —conservando `configuracion-desconocida` si es insuficiente— y, una vez acreditado dicho inventario, diagnostica las ocupaciones priorizando `evidencia-contradictoria` sobre `vision-no-coherente`; en Etapa 10 (líneas `1963–1975`) devuelve `vision-no-coherente` salvo contradicción pertinente prevalente, después de Etapas 1–7 y 9 y antes de Etapas 11 y 12.
5. **Autoridad y concordancia de concesión (`B1.3`, cuando está en corte):** si `concesion.estado !== "habilitada"`, `concesion.habilita_inventario_ocupaciones !== 1`, `concesion.recurso_id !== entrada.recursoId`, `concesion.emisor_id !== emisor_id`, `(concesion.fuente_id, concesion.revision) !== (fuente_id, revision)` o `!contienePeriodo(concesion.ambito, ambitoInventario)` → degrada `cobertura[clase]` a `{ estado: "desconocida" }` (o el contenedor a `ocupaciones: desconocida (sin-acreditacion)` si ocurre en su respaldo exterior sin contradicción ni desfase de corte, o cuando su `inventario_respaldo_id` no se acredita en la instantánea SQLite).
6. **Vigencia suficiente (`B1.3`, cuando está en corte):** si `!contienePeriodo(vigencia.periodo, ambitoInventario)` o `!contienePeriodo(vigencia.periodo, periodoSeleccionado)` → degrada `cobertura[clase]` a `{ estado: "desconocida" }` (o el contenedor a `vigencia-no-acreditada` si su `ambito` no cubre `periodoSeleccionado` e `inventario.ambito`).

#### 3.4 Criterios técnicos verificables para la futura implementación en `Apply` (no ejecutados en esta fase)

1. **Concordancia exacta de `elementosIds` frente a universo, inventario y hechos de efecto:** para cada cobertura `'completa'` o `'no-aplicable'`, la afirmación `ReferenciaResuelta` (`clase: "cobertura"`) deberá emitir `elementosIds = hechosEfectosConocidosDeClase` (los `hecho_id` observados en la instantánea SQLite para los efectos `'conocida'` de esa `clase_efecto`), mientras `UniversoSintetico.miembros` y `HechoSintetico(inventario).datos.miembros` reflejan `miembros_universo_json` y `miembros_inventario_json`, de modo que las reglas exactas de Dominio ([evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts#L1051-L1128)) detecten cualquier omisión, exceso o duplicado como `evidencia-contradictoria` en Etapas 8 y 10 sin alterar etapas anteriores.
2. **Concordancia de `clase_respaldo_exterior` con el inventario respaldado:** cuando `estado_contenedor = 'conocida'` y el hecho referenciado por `inventario_respaldo_id` exista en la instantánea, deberá comprobarse explícitamente que `clase_respaldo_exterior` coincida con la `clase_efecto` (`consulta`) de ese inventario, registrando contradicción semántica (`evidencia-contradictoria`) si discrepan.
3. **Preservación fiel de efectos `'conocida'` y sus concesiones:** todo registro `estado_evidencia = 'conocida'` estructuralmente íntegro deberá reconstruirse en `ocupaciones.contenido.efectos` con su `HechoSintetico(efecto)`, su `ConcesionSintetica` y su `Respaldo` sin degradarlo artificialmente a `'desconocida'` en Infraestructura, preservando así la distinción de Dominio para concesión retirada/insuficiente o vigencia corta (`cobertura-de-ocupaciones-insuficiente` en Etapa 12, línea `2004`) sin ocultar contradicciones ni desfases de corte.
4. **Integridad referencial y detección global de colisiones incluso con `PRAGMA foreign_keys = OFF`:** dentro de la misma transacción `BEGIN DEFERRED`, el repositorio deberá validar en código la disjunción global entre tablas G7-F12 y G7-F13 (`idsHechos`, `idsUniversos`, `idsConcesiones`, `idsFaltantes`, `idsEvidencias`, `idsReferencias`) y la existencia efectiva de `concesion_id`, `recurso_consultado_id` y `recurso_afectado_id`, devolviendo `fallo-tecnico ("contrato-de-evidencia-invalido")` ante cualquier colisión o referencia huérfana.
5. **Preservación de ámbitos temporales `D-1`, `D` y `D+1`:** los efectos `'conocida'`, sus referencias y sus concesiones conservarán `ambito.fecha = ambito_fecha_inicio` (`D-1`, `D` o `D+1`, satisfaciendo `ambitoCubre` en líneas `55–62`), mientras que `ocupaciones.ambito` (y las referencias del respaldo exterior) y cada `ambitoInventario` de cobertura fijarán `ambito.fecha = D` (`entrada.fecha`) cubriendo conjuntamente `periodoSeleccionado` e `inventario.ambito` hasta `D` o `D+1`.
6. **No emisión de `compatible-segun-evidencia`:** al emitirse invariablemente `espacial: { estado: "desconocida", causa: "no-inicializada" }`, toda ruta sin anomalías ni impedimentos deberá detenerse en Etapa 12 (`!espacioValido`, línea `2012`) con `evidencia-espacial-insuficiente`.

### 4. Resolución de `P2` y registro de la decisión humana `BLQ-2` sobre `BLQ-G7-F13-P2-01`

#### 4.1 Decisión humana registrada (`URBANPULSE — G7-F13-BLQ2-DECISION-AND-MICRO-PROPOSE-01`) y cierre posterior de `BLQ-2 R3`

1. **Alternativa aprobada a nivel de diseño:** **`BLQ-2`** (validación puntual de incoherencia de corte y contradicciones de respaldo de ocupaciones dentro de `evaluar-disponibilidad-cancha.ts`).
2. **Alternativa rechazada:** **`BLQ-1`** (se rechaza degradar `paquete.coherencia` global y se rechaza cualquier excepción que adelante indiscriminadamente las incoherencias de ocupación a la Etapa 2).
3. **Motivos de precedencia `D5` y `ADR-002`:** en la matriz de diez casos mixtos (sección 4.2), `BLQ-1` alteraba 5/10 casos —pisando Etapa 6 (`seleccion-desactualizada`), Etapa 9 (`entrada-invalida: seleccion-no-corresponde-al-bloque`) y Etapa 5 (`configuracion-desconocida`), y **ocultando `evidencia-contradictoria`** en Casos 4 y 8—, mientras que filtrar esos casos en SQL habría duplicado Dominio en Infraestructura (`ADR-002`). `BLQ-2` preserva **10/10** casos en Dominio.
4. **Excepción limitada a `DH-G7-F13-01` y estado cumplido del micro-change previo:** el helper interno puro en `evaluar-disponibilidad-cancha.ts`, la precisión `R3` de la **opción A de `D5`** para Etapa 8 (`Etapa 8.1–8.6`) y sus pruebas unitarias en `evaluar-disponibilidad-cancha.test.ts` fueron implementados y verificados (`5d812aad4419a6660aa52d44b9a03ee65dd63d62`), cerrados con aprobación humana (`6edda707d6388e12f25243e4bc682bb41c390fe7`), sincronizados en `D4`/`D5` (`bef2b80eba30058de820cae8f8f90f666335e4ef`) y archivados formalmente (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`) en [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/proposal.md). **`Apply` de G7-F13 permanece sujeto a la aprobación humana explícita de `Propose R3` y a autorización independiente de `Apply`.**

#### 4.2 Matriz auditada de precedencia de anomalías mixtas (10 casos combinados)

| # | Entrada y hechos sintéticos | Etapa actual (sin `BLQ-2`) | Resultado normativo existente (`D1–D6`, `DH-G7-F13-03`) | Resultado bajo `BLQ-1` *(rechazada)* | Resultado bajo `BLQ-2` *(aplicada en evaluador R2)* | Compatibilidad con `D5` y `ADR-002` | Riesgo de `impedido` falso o de ocultar contradicciones |
|---|---|---|---|---|---|---|---|
| **1** | Config `"r1"`, `revisionSeleccionada = "r0"` + cobertura en `"r2"`. | Etapa 6 | `no-determinable` (`["seleccion-desactualizada"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 6** → `["seleccion-desactualizada"]` | `BLQ-2` preserva `D5` y `ADR-002`. | `BLQ-1` ocultaba `seleccion-desactualizada`. |
| **2** | `B1 = 09:00–10:00` en `"r1"`, entrada `09:00–10:30` + cobertura en `"r2"`. | Etapa 9 | `entrada-invalida` (`["seleccion-no-corresponde-al-bloque"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 9** → `entrada-invalida` (`["seleccion-no-corresponde-al-bloque"]`) | `BLQ-2` preserva `D1`, `D5` y `ADR-002`. | `BLQ-1` cambiaba `entrada-invalida` a `no-determinable`. |
| **3** | `0` revisiones de config (o `>1` contradictorias) + cobertura en `"r2"`. | Etapa 5 | `no-determinable` (`["configuracion-desconocida"]` / `["evidencia-contradictoria"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 5** → `["configuracion-desconocida"]` / `["evidencia-contradictoria"]` | `BLQ-2` preserva Etapa 5 y Etapa 7. | `BLQ-1` ocultaba ausencia/contradicción de configuración. |
| **4** | `B1` exacto, cobertura en `"r2"` + efecto `'contradictoria'` / `retirado` / duplicado. | Etapa 10 (`1743`) | `no-determinable` (`["evidencia-contradictoria"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 10 (`1964`)** → `["evidencia-contradictoria"]` | `BLQ-2` preserva `contradictorio > vision-no-coherente`. | `BLQ-1` ocultaba `evidencia-contradictoria`. |
| **5** | Config `"completa"` sin `B_AUSENTE` + cobertura/contenedor/efecto en `"r2"`. | Etapa 8 (`1540`, `impedido` falso) | `no-determinable` (`["vision-no-coherente"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 8 (`1819`)** → `["vision-no-coherente"]` *(tras acreditar `vInvBloques` en `1753–1771`, opción A de `D5`)* | `BLQ-2 R3` protege Etapa 8 tras `vInvBloques` y contradicciones. | Sin `BLQ-2` emitiría `bloque-no-configurado` falso. |
| **6** | `B1` exacto, efecto válido coincidente en `cancha-1` + cobertura/contenedor en `"r2"`. | Etapa 11 (`1764`, `impedido` falso) | `no-determinable` (`["vision-no-coherente"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 10 (`1970`)** → `["vision-no-coherente"]` | `BLQ-2` bloquea Etapa 11 desde Etapa 10. | Sin `BLQ-2` emitiría `uso-incompatible` falso. |
| **7** | `B1` exacto, cruce válido en `cancha-2` sin evidencia espacial + cobertura en `"r2"`. | Etapa 12 (`1771`) | `no-determinable` (`["vision-no-coherente"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 10 (`1970`)** → `["vision-no-coherente"]` | `BLQ-2` unifica cobertura y efecto fuera de corte en Etapa 10. | Sin `BLQ-2` tapaba el desfase tras insuficiencia espacial. |
| **8** | Contenedor `'conocida'` en `"r2"` + cobertura en `"r1"` con `miembros_universo != miembros_inventario`. | Etapa 10 | `no-determinable` (`["evidencia-contradictoria"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 10 (`1964`)** → `["evidencia-contradictoria"]` | `BLQ-2` agrega con `primerMotivo` sin depender del orden de clases. | `BLQ-1` ocultaba la contradicción de cobertura. |
| **9** | (9a) Cobertura en `"r2"` sin autoridad; (9b) cobertura A en `"r2"` + cobertura B en `"r1"` sin autoridad. | Etapa 12 | `no-determinable` (`["vision-no-coherente"]`) | Etapa 2 → `["vision-no-coherente"]` | **Etapa 10 (`1970`)** → `["vision-no-coherente"]` | `BLQ-2` evalúa corte antes de autoridad de concesión. | Evita degradar fuera-de-corte a `desconocida`. |
| **10** | Control positivo coherente en `"r1"` (`10a` sin efectos; `10b` con cruce en `cancha-1`). | Etapa 12 / Etapa 11 | `10a`: `["evidencia-espacial-insuficiente"]`; `10b`: `impedido ("uso-incompatible")` | Idéntico | **Etapa 12 (`2012`) / Etapa 11 (`1985`)** → idéntico al normativo | 100 % compatible. | Nulo. |

### 5. Resolución endurecida de `P4` — Reconstrucción exacta de efectos `D-1`, `D` (`D -> D+1`) y `D+1`

1. **Consulta SQL sin recorte por fecha de inicio:** `SELECT ... FROM demo_efectos_ocupacion_sinteticas_cancha WHERE recurso_consultado_id = ? AND fecha_consulta = ? ORDER BY registro_efecto_id COLLATE BINARY ASC`.
2. **Fórmulas exactas para efectos `'conocida'` (`D-1`, `D -> D+1` y `D+1`):** `ambitoEfecto` fija `fecha = decodificarFechaValidada(ambito_fecha_inicio)` (admitiendo `D-1`, `D` o `D+1`) y `periodo = [ambito_inicio, ambito_fin)`, satisfaciendo `ambitoCubre` (líneas `55–62`) tanto para inicios en `D-1` (`M1`), cruces `D -> D+1` (`M2`) como inicios en `D+1` sobre selección nocturna iniciada en `D` (`M3`).
3. **Fórmulas exactas para contenedor e inventarios de cobertura:** `ocupaciones.ambito` y cada `ambitoInventario` fijan `fecha = D` (`entrada.fecha`), inician en `D` y alcanzan `periodoSeleccionado.fin` (en `D` o `D+1`).

## Risks / Trade-offs

- **[Riesgo] Ejecutar `Apply` de G7-F13 sin contar con aprobación expresa sobre la revisión documental `Propose R3`** → **Mitigación:** tras haberse implementado, sincronizado y archivado [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/proposal.md) (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`), [approval.md](approval.md) mantiene bloqueado `Apply` hasta la aprobación humana explícita de las huellas `Propose R3` y autorización independiente.
- **[Riesgo] `impedido` falso en Etapas 8 u 11 por coberturas SQLite incompletas, sin permiso o con proyección discordante** → **Mitigación:** guardas previas deterministas `P1` (`DH-G7-F13-03`) sobre las cinco coberturas y el respaldo exterior del contenedor, complementadas por `BLQ-2 R3` en Dominio para desfases de corte y contradicciones de respaldo (incluida la opción A de `D5` en Etapa 8).
- **[Riesgo] Confundir `vigencia_estado = 'retirado'` o `restriccion-operativa` sintética con cancelación (`RF13`) o permisos reales (`PC-11`)** → **Mitigación:** confinado a tablas `demo_*_sinteticas_cancha` y `naturaleza: "sintetica"`, manteniendo `PC-04`, `P04-05`, `PC-05`, `PC-11`, `RF13` y `ADR-012` abiertos.

## Migration Plan

En esta fase no se ejecuta migración ni código. Estado y secuencia previa a cualquier implementación de G7-F13:
1. Prerrequisito completado: el micro-change previo [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/proposal.md) ya fue implementado, verificado, cerrado con aprobación humana, sincronizado en `D4`/`D5` (`bef2b80eba30058de820cae8f8f90f666335e4ef`) y archivado formalmente (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`).
2. Solo tras la revisión y aprobación humana explícita de las huellas vigentes de `Propose R3` de G7-F13 y con autorización independiente de `Apply`, crear `repositorio-ocupaciones-sinteticas-cancha-sql.ts`, `repositorio-ocupaciones-sinteticas-cancha-sql.test.ts` y registrar ambos en `backend/tsconfig.json`.
