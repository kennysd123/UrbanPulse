# Proposal

## Why

M08-R1 ya protege obligaciones, intentos, evidencias y aplicación única. El laboratorio acreditó parcialmente una identidad sintética peruana, mientras que el ambiente financiero y la variante de checkout permanecen sin acreditar. M08-R2A permite diseñar y verificar localmente la preparación, el despacho y la recuperación con esos límites.

## What Changes

- Ampliar la capability existente con contratos internos para preparar un despacho, identificar y versionar la asociación del receptor, clasificar identidad y ambiente de forma independiente, registrar el intento de comunicación y consultar su resultado.
- Probar en aislamiento un adaptador determinista con respuestas de aprobación, rechazo definitivo, pendiente, timeout, incertidumbre, duplicados, contradicciones y discrepancias de receptor, importe o moneda. Las evidencias experimentales solo son admisibles en el arnés.
- Definir recuperación y conciliación local tras una interrupción mediante la unidad de trabajo de M08-R1. La persistencia de la intención de despacho antecede a la llamada. Las consultas sobre ese mismo intento conservan la correlación. Los eventos de prueba se autentican con el contrato interno y se contrastan con una respuesta autoritativa simulada.
- Delimitar una fase posterior, denominada R2B en esta propuesta, para el adaptador real, OAuth efectivo, webhooks, liquidación y validación de proveedor. El [Plan Maestro V2](../../../../Doc/05-planificacion/01-sprint-03/PLAN-MAESTRO-MODULAR-V2.md) condiciona M08-R2 a proveedor y receptor. R2A ejecutaría únicamente la preparación interna autorizada por el dictamen de este encargo. La condición del plan sigue vigente para toda capacidad remota.
- Mantener los contratos HTTP actuales. El alcance usa puertos internos y un arnés local. Conserva aparte cualquier habilitación de DDL operativo, nueva versión global SQLite, retención, confirmación, devolución externa, recepción de saldo, frontend, Fly.io y CI/CD.

## Capabilities

### New Capabilities

Ninguna. El incremento amplía el comportamiento de M08 dentro de su frontera existente.

### Modified Capabilities

- `gestion-operativa-pagos`: añadir requisitos internos de elegibilidad, despacho durable, recuperación, recepción no confiable y simulación aislada. Los cinco requisitos y 18 escenarios de R1 conservan su alcance en la [spec vigente](../../../specs/gestion-operativa-pagos/spec.md).

## Impact

- Base efectiva más reciente acreditada localmente: `integration/urbanpulse-funcional`, `af1ad6c80036bfd903e8cf3622cd129f1b0d6371`, tree `f94657ed5364b3c3f4b4d2e6709b770ea2687c68`. Integra CF01, M08-R1, SEC01, F02/F04 y FE-CF01. La ejecución de CI publicada para `b8c213a` corresponde a un ancestro de esta base. [CI registrado](https://github.com/kennysd123/UrbanPulse/actions/runs/47536168615).
- Afectación candidata acotada a M08 y suite aislada. CF02/M05 aportarán autoridad comercial y operacional en otro corte. Los archivos de composición, esquemas operativos, OpenAPI y pipelines quedan fuera de las escrituras de R2A. [Diseño](design.md).
- Se trazan RF11, RF12, RF18 y RF19 como requisitos aprobados que motivan el fundamento, con alcance parcial. La verificación externa y confirmación plena siguen pendientes. [Requisitos funcionales](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [Confirmación consistente](../../../specs/confirmacion-consistente/spec.md) · [ADR-012 propuesta](../../../../Doc/01-analisis-de-sistema/adr/ADR-012-modelo-pagos-mvp.md).
- El handoff saneado confirma SB01 parcial, identidad A en MPE y ambiente no acreditado. Cero vendedores vinculados, 0/12 casos completos y puertas B y D cerradas. El expediente local de continuidad conserva la referencia verificable al ZIP. Las capacidades de R2A se prueban con dobles y quedan independientes de esos bloqueos.
