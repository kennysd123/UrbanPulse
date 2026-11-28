# Filtrar el catálogo público por ubicación

## Why

El catálogo de la demo permite seleccionar un distrito, pero una persona que conoce una calle o referencia debe revisar los resultados para encontrarla. Buscar esos datos públicos amplía el criterio de ubicación de HU01 → RF01 desde el catálogo existente.

## What Changes

- Incorporar el parámetro de consulta opcional `ubicacion` al GET del catálogo. Aplicar coincidencia parcial literal sobre la dirección civil o la referencia pública, con las reglas Unicode de los filtros actuales.
- Combinar el filtro mediante AND con los filtros presentes y aplicarlo a establecimientos publicados antes de paginar. Conservar la respuesta y el comportamiento de las consultas que omiten el parámetro.
- Extender el contrato de esa operación en OpenAPI y acreditar su correspondencia mediante pruebas HTTP y una ejecución en Swagger UI. Actualizar el README de la demo.
- Mantener pendiente el filtro por disponibilidad de RF01. La ficha individual, la gestión de propietarios, la configuración de recursos y las reservas quedan fuera de esta entrega.

## Capabilities

### New Capabilities

- `consulta-catalogo-por-ubicacion` — Define el filtro de ubicación y su contrato verificable en el GET del catálogo de demostración.

### Modified Capabilities

Ninguna. La spec vigente de documentación se aplica como restricción a la extensión de la operación.

## Impact

- **Fuentes aprobadas.** [HU01](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) y [RF01](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) sustentan el criterio de ubicación. [ADR-001, ADR-002, ADR-005 y ADR-008](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) sustentan el módulo, las capas, la API y los repositorios. Los límites conceptuales de ADR-010/011 siguen vigentes.
- **Comportamiento observado.** El [catálogo de la demo](../../../backend/README.md) ya devuelve dirección y referencia en resultados públicos y aplica filtros de texto antes de paginar. El [contrato de documentación de la demo](../../specs/documentacion-api-demo/spec.md) exige Swagger UI local y esquemas y ejemplos acordes con el comportamiento disponible.
- **Superficie futura.** Aplicación, controlador y repositorio del catálogo en Establecimientos, sus pruebas, el GET del catálogo en el registro OpenAPI compartido y la sección correspondiente del README. La fase autorizada crea solo los artefactos de planificación y establece la línea base.
- **Aislamiento.** Worktree en `codex/catalogo-ubicacion-publica` desde `f581293`. Las operaciones HTTP de otros módulos, sus contratos internos, el esquema, las migraciones y `backend/tsconfig.json` están fuera de alcance. La advertencia preexistente de `N04` en otro change se conserva si aparece en la validación global.
