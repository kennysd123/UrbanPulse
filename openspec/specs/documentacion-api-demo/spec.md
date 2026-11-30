# Documentación interactiva de la demo

## Purpose

Permitir consultar y ejecutar desde el navegador los endpoints existentes de la demo local, con ejemplos y respuestas acordes con su comportamiento implementado.

## Requirements

### Requirement: Interfaz local de documentación

El servidor de demostración SHALL ofrecer Swagger UI en `/docs` y `/docs/` y OpenAPI en `/openapi.json`, con recursos JavaScript y CSS locales y solicitudes al mismo origen. Consultar la documentación SHALL NOT escribir solicitudes de evento ni divulgar datos persistidos.

#### Scenario: Abrir documentación
- **WHEN** el usuario abre `/docs` o `/docs/` con la demo iniciada
- **THEN** obtiene una interfaz Swagger UI utilizable que carga la especificación local sin depender de una CDN ni de un validador remoto.

#### Scenario: Obtener el contrato
- **WHEN** se solicita GET `/openapi.json`
- **THEN** se obtiene JSON OpenAPI válido con los endpoints disponibles, esquemas, ejemplos y códigos de respuesta actuales.

### Requirement: Ejecución de operaciones existentes

La interfaz SHALL documentar POST `/api/v1/solicitudes-evento` y, cuando exista soporte de lectura configurado, GET `/api/v1/solicitudes-evento/{solicitudId}`. SHALL permitir ejecutarlos y mostrar su respuesta real, indicando que registrar una solicitud no confirma una reserva. El ejemplo SHALL usar fechas y horas civiles como objetos y conservar campos horarios opcionales.

#### Scenario: Registrar y consultar
- **WHEN** el usuario ejecuta el POST con un identificador nuevo y datos válidos, y después consulta ese identificador en una instancia con lectura
- **THEN** recibe 201 con estado `registrada` y luego 200 con estado `encontrada` y la solicitud registrada.

#### Scenario: Error real
- **WHEN** se repite el registro con el mismo identificador
- **THEN** Swagger muestra el 409 y el error `id_duplicado` devueltos por el backend.

#### Scenario: Instancia sin lectura
- **WHEN** la documentación se obtiene en una instancia sin puerto de lectura
- **THEN** incluye el POST y omite la operación GET por identificador.

### Requirement: Compatibilidad y alcance local

La integración SHALL preservar el enlace a `127.0.0.1`, las respuestas y validaciones de los endpoints existentes y la configuración de persistencia externa al checkout. SHALL servir únicamente los recursos documentales previstos, sin exponer archivos arbitrarios. El componente documental SHALL describir exclusivamente las operaciones habilitadas por la composición de la instancia. El POST de registro privado SHALL figurar en OpenAPI y Swagger UI únicamente cuando esa composición lo habilite. Consultar la documentación SHALL NOT producir altas.

#### Scenario: Ruta de recurso no admitida
- **WHEN** se solicita bajo `/docs/` un archivo no incluido entre los recursos de documentación
- **THEN** no se entrega contenido del sistema de archivos ajeno a dichos recursos.

#### Scenario: Regresión de contratos
- **WHEN** se ejecutan las pruebas HTTP existentes tras integrar la documentación
- **THEN** permanecen los resultados, errores, cabeceras y restricciones previamente comprobados.

#### Scenario: Exposición condicionada de la documentación privada

- **WHEN** se compara la documentación de una instancia con el registro privado y otra sin el registro habilitado
- **THEN** Swagger UI y OpenAPI muestran el POST solo en la primera. Consultar la documentación no crea establecimientos y las rutas previas siguen operativas.

### Requirement: Documentación del listado privado de borradores

La composición demo con RF08 habilitado SHALL incluir GET y POST en el mismo objeto de ruta OpenAPI. GET SHALL describir el esquema bearerPropietarioDemo, los parámetros, las respuestas, cabeceras y ejemplos. Swagger UI SHALL ofrecer ambas operaciones y proteger sus fragmentos de solicitud y almacenamiento del bearer. La variante pública SHALL omitir ambas operaciones privadas.

#### Scenario: L06 — Ejecución y exposición en Swagger

- **WHEN** se ejecuta un alta, el listado con la misma credencial y una consulta sin credencial desde Swagger UI
- **THEN** se observan 201, 200 con el borrador y 401 con desafío, respectivamente. El catálogo público excluye el borrador. La variante deshabilitada omite la ruta privada y conserva sus operaciones públicas.

### Requirement: Documentación de la consulta individual de borrador

La variante privada SHALL exponer en OpenAPI y Swagger el GET individual con parámetro de ruta, bearerPropietarioDemo, respuestas y ejemplos saneados. Swagger SHALL ocultar fragmentos de solicitud privada de las tres operaciones y mantener desactivada la persistencia del bearer. La variante deshabilitada SHALL omitir la ruta individual.

#### Scenario: F05 — Ejecución con dos propietarios en Swagger UI

- **WHEN** el propietario registra, lista y consulta un borrador, un segundo propietario consulta el mismo identificador y se consulta la ficha pública
- **THEN** Swagger muestra 201, 200, 200, 404 y 404, respectivamente. El bearer queda fuera de los fragmentos y el almacenamiento del navegador.

### Requirement: Documentación de la edición privada de borrador

La demo con edición habilitada SHALL describir PATCH y GET en el mismo objeto individual de OpenAPI. SHALL documentar bearerPropietarioDemo, el parámetro de ruta, campos permitidos, omisiones, null y errores ilustrados. Swagger SHALL permitir ejecutar PATCH con las protecciones privadas vigentes. La variante pública SHALL omitir PATCH privado.

#### Scenario: E05 — Edición persistida en Swagger

- **WHEN** se registra, lista, consulta y edita un borrador mediante Swagger y luego se vuelve a consultar
- **THEN** el propietario observa la edición persistida, el segundo propietario recibe 404 y el catálogo público excluye el borrador.
