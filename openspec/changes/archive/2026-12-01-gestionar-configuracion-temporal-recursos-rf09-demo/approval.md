# Revisión del change

- Estado metodológico: Propose R1 aprobada por el responsable. Apply, Tests y Verify completos, 4 de 4 tareas. Aceptación técnica conforme con observaciones.
- Base de propuesta: cierre de RF09-B `8cdc7e499b6977aa0e217e5eaa74043b3b13dab9`, rama `codex/solicitudes-contextuales-panel-propietario`.
- Evidencia del responsable: «URBANPULSE — RF09-B-CLOSURE-AND-RF09-C-PROPOSE» autoriza preparar la propuesta.
- Aprobación Apply: explícita sobre las cinco huellas en «URBANPULSE — RF09-C-R1-APPROVE-AND-APPLY». Rama, SHA base y huellas se confirmaron antes de editar.
- Cierre humano, Sync y Archive autorizados y completados. Push pendiente de autorización.

## Huellas SHA-256 de Propose R1

Las huellas corresponden a la revisión aprobada antes de Apply. Las casillas de `tasks.md` registran el progreso de implementación.

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [proposal.md](proposal.md) | `e8ac206b2b70a4df3dff360103768d0492491bee9477e18ee5d2716690b79006` |
| [design.md](design.md) | `b95d63eea510f19dc4ca7e882d5b3a2dd3046079e6c65412131b979f20ddf463` |
| [spec.md](specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md) | `3b172b265427b8b02bbca160707014a5ba3a7fa90793a002d79efb3d4408fea4` |
| [tasks.md](tasks.md) | `1844bd611e034b21df98e84fe8de1fc438ac6967f734549885b3bcabe4160d25` |

## Historial

- 01/12/2026 (America/Lima). Propuesta con lecturas privadas de horarios y bloques de cancha. Se difieren las escrituras hasta contar con reglas y evidencia suficientes.
- 01/12/2026 (America/Lima). Verify CT-01–CT-04 conforme. Los GET acreditan identidad y titularidad en la misma instantánea de lectura. Se comprobó con otra conexión SQLite y con la base en modo de solo consulta. Los GET mantienen los estados del recurso, los textos del horario y los extremos civiles. TypeScript conforme, 5 pruebas dirigidas aprobadas y regresión de 1723 aprobadas, 4 omitidas y 0 fallos. La demo independiente reprodujo las cuatro variantes de configuración y la disponibilidad pública indeterminada sin testigos.
- 01/12/2026 (America/Lima). El responsable emitió el dictamen **CONFORME CON OBSERVACIONES** en «URBANPULSE — RF09-C-R1-TECHNICAL-ACCEPTANCE-STAGING». Aceptó Apply, Tests y Verify, cuatro tareas, CT-01 a CT-04, cinco pruebas dirigidas y 1723 pruebas aprobadas en la regresión.

## Observaciones de la aceptación técnica

- RF09-C cubre únicamente las consultas privadas de horarios comerciales y bloques de cancha.
- Las escrituras permanecen pendientes de reglas aprobadas y evidencia suficiente sobre compromisos.
- La configuración operativa de karaoke, salón y recreo permanece pendiente.
- Las pruebas se ejecutaron con Node 24.14.0 y npm 11.9.0. El backend declara Node 24.22.3 y npm 11.19.1.
- Cuatro pruebas omitidas quedan pendientes de reproducción en un entorno compatible.
- Se mantienen las observaciones de RF09-A sobre las utilidades HTTP y de paginación compartidas entre Recursos y Solicitudes y la actualización pendiente de EQ-04. Se conserva la guarda de RF09-B sobre la desactivación efectiva de recursos activos hasta contar con evidencia completa de compromisos y reglas aprobadas, junto con sus observaciones de entorno y pruebas omitidas.

## Cierre humano y sincronización

- 01/12/2026 (America/Lima). «URBANPULSE — RF09-C-CLOSURE-AND-SPRINT02-BACKEND-BASELINE» autorizó el cierre, el commit técnico, Sync, Archive y el commit documental.
- Commit técnico `6782feeb1d7f00c3947bdf88b647562bcecd8e5b`. CT-01 a CT-04 se sincronizaron en la [spec principal](../../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md). El archivo conserva las seis observaciones de aceptación.
