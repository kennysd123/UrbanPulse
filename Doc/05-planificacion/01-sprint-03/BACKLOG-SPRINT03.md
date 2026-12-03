# Backlog priorizado — Sprint 03

Los cortes definen entregas verificables. El orden evita revisar dos veces la misma frontera y deja trabajar en paralelo donde la dependencia sea un contrato explícito. [Plan](PLAN-MAESTRO-MODULAR-V2.md) · [Dependencias](MATRIZ-DEPENDENCIAS.md)

| Prioridad | Incremento | Puede comenzar | Entrega y condición de paso |
|---|---|---|---|
| P0 | M01 acceso desplegable | Backend y frontend integrados y verificados localmente | Identidad y sesión HTTPS disponibles en la base común. [R1](../../../openspec/changes/archive/2026-12-02-completar-identidad-acceso-usuarios/approval.md) y [R2](../../../openspec/changes/archive/2026-12-02-ajustar-longitud-minima-contrasena/approval.md) preservan su trazabilidad. Publicación pendiente. |
| P0 paralelo | Publicación acotada | Inventario y propuesta técnica en paralelo con M01 | Build repetible, composición sin demo, HTTPS, REST/Socket.IO, salud, configuración, secretos, respaldo/reversión verificados. Hosting y motor por aprobar |
| P0 paralelo | Decisión PC-05/N04 | Diseño desde el contrato vigente y ejemplos de datos incompatibles | Mecanismo candidato, fallos, atomicidad y pruebas S08/S09 revisados antes de implementar confirmación |
| P0 paralelo | Formalización DF-02 | Preparar trazabilidad HU05/HU08 y RF07/10/12 | Revisar cotización, versión, aceptación, iniciador y cambios. Dejar la habilitación completa de eventos detrás de la revisión |
| P1 | M02 gestión y catálogo operativos | Backend R1 y Frontend R1 verificados, cerrados formalmente e integrados localmente en `integration/sprint03-m02-m03-r1` | Backend y Frontend M02 integrados localmente en alcance R1 (sin publicar). RF16 parcial y filtro de disponibilidad diferido a M04. [Evidencia Backend R1](../../../openspec/changes/archive/2026-12-02-operar-establecimientos-en-perfil-https/approval.md) · [Evidencia Frontend R1](../../../openspec/changes/archive/2026-12-03-integrar-gestion-establecimientos-frontend/approval.md) |
| P1 | M03 recursos y configuración | Backend R1 integrado localmente en `integration/sprint03-m02-m03-r1`; Frontend M03 pendiente desde la base integrada | Inventario privado HTTPS M03 integrado en backend (SQLite v3, 6 operaciones); M03 frontend pendiente; RF09-C/D HTTPS, desactivación activa con evidencia de compromisos y adelanto cancha/karaoke pendientes. [Evidencia Backend R1](../../../openspec/changes/archive/2026-12-03-operar-recursos-en-perfil-https/approval.md) |
| P1 | M04-R1 horario semanal y generación privada de gras | Backend implementado, verificado y cerrado localmente | Integrar el backend R1 y preparar UI-P12 sobre el contrato privado. [Evidencia Backend R1](../../../openspec/changes/archive/2026-12-03-operar-disponibilidad-en-perfil-https/approval.md) |
| P1 diferido | M04-R2 agenda pública de gras | Pendiente de ratificación de visibilidad, ocupación y alcance espacial | Consulta pública con evidencia operativa y tratamiento de indeterminación. RF03 sigue abierto. |
| P1 diferido | M04-R3 disponibilidad de karaoke y tiempo real HTTPS | Disponibilidad de karaoke y tiempo real HTTPS pendientes | Revisar cadencia y evidencia por sala. Tiempo real supeditado a una agenda REST pública verificada. RF05 sigue abierto. |
| P1 paralelo | M06 gestión inicial y M07 oferta | Acordar contratos de ficha, roles y elegibilidad | M06 registra y muestra solicitudes autorizadas. M07 proyecta oferta y prepara inclusión explícita, con aceptación completa condicionada por DF-02 |
| P2 | M05 inicio y consulta | Contratos M01–M04 y PC-02 en el corte aplicable | Inicio directo por bloque/intervalo, fijación de datos y consulta autorizada. Evento después de aceptación interna aprobada |
| P2 condicionado | M08 intención/verificación/conciliación | Solo después de autorización del incremento y validación del modelo/receptor | Pago total o adelanto, evidencia confiable, deduplicación y casos inciertos o aprobados sin confirmación. Mantener esta pasarela fuera del trabajo actual |
| P2 condicionado | M05/M08 confirmación de reserva directa | PC-05 aprobado, pago verificado y disponibilidad operativa | Verificar efecto consistente contencioso, aplicación única y conciliación cuando no se confirma. Probar cancha y karaoke por separado |
| P2 condicionado | M06/M05/M08 reserva de evento | DF-02 formalizada, aceptación interna, dictamen espacial y guardas de confirmación | Flujos de salón y recreo con cotización/versionado, periodo aceptado y pago aplicado una vez |
| P3 | M08 recepción de saldo y consulta cruzada | Reserva confirmada y contrato de resumen de M05 | Registro único activo, saldo completo positivo y correcciones trazables. Comprobar cero y acceso exclusivo del titular |
| Diferido | RF13 | Responsable valida alcance, actor y condiciones | Expediente separado. La conciliación y la devolución financiera siguen su propia decisión |

El cierre de cada incremento exige aprobación específica antes de Apply, pruebas pertinentes, Verify limpio y revisión Git. Probar los contratos cruzados al integrar el recorrido y reutilizar evidencia vigente. La primera publicación puede abrir los cortes aprobados antes de tener pagos y confirmación disponibles.


## Decisión candidata de karaoke

**DF-KARAOKE-01** queda pendiente de ratificación. La revisión debe preservar las opciones de sala gratuita por consumo, alquiler de sala, cobro por persona, consumo mínimo, reserva sin pago anticipado, aprobación del propietario, adelanto y pago completo cuando corresponda. RF05, RF06, RN-03 y RN-04 conservan su alcance vigente.
