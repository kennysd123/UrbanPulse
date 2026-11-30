# Documentación interactiva de la demo

## ADDED Requirements

### Requirement: Documentación de la consulta individual de borrador

La variante privada SHALL exponer en OpenAPI y Swagger el GET individual con parámetro de ruta, bearerPropietarioDemo, respuestas y ejemplos saneados. Swagger SHALL ocultar fragmentos de solicitud privada de las tres operaciones y mantener desactivada la persistencia del bearer. La variante deshabilitada SHALL omitir la ruta individual.

#### Scenario: F05 — Ejecución con dos propietarios en Swagger UI

- **WHEN** el propietario registra, lista y consulta un borrador, un segundo propietario consulta el mismo identificador y se consulta la ficha pública
- **THEN** Swagger muestra 201, 200, 200, 404 y 404, respectivamente. El bearer queda fuera de los fragmentos y el almacenamiento del navegador.
