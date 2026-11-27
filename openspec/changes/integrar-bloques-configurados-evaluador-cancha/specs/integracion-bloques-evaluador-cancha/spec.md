# integracion-bloques-evaluador-cancha Specification

## Purpose

Conectar en solo lectura la consulta SQLite de bloques configurados de cancha ([G7-F10](../../../../specs/consulta-interna-bloques-configurados-cancha/spec.md)) con el puerto de evidencias del evaluador interno ([G7-F9](../../../../specs/evaluacion-interna-disponibilidad-cancha/spec.md)), manteniendo `naturaleza: "sintetica"` y sin fabricar respaldos, concesiones, cortes ni ocupaciones inexistentes.

## ADDED Requirements

### Requirement: Reutilización íntegra de lectura G7-F10 sin modificar contratos

El adaptador SHALL implementar `PuertoEvidenciasDisponibilidadCancha` delegando exclusivamente en `PuertoLecturaBloquesCancha` para `(recursoId, fecha)`, sin alterar las firmas, tipos ni reglas de G7-F9 o G7-F10 y sin realizar escrituras en la base de datos.

#### Scenario: Propagación de fallo técnico de adquisición

- **WHEN** `PuertoLecturaBloquesCancha` devuelve `fallo-tecnico` (`lectura-fallida` o `datos-invalidos`), lanza una excepción o entrega un `recursoId` distinto al solicitado o una lista de revisiones mal formada o con identificadores vacíos o duplicados
- **THEN** el adaptador SHALL devolver `FalloTecnico` (`lectura-fallida` ante error/excepción de lectura, o `contrato-de-evidencia-invalido` ante datos inválidos o identidad incongruente) antes de construir `PaqueteEvidencias`, produciendo `fallo-tecnico` en `consultarDisponibilidadCancha`

### Requirement: Traducción honesta de evidencia sin fabricación de datos

Cuando la lectura de G7-F10 finaliza sin fallo técnico, el adaptador SHALL construir un `PaqueteEvidencias<EntradaPeriodo>` estructuralmente válido con `naturaleza: "sintetica"`, representando explícitamente como ausentes o no inicializadas las evidencias que SQLite no provee (`espacial`, `ocupaciones`, `concesiones`, `universos`, `hechos` acreditados y `coherencia` de corte/visión). No SHALL fabricar `Respaldo`, `ConcesionSintetica`, `ReferenciaResuelta` ni `coherencia: "acreditada"`. Los identificadores estructurales mínimos exigidos por `baseSintetica.corte` SHALL distinguirse explícitamente como marcadores no acreditados y nunca como hechos, versiones o concesiones acreditadas.

#### Scenario: Recurso inexistente o modalidad fuera de alcance en SQLite

- **WHEN** `PuertoLecturaBloquesCancha` devuelve `recurso-inexistente` o `modalidad: "otra"`
- **THEN** el adaptador SHALL construir un `PaqueteEvidencias` con `naturaleza: "sintetica"`, `coherencia: { estado: "no-acreditada", causa: "cobertura-de-revisiones-insuficiente" }`, `espacial` y `ocupaciones` en `desconocida` (`no-inicializada`), y: para `recurso-inexistente`, `recurso` y `configuracion` en `desconocida` (`ausente`); para `modalidad: "otra"`, `recurso` en `desconocida` (`sin-acreditacion`) y `configuracion` en `desconocida` (`no-inicializada`), devolviendo `consultarDisponibilidadCancha` `no-determinable` sin fabricar acreditaciones ni confundir ausencia de configuración con lectura no inicializada

#### Scenario: Cero, una o múltiples revisiones en SQLite

- **WHEN** `PuertoLecturaBloquesCancha` devuelve `modalidad: "cancha"` con `0` revisiones, `1` revisión (con o sin bloques) o `>1` revisiones para `(recursoId, fecha)`
- **THEN** el adaptador SHALL reflejar en `configuracion` el estado observado (`desconocida` con `ausente` para `0` revisiones, `desconocida` con `sin-acreditacion` para `1` revisión al carecer de concesión/corte persistidos, o `contradictoria` para `>1` revisiones sin selección automática), manteniendo `coherencia` en `no-acreditada` y `espacial`/`ocupaciones` en `no-inicializada`, y `consultarDisponibilidadCancha` SHALL devolver `no-determinable` sin prometer compatibilidad ni elegir revisión vigente

### Requirement: Integridad estructural compatible con validación runtime de G7-F9

Todo `PaqueteEvidencias<EntradaPeriodo>` emitido por el adaptador SHALL superar `validarEstructuraPaquete` en `consultarDisponibilidadCancha` sin provocar `contrato-de-evidencia-invalido` cuando la lectura de G7-F10 sea válida, respetando las restricciones de `baseSintetica.corte.versiones` no vacío y los ámbitos/periodos válidos requeridos por el contrato.

#### Scenario: Invocación conjunta con selección válida de bloque

- **WHEN** se invoca `consultarDisponibilidadCancha` con una entrada válida y el adaptador conectado a SQLite en memoria preparado con `0`, `1` o `2` revisiones
- **THEN** `consultarDisponibilidadCancha` SHALL devolver `no-determinable` (nunca `contrato-de-evidencia-invalido` ni `compatible-segun-evidencia`) y conservar intactos los registros SQLite
