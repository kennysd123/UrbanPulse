# Listado privado de borradores del propietario

## Why

HU06 y RF08 requieren que el propietario gestione su oferta. La demo ya registra borradores con titularidad acreditada. Este incremento permite recuperar su colección privada.

## What Changes

- Incorporar GET paginado en la ruta privada del POST, con identidad de Usuarios, permiso de lectura y filtro de titularidad y borrador en SQLite.
- Documentar y verificar las dos operaciones mediante OpenAPI, Swagger UI y pruebas HTTP sintéticas.

## Capabilities

### New Capabilities

- `listado-privado-borradores-propietario-demo` para la colección paginada propia.

### Modified Capabilities

- `documentacion-api-demo` para la exposición condicional de ambas operaciones privadas.

## Impact

Establecimientos y la composición HTTP de demo. HU06 → RF08, AC04 y RF08 → DA05 → ADR-007. EQ-04 orienta la comprobación de acceso. RC04 y ADR-008 sustentan el repositorio relacional de demo. Se reutilizan las specs de identidad, titularidad y registro privado. RF08 sigue parcial y PC-11 abierto.
