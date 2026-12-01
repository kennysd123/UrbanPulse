# Estandarizar pruebas y cobertura del Sprint 02

## Why

La base limpia de UrbanPulse incluye 24 archivos de pruebas de Node.js y un procedimiento manual de compilación y ejecución. La entrega necesita comandos reproducibles y evidencia de cobertura trazable al SHA evaluado. La docente aceptó Node.js Test Runner según la actualización del responsable del proyecto.

## What Changes

- Proponer un comando único de pruebas que compile TypeScript y ejecute toda la suite existente con `node:test` y `TZ=UTC`.
- Proponer cobertura HTML y LCOV mediante c8 condicionada al remapeo correcto a TypeScript y a la conservación de los resultados de la suite. Mantener LCOV nativo de Node como alternativa.
- Registrar SHA, versiones, comando, ámbito medido, fallos y omisiones. Conservar los reportes generados fuera del índice de Git.

## Capabilities

### New Capabilities

Ninguna. El cambio añade herramientas de verificación de la entrega.

### Modified Capabilities

Ninguna. Se conservan las specs funcionales y sus criterios. En particular, [documentacion-api-demo](../../../specs/documentacion-api-demo/spec.md) sigue delimitando Swagger a las operaciones existentes.

## Impact

Cambios candidatos en `backend/package.json`, `backend/package-lock.json` si se adopta c8, `backend/scripts/run-tests.mjs` y `backend/README.md`. La línea base es `f01f7aa2d6e623bb0a40af1683c5d02e826a8b52`. Se conserva `backend/tsconfig.json`, la suite existente, ADR-001/002 y sus fronteras de código. El trabajo excluye confirmación, pagos, disponibilidad pública y los archivos de Antigravity. No se introduce un requisito de negocio ni se adopta un stack productivo. El aviso del delta N04 queda en su change dueño.
