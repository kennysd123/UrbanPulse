# Proposal

Estado: propuesta documental `Propose R1` para revisión humana (`URBANPULSE — G7-F13-BLQ2-DECISION-AND-MICRO-PROPOSE-01`, 27/11/2026, `America/Lima`). Fase estrictamente limitada a planificación documental: **no autoriza `Apply`**, modificaciones de código, `staging`, `commit`, `push`, `PR`, `Sync` ni `Archive` ([approval.md](approval.md)).

## Why

La auditoría de precedencia realizada en [G7-F13 Propose R2](../acreditar-ocupaciones-sinteticas-cancha-demo/design.md) sobre [evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts) identificó el bloqueo `BLQ-G7-F13-P2-01`: cuando `paquete.ocupaciones` es `'conocida'` y `paquete.espacial` es desconocida (`!espacioValido` en Etapa 12 línea `1791`), o cuando el bloque consultado está ausente en configuración completa (**Etapa 8**, líneas `1456–1548`), o cuando existe un efecto coincidente en la misma cancha (**Etapa 11**, líneas `1758–1768`), el evaluador vigente de [G7-F9](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) no comprueba la pertenencia al corte (`esVersionValidaEnCorte`) ni las contradicciones intrínsecas de respaldo sobre `paquete.ocupaciones.respaldo` y `ocupaciones.contenido.cobertura[clase]` (`completa` / `no-aplicable`), ni el corte de `efectos` `'conocida'` en Etapa 8. Ello permitiría emitir `impedido` (`bloque-no-configurado` o `uso-incompatible`) sustentado en evidencias de ocupación fuera de corte o contradictorias, u ocultar incoherencias de corte de coberturas tras `evidencia-espacial-insuficiente`.

Mediante decisión humana expresa (`URBANPULSE — G7-F13-BLQ2-DECISION-AND-MICRO-PROPOSE-01`), se seleccionó **`BLQ-2`** y se rechazó **`BLQ-1`** (rechazando adelantar indiscriminadamente incoherencias de ocupación a la Etapa 2, lo que alteraba las Etapas 5, 6 y 9 y ocultaba `evidencia-contradictoria` en Etapa 10), autorizando proponer este micro-change previo y acotado como prerequisito bloqueante antes de cualquier `Apply` de [acreditar-ocupaciones-sinteticas-cancha-demo](../acreditar-ocupaciones-sinteticas-cancha-demo/proposal.md).

## What Changes

- **Helper interno puro en Dominio (propuesta para futuro `Apply`):** añadir exclusivamente en [evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts) una verificación interna pura —reutilizando `esVersionValidaEnCorte`, `verificarProcedencia`, `verificarRespaldo`, `hayColisionDeEvidencia`, `mismoRecursoUso`, `conjuntosIguales` y `primerMotivo`— que evalúe incoherencias de corte (`"vision-no-coherente"`) y contradicciones pertinentes de respaldo/inventario (`"contradictorio"`) sobre `paquete.ocupaciones.respaldo`, las coberturas declaradas `'completa'` o `'no-aplicable'` y (en Etapa 8) los efectos `'conocida'`, protegiendo únicamente las **Etapas 8 y 10** y los retornos concluyentes dependientes de ellas (`bloque-no-configurado` y `uso-incompatible`).
- **Preservación estricta de precedencia `D5` y no adelantamiento de insuficiencias ni de proyección exhaustiva:** mantener intactas las Etapas 1–7, 9 y 12; preservar en Etapa 8 y Etapa 10 la prioridad de `evidencia-contradictoria` sobre `vision-no-coherente`; comprobar la pertenencia al corte de una concesión resoluble antes de clasificar su retiro/falta de capacidad como mera insuficiencia; **no** adelantar a Etapas 8 o 10 la igualdad exhaustiva de proyección `conjuntosIguales(hechoInv.datos.miembros, efectosDeEstaClase)` ni transformar respaldos o testigos ausentes (`"insuficiente"`, como `H5.4`) en contradicciones.
- **Suite unitaria dirigida de diez casos mixtos en Dominio:** especificar en [evaluar-disponibilidad-cancha.test.ts](../../../backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts) pruebas deterministas e invariantes al orden para los diez escenarios mixtos de `G7-F13-PROPOSE-R2`, además de verificar en futuro `Apply` la preservación de los tests históricos (`H5.4`, `R2 A1`, `R2 C1`, `R2 D1`, `R2 E1`, `R2 G1`, `H1.1`, `H2.2`, `H3.1`, `H6.3`, `REM04`–`REM12`).

### Separación de niveles documentales

- **Hechos aprobados vigentes:** [ADR-001 y ADR-002](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) (Monolito Modular y Clean Architecture: las reglas de precedencia semántica residen en Dominio y nunca se duplican en Infraestructura), [DF-01–DF-06 y DP-01–DP-12](../../../Doc/01-analisis-de-sistema/05-restricciones.md), [RN-01–RN-25](../../../Doc/03-dise%C3%B1o-software/01-reglas-de-negocio.md), [confirmacion-consistente](../../specs/confirmacion-consistente/spec.md) y la spec principal vigente [evaluacion-interna-disponibilidad-cancha](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) (que permanece intacta hasta un `Sync` autorizado posteriormente).
- **Decisión humana de diseño vigente:** selección expresa de `BLQ-2`, rechazo de `BLQ-1` y excepción limitada a `DH-G7-F13-01` circunscrita exclusivamente a `evaluar-disponibilidad-cancha.ts` y `evaluar-disponibilidad-cancha.test.ts` para proteger Etapas 8, 10 y sus retornos concluyentes dependientes. **No autoriza `Apply`.**
- **Propuesta de este micro-change (pendiente de revisión y aprobación humana):** delta `MODIFIED` sobre `D4` y `D5` en [spec.md](specs/evaluacion-interna-disponibilidad-cancha/spec.md), diseño puntual del helper en [design.md](design.md) y lista de tareas en [tasks.md](tasks.md). La compatibilidad con las pruebas históricas se razona estáticamente en `design.md` y no se declarará acreditada por ejecución hasta un `Apply` posterior autorizado.
- **Decisiones pendientes intactas:** permanecen abiertos **PC-04**, **P04-05**, **PC-05**, **PC-11**, **RF13** (pendiente) y **ADR-012** (propuesta).

### Exclusiones explícitas

- Cualquier cambio en `contrato-evaluacion-cancha.ts`, `consultar-disponibilidad-cancha.ts`, `puerto-evidencias-disponibilidad-cancha.ts`, G7-F10, G7-F11 o G7-F12.
- Cualquier duplicación de precedencia `D5` en Infraestructura, DDL SQLite o implementación de G7-F13.
- Modificación directa de `openspec/specs/evaluacion-interna-disponibilidad-cancha/spec.md` antes de un `Sync` expresamente autorizado.
- Reservas reales, pagos, retenciones, cancelaciones (`RF13`), endpoints REST o políticas operativas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `evaluacion-interna-disponibilidad-cancha`: precisar en `D4 — Visión lógica coherente` y `D5 — Conclusiones y precedencia` la validación en Dominio de incoherencia de corte y contradicciones pertinentes sobre el respaldo exterior de `ocupaciones`, los respaldos de coberturas `'completa'` y `'no-aplicable'` y los efectos `'conocida'` en las Etapas 8 y 10 antes de emitir `impedido` o caer en insuficiencias de Etapa 12, preservando intactas las Etapas 1–7, 9 y 12 y la prioridad de contradicción sobre visión incoherente.

## Impact

- **Trazabilidad:** [Historias de usuario](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) y [Requisitos funcionales](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) (`HU03/RF03` directos en alcance sintético informativo; `HU07/RF09` contextuales para bloques; `HU03 -> RF04` asociación contextual; `RF13` pendiente); [Catálogo ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) (`ADR-001`, `ADR-002`, `ADR-003`, `ADR-004`, `ADR-008`, `ADR-009` adoptadas; `ADR-012` propuesta); [Reglas de negocio](../../../Doc/03-dise%C3%B1o-software/01-reglas-de-negocio.md) (`RN-02`, `RN-12`, `RN-13`; `PC-01–PC-12` abiertos).
- **Superficie prevista para futuro `Apply` (exclusivamente tras aprobación humana de las huellas de este micro-change):**
  - `backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts`
  - `backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts`
  - Cero otros archivos tocados; su finalización, verificación y aprobación son condición previa obligatoria para habilitar un futuro `Apply` de [acreditar-ocupaciones-sinteticas-cancha-demo](../acreditar-ocupaciones-sinteticas-cancha-demo/proposal.md).
