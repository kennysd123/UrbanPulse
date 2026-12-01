# Validar rendimiento y SQLite del Sprint 02

## Why

EQ-01 especifica consultas concurrentes y observación de latencia y errores, con procedimientos y umbrales pendientes. La demo ya reúne catálogo y ficha con SQLite. La entrega necesita medir ese alcance con datos reproducibles y explicar el comportamiento de sus consultas.

## What Changes

- Proponer perfiles k6 para smoke y carga progresiva sobre catálogo y ficha, con un objetivo experimental de hasta 2 000 VU.
- Proponer un conjunto sintético determinista, planes SQLite con parámetros representativos y mediciones separadas de las duraciones SQL y HTTP.
- Registrar una matriz EQ-01 a EQ-08 con evidencia directa, indirecta, pendiente y fuera del alcance implementado. Distinguir calentamiento local de la estrategia conceptual de Redis.

## Capabilities

### New Capabilities

Ninguna. Se añade un procedimiento técnico de medición.

### Modified Capabilities

Ninguna. Se mide el comportamiento existente y se preserva el documento de [escenarios EQ](../../../../Doc/01-analisis-de-sistema/08-escenarios-atributos-calidad.md).

## Impact

Candidatos en `backend/performance/eq01.k6.js`, `backend/performance/sqlite-eq01.mjs` y `backend/README.md`. Scripts de laboratorio, evidencias y datos de prueba separados de las rutas de producto. Sin cambios a SQL de producto, API, reglas de negocio, módulos ni etapas históricas. ADR-009 es precedente aprobado de optimización de consultas de disponibilidad. ADR-010/011 tienen aprobación conceptual para fichas públicas e invalidaciones, con implementación fuera de esta propuesta. El ensayo base usa `f01f7aa2d6e623bb0a40af1683c5d02e826a8b52` o el SHA de entrega verificado. Una eventual disponibilidad pública requiere aprobación y validación en su propio change antes de medirla por separado.
