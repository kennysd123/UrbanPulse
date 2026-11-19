# Proposal

Estado: propuesta documental R1 para revisión humana. D1–D6 cuentan con conformidad técnica para diseñar, no con aprobación normativa registrada ni autorización Apply. Mandato: G7-F9-OPENSPEC-PREPARATION-01, 17/11/2026. Los informes G7-F9 anteriores son antecedentes del encargo, no archivos normativos supuestos.

## Why

El núcleo temporal valida periodos, pero no acredita disponibilidad efectiva: la ausencia de filas no demuestra cobertura completa ni compatibilidad espacial. Se necesita un contrato interno verificable antes de implementar un evaluador sintético y antes de plantear fuentes operativas.

## What Changes

- Proponer D1: cancha identificada, fecha inicial y bloque exacto, sin ajuste automático.
- Proponer D2: evidencia espacial pertinente, trazable y suficiente; sin independencia inferida.
- Proponer D3: cobertura de ocupaciones e impedimentos, diferenciando vacío acreditado, parcial y desconocido.
- Proponer D4: visión lógica coherente, sin elegir motor o mecanismo.
- Proponer D5: conclusiones y precedencia, separando incertidumbre funcional de fallos técnicos.
- Proponer D6: configuración explícita por recurso y fecha. La unicidad de bloqueId dentro de una revisión, rechazando incluso repeticiones idénticas, es una precisión nueva pendiente de aprobación.
- Diseñar Dominio puro y Aplicación con puerto compuesto de lectura; fixtures identificados como sintéticos. No crear código en esta fase.

### Fuentes y trazabilidad

| Fuente vigente | Relación y límite |
|---|---|
| [HU](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md), [RF](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [RN/PC](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) | HU03/RF03 es la consulta de cancha; HU07/RF09 aporta configuración. HU03/RF04 es contextual; el evaluador no implementa reserva directa. RF01 es contexto de futura búsqueda por disponibilidad. No se inventa origen de RF09 en drivers. |
| [Spec vigente](../../specs/confirmacion-consistente/spec.md) | A-01–A-05 y N01–N10 se conservan por referencia, sin duplicar ni modificar requisitos. N02 niega retención; N03/N04 mantienen todas las guardas. |
| [Aprobaciones G5/G6-B](../precisar-periodos-temporales-pc-04/approval.md) | Aprobación temporal concreta conservada. No se extiende a ocupación efectiva, espacios compartidos o mecanismos concurrentes. |
| [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) y [SDD](../../../SDD.md) | ADR-003/004/008/009 y cuatro capas; repositorios y relacional sin motor definitivo. Aprobación de contenido, Apply y operaciones de publicación son puertas separadas. |

Las obligaciones temporales existentes son hechos aprobados. La insuficiencia de una lista vacía sin cobertura es consecuencia de exigir evidencia válida. D1–D6 y sus contratos son propuestas nuevas. PC-04, P04-05, PC-05 y PC-11 siguen abiertos. No se detecta conflicto que exija modificar fuentes vigentes; las cabeceras históricas se interpretan junto con sus aprobaciones posteriores, sin reescribirlas.

## Capabilities

### New Capabilities

- `evaluacion-interna-disponibilidad-cancha`: evaluación informativa interna y sintética por selección exacta y evidencia explícita.

### Modified Capabilities

Ninguna. La capability de confirmación se referencia, no se sincroniza ni amplía. Se crea un change separado porque el temporal excluye materias operativas ahora propuestas.

## Impact

La fase actual escribe exclusivamente este change, incluido [approval.md](approval.md) pendiente. El [design](design.md) delimita seis archivos nuevos y dos existentes para implementación futura autorizada, sin endpoints, persistencia operativa ni dependencias adicionales. TypeScript sigue la demo existente; no selecciona el stack definitivo.

El evaluador sintético no acredita RF03 operativo. Las fuentes reales requieren cobertura de compromisos externos, mantenimiento, autoridad y permisos, además de un mecanismo de lectura probado. Confirmación requiere PC-05 y guardas financieras independientes; ADR-012 conserva su estado propuesto.

Excluidos: karaoke, salón, recreo, recursos compuestos, gestión de relaciones compartidas, cargas manuales o integraciones externas, administración real, autenticación, reservas, retenciones, cancelación RF13, pagos y confirmación. Redis/RabbitMQ no participan. Sin cambios en documentos cerrados, changes históricos, specs principales, decision-workspace o handoff. No Apply, Sync, Archive, staging, commit o push.
