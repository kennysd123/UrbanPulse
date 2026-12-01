# consulta-publica-disponibilidad-cancha Specification

## Purpose

Definir el contrato público HTTP de solo lectura y su correspondencia OpenAPI para consultar por fecha civil los bloques configurados de una cancha publicada y el dictamen epistémico de cada bloque (`HU03`, `RF03`), sin crear retenciones ni reservas (`RN-12`, `N02`) y sin inventar disponibilidad ante evidencia insuficiente (`D1`–`D6`).

## ADDED Requirements

### Requirement: C01 — Operación HTTP de consulta pública por cancha y fecha

El sistema SHALL exponer `GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD` respondiendo JSON UTF-8 con `Cache-Control: no-store`. SHALL rechazar métodos distintos de `GET` con `405` (`Allow: GET`, sin cuerpo en `HEAD`), cuerpos declarados o fragmentos `#` con `400` (`peticion_invalida`), rutas o `recursoId` mal formados con `400` (`ruta_invalida` o `identificador_invalido`) y `fecha` ausente, repetida, desconocida o no gregoriana con `400` (`parametros_invalidos`).

#### Scenario: Consulta GET válida sobre cancha publicada

- **WHEN** un cliente envía `GET /api/v1/demo/canchas/demo-rec-cancha-01-a/disponibilidad?fecha=2028-02-29` sin cuerpo ni parámetros adicionales
- **THEN** el sistema responde `200` con `Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store`, `estado: "consultada"`, `recursoId`, `establecimientoId` y `fecha: "2028-02-29"`

#### Scenario: Fecha ausente, duplicada, con parámetro ajeno o no gregoriana

- **WHEN** se consulta sin `fecha`, con `fecha` repetida, con otro parámetro query no admitido o con una fecha imposible como `2025-02-29`
- **THEN** el sistema responde `400` con `error: "parametros_invalidos"` antes de proyectar bloques

#### Scenario: Método distinto de GET y petición HEAD

- **WHEN** se invoca la ruta con `POST`, `PUT`, `DELETE` o `HEAD` sin cuerpo declarado
- **THEN** el sistema responde `405` con `Allow: GET` y `error: "metodo_no_permitido"`, omitiendo el cuerpo en `HEAD`

#### Scenario: Cuerpo declarado, fragmento o identificador inválido

- **WHEN** la petición declara `Content-Length > 0` o `Transfer-Encoding`, incluye `#`, codificación `%` inválida, segmentos extra, `.` o `..`, o un `recursoId` fuera de `1..64` caracteres `[a-zA-Z0-9_-]`
- **THEN** el sistema responde `400` con `peticion_invalida`, `ruta_invalida` o `identificador_invalido` según corresponda

### Requirement: C02 — Condición de publicación neutral y separación de modalidad

El sistema SHALL permitir la consulta únicamente cuando `{recursoId}` exista, esté activo (`activo = 1`) y pertenezca a un establecimiento con `estado_publicacion = 'publicado'` (`RF02`, `RF03`, `RF08`). Ante inexistencia, inactividad o establecimiento en `'borrador'` o `'retirado'`, SHALL responder `404` neutral (`cancha_no_encontrada`). Solo cuando el recurso activo publicado sea de modalidad distinta de cancha SHALL responder `400` (`modalidad_fuera_de_alcance`, `D1`).

#### Scenario: Cancha inexistente, inactiva o de establecimiento no publicado

- **WHEN** se consulta un `recursoId` inexistente, un recurso con `activo = 0` o un recurso cuyo establecimiento está en `'borrador'` o `'retirado'`
- **THEN** en todas las variantes responde el mismo `404` neutral con `error: "cancha_no_encontrada"` sin distinguir la causa interna

#### Scenario: Recurso activo publicado de modalidad excluida

- **WHEN** se consulta con fecha válida un recurso activo de un establecimiento `'publicado'` cuya modalidad corresponde a karaoke, salón o recreo
- **THEN** el sistema responde `400` con `error: "modalidad_fuera_de_alcance"` sin evaluar reglas de cancha

#### Scenario: Recurso de otra modalidad en establecimiento no publicado

- **WHEN** se consulta un recurso de karaoke, salón o recreo perteneciente a un establecimiento en `'borrador'` o `'retirado'` (o inactivo)
- **THEN** prevalece la puerta de publicación devolviendo `404` neutral (`cancha_no_encontrada`) sin revelar la existencia ni modalidad del recurso

### Requirement: C03 — Evaluación por bloques configurados sin retención ni garantía

Cuando la configuración de bloques para `(recursoId, fecha)` esté acreditada, el sistema SHALL listar sus bloques en orden determinista de inicio e identificador en `America/Lima`, conservando duraciones variables (`RN-02`) y la fecha final explícita en `fin.fecha` al cruzar medianoche (`D1`), junto con el dictamen de cada bloque. La consulta SHALL NOT mutar persistencia, crear reservas ni retener bloques (`RN-12`, `N02`, `N04`), declarando `garantiaReserva: false` y `retencionCreada: false`.

#### Scenario: Bloques de duración variable y cruce de medianoche sin mutación

- **WHEN** una cancha publicada tiene configuración acreditada con bloques `07:00–09:00`, `09:00–10:00` y `23:00` de `D` a `01:00` de `D+1` y se repite la misma consulta
- **THEN** ambas respuestas `200` conservan los extremos explícitos (incluida `fin.fecha` en `D+1`), `garantiaReserva: false`, `retencionCreada: false` y cero escrituras en almacenamiento

#### Scenario: Bloque con impedimento concluyente acreditado

- **WHEN** un bloque configurado presenta ocupación o restricción acreditada e incompatible en la misma cancha bajo visión coherente y coberturas suficientes
- **THEN** ese bloque se proyecta con `resultado: "impedido"` y `motivo: "uso-incompatible"`, sin impedir proyectar el dictamen propio de los demás bloques de la fecha

#### Scenario: Bloque compatible según evidencia sintética completa

- **WHEN** todas las evidencias requeridas por `D1`–`D6` (incluida independencia espacial `D2` cuando el puerto la suministre) están acreditadas sin impedimentos para un bloque configurado
- **THEN** ese bloque se proyecta con `resultado: "compatible-segun-evidencia"` manteniendo `naturalezaEvidencia: "sintetica"` y `garantiaReserva: false`

### Requirement: C04 — Representación explícita de evidencia insuficiente, incoherente o contradictoria

El sistema SHALL NOT inventar `compatible-segun-evidencia` ni `impedido` ante evidencia faltante, parcial, sin concesión vigente, fuera de corte o contradictoria (`D2`–`D5`). En `200` SHALL distinguir `estadoConfiguracion: "acreditada"` (incluso con `0` bloques) de `estadoConfiguracion: "no-determinable"` con `motivosNoDeterminable`. Cada bloque sin prueba concluyente SHALL informar `resultado: "no-determinable"` con `motivos` tipados. Fallos de lectura o corrupción estructural SHALL responder `503` (`lectura_no_acreditada`).

#### Scenario: Cancha publicada sin acreditación sintética de corte o configuración

- **WHEN** una cancha publicada en el catálogo/ficha carece de corte activo, testigo de identidad o testigo de configuración acreditado para la fecha consultada (o presenta desfase/contradicción de configuración)
- **THEN** el sistema responde `200` con `estadoConfiguracion: "no-determinable"`, `bloques: []` y `motivosNoDeterminable` no vacío (como `["configuracion-desconocida"]`, `["recurso-no-acreditado"]`, `["vision-no-coherente"]` o `["evidencia-contradictoria"]`)

#### Scenario: Configuración acreditada sin bloques frente a configuración no determinable

- **WHEN** se compara una fecha cuya configuración completa acreditada tiene `0` bloques con otra fecha sin configuración acreditada
- **THEN** la primera devuelve `estadoConfiguracion: "acreditada"`, `revisionConfiguracion` presente y `bloques: []`, mientras la segunda devuelve `estadoConfiguracion: "no-determinable"` sin `revisionConfiguracion`

#### Scenario: Bloque sin evidencia espacial acreditada permanece no determinable

- **WHEN** identidad, configuración y las cinco coberturas de ocupación están acreditadas en SQLite sin efectos incompatibles, pero la evidencia espacial permanece `no-inicializada` (`PC-04`)
- **THEN** el bloque se proyecta con `resultado: "no-determinable"` y `motivos: ["evidencia-espacial-insuficiente"]`, nunca como disponible ni impedido

#### Scenario: Fallo técnico de almacenamiento o corrupción estructural

- **WHEN** el almacenamiento falla durante la lectura o detecta corrupción estructural del contrato de evidencia (FK huérfana, JSON mal formado o colisión de IDs)
- **THEN** el sistema responde `503` con `error: "lectura_no_acreditada"`, sin enmascararlo como `200` vacío ni `no-determinable`

### Requirement: C05 — Saneamiento de datos internos y lectura consistente

El sistema SHALL evaluar publicación, bloques configurados y evidencias de todos los bloques de la fecha dentro de una misma instantánea lógica consistente de solo lectura (`D4`). Las respuestas públicas `200` y de error SHALL omitir identificadores internos de bloques, hechos, testigos, universos, cortes, concesiones, referencias `ev:*`/`ref:*`, textos libres de conflicto, identidades de clientes/emisores e importes (`D5`, `PC-11`).

#### Scenario: Saneamiento frente a referencias internas y ocupaciones

- **WHEN** existen efectos de ocupación, concesiones, universos o contenedores/efectos contradictorios con referencias internas
- **THEN** el cuerpo HTTP expone `recursoId`, `establecimientoId`, la fecha civil, la referencia temporal, los estados y garantías definidos en C01–C04, `revisionConfiguracion` si está acreditada, el resumen de dictámenes y los bloques con `inicio`, `fin` y su dictamen con motivos de enumeración cerrada. La respuesta omite los identificadores internos y datos de terceros

#### Scenario: Instantánea única para todos los bloques de la misma respuesta

- **WHEN** una cancha tiene múltiples bloques configurados en la fecha consultada y ocurre una escritura concurrente en otra conexión durante la petición
- **THEN** todos los bloques devueltos en esa respuesta provienen de la misma instantánea de lectura, sin mezclar revisiones ni ocupaciones parciales

### Requirement: C06 — Documentación condicional en OpenAPI y compatibilidad HTTP

El servidor de demostración SHALL incluir `GET /api/v1/demo/canchas/{recursoId}/disponibilidad`, sus parámetros, esquemas y ejemplos (`acreditada`, `impedido`, `no-determinable` y errores `400`/`404`/`405`/`500`/`503`) en `/openapi.json` y `/docs` únicamente cuando la capacidad de disponibilidad pública esté habilitada en la instancia, conservando los contratos de Solicitudes, Establecimientos y RF08 con la capacidad de disponibilidad habilitada o deshabilitada.

#### Scenario: Correspondencia entre respuestas reales y contrato OpenAPI

- **WHEN** se inicia una instancia con disponibilidad pública habilitada y se consulta `/openapi.json` junto con casos reales `200`, `400`, `404`, `405` y `503`
- **THEN** la ruta figura en `paths` y cada código, cabecera y estructura JSON coincide con el esquema y ejemplos declarados en OpenAPI. Si RF08 está habilitado, sus operaciones y su esquema de seguridad bearer permanecen presentes.

#### Scenario: Retrocompatibilidad de instancias sin disponibilidad pública

- **WHEN** se inicia el servidor demo sin habilitar disponibilidad pública de cancha
- **THEN** `/openapi.json` omite `/api/v1/demo/canchas/{recursoId}/disponibilidad` y los endpoints previos de Solicitudes y Establecimientos mantienen idéntico comportamiento
