# Matriz de dependencias críticas — Sprint 03

La prioridad ordena contratos y cortes funcionales. Las filas con entrada disponible pueden avanzar en paralelo. [RF](../../01-analisis-de-sistema/03-requisitos-funcionales.md) · [decisiones funcionales](../../01-analisis-de-sistema/05-restricciones.md) · [RN y PC](<../../03-diseño-software/01-reglas-de-negocio.md>) · [N01–N10](../../../openspec/specs/confirmacion-consistente/spec.md)

| Orden | Punto | Entrada necesaria | Habilita | Puerta |
|---|---|---|---|---|
| 1 | Identidad y autorización · M01 | Roles aprobados, puerto actual y guardas RF08 | Principal para todos los módulos y titularidad acreditada | Backend R1 cerrado con Sync y Archive. Contrato aceptado por Antigravity. Integración pendiente. PC-11 sigue abierto fuera de este alcance |
| 2 | Establecimientos · M02 | M01 para gestión, fuentes autorizadas de titularidad | Establecimiento operable, gestión propia/administrativa, titular y condiciones | Permisos y transiciones de publicación verificados en el backend R1. Backend R1 cerrado formalmente. Integración de M02 pendiente. Vínculo financiero requiere M08 |
| 3 | Recursos elegibles · M03 | Identidad y establecimiento operable | Referencia del recurso, modalidad, configuración y revisiones | Alta y actividad coherentes. Adelanto por recurso sin modificar importes fijados |
| 4 | Disponibilidad temporal y espacial · M04 | Recurso elegible, periodo comparable, fuentes de ocupación y espacio | Dictamen para inicio y confirmación | PC-04/P04-05 abiertos para ocupación y espacios compartidos. La consulta carece de retención |
| 5 | Inicio de reserva · M05 | M01–M04 y condiciones comerciales. En evento, aceptación interna de M06 | Identidad de operación y condiciones fijadas para M08 | PC-02 para creación y relaciones, PC-03 en eventos, DP-03 para importes y receptor |
| 6 | PC-05 y N04 · M05/M04 | Semántica temporal aprobada y reglas espaciales aplicables | Mecanismo de compatibilidad que protege el efecto final | N04 es obligatorio. PC-05 sigue abierto. Diseñar y probar S08/S09, incluidos resultados aprobados que pierden disponibilidad |
| 7 | Pago verificado · M08 | Intención correlacionada, receptor y alcance del proveedor revisados | Evidencia verificada, apta para aplicación única | ADR-012 y PC-02/06/08/12. Validar proveedor, receptor e idempotencia antes de uso real |
| 8 | Confirmación consistente · M05 | N04, disponibilidad válida, pago verificado aplicado una vez y aceptación interna en eventos | Reserva confirmada y ocupación para consultas futuras | Verificar atomicidad y concurrencia en el límite real. Si falla una guarda, conservar el resultado financiero |
| 9 | Conciliación · M08 | Identidad estable de operación y evidencia de resultados, incluso antes de disponer de confirmación | Seguimiento de incertidumbre, aprobación sin reserva y devolución cuando corresponda | Definir responsables, recuperación y políticas PC-07/08/12. No repetir cobros por timeout |
| 10 | Gestión de solicitudes · M06 | M01–M04 para registro, revisión y consulta. M07 para oferta | Solicitud auténtica y, tras DF-02, condiciones aceptadas de evento | Incrementar recepción y gestión por separado. No confirmar con solo una solicitud aceptada |
| 11 | Servicios · M07 | M01/M02 para gestión de oferta publicada | Oferta en ficha y aportes explícitos a M06 | Revisar contrato de oferta y su inclusión trazable. Se puede preparar en paralelo con M06 |
| 12 | RF13 · M05 | Decisión funcional y condiciones | Eventual cancelación mediante change separado | Fuera de la ruta crítica del alcance aprobado |
| 13 | DF-02 · M06 | Aprobación funcional existente, RF07/10/12 y decisiones PC-01/03/09 | Formalización de cotización/versionado y aceptación dentro de UrbanPulse | Revisar en paralelo desde el inicio. Bloquea habilitar el recorrido completo de eventos |

## Fronteras de integración

- Reservas consume elegibilidad y dictamen de lectura, y devuelve ocupaciones confirmadas como evidencia. El mecanismo PC-05 debe coordinar los efectos necesarios en el backend modular, con autoridad relacional y sin que un módulo consulte tablas privadas de otro como contrato.
- Reservas acuerda con Pagos la referencia de la intención y consume su evidencia verificada. Pagos registra resultados inciertos o aprobados aun si Reserva no se confirma. El resumen autorizado une lecturas de responsabilidades distintas y conserva cada estado. La aplicación única y el efecto de confirmación requieren diseño conjunto.
- Solicitudes aporta la versión de condiciones aceptadas al inicio/confirmación del evento. Servicios aporta oferta y M06 conserva la evidencia del acuerdo. La oferta puede avanzar sin cerrar PC-01 y la aceptación depende de su formalización.
- La regla N04 vigente está en `openspec/specs/confirmacion-consistente/spec.md` y su texto G6-B queda respaldado por el acta de `precisar-periodos-temporales-pc-04`. Un aviso histórico de N04 duplicado pertenece al expediente de confirmación. Usar la spec principal con esa evidencia y revisar por separado el expediente histórico si se reactiva.
