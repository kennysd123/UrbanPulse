# Revisión del change

- **Estado metodológico:** Aprobada por el responsable → En implementación.
- **Revisión de artefactos:** proposal, design, tasks y deltas completados el 2026-12-09 sobre la base `69811537e24aa7cde9dab41cf8d19f1a04b00430` (tree `bb32c4d201957ccbc0fe4e1928ddbee52cf11e23`), en la rama `claude/sprint03-ux02-backend`.
- **Validación técnica:** superada. `openspec validate perfeccionar-usabilidad-ux02 --strict --no-interactive` respondió «Change 'perfeccionar-usabilidad-ux02' is valid» antes de Apply, y se repite tras los ajustes de diseño del Apply.
- **Aprobación de Apply:** autorizada por `URBANPULSE — SPRINT03 — UX02 — COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2`, una vez completado el expediente y superada su validación estricta.
- **Evidencia del responsable:** mandato `COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2`, recibido el 2026-12-09 (America/Lima). Sustituye los complementos de aprobación UX02 anteriores.
- **Verify limpio:** satisfactorio el 2026-12-09.
  - **Regresión global del backend** (`node scripts/run-tests.mjs`): 1878 pruebas, 1874 pasan, 0 fallan y 4 omitidas, las mismas 4 que en la base. Incluye las 10 pruebas UX02.
  - **`test-m05b`:** 30/30 en Windows.
  - **`test-m08`:** 133/133 con la huella de composición previa de la base.
  - **`tsc`:** 0 errores.
  - **`git diff --check`:** limpio.
  - **Secretos:** sin coincidencias de claves privadas, credenciales Mercado Pago ni tokens.

  - **`test-m05b` con materialización LF del commit `87259ef`:** 30/30.
  - **Commits locales:** `a2c122a`, `1132645` y `87259ef`, más el de este expediente.
- **Selección/staging y commit:** autorizados los commits locales cohesivos del backend UX02, tras verificar el diferencial, el inventario y los secretos, con Verify satisfactorio y staging explícito.
- **Push/PR:** sin autorización.
- **Sync:** sin autorización.
- **Cierre/Archive:** sin autorización.

## Decisiones del responsable

| Decisión | Estado | Condiciones registradas |
|---|---|---|
| DH-UX02-01 · Declaración del propietario | **Aprobada con condiciones** | Ver la lista posterior a esta tabla. |
| DH-UX02-02 · Operación compuesta | **Aprobada y ampliada** | Canchas independientes (configuración por defecto) y divisibles en dos (opcional por cancha); establecimientos mixtos; un único coordinador SQLite; rollback total; sin duplicados por reintentos; sin reasignar Reservas históricas; se preservan los recursos no afectados; concurrencia acreditada con la creación de reservas. |
| DH-UX02-03 · `horarios-tarifas` | **Aprobada** | Corte único; reutiliza M04, CF02, CF01, M05 y la política efectiva; sin petición por bloque; sin usar la agenda indeterminada como fuente; se mantiene el contrato de la agenda. |
| DH-UX02-04 · Filtros del propietario | **Aprobada** | `desde`, `hasta` y `recursoId`; fechas civiles de Lima; como máximo 31 días; medianoche explícita; filtros antes de paginar; cursor ligado a los filtros. |
| DH-UX02-05 · Correo de sesión | **Aprobada** | Solo el usuario autenticado; sin secretos ni datos ajenos. |
| DH-UX02-06 · Perfil editable | **Diferida** | Sin campos persistentes nuevos, fotografía, cambio de contraseña ni v9. |
| DH-UX02-07 · HTTPS local | **Aprobada la preparación técnica** | La instalación automática en `CurrentUser\Root` no está aprobada y requiere una autorización humana específica. |

Condiciones de DH-UX02-01:

- El propietario titular es la fuente válida sobre los compromisos externos de su establecimiento, con los tipos A, B y C.
- En el tipo B, se comprueba la representación de los compromisos en CF01.
- Se registran el declarante, el origen `declaracion-propietario`, la fecha, la revisión, el contexto, la huella, la ventana, el vencimiento y la revocación.
- No se emite ni se falsifica OBS01, no se crean acreditaciones ficticias, no se admiten establecimientos ajenos y no se eliminan controles técnicos.
- Se mantienen las acreditaciones del operador.

## Decisiones materiales tomadas dentro del mandato

Se toman dentro del alcance autorizado, sin nueva aprobación, y se registran para su revisión:

1. **Revisión espacial.** La guarda «cualquier compromiso futuro bloquea la revisión» se refina a «compromisos de los recursos cuya composición cambia, o que abarcan el inicio de la nueva vigencia». Cumple el mandato de preservar los recursos independientes no afectados y conserva el invariante del requisito.
2. **Contexto de la declaración del propietario.** No incluye la huella de composición del código, que sigue en OBS01. Incluye la instancia, la procedencia, el horario, la revisión y la huella de la propuesta.
3. **Sembrador de demostración UX02.** Emite OBS01 con `incluirNuevosRecursos: true`, una opción explícita del contrato del operador. Se implementa como opción explícita del operador: `--incluir-nuevos-recursos` y `-IncluirNuevosRecursos`. Por defecto vale `false`, como antes. La demo del responsable (joint-r2) no se modifica.
4. **Medianoche en los filtros.** Se aplica la intersección del intervalo de uso con el rango civil.

Decisiones tomadas durante el Apply, también dentro del mandato y para su revisión:

5. **Atribución de impedimentos en CF02.** Una Reserva confirmada conserva su retención hasta que vence. Una retención con el mismo intervalo y las mismas unidades que una Reserva incompatible se atribuye a la Reserva, de modo que `horarios-tarifas` informe `reservado` y no `ocupado`. La disponibilidad («No disponible») no cambia, y `condiciones-gras` y su versión canónica tampoco.
6. **Estado de configuración sobre la última revisión.** `GET configuracion-canchas` se calcula sobre la última revisión espacial, sea vigente o programada, para que una configuración con `desde` desplazado sea visible de inmediato (design D3).
7. **Huellas OpenAPI históricas.** Las pruebas de preservación de M04 (`m04-piloto.test.ts`) y M08 (`test-m08/preservacion.test.ts`) **no cambian sus huellas esperadas**. Se añade:
   - la comprobación exacta del único delta aprobado (`Principal.correo`, DH-UX02-05);
   - su retirada antes de calcular la huella;
   - la exclusión inventariada de las rutas y esquemas `UX02*`.

   Cualquier otro cambio del contrato histórico sigue fallando. No se reduce la guarda: se acota al delta aprobado.
8. **Script DH-UX02-07.** Usa EC P-256 en lugar de RSA (diseño B5 actualizado) y un `openssl.cnf` mínimo propio, porque la instalación local de openssl carece del suyo.
9. **Unicidad de retención por cliente (M05) en las pruebas.** Las pruebas UX02 usan un cliente distinto para cada retención simultánea. La regla `RETENCION_ACTIVA_EXISTENTE` no se modifica. *(Vigente para el Apply de los bloques B1–B6. La decisión 15 modificó después la regla, por autorización expresa del responsable.)*

## Observaciones de aceptación (`BACKEND-ACCEPTANCE-JOINT-INTEGRATION-01`)

10. **OBS-UX02-BE-01, configuración vigente y programada.** Se amplía de forma aditiva el DTO de `GET configuracion-canchas` con:
    - `estadoRevision`;
    - `revisionVigente`;
    - `canchas[].papelVigente`;
    - el pendiente `vigencia_programada`.

    Hasta ahora la respuesta solo describía la última revisión, y durante una revisión programada no informaba de la configuración en vigor. La disponibilidad ya se resolvía por bloque con la revisión en vigor; ahora lo acredita una prueba. Se actualizan el spec delta `gestion-operativa-recursos` (requisito y escenario «Revisión programada»), el diseño D3 y OpenAPI.
11. **OBS-UX02-BE-02, autonomía del titular.**
    - **Recorrido acreditado:** la prueba `OBS-UX02-BE-02` lleva un establecimiento vacío hasta la disponibilidad comercial (dos retenciones simultáneas), sin acreditaciones nuevas del operador.
    - **Única dependencia del operador:** la OBS01 del establecimiento, emitida al equiparlo y con inclusión de recursos nuevos (decisión 3). Sin esa inclusión, cada cancha nueva invalida OBS01 y la consulta degrada a `por_verificar`, sin falsificar nada.
    - **Lanzador:** `scripts/demo-ux02.ps1` aplica la decisión 3 por defecto en la demo UX02. `demo-pagos.ps1` conserva su comportamiento histórico.
    - **Reglas vigentes documentadas para la interfaz:** CF01 no admite compromisos sobre canchas inactivas (`modalidad_incompatible`), y un cambio de horario invalida la declaración.
12. **OBS-UX02-BE-03, recuento.** La línea base `1864/0/4` del commit `6981153` cuenta las pruebas **aprobadas**: la base tiene 1868 pruebas, de las cuales 4 se omiten. La diferencia de 4 corresponde a la diferencia entre totales y aprobadas, no a subpruebas ni a descubrimiento de archivos. No se modificó ninguna prueba histórica por este motivo.
13. **DH-UX02-07, instalación autorizada.**
    - **Autorización:** el responsable la confirmó de forma interactiva, el 2026-12-09, para la huella SHA-256 `56:29:24:02:A0:86:C7:E7:5E:12:3B:1B:B3:25:53:37:83:9B:67:07:60:74:84:3E:3E:EC:6C:A6:80:06:3E:FF`.
    - **Ejecución:** `-Instalar` solo actuó sobre `Cert:\CurrentUser\Root` (de 53 a 54 certificados; LocalMachine sin cambios, 50).
    - **Sonda de arranque:** la demo usa Node con el ancla exacta, porque Schannel exige revocación. No se relaja ninguna verificación TLS.

## Integración conjunta (`JOINT-INTEGRATION-APPLY-VERIFY-01`)

14. **Correcciones focalizadas de integración.** Solo se aplicaron en `integration/sprint03-ux02`; los candidatos no se modifican.
    - **Composición:**
      - proxy Vite con las tres rutas UX02, sin ampliar otros patrones;
      - opción explícita `-RegistroClientes` en `demo-ux02.ps1`, que habilita `URBANPULSE_USUARIOS_REGISTRO` solo en esa instancia local; por defecto sigue desactivado;
      - indicación de parada de la demo con su `-Runtime`.
    - **Declaración del titular:** las altas de canchas (independiente y asistente divisible) enviaban la declaración «sin compromisos pendientes» sin que el titular la manifestara. Ahora exigen marcar la declaración de forma explícita; sin ella, el guardado queda deshabilitado.
    - **Idempotencia:** las acciones UX02 de la página de canchas generan una clave nueva por intento. Ante un resultado incierto ya no prometen un reintento sin duplicados: orientan a recargar el estado.
    - **Contrato M05:** la tabla de horarios reconoce `RETENCION_ACTIVA_EXISTENTE` (antes comparaba con un código inexistente). El motivo `fuera_de_ventana` se rotula «Fuera del plazo de reserva».
    - **Agenda del propietario:** los filtros siguen visibles cuando no hay resultados, con un estado vacío específico.
    - **Formato A3:** formato es-PE de 12 horas y fechas en español en:
      - el horario semanal, que ya no muestra identificadores internos;
      - las franjas de tarifas;
      - el checkout y la confirmación M08;
      - el calendario de la agenda operativa.
    - **Agenda operativa:** el aviso de cobertura indeterminada orienta a la declaración del titular sin atribuirla solo al operador.

## Remediación final (`FINAL-REMEDIATION-M05-01`)

Mandato `URBANPULSE — SPRINT03 — UX02 — FINAL-REMEDIATION-M05-01`, recibido el 2026-12-09 (America/Lima). Acepta técnicamente R3 y autoriza el Apply de los cuatro puntos siguientes, sin staging ni commit hasta la revisión consolidada.

15. **Decisión normativa M05 aprobada (OBS-VP-03/04).**
    - **Regla:** la retención asociada a una Reserva ya confirmada deja de contarse como operación pendiente en el límite por cliente (`RETENCION_ACTIVA_EXISTENTE`).
    - **Condiciones del responsable, respetadas:**
      - la Reserva conserva su ocupación, la retención y su historial;
      - no se reduce la protección espacial;
      - no cambian importes, confirmación única, vigencia de las retenciones pendientes, idempotencia, atomicidad ni concurrencia;
      - un pago aprobado sin Reserva no cuenta como confirmación;
      - no hay otra autoridad de reservas ni cambios en la cancelación.
    - **Documentación:** requisito en `specs/confirmacion-consistente/spec.md`, con trazabilidad a DF-A02, y diseño en `design.md`.
16. **OBS-VP-13, detención de la demo.**
    - **Alcance:** corrección focalizada de `demo-pagos.ps1` y `demo-ux02.ps1` (registro de procesos, identidad verificada, comprobación de puertos y salida distinta de 0 si no se completa). Diseño en `design.md`.
    - **Pruebas:** solo sobre bases y puertos aislados; la base del responsable no se usó.
17. **Arneses de Verify.**
    - **E2E API:** la aserción del registro esperaba `201/200/409`, pero el contrato aprobado es `202` sin cuerpo y uniforme. Se corrigió solo esa comprobación, añadiendo el registro repetido. El arnés está fuera del repositorio.
    - **Suite Incremento B del frontend:**
      - infraestructura del runner: recursos estáticos, imports diferidos y la constante `__URBANPULSE_PROFILE__`, que se rompieron al adoptar el barril de establecimientos en `6981153`;
      - una expectativa de formato 24 h que `d452b13` sustituyó por el formato 12 h aprobado.
    - **Sin cambios:** no se eliminan pruebas ni se reducen expectativas.
18. **Detalle desde la agenda.** «Ver esta reserva en Reservas» abre el listado autorizado del propietario filtrado por la fecha y la cancha, con la Reserva resaltada. No hay vista nueva, permisos ni datos personales adicionales.

## Historial

- **2026-12-09 (America/Lima), Propose.** Claude preparó la propuesta DH-UX02-01 a 07 con el diagnóstico reproducido. No hubo Apply.
- **2026-12-09 (America/Lima), aprobación.** El responsable aprobó el mandato `COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2`. Claude completó el expediente por bloques B1–B6. RF13, PC-05, ADR-012 y las tareas 2.21 y 2.26 de M08 siguen abiertos.
- **2026-12-09 (America/Lima), Apply.**
  - **Bloques implementados:** B1–B4 en el backend, el script de B5 y `.gitattributes`. No hay migración: SQLite v8 basta.
  - **Coordinación con el frontend:** contratos entregados en `_runtime/UX02/FRONTEND-COHESIVE-BLOCKS-01.md` (sección 9), conservando el original.
  - **Límites respetados:** no hay instalación de certificados, push, merge, Sync ni Archive.
- **2026-12-09 (America/Lima), aceptación técnica del backend.**
  - **Mandato:** `BACKEND-ACCEPTANCE-JOINT-INTEGRATION-01` aceptó el HEAD `e196eb3`.
  - **Observaciones:** OBS-UX02-BE-01 a 03 resueltas (decisiones 10 a 12).
  - **CA UX02:** generada e instalada con confirmación interactiva (decisión 13).
  - **Integración:** worktree `Sprint03-UX02-Integration` preparado en `integration/sprint03-ux02` sobre la base, sin merge.
  - **Abiertos:** RF13, PC-05, ADR-012, M08 2.21/2.26, DH-UX02-06 y B6.
- **2026-12-09 (America/Lima), integración conjunta.**
  - **Mandato:** `JOINT-INTEGRATION-APPLY-VERIFY-01` (decisión 14).
  - **Tarea:** 6.6 completada.
  - **Límites:** sin push, sin merge hacia `integration/urbanpulse-funcional` ni `main`, y sin Sync ni Archive.
- **2026-12-09 (America/Lima), remediación final.**
  - **Mandato:** `FINAL-REMEDIATION-M05-01` (decisiones 15 a 18).
  - **Estado:** Apply y Verify consolidados, sin staging ni commit, pendientes de la última validación personal del responsable.
  - **Abiertos:** PC-05, RF13, ADR-012, M08 2.21/2.26, DH-UX02-06, B6, la reversión de divisiones y el cambio de horario con compromisos futuros.

- **2026-12-10 (America/Lima), consolidación en `main` y arranque unificado.**
  - **Mandato:** `MAIN-CONSOLIDATION-UNIFIED-STARTUP-01`, con Claude Code como único agente.
  - **Consolidación:** R3 y `FINAL-REMEDIATION-M05-01` en commits locales cohesivos (`afaac1c`, `53fb2d0`, `72e7f8a`, `ab485c3`).
  - **Composición:** un único punto de entrada del backend (`main.ts` inicia y `app.ts` compone todos los módulos y un solo OpenAPI/Swagger), configuración por entorno validada (`configuracion.ts`) y `app-usuarios.ts` como adaptador obsoleto. Detalle y evidencias en `tasks.md`, sección 10.
  - **Arranque:** `npm run dev`, `stop`, `status`, `build` y `test` desde la raíz, reutilizando el supervisor `demo-pagos.ps1`.
  - **Límites:** sin Sync ni Archive. Las tareas [A] 1.8, 2.4, 3.3, 4.3 y 5.3 siguen sin marcar: su frontend está integrado y verificado por las suites, pero su aceptación formal corresponde a su titular o al responsable. La sección 7 sigue abierta por definición.
  - **Abiertos:** PC-05, RF13, ADR-012, M08 2.21/2.26, DH-UX02-06, B6, la reversión de divisiones y el cambio de horario con compromisos futuros.

- **2026-12-11 (America/Lima), limpieza técnica y corrección de CI.**
  - **Mandato:** `REPOSITORY-CLEANUP-CI-AUTHORSHIP-01`, con Claude Code como único agente.
  - **Alcance:** retirada de archivos obsoletos sin consumidores, corrección de los dos pasos fallidos de CI, derivación de la huella CF01 en `npm test` como en CI y directriz de autoría sin atribución automática de agentes. Detalle y evidencias en `tasks.md`, sección 11.
  - **Límites:** sin funcionalidades nuevas, sin cambios de esquema ni de reglas financieras, sin Sync ni Archive. Socket.IO y las solicitudes del Sprint 02 siguen pendientes de integración.
  - **Abiertos:** PC-05, RF13, ADR-012, M08 2.21/2.26, DH-UX02-06, B6, la reversión de divisiones y el cambio de horario con compromisos futuros.

- **2026-12-11 (America/Lima), ratificación de la limpieza.**
  - **Mandato:** `REPOSITORY-CLEANUP-FINAL-RATIFICATION-01`. El responsable acepta el resultado de `REPOSITORY-CLEANUP-CI-AUTHORSHIP-01` sobre `85892d0` (tree `a814b39`), con CI remota en verde (run 48726186760).
  - **Decisiones:**
    - **4:** se acepta la retirada de los siete archivos obsoletos (`tasks.md` 11.2).
    - **5:** se acepta conservar las implementaciones pendientes de integración: solicitudes del Sprint 02 y piloto Socket.IO de ADR-013 (11.3).
    - **6:** se acepta la configuración de autoría de los commits futuros (11.5).
    - **1 a 3**, sobre CI y gitleaks: registradas en `automatizar-integracion-continua-urbanpulse/approval.md`.
  - **Límites:** sin Sync ni Archive. Las tareas [A] y la sección 7 siguen abiertas, porque esta ratificación no las acepta.
