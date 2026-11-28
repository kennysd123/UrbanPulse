# Consulta del catálogo por ubicación

## Purpose

Permitir descubrir establecimientos publicados de la demo mediante su dirección civil o referencia pública como cobertura del criterio de ubicación de HU01 → RF01.

## ADDED Requirements

### Requirement: Búsqueda pública por ubicación

El GET `/api/v1/demo/establecimientos` SHALL aceptar `ubicacion` como parámetro de consulta opcional. Una coincidencia parcial literal en la dirección civil pública o en la referencia pública será suficiente para satisfacer este filtro. Solo se incluirán establecimientos publicados.

#### Scenario: U01 — Coincidencia por dirección
- **WHEN** se envía `ubicacion=jir%C3%B3n` y la dirección pública de un establecimiento publicado contiene «Jirón», con una referencia sin coincidencia
- **THEN** el establecimiento aparece una sola vez en la colección con estado HTTP 200.

#### Scenario: U02 — Coincidencia por referencia
- **WHEN** la búsqueda coincide exclusivamente con la referencia pública de un establecimiento publicado
- **THEN** el establecimiento aparece en la colección.

#### Scenario: U03 — Referencia nula o ausente
- **WHEN** dos establecimientos publicados carecen de referencia y solo uno tiene una dirección coincidente
- **THEN** solo aparece el de dirección coincidente y la ausencia de referencia se conserva en su respuesta.

#### Scenario: U04 — Visibilidad y unicidad
- **WHEN** hay coincidencias en un borrador, un retirado y un publicado cuya dirección y referencia coinciden
- **THEN** solo aparece el publicado y se incluye una sola vez.

### Requirement: Normalización y validación del parámetro

El servidor SHALL decodificar el valor una vez, con `+` como espacio. SHALL validar 1 a 100 puntos de código tras NFC y recorte exterior, antes de convertir a minúsculas. SHALL comparar mediante NFC, minúsculas Unicode y NFC final, conservando tildes, ñ y espacios interiores. SHALL rechazar repeticiones, entradas inválidas y controles C0/C1, U+2028, U+2029 y sustitutos aislados.

#### Scenario: U05 — Equivalencia canónica, mayúsculas y tildes
- **WHEN** se consulta una variante descompuesta y en mayúsculas de «jirón» y luego la variante sin tilde
- **THEN** la primera coincide con «Jirón» y la segunda solo coincide con textos que contengan «jiron» sin tilde.

#### Scenario: U06 — Caracteres literales y decodificación única
- **WHEN** se consultan valores con `%25`, `_`, `%2525`, `%2B` o `%26`
- **THEN** se buscan literalmente `%`, `_`, `%25`, `+` o `&`, respectivamente. `+` sin codificar y `%20` representan espacio.

#### Scenario: U07 — Parámetro inválido
- **WHEN** `ubicacion` está vacío o solo contiene espacios, aparece repetido, tiene escapes o UTF-8 inválidos, contiene caracteres rechazados o supera 100 puntos de código
- **THEN** se devuelve 400 `parametros_invalidos` sin reflejar el valor del cliente y sin consultar el repositorio.

#### Scenario: U08 — Límite Unicode
- **WHEN** un valor válido contiene 100 puntos de código tras NFC y recorte, incluidos caracteres suplementarios
- **THEN** se acepta el valor y se ejecuta la consulta.

### Requirement: Combinación, paginación y compatibilidad

El catálogo SHALL combinar `ubicacion` mediante AND con los filtros presentes y aplicarlo antes de la paginación. SHALL conservar el orden por identificador y la estructura de navegación. Cuando se omite `ubicacion`, SHALL conservar el contrato y comportamiento previos de las consultas válidas.

#### Scenario: U09 — Combinación con filtros existentes
- **WHEN** se envían `ubicacion`, `categoria`, `distrito`, `q` y `servicio`, y varias filas solo satisfacen parte de los filtros
- **THEN** solo aparecen las filas que satisfacen todos los filtros.

#### Scenario: U10 — Colección vacía
- **WHEN** ninguna fila publicada satisface la búsqueda y los demás filtros
- **THEN** se devuelve 200 con `establecimientos: []`, `hayMas: false` y `siguienteDesplazamiento: null`.

#### Scenario: U11 — Paginación posterior al filtro
- **WHEN** se consultan páginas de tamaño 1 sobre datos estáticos que intercalan coincidencias con filas descartadas
- **THEN** las páginas contienen las coincidencias en orden por identificador y la navegación indica si queda otra coincidencia.

#### Scenario: U12 — Compatibilidad sin ubicación
- **WHEN** se omite `ubicacion` en una consulta existente con o sin filtros
- **THEN** se conservan resultados, orden, tarifas referenciales, navegación y cabeceras conforme al comportamiento de la línea base.

### Requirement: Contrato y documentación interactiva

La operación de catálogo en OpenAPI SHALL describir `ubicacion` con reglas y ejemplos válidos e inválidos, y reflejar las respuestas 200, 400, 405, 500 y 503. Swagger UI SHALL exponer el parámetro en la demo con catálogo. El README SHALL describir su uso. El resto de operaciones documentadas conservará su contrato.

#### Scenario: U13 — OpenAPI y comportamiento HTTP
- **WHEN** se obtiene `/openapi.json` en una instancia con catálogo y se ejecutan solicitudes de ejemplo contra ella
- **THEN** el GET documenta los filtros, métodos y respuestas aplicables. Los ejemplos válidos devuelven 200 con sus esquemas y entradas inválidas reproducen el 400 documentado. Se acredita además el 503 ante fallo de lectura y se conservan los contratos 405 y 500.

#### Scenario: U14 — Swagger UI en la demo aislada
- **WHEN** se abre `/docs` y se ejecuta el GET con un ejemplo válido de `ubicacion` mediante Try it out
- **THEN** Swagger envía la solicitud al mismo origen y muestra el 200 real con los datos sintéticos esperados. Una instancia sin catálogo sigue omitiendo esta operación.
