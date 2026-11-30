# Documentación interactiva de la demo

## ADDED Requirements

### Requirement: Documentación de la edición privada de borrador

La demo con edición habilitada SHALL describir PATCH y GET en el mismo objeto individual de OpenAPI. SHALL documentar bearerPropietarioDemo, el parámetro de ruta, campos permitidos, omisiones, null y errores ilustrados. Swagger SHALL permitir ejecutar PATCH con las protecciones privadas vigentes. La variante pública SHALL omitir PATCH privado.

#### Scenario: E05 — Edición persistida en Swagger

- **WHEN** se registra, lista, consulta y edita un borrador mediante Swagger y luego se vuelve a consultar
- **THEN** el propietario observa la edición persistida, el segundo propietario recibe 404 y el catálogo público excluye el borrador.
