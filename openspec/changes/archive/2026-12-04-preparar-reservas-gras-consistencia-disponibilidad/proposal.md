# Proposal

## Why

M04 HTTPS genera horarios verificables para gras sintético, pero la agenda declara ocupación indeterminada. Una reserva de varios bloques y superficies compartidas requiere demostrar primero que el backend puede excluir adquisiciones incompatibles en la misma transacción. R1 debe producir evidencia reproducible sobre SQLite piloto antes de activar escritores del producto, disponibilidad efectiva o confirmación financiera.

## What Changes

- Proponer un núcleo interno de consistencia M05. Validará selecciones de una cancha con bloques consecutivos, resolverá el conjunto de unidades físicas acreditadas por un puerto y comprobará y persistirá una adquisición experimental completa en SQLite aislada. El registro experimental solo existe en el arnés de prueba. Su presencia nunca representa retención, compra ni reserva confirmada.
- Probar incompatibilidad sobre el mismo recurso y superficies compartidas con conexiones y procesos independientes, rollback, reintento y recuperación. La configuración espacial y ocupaciones operativas se representarán con fixtures explícitos. Incorporar el endurecimiento de fallos y los límites defensivos al diseño revisable.
- Consolidar DF-M05-01–06 como decisiones funcionales aprobadas. Reservas multibloque y exclusión espacial fundamentan R1. Los 600 segundos, tarifas diurna/nocturna, adelanto y gestión operativa quedan para incrementos posteriores. Los criterios de R1 de este expediente siguen pendientes de ratificación.
- Preservar las rutas de M01–M04, la agenda conservadora, SQLite v4 de ejecución y la demo. R1 carece de endpoints, cambios OpenAPI, migración operativa, checkout, retención o confirmación real. El paquete visual M05 y el frontend M04-R2 cerrado son insumos separados.

## Capabilities

### New Capabilities

Ninguna. El comportamiento interno candidato amplía el fundamento de la capability existente de confirmación.

### Modified Capabilities

- `confirmacion-consistente`. Delta aditivo y circunscrito al fundamento interno de gras HTTPS. N01–N10 y los escenarios temporales existentes conservan sus obligaciones y alcance. R1 no acredita la confirmación N04 de extremo a extremo.

## Impact

- Potencial `Apply` posterior y separado en M05. Value objects, puerto y servicio interno, adaptador SQLite experimental y pruebas. El esquema experimental se carga solo en bases temporales. El coordinador HTTPS, la composición pública y el frontend quedan fuera.
- La [spec activa](../../specs/confirmacion-consistente/spec.md), [RF aprobados](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [RN/PC](<../../../Doc/03-diseño-software/01-reglas-de-negocio.md>) y [Plan Maestro](../../../Doc/05-planificacion/01-sprint-03/PLAN-MAESTRO-MODULAR-V2.md) rigen este cotejo. RF04/N01 y referencias al bloque individual requieren formalización de la selección multibloque sin perder indivisibilidad. RN/PC-05 registra históricamente retención sin adopción, y N02 excluye garantía en consulta/coordinación. DF-M05-02 aprueba funcionalmente 600 segundos para una adquisición deliberada. La norma futura deberá delimitar el comando explícito antes de habilitarlo. RF11 y la elección prevista en RF04 se deben alinear con los modos obligatorios o elegibles de DF-M05-04, preservando importe requerido verificado y aplicado. Los documentos consolidados requieren autorización propia.
- PC-04 espacial, PC-05/N04 y PC-11 siguen abiertos. RF13, DF-02, ADR-012 y M08 mantienen su estado. La aprobación de Apply requiere cotejar la futura base integrada con M04-R2 frontend y ratificar la revisión exacta del expediente.
