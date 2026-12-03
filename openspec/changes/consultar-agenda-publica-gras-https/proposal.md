# Propuesta · Agenda pública de gras HTTPS R2

## Why

M04-R1 ya genera bloques de gras a partir del horario semanal, pero su lectura es privada. La ficha publicada M02 entrega `recursos: []`, aun cuando M03 conserva recursos activos. RF03 y RN-02 requieren que el cliente pueda consultar todos los bloques de la programación aplicable. La base del piloto carece de fuentes operativas exhaustivas de ocupación, restricciones y relaciones espaciales que permitan afirmar disponibilidad positiva.

## What Changes

- Proyectar los recursos de gras sintético activos en el campo existente `establecimiento.recursos` de la ficha pública M02. M03 aporta sus datos referenciales válidos y M02 conserva la autoridad de publicación.
- Exponer `GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` conforme a D05 ratificada. Derivar la jornada con el generador R1, preservar identidad estable, extremos civiles y `America/Lima`, y distinguir jornada cerrada de configuración indeterminada.
- La primera entrega ratificada publica la **programación con degradación conservadora**. Emite `indeterminado` en todos los bloques generados. El esquema reserva los cinco estados con la semántica y precedencia ratificadas. Cada fuente futura requiere autorización particular.
- Añadir una operación OpenAPI. Modificar la documentación de la ficha existente sin cambiar su forma. Propuesta de **22 operaciones con autorregistro deshabilitado y 23 con autorregistro habilitado**, frente a 21/22 en la base.
- Conservar el perfil demo, los tres endpoints privados R1 y el desglose de responsabilidades. Permanecen diferidos la UI pública, el CRUD de bloqueos, R3 karaoke, tiempo real HTTPS, M05, retenciones y pagos. DF-KARAOKE-01 sigue como candidata. PC-05 y la validación de N04 permanecen abiertos.

## Capabilities

### New Capabilities

- `consulta-agenda-publica-gras`. Proyección pública HTTPS, jornada versionada por recurso y semántica conservadora de disponibilidad con evidencias operativas.

### Modified Capabilities

La capacidad nueva reutiliza los contratos de `gestion-operativa-disponibilidad` sin modificar las operaciones privadas. `gestion-operativa-establecimientos` ya contempla el campo de recursos informativos y la autoridad de publicación. R2 añade la composición concreta para gras en la nueva capability. `agenda-publica-cancha-r3` y `consulta-publica-disponibilidad-cancha` preservan su alcance demo, semántica sintética y rutas históricas.

## Impact

- M02 conserva RF02 y RF15. M03 aporta inventario y modalidad. M04 compone la consulta para HU03/RF03, con HU03 y RF04 relacionados de forma contextual y RF09 como origen del horario gestionado. [Requisitos](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [Reglas RN-02, RN-12/RN-13 y PC-04/05](../../../Doc/03-diseño-software/01-reglas-de-negocio.md)
- Se propone reutilizar SQLite v4, una unidad de lectura consistente y consultas por fecha bajo demanda. La ausencia de fuentes de compromisos en la composición HTTPS conduce a indeterminación, aunque OBS01 esté vigente o las tablas estén vacías.
- El responsable ratificó la proyección, la degradación y el contrato R2. Las fuentes operativas futuras mantienen su propia puerta de aprobación. [Disponibilidad privada vigente](../../specs/gestion-operativa-disponibilidad/spec.md) · [Ficha HTTPS vigente](../../specs/gestion-operativa-establecimientos/spec.md)
