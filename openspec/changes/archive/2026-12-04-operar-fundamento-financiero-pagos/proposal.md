# Proposal

## Why

La base integrada aporta identidad HTTPS, catálogo, recursos, horarios y un ensayo de consistencia de reservas. M08 necesita un núcleo financiero propio y verificable antes de conectar cobros reales o consumir condiciones operativas de reservas y eventos.

## What Changes

- Diseñar una capacidad interna para fijar obligación, operación e intentos en PEN, registrar transiciones trazables, recuperar resultados durables y proteger la aplicación única. Compartir el núcleo entre gras, karaoke, salón y recreo mediante condiciones acreditadas por la autoridad de cada modalidad.
- Implementar posteriormente dominio, casos de uso y adaptador SQLite verificable en bases temporales. Preparar el esquema modular para integrarlo con el coordinador cuando se acuerden orden y versión. R1 se prueba por puertos internos, con adaptadores de autoridad y proveedor confinados a pruebas.
- Mantener la superficie HTTP de ambos perfiles. El alta desde un usuario requiere autoridades operativas reales. Receptor vinculado, checkout, webhooks, verificación de proveedor y conciliación corresponden a R2. Confirmación, visor financiero y recepción de saldo corresponden a R3.
- Preservar DF-M05-01–06 en su ámbito. Formalizar con M05 la correspondencia entre RF04/RF11 y DF-M05-04 para gras antes de habilitar el inicio operativo. DF-KARAOKE-01, DF-02 detallada, PC-04 espacial, PC-05/N04 operativo, PC-11, RF13 y ADR-012 siguen en su estado vigente.

## Capabilities

### New Capabilities

- `gestion-operativa-pagos`. Fundamento interno de operación, obligación, intento, evidencia, aplicación y recuperación.

### Modified Capabilities

Ninguna. [Confirmación consistente](../../specs/confirmacion-consistente/spec.md) conserva N01–N10, la semántica temporal y el ensayo M05. Las guardas financieras que comparte con M08 se referencian sin migrar obligaciones.

## Impact

- La revisión efectiva parte de `integration/sprint03-m05-r1-dt-fe01`, commit `d592f6d2b28f7c3b944ef5df7c7f419ee4d63072`, tree `04fa471567f205cd96b527267316f754cf5ca1fe`. Diagnóstico y contratos en el [diseño](design.md).
- Fuentes de control. [RF](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [RN y PC](<../../../Doc/03-diseño-software/01-reglas-de-negocio.md>), [ADR-012](../../../Doc/01-analisis-de-sistema/adr/ADR-012-modelo-pagos-mvp.md), [Plan Maestro V2](../../../Doc/05-planificacion/01-sprint-03/PLAN-MAESTRO-MODULAR-V2.md), [backlog Sprint 03](../../../Doc/05-planificacion/01-sprint-03/BACKLOG-SPRINT03.md) y [aprobación M05-R1](../archive/2026-12-04-preparar-reservas-gras-consistencia-disponibilidad/approval.md).
- El Plan y backlog condicionan el incremento de intención/verificación/conciliación a validar modelo y receptor. Se propone adelantar únicamente el fundamento interno. El piloto SQLite v4 es un hecho de implementación, con alcance acotado. RC04 conserva la decisión general de persistencia relacional.
