# Consulta privada individual RF08

## Why

HU06 y RF08 requieren que el propietario pueda recuperar un borrador que ya registró o encontró en su listado.

## What Changes

Agregar GET individual de borrador propio a la demo privada de Establecimientos y verificar su contrato en HTTP y Swagger.

## Capabilities

### New Capabilities

- `consulta-privada-borrador-propietario-demo` para la consulta privada por identificador.

### Modified Capabilities

- `documentacion-api-demo` para describir la ruta individual y conservar la protección del bearer.

## Impact

Se conserva HU06 → RF08, RF08 y AC04 → DA05 → ADR-007. EQ-04 orienta la comprobación de acceso. RC04 y ADR-008 sustentan la lectura relacional. Aplican las specs de identidad, alta y listado de RF08. PC-11 sigue abierto.
