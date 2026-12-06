# Proposal

## Why

El inicio Gras ya compromete en SQLite v6 una obligación M08 A3 pendiente correlacionada con proceso, retención y operación. El núcleo R1/R2A resuelve dinero, autenticidad/normalización, idempotencia y recuperación en aislamiento. Falta componer esa continuidad sobre la identidad A3 y acordar la frontera de aplicación y confirmación con M05.

## What Changes

- Proponer lectura y continuación sobre la obligación y operación A3, con receptor histórico, PEN y condiciones congeladas. Reusar las reglas R1/R2A para intento único, guarda durable, recuperación por consulta, evidencia y aplicación idempotente.
- Preparar correlación, incidencias y una proyección autorizada de conciliación. Separar estado observado del proveedor, verificación, aplicación y confirmación. Un aprobado tardío queda trazable y puede quedar sin aplicar conforme a las guardas del destino.
- Definir un puerto interno coordinable con M05 y un primer corte verificable con simulación aislada. La autoridad de confirmación y ciclo de vida permanece en el Propose de M05. RF13, compensaciones, liquidación y devolución operativa requieren sus decisiones propias.
- Mantener Mercado Pago Perú como prioridad R2B. Preparar integración posterior solo con variante, cuenta, entorno y receptor acreditados y autorización específica. Puertas de laboratorio cerradas, sin órdenes, OAuth nuevo, adaptador real ni producción en este Propose.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `gestion-operativa-pagos` — continuar la obligación A3, verificar y conciliar observaciones, y aplicar con destino acreditado sin duplicar efectos ni invadir la autoridad de M05.

## Impact

- Base `b463f047dc302be75b9aac85acbf4f8d0ea84af0`, tree `2607c7634e639be4887edbe6549fb59ff50b4201`. Regresión de referencia provista: backend 1861 PASS/4 SKIP, M08 29/29 y Verify integrado R4 4/4. No se reejecutan suites de producto en Propose.
- A3 ya está en composición integrada. R1/R2A conserva sus componentes internos y arnés históricos. El incremento propone extensiones acotadas de M08, con composición, esquema global, HTTP/OpenAPI y OBS01 de custodia compartida. SQLite queda en v6 hasta decisión conjunta.
- RF11/18/19, DP-03/04/12 y N04–N08 son referencias normativas conforme a su alcance vigente. ADR-012 sigue propuesto, RF13 y las decisiones operativas de PC-05/07/08/10/11 siguen pendientes. Este expediente no sustituye el change de confirmación ni el de inicio comercial.

