# Delta de gestion-operativa-disponibilidad

## ADDED Requirements

### Requirement: Cobertura efectiva de la selección de gras

CF02 SHALL producir `Libre` solo para ámbito, ventana, revisiones y productores acreditados en un corte coherente. SHALL resolver horario, composición y unidades, restricciones, compromisos externos, retenciones vigentes y reservas confirmadas (o su exclusión explícitamente acreditada en OBS01 para el perfil aislado). SHALL exigir evidencia verificable para excluir un productor; las ocupaciones CF01 y retenciones M05 permanecen como impedimentos pertinentes. SHALL conservar la semántica de consulta sin efectos y bloquear la adquisición cuando falte cobertura. Fuentes RF03, RN-12/13, D04, BLQ-A4-02 y [agenda vigente](../../../../specs/consulta-agenda-publica-gras/spec.md).

#### Scenario: Cobertura completa y ausencia acreditada

- **WHEN** todas las fuentes del ámbito y ventana son compatibles y los productores excluidos tienen prueba vigente en OBS01
- **THEN** la lectura puede ofrecer `Libre` y deja la adquisición sujeta a revalidación.

#### Scenario: Fuente omitida, caducada o contradictoria

- **WHEN** falta cobertura de una fuente pertinente, su revisión difiere o la acreditación OBS01 expiró, fue revocada o no cubre la composición vigente
- **THEN** la selección queda `Por verificar` y no puede adquirir una retención.

#### Scenario: Impedimento verificable

- **WHEN** el corte coherente acredita incompatibilidad de periodo y unidades (incluyendo ocupaciones CF01 o retenciones M05 activas)
- **THEN** la selección no queda `Libre` y no se divulga el detalle privado del impedimento.

### Requirement: Elegibilidad temporal y cota comercial de selección en CF02

CF02 SHALL aplicar la elegibilidad temporal de `DF-A02` tanto en `consultar` como en `reevaluar`, utilizando el reloj del ámbito autorizado: SHALL rechazar cualquier bloque con `inicioMs <= ahoraMs` y exigir que la fecha civil de inicio de todos los bloques en `America/Lima` pertenezca al horizonte `[hoy, hoy+29]`. Toda selección total o parcialmente inadmisible SHALL ser rechazada con `SELECCION_INCOMPATIBLE`, sin generar condiciones `Libre` adquiribles.

Asimismo, CF02 SHALL garantizar en backend una duración comercial de **mínimo 1 bloque válido y máximo 24 bloques consecutivos** por operación comercial Gras (permitiendo cruce de medianoche cuando sea compatible). La agenda informativa M04-R2 SHALL NOT quedar sujeta a esta restricción comercial ni al límite de 24 bloques. En el borde HTTP (`GET`), `clavesDeBloque` con más de 24 elementos falla validación estructural de DTO (`400 ENTRADA_INVALIDA`); si la evaluación de dominio/aplicación detecta >24 bloques, discontinuidad o duplicidad, emite `SELECCION_INCOMPATIBLE` (`400` en CF02). Fuentes DF-A02, DF-A03, D2 y D3.

#### Scenario: Bloque pasado, inicio igual a ahora y selección futura válida

- **WHEN** se consulta o reevalúa un bloque con `inicioMs < ahoraMs`, un bloque con `inicioMs === ahoraMs`, o un bloque futuro dentro de `[hoy, hoy+29]`
- **THEN** los dos primeros se rechazan con `SELECCION_INCOMPATIBLE` sin oferta `Libre`, y el tercero es elegible.

#### Scenario: Horizonte civil Lima, borde de medianoche y selección parcialmente fuera

- **WHEN** se evalúa el último día permitido (`hoy+29`), el primer día fuera del horizonte (`hoy+30`), una selección que cruza `hoy+29 23:00` a `hoy+30 00:00`, o el cambio de fecha civil en `23:59:59`/`00:00` Lima
- **THEN** `hoy+29` es elegible, `hoy+30` y la selección parcialmente fuera se rechazan con `SELECCION_INCOMPATIBLE`, y `consultar` y `reevaluar` mantienen paridad exacta.

#### Scenario: Cota comercial de 1 a 24 bloques consecutivos y rechazo de 25

- **WHEN** se consultan selecciones válidas de 1, 6, 23 y 24 bloques consecutivos (incluso cruzando medianoche y con identificadores de longitud máxima), frente a una selección de 25 bloques, bloques discontinuos o duplicados
- **THEN** las selecciones de 1 a 24 bloques son admisibles y caben en el transporte HTTP vigente, mientras que 25 bloques, discontinuos o duplicados se rechazan (`400 ENTRADA_INVALIDA` en DTO / `SELECCION_INCOMPATIBLE` en dominio).

### Requirement: Condiciones efectivas, revisiones por bloque e importe exacto de una selección

CF02 SHALL aplicar por campo los específicos M03, los predeterminados M02 heredables y las restricciones obligatorias M02 vigentes en el `inicioMs` de cada bloque. SHALL resolver bloques completos consecutivos de 60 minutos en `America/Lima`, con extremos semiabiertos, tarifando cada bloque individualmente según su revisión aplicable sin prorrateo. SHALL exigir que la modalidad (`total`/`adelanto`/`eleccion`) y el par de adelanto (`tipo`, `valor`, o ausencia) sean idénticos en todos los bloques de la selección; las diferencias de número de revisión no producen rechazo por sí mismas, pero condiciones incompatibles emiten `SELECCION_INCOMPATIBLE`.

CF02 SHALL sumar tarifas en céntimos PEN (`BigInt`), calcular el adelanto una sola vez sobre el total preservando `DF-M08` y emitir `condicionesVersion` reproducible mediante canon v2, donde `Revisiones.politica` y `Revisiones.configuracion` representan las revisiones aplicables al último bloque de la selección (`rÚlt`). Esta representación se condiciona a acreditar por etapas: en **Verify modular A1** (antes de aceptar A1) reconstrucción determinista por bloque, vigencias sin ambigüedad, inmutabilidad solo anexión, tarifas por bloque, compatibilidad de modalidad/adelanto, revisiones distintas con contenido idéntico, detección de cambios intermedios y ausencia de equivalencias canónicas indebidas; y en **Verify integrado A4** canon real compartido, 12 vectores v2 exactos, casos multirrevisión, compatibilidad M05–M08, preservación de importes/identidad y concurrencia/replay. Si alguna garantía falla, se registra `BLOQUEO-R4-D4-CANON` sin introducir canon v3 ni alterar los 12 vectores. Una fuente ausente, ambigua o inválida SHALL impedir fijar un total utilizable (`Por verificar`). Fuentes RF04/RF09, D01–D02, DF-A04 y D4 mínima.

#### Scenario: Selección multirrevisión con tarifas distintas o contenido idéntico

- **WHEN** una selección consecutiva cruza `desde` de una nueva revisión M02 o M03 compatible (misma modalidad y adelanto) con tarifas iguales o distintas por bloque
- **THEN** CF02 devuelve `Libre` tarifando cada bloque con su revisión, suma exacta en PEN, adelanto único sobre el total, `Revisiones.politica/configuracion` del último bloque y `condicionesVersion` sensible a `rÚlt`.

#### Scenario: Selección multirrevisión con modalidad o adelanto incompatible

- **WHEN** una selección cruza una revisión M02/M03 que cambia la modalidad efectiva o el par de adelanto respecto a bloques previos de la misma selección
- **THEN** CF02 rechaza la selección con `SELECCION_INCOMPATIBLE`.

#### Scenario: Cambio comercial entre resumen e inicio

- **WHEN** cambia una condición aplicable antes de adquirir (incluso en una revisión intermedia con `desde <= inicio del último bloque`)
- **THEN** `rÚlt` y `condicionesVersion` cambian, la versión anterior deja de autorizar el inicio y se solicita revisión del resumen actualizado.

### Requirement: Reacreditación de composición comercial y escritores

El piloto SHALL exigir OBS01 vigente que corresponda a esquema, composición, escritores, alcance, ventana y revisiones aplicables. Para el perfil aislado del Incremento A, una exclusión explícita de productores de reservas comerciales confirmadas SHALL requerir acreditación verificable de ausencia de productores de confirmación habilitados, inventario completo de escritores, límites de entorno y vigencia, esquema/versión efectivos, huellas de composición, recurso/establecimiento/unidades, ventana temporal y mecanismo de invalidación. SHALL bloquear estados positivos y adquisiciones afectadas (`Por verificar` o conservador) hasta acreditar explícitamente la nueva composición, sin reutilizar automáticamente acreditaciones históricas v4/v5. Fuente BLQ-A4-02.

#### Scenario: Cambio de esquema, escritor, revocación o falta de acreditación

- **WHEN** se reemplaza un escritor, cambia la huella aplicable, falta exclusión acreditada o se revoca o expira OBS01
- **THEN** la evidencia anterior pierde efecto en los ámbitos afectados, CF02 mantiene `Por verificar` y solo una nueva evidencia válida restituye la capacidad.
