# Documentación interactiva de la demo

## ADDED Requirements

### Requirement: Documentación del listado privado de borradores

La composición demo con RF08 habilitado SHALL incluir GET y POST en el mismo objeto de ruta OpenAPI. GET SHALL describir el esquema bearerPropietarioDemo, los parámetros, las respuestas, cabeceras y ejemplos. Swagger UI SHALL ofrecer ambas operaciones y proteger sus fragmentos de solicitud y almacenamiento del bearer. La variante pública SHALL omitir ambas operaciones privadas.

#### Scenario: L06 — Ejecución y exposición en Swagger

- **WHEN** se ejecuta un alta, el listado con la misma credencial y una consulta sin credencial desde Swagger UI
- **THEN** se observan 201, 200 con el borrador y 401 con desafío, respectivamente. El catálogo público excluye el borrador. La variante deshabilitada omite la ruta privada y conserva sus operaciones públicas.
