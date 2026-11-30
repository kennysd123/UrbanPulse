# Edición privada de borradores

## Why

HU06 y RF08 requieren que un propietario corrija la información de un borrador que ya administra en la demo.

## What Changes

Agregar PATCH a la ruta individual privada. Validar el alcance antes de interpretar el cuerpo y confirmar los campos permitidos en una sola transacción.

## Capabilities

### New Capabilities

- `edicion-privada-borrador-propietario-demo` para edición parcial.

### Modified Capabilities

- `consulta-privada-borrador-propietario-demo` para actualizar Allow de la ruta compartida.
- `documentacion-api-demo` para PATCH y su contrato interactivo.

## Impact

HU06 → RF08, RF08 y AC04 → DA05 → ADR-007. EQ-04 orienta la comprobación de acceso. RC04 y ADR-008 sustentan la persistencia de demo. Se conservan identidad, titularidad y contratos previos de RF08. PC-11 sigue abierto.
