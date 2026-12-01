# Proposal: notificar-cambios-agenda-cancha-tiempo-real

## Why

Actualmente, la agenda pública de cancha **R3** (`GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`) y la vista **UI-C04** dependen de consulta inicial, recarga manual o sondeo periódico para reflejar cambios confirmados por el propietario mediante **RF09-D** (`POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques`).

Se requiere preparar la arquitectura y especificación de un canal de notificaciones en tiempo real (con **Socket.IO** como candidato preferente bajo **ADR-013 candidato**) que avise al cliente cuando una mutación relevante haya sido confirmada en SQLite, preservando a **REST R3** como fuente autoritativa y manteniendo intactas las fronteras de **Clean Architecture** y el **Monolito Modular**.

## What Changes

Este incremento corresponde exclusivamente a **Propose R1** (planificación, diseño arquitectónico y especificación OpenSpec), sin modificar código funcional ni `frontend/`:

1. **ADR-013 candidato** ([ADR-013](../../../Doc/01-analisis-de-sistema/adr/ADR-013-notificaciones-tiempo-real-agenda.md)): comparación formal entre REST polling, SSE y Socket.IO; evaluación de Outbox vs. emisión directa post-commit; principios de Clean Architecture y escenario de calidad (`p95 <= 2s` con >= 30 mutaciones sintéticas).
2. **Especificación OpenSpec** (`specs/notificacion-tiempo-real-agenda-cancha/spec.md`): requisitos normativos de emisión post-commit en RF09-D, suscripción/desuscripción segura por `recursoId` público, privacidad de carga útil, recuperación REST R3 y escenarios de aceptación.
3. **Diseño técnico y contrato de eventos** (`design.md` y `contrato-eventos.md`):
   - Punto exacto de emisión tras `COMMIT` en `RepositorioRecursosPropiosDemoSql.ejecutar` / `ControladorRevisionBloquesPiloto`.
   - Condiciones estrictas de emisión (`cambioAplicado === true` y modificación pertinente para R3; prohibición ante rollback, `409`, `400`, `401`, `403`, `404`, `503` o conjunto idéntico).
   - Derivación de fechas afectadas según la proyección real de R3 (agrupación por `fecha_inicio`, tratamiento explícito de bloques nocturnos).
   - Contrato Socket.IO (`agenda.cambiada`, `suscribir`, `desuscribir`, límites, validación, deduplicación, proxy de mismo origen).
   - Contrato de recuperación frontend para **Antigravity 01** en UI-C04.
   - Entorno aislado futuro en puerto backend `30221` con SQLite sintética propia.
4. **Plan de tareas e inventario** (`tasks.md`), registro de revisión (`approval.md`) y handoff técnico para Antigravity 01.

## Non-Goals (Fuera de alcance en Propose R1 y en este incremento)

- **No** ejecutar Apply, **no** instalar `socket.io`, **no** modificar código fuente backend ni `frontend/`.
- **No** adoptar definitivamente ADR-013 sin aprobación humana.
- **No** sustituir REST R3, transacciones SQLite, guardas de concurrencia ni evidencias G7.
- **No** implementar reservas ni pagos reales, ni cerrar **PC-05** o **RF13**.
- **No** extender Redis (ADR-010) ni RabbitMQ (ADR-011) a disponibilidad o agenda.
- **No** alterar la rama integrada (`integration/urbanpulse-expansion-funcional`), el worktree de Antigravity 01 ni las bases SQLite activas (`30218` y `30222`).

## Sources and Approval Baseline

| Fuente | Estado de aprobación | Uso en este change |
|---|---|---|
| `AGENTS.md` y `SDD.md` | Vigentes | Reglas de arquitectura, jerarquía documental y puertas humanas SDD. |
| `ADR-001`–`ADR-009` | Adoptadas | Monolito modular, Clean Architecture (4 capas), API REST, repositorios, disponibilidad integrada. |
| `ADR-010`, `ADR-011` | Aprobadas conceptualmente / cerradas documentalmente | Límites estrictos de Redis y RabbitMQ (exclusivos de fichas públicas). |
| `ADR-012` | Propuesta | Contexto financiero; fuera de alcance de este change. |
| `ADR-013` (candidato) | **Propuesta (pendiente aprobación humana)** | Justificación de Socket.IO como canal de invalidación de agenda. |
| Specs `agenda-publica-cancha-r3`, `configuracion-operativa-bloques-cancha-rf09-demo`, `agenda-publica-cancha-ui-c03-c04`, `consulta-privada-configuracion-temporal-rf09-demo` | Vigentes / sincronizadas | Contratos actuales de R3, RF09-D, UI-C04 y RF09-C que deben preservarse. |
| `PC-01`–`PC-12`, `RF13` | Pendientes | Se mantienen explícitamente abiertos; no se cierran por inferencia. |

## Capabilities

### New Capabilities
- `notificacion-tiempo-real-agenda-cancha`: Canal de notificaciones de invalidación de agenda pública de cancha mediante Socket.IO post-commit con recuperación autoritativa por REST R3.

### Modified Capabilities
- Ninguna spec existente se modifica destructivamente; las capacidades `agenda-publica-cancha-r3`, `configuracion-operativa-bloques-cancha-rf09-demo` y `agenda-publica-cancha-ui-c03-c04` conservan íntegramente sus contratos vigentes.

## Impact

- **Backend (futuro Apply):** Capa de Aplicación (`PuertoNotificacionAgendaPublica`), Infraestructura/Presentación (`ServidorSocketAgendaPublica`, `ServidorDemoSolicitudesHttp`, `app-demo-establecimientos.ts`), composición post-commit de RF09-D y pruebas automatizadas en entorno aislado (`30221`).
- **Frontend (futuro incremento coordinado con Antigravity 01):** Proxy `/socket.io` en `frontend/vite.config.ts` y cliente de suscripción/recuperación en UI-C04 (sin cambios en este Propose R1).
