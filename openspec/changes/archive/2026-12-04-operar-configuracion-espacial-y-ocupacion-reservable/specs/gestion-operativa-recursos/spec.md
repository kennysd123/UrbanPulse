# Delta CF01 — Recursos

## ADDED Requirements

### Requirement: Composición física acreditada de un recurso

El sistema SHALL resolver cada recurso mediante referencias a unidades físicas elementales estables, únicas en el ámbito acreditado, y a una composición completa, versionada y aplicable al periodo. La resolución SHALL distinguir configuración conocida de cobertura incompleta o ambigua.

#### Scenario: Composiciones independientes y compartidas

- **WHEN** un ámbito contiene A={a}, B={b}, C={a,b} y D={d}
- **THEN** A y B son compatibles entre sí y cada uno comparte unidades con C, mientras D es independiente.

#### Scenario: Referencias inválidas o ámbito sin acreditar

- **WHEN** una composición incluye unidades desconocidas, duplicadas, ajenas o ambiguas, o no hay evidencia de separación entre ámbitos físicos
- **THEN** la escritura se rechaza y el sistema no deriva garantías positivas de esa configuración.

#### Scenario: Resolución de todo el periodo

- **WHEN** un intervalo cruza medianoche dentro de una misma vigencia, o cruza un límite sin una única composición aplicable
- **THEN** el primer intervalo conserva sus extremos y composición; el segundo se considera sin cobertura suficiente para adquirir ocupación.

### Requirement: Revisión espacial protegida e histórica

El sistema SHALL ofrecer consulta privada y nuevas revisiones prospectivas al propietario autorizado en HTTPS, condicionar la escritura a la revisión esperada y preservar la representación de las ocupaciones previamente acreditadas. La titularidad y el permiso SHALL verificarse dentro de la frontera que decide la escritura.

#### Scenario: Cambio de titularidad o revisión concurrente

- **WHEN** caduca la sesión, cambia el permiso o el titular, o dos escritores presentan la misma revisión esperada
- **THEN** solo una escritura autorizada con revisión vigente puede surtir efecto; los intentos denegados o desactualizados no alteran el historial.

#### Scenario: Revisión incompatible con un compromiso

- **WHEN** se intenta cambiar la vigencia o las unidades efectivas de un compromiso vigente o futuro, o se desconoce la cobertura afectada
- **THEN** se rechaza la mutación y se preserva la revisión referenciada por el compromiso y su auditoría.

#### Scenario: Lectura de un establecimiento retirado

- **WHEN** el titular autorizado consulta un establecimiento retirado o intenta revisar su composición
- **THEN** conserva acceso al historial privado permitido y la escritura se rechaza.
