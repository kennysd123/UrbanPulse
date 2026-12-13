# Tareas — UX02 por bloques cohesivos

Las tareas se marcan solo con evidencia. La sección «Evidencia» al final resume comandos y contadores. Titular de las tareas: [C] Claude (backend, OpenAPI, SQLite, OpenSpec, integración) y [A] Antigravity (frontend).

## 0. Expediente

- [x] 0.1 [C] Registrar las decisiones DH-UX02-01 a 07 aprobadas en `approval.md`.
- [x] 0.2 [C] Completar proposal, design, tasks y deltas, y ejecutar `openspec validate perfeccionar-usabilidad-ux02 --strict --no-interactive`.

## 1. B1 · Canchas independientes y divisibles

- [x] 1.1 [C] Declaración del propietario en `AutoridadCf01`: registro con el origen `declaracion-propietario`, contexto de negocio, cobertura en `autoriza` solo para (A) y (B), revocación y consulta.
- [x] 1.2 [C] Endpoints `GET`/`POST declaraciones-compromisos` y la revocación, con idempotencia CF01.
- [x] 1.3 [C] Guarda espacial refinada a los recursos afectados y a los compromisos que abarcan `desde`, aplicada en la PUT CF01 y en la operación compuesta.
- [x] 1.4 [C] Operación compuesta `POST configuracion-canchas` en una sola transacción: altas, divisiones, compromisos, declaración, activación e idempotencia.
- [x] 1.5 [C] `GET configuracion-canchas`: papeles, pendientes, validación técnica, declaración y siguiente paso.
- [x] 1.6 [C] Sembrador UX02: OBS01 con `incluirNuevosRecursos: true` (decisión del operador prevista en el contrato) y puertos y base separados en `demo-pagos.ps1`. Implementado como opción explícita: `--incluir-nuevos-recursos` en el sembrador y `-IncluirNuevosRecursos` en la demo, con `false` por defecto. `-PuertoApi`, `-PuertoWeb` y `-Runtime` separan el entorno.
- [x] 1.7 [C] Pruebas:
  - una, varias canchas independientes, una divisible y un establecimiento mixto;
  - reutilización y ausencia de duplicados;
  - activación según los requisitos comerciales;
  - rollback ante un fallo en una etapa;
  - idempotencia y contención;
  - propietario ajeno;
  - declaración ausente, vencida, revocada, (B) sin compromisos y (C);
  - renovación tras un cambio de horario;
  - ausencia de acreditaciones ficticias;
  - invariantes principal y divisiones con Reservas, retenciones y compromisos.

  Evidencia: `backend/test/ux02/canchas-ux02.test.ts` (7 pruebas), con la composición HTTPS real y SQLite v8. Las pruebas del rechazo de un horario cambiado y de la ausencia de duplicados se apoyan en la idempotencia y en `nombre_duplicado`.
- [x] 1.8 [A] Asistente de canchas con la operación compuesta y la declaración. No se habilita antes de 1.4 ni de la entrega del contrato. Evidencia consolidada en CONSOLIDATED-MAIN-RELEASE-01 (2026-12-12): frontend F2 `d452b13` integrado en `a1aa73b` (tarea 6.6) y ajustado en R3 (sección 8); E2E en Chrome B1/B2 (alta independiente con declaración, asistente divisible, persistencia, sin duplicados) y capturas `alta-independiente-390.png` y `asistente-paso5-1280.png` en `_runtime/UX02/integracion/evidencias/`. La observación posterior del responsable sobre su dificultad de uso se traslada a UX03-GEO01; no se declara resuelta.

## 2. B2 · Horarios y tarifas

- [x] 2.1 [C] Atribución interna de los impedimentos en CF02, sin cambiar `condiciones-gras` ni la versión canónica.
- [x] 2.2 [C] Servicio y HTTP de `GET /api/v1/canchas/{recursoId}/horarios-tarifas` en un corte único.
- [x] 2.3 [C] Pruebas (`horarios-reservas-ux02.test.ts`, B2; divisiones en `canchas-ux02.test.ts`; regresión de la agenda y de `condiciones-gras` en la suite global):
  - estados por bloque, tarifas autoritativas, cierre e indeterminación;
  - `por_verificar` sin OBS01;
  - principal y divisiones; compatibilidad entre canchas independientes;
  - compromiso externo;
  - cambio de disponibilidad antes de retener;
  - regresión de la agenda y de `condiciones-gras`.
- [x] 2.4 [A] Tabla única «Horarios y tarifas» alimentada por la consulta y selección por `condiciones-gras`. Evidencia consolidada en CONSOLIDATED-MAIN-RELEASE-01 (2026-12-12): frontend F2 `d452b13` integrado en `a1aa73b` (tarea 6.6) y ajustado en R3 (sección 8); E2E B4/B5/B6 (tabla única, 2 bloques, total, adelanto y saldo, sin retención al seleccionar, checkout de demostración y confirmación) y capturas `horarios-tarifas-360.png` y `horarios-tarifas-seleccion-1280.png`.

## 3. B3 · Reservas del propietario

- [x] 3.1 [C] Filtros `desde`, `hasta` y `recursoId` en el SQL antes de paginar, con un cursor ligado a los filtros.
- [x] 3.2 [C] Pruebas (`horarios-reservas-ux02.test.ts`, B3, y `rango-civil-reservas.test.ts`): rango, cruce de medianoche, 31 y 32 días, `hasta` sin `desde`, parámetros repetidos, cursor incompatible, paginación filtrada, recurso ajeno, compatibilidad sin filtros y listado del cliente sin cambios.
- [x] 3.3 [A] Agenda «Hoy», «Mañana», fecha y rango por cancha, con acceso a los compromisos externos CF01. Evidencia consolidada en CONSOLIDATED-MAIN-RELEASE-01 (2026-12-12): frontend F2 `d452b13` integrado en `a1aa73b` (tarea 6.6) y ajustado en R3 (sección 8); E2E C1 (Hoy/Mañana y cancha aplicados en el servidor) y C3 (compromiso telefónico por la interfaz), tareas 8.5 y 9.7, y capturas `agenda-propietario-390.png` y `agenda-operativa-768.png`.

## 4. B4 · Identidad y Mi cuenta

- [x] 4.1 [C] `correo` en el principal de `GET` y `POST /usuarios/sesion`, y en OpenAPI.
- [x] 4.2 [C] Pruebas (`usuarios-https.test.ts`): el correo es del propio usuario, la sesión revocada no lo expone y no se exponen secretos.
- [x] 4.3 [A] Mi cuenta por roles con el correo, sin formularios de perfil (DH-UX02-06 diferida). Evidencia consolidada en CONSOLIDATED-MAIN-RELEASE-01 (2026-12-12): frontend F2 `d452b13` integrado en `a1aa73b` (tarea 6.6) y ajustado en R3 (sección 8); E2E A1/A2 (Mi cuenta de ambos roles) y capturas `cuenta-cliente-390.png` y `cuenta-propietario-360.png`. El perfil editable sigue diferido (7.1).

## 5. B5 · Transversal

- [x] 5.1 [C] `scripts/certificados-desarrollo.ps1` (DH-UX02-07): generar, renovar, huella y eliminar, sin instalar en almacenes de Windows. Ejercitado en una carpeta temporal fuera del repositorio:
  - la hoja verifica con `-purpose sslserver` y lleva SAN `localhost` y `127.0.0.1`, EKU `serverAuth` y `CA:FALSE`;
  - una ruta dentro del repositorio se rechaza;
  - `Cert:\CurrentUser\Root` tiene 53 certificados antes y después.
- [x] 5.2 [C] `.gitattributes` `eol=lf` focalizado para los dos archivos de huella de `test-m05b`. Acreditar 30/30 en Windows y con materialización LF. Windows: 30/30. LF: 30/30 sobre `git -c core.autocrlf=false archive` del commit `87259ef`, con 0 bytes CR en los dos archivos.
- [x] 5.3 [A] Formato es-PE, 12 horas, terminología, iconos del login, accesibilidad y diseño adaptable. Evidencia consolidada en CONSOLIDATED-MAIN-RELEASE-01 (2026-12-12): frontend F2 `d452b13` integrado en `a1aa73b` (tarea 6.6) y ajustado en R3 (sección 8); corrección de 12 horas `320d603`, retirada de textos técnicos (8.8), suite frontend UX02 35/35 (9.8) y recorridos en 360, 390, 768 y 1280 px sin desborde ni errores de consola.

## 6. OpenAPI, integración y Verify

- [x] 6.1 [C] OpenAPI y Swagger de todas las rutas nuevas y modificadas, con ejemplos, errores, autorización e idempotencia. Pruebas de correspondencia y conteo exacto del inventario UX02.
- [x] 6.2 [C] Composición HTTPS (`app-usuarios.ts`) y comprobación de montaje real.
- [x] 6.3 [C] Regresión: backend global, `test-m05b` 30/30 y M08, con los contadores TAP leídos.
- [x] 6.4 [C] Entregar los contratos a Antigravity en `_runtime/UX02/FRONTEND-COHESIVE-BLOCKS-01.md`, conservando el original.
- [x] 6.5 [C] Commit local cohesivo del backend tras Verify, inventario y revisión de secretos, con staging explícito. Commits: `a2c122a` (`.gitattributes`), `1132645` (backend B1–B4), `87259ef` (scripts B5) y el de este expediente. Sin push.
- [x] 6.6 [C+A] Composición y pruebas E2E conjuntas en `integration/sprint03-ux02`, cuando ambos candidatos estén disponibles.
  - **Integración:** backend `1f8de24` por fast-forward y frontend `d452b13` con `merge --no-ff` (`a1aa73b`), sin conflictos.
  - **Composición:** proxy Vite con las tres rutas UX02 (horarios-tarifas, configuración de canchas y declaraciones con revocación), con el destino en el puerto de la API integrada y validación TLS (`secure: true` con la CA).
  - **Verify del backend:** regresión con 1879 pruebas, 1875 aprobadas, 0 fallidas y 4 omitidas (enlaces simbólicos no permitidos en Windows); `test-m05b` 30/30; `test-m08` 133/133.
  - **Verify del frontend:** `tsc` sin errores; fronteras de módulos con 0 violaciones y 0 ciclos; M08 5/5, CF01 6/6 y UX02 17/17; build correcto.
  - **E2E por la web integrada:** API 36/36 y recorridos en Chrome de los conjuntos A, B y C, en 360/390/768/1280 px sin desborde horizontal. Scripts y evidencias fuera del repositorio, en `_runtime/UX02/integracion/`.

## 6b. Aceptación técnica del backend (`BACKEND-ACCEPTANCE-JOINT-INTEGRATION-01`)

- [x] 6b.1 [C] OBS-UX02-BE-01: `estadoRevision`, `revisionVigente`, `papelVigente` y `vigencia_programada`; prueba de que la disponibilidad no anticipa la revisión programada.
- [x] 6b.2 [C] OBS-UX02-BE-02: recorrido autónomo del titular (`canchas-ux02.test.ts`) y lanzador `scripts/demo-ux02.ps1`.
- [x] 6b.3 [C] OBS-UX02-BE-03: recuento conciliado (1864 aprobadas de 1868 en la base).
- [x] 6b.4 [C] CA UX02: generada, verificada (algoritmo, vigencia, restricciones, usos, SAN, EKU y cadena), con ACL restrictiva y huella mostrada. Instalada con confirmación interactiva en `CurrentUser\Root`, con retirada por huella. Verificados la cadena Windows, el frontend, el backend, Swagger y Chrome headless, sin errores de certificado.
- [x] 6b.5 [C] Contratos autocontenidos para Antigravity en `_runtime/UX02/contratos/`: Markdown, extracto OpenAPI y OpenAPI completo.
- [x] 6b.6 [C] Worktree `Sprint03-UX02-Integration` (`integration/sprint03-ux02`) en la base `6981153`, sin merge, con el plan de integración y Verify conjunto preparado.

## 7. Fuera de alcance y abierto

- [ ] 7.1 Perfil editable (DH-UX02-06): diferido.
- [ ] 7.2 B6, reservas manuales: candidato futuro documentado en el diseño.
- [ ] 7.3 Deshacer o reorganizar divisiones, y cambiar el horario con compromisos futuros: pendientes.
- [ ] 7.4 PC-05, RF13, ADR-012 y las tareas 2.21 y 2.26 de M08 siguen abiertos.

## 8. Validación personal del responsable (`PERSONAL-VALIDATION-REMEDIATION-01` R3)

Claude como agente único en `integration/sprint03-ux02`. Apply autorizado para defectos (A), presentación (B), composición (C) y extensiones contractuales compatibles (D). Las decisiones normativas (E) solo se presentan.

- [x] 8.1 [C] OBS-VP-01/06 (C1): incorporación de canchas sin espacio como independientes con la declaración explícita del titular; el editor clásico explica su dependencia del operador; diagrama con canchas independientes separadas de las divisiones de su cancha completa (solo presentación); corrección del error React #310 de la página de canchas.
- [x] 8.2 [C] OBS-VP-02 (C1): el rechazo `409 compromisos_no_acreditados` del horario se explica con `compromisosFuturos` de la agenda (cantidad y el más próximo) o, sin compromisos, con la validación técnica pendiente, y enlaza con la agenda. La regla vigente no cambia.
- [x] 8.3 [C] OBS-VP-03/04 (C2): el aviso de `409 RETENCION_ACTIVA_EXISTENTE` ya no se borra; recuperación segura de la operación de la pestaña consultando siempre el backend («Tienes una reserva pendiente de pago», «Continuar con mi reserva»), sin renovar la retención ni reintentos financieros. Los estados de pago siguen en el checkout M08 sin cambios.
- [x] 8.4 [C] OBS-VP-09 (C3, D): `identificacion` en la consulta del cliente (lista y detalle), datos actuales, privacidad y OpenAPI `UX02IdentificacionReserva`; tarjeta con cancha, establecimiento, dirección, distrito, horario, duración, estado, Total, Pagado y Saldo pendiente, referencia abreviada y «Ver ubicación» sin proveedor de mapas.
- [x] 8.5 [C] OBS-VP-10 (C4, D): `GET …/agenda-operativa` (OpenAPI `consultarAgendaOperativa`, inventario UX02 de 7 operaciones) y calendario con todas las canchas, grupos de cancha completa y divisiones, bloques relacionados no contables, filtros por cancha y tipo, leyenda con texto y detalle con importes mediante la consulta autorizada de Reservas, compuesta en la aplicación.
- [x] 8.6 [C] OBS-VP-11 (C4): guardas CF01 confirmadas por pruebas (Reserva, retención, cancha completa y divisiones, consecutivos, medianoche y concurrencia); el rechazo se explica con las entradas de la agenda, sin códigos internos ni lógica CF01 duplicada.
- [x] 8.7 [C] OBS-VP-12 (C5): entrada directa con el establecimiento activo (`EntradaEstablecimientoActivo`, `history.replaceState`), conservando el cambio de establecimiento.
- [x] 8.8 [C] OBS-VP-07 (C5): retirada de textos técnicos (identificadores de pantalla, revisiones, claves de idempotencia, códigos entre corchetes, «cobertura acreditada», «PATCH») y horas en 12 h.
- [x] 8.9 [C] Proxy Vite del perfil HTTPS con la ruta `agenda-operativa`, y `platform: "node"` en el runner UX02 del frontend para los renders estáticos.
- [x] 8.10 [C] Defectos adicionales hallados en el recorrido:
  - el formulario de horario proponía hoy como inicio de vigencia, que M04 rechaza (`vigencia_invalida`) cuando ya hay un horario registrado; ahora propone y exige mañana (o la programación futura registrada) y lo explica;
  - la ficha del establecimiento y dos títulos de carga mostraban el identificador interno (`huamanga-demo`).
- [x] 8.11 [C] Verify integrado (2026-12-09, Node 24.22.3, `TZ=UTC`):
  - backend: `tsc` 0; regresión global 1882 pruebas, 1878 pasan, 0 fallan y 4 omitidas; `test-m05b` 30/30; `test-m08` 133/133 con la huella previa documentada;
  - frontend: `tsc` 0; fronteras 0/0; UX02 32/32; CF01 6/6; M08 5/5; A52 2/2; build correcto;
  - OpenAPI servido con `consultarAgendaOperativa` y `UX02IdentificacionReserva`; TLS autorizado contra la CA UX02;
  - E2E API sobre una base nueva aislada: 35/36, con la única línea «FALLO» igual a la base de integración (`202` antienumeración, correcto);
  - recorridos en Chrome sobre una copia consistente de la base del responsable (copia de seguridad SQLite en solo lectura), con 11 páginas en 360, 390, 768 y 1280 px sin errores, desborde ni textos técnicos; la base del responsable no se modificó.
- [x] 8.12 Decisión normativa (E): la retención de una Reserva ya confirmada deja de contar en `RETENCION_ACTIVA_EXISTENTE`. Aprobada por `FINAL-REMEDIATION-M05-01` (decisión 15) e implementada en la sección 9.

## 9. Remediación final (`FINAL-REMEDIATION-M05-01`)

- [x] 9.1 [M05] Decisión 15. Mecanismo:
  - `procesosConRetencionActivaCliente` en el repositorio;
  - puerto opcional `ConfirmacionPersistidaM05` en `iniciar-operacion-gras.ts`;
  - composición sobre `m05_b_reservas_gras`;
  - mensaje HTTP y descripción del `409` en OpenAPI.

  Requisito delta en `specs/confirmacion-consistente/spec.md`. Sin migración: SQLite sigue en la versión 8.
- [x] 9.2 [M05] Pruebas `backend/test/ux02/reserva-consecutiva-m05-ux02.test.ts` (6/6):
  - M05-UX02-01: recorrido de diez pasos en canchas independientes;
  - M05-UX02-02: cancha divisible completa y divisiones (`COBERTURA_INSUFICIENTE`);
  - M05-UX02-03: pago en proceso, incierto y aprobado sin confirmar, que siguen contando;
  - M05-UX02-04: vencimiento a los 600 s; la Reserva persiste;
  - M05-UX02-05: concurrencia (201/409) y repeticiones idempotentes;
  - M05-UX02-06: reapertura de la base.
- [x] 9.3 [M05] Interfaz: el aviso de operación en curso ya no promete una hora de espera cuando la operación de la pestaña está confirmada (`operacionEnCurso.ts` y su prueba C2).
- [x] 9.4 [OBS-VP-13] `scripts/demo-pagos.ps1` y `scripts/demo-ux02.ps1`. Pruebas sobre `_runtime/UX02/obs-vp-13` en 5943/5688, con PowerShell 5.1:
  - huérfanos sin registro;
  - muerte abrupta del lanzador;
  - cierre ordenado;
  - segunda detención;
  - doble arranque rechazado;
  - procesos ajenos en el puerto, no detenidos;
  - huérfano no verificable, que devuelve una salida distinta de 0;
  - reinicio con los datos conservados.
- [x] 9.5 [Verify] Arnés E2E API (fuera del repositorio): el registro espera `202` sin cuerpo y se añadió el registro repetido. Resultado: 37/37 sobre la base nueva `_runtime/UX02/e2e-final`.
- [x] 9.6 [Verify] `frontend/scripts/run-incremento-b-tests.mjs`:
  - stubs de recursos estáticos;
  - un solo fragmento;
  - `__URBANPULSE_PROFILE__`.

  La expectativa de 24 h se sustituyó por la de 12 h aprobada (`d452b13`). Resultado: 4/4.
- [x] 9.7 [Agenda] «Ver esta reserva en Reservas»: listado del propietario filtrado por fecha y cancha, con la Reserva resaltada (`ownerReservaGrasEnfocadaRoute` y `leerEnfoqueReservaPropietario`). Prueba `ux02-final-agenda-enfoque.test.ts`.
- [x] 9.8 [Verify] Regresión integrada (2026-12-09, Node 24.22.3, `TZ=UTC`):

  | Suite | Resultado |
  |---|---|
  | Backend global | 1888 pruebas: 1884 aprobadas, 0 fallos, 4 omitidas |
  | M05B | 30/30 |
  | M08 | 133/133 |
  | Frontend UX02 | 35/35 |
  | Frontend CF01 | 6/6 |
  | Frontend M08 | 5/5 |
  | Frontend A52 | 2/2 |
  | Frontend Incremento B | 4/4 |
  | `tsc` backend y frontend | 0 errores |
  | Fronteras de módulos | 0 violaciones |
  | `build` | correcto |
  | E2E API | 37/37 |
  | OpenAPI servido | `409` actualizado y `/docs` disponible |

## Evidencia de Verify (2026-12-09, Node 24.22.3, `TZ=UTC`)

| Verificación | Resultado |
|---|---|
| `openspec validate perfeccionar-usabilidad-ux02 --strict --no-interactive` | válido |
| `tsc --noEmit` (backend) | 0 errores |
| Pruebas UX02 focalizadas (`test/ux02/*`) | 10/10 |
| CF01, CF02 y usuarios HTTPS focalizadas | sin fallos |
| `node scripts/run-tests.mjs` (regresión global, contadores TAP) | 1878 pruebas: 1874 pasan, 0 fallan y 4 omitidas |
| `test-m05b` en Windows | 30/30 |
| `test-m05b` con materialización LF (`git archive`, `core.autocrlf=false`, commit `87259ef`) | 30/30 |
| `test-m08` como en `scripts/test-cf01-m08-r1.ps1` | 133/133 |
| `git diff --check` | limpio |

- **Huella de composición previa (M08).** `URBANPULSE_CF01_HUELLA_PREVIA` es `a1e598a0c3e0f8b3476a451e25c4f6e67e2cdef669f5dda236f7df830f6ec2df`. Se calculó compilando el commit base `69811537` en una carpeta temporal, sin la composición bajo prueba.
- **Huellas OpenAPI históricas.** Las de M04 y M08 se conservan sin modificar sus valores esperados. Las pruebas comprueban exactamente el delta `correo` de `Principal` y lo retiran antes de calcular la huella.


## 10. Consolidación en `main` y arranque unificado (`MAIN-CONSOLIDATION-UNIFIED-STARTUP-01`)

Claude Code como único agente. Sin Sync ni Archive: las tareas [A] y la sección 7 siguen abiertas.

- [x] 10.1 [C] Consolidar R3 y `FINAL-REMEDIATION-M05-01` en commits locales cohesivos con staging explícito: `afaac1c` (backend), `53fb2d0` (frontend), `72e7f8a` (scripts OBS-VP-13) y `ab485c3` (expediente).
- [x] 10.2 [C] Punto de entrada único del backend:
  - `backend/src/main.ts` inicia el proceso HTTPS (y `--aprovisionar`) con cierre ordenado por SIGINT, SIGTERM o el archivo de señal del lanzador;
  - `backend/src/app.ts` compone todos los módulos HTTP (la composición antes ubicada en `app-usuarios.ts`, sin perder rutas) y un único OpenAPI/Swagger;
  - `backend/src/configuracion.ts` valida el entorno (`desarrollo`, `demostracion`, `pruebas`, `sandbox`; `produccion` rechazado), el modo de pagos coherente con el entorno, origen HTTPS exacto, host de bucle local, puerto, TLS y documentación, sin mostrar valores;
  - `app-usuarios.ts` queda como adaptador obsoleto que delega en `main.ts`. La tarea 6.2 se refiere ahora a `app.ts`.
- [x] 10.3 [C] Prueba `backend/test/integracion/composicion-oficial.test.ts` (5/5): configuración y guardas, montaje de las 56 operaciones OpenAPI en su módulo, paridad con la lista blanca del proxy Vite (solo quedan fuera el callback OAuth y el webhook, cerrados), errores de configuración sin valores, y arranque HTTPS real con Swagger, cierre ordenado, `integrity_check` y `user_version` 8.
- [x] 10.4 [C] Comandos desde la raíz (`package.json`, `scripts/urbanpulse.ps1`, `scripts/tareas.mjs`) sobre el supervisor existente `demo-pagos.ps1`:
  - `npm run dev`: comprueba Node, dependencias, certificados y puertos, impide el doble arranque, no reinicia datos, espera la disponibilidad HTTPS y muestra las URLs; se detiene con Enter o Ctrl+C (los hijos reciben una entrada vacía para no consumir el teclado);
  - `npm run stop`: solo los procesos registrados, cierre ordenado, puertos libres e idempotente;
  - `npm run status`, `npm run build` y `npm test [-- --estricto]`;
  - configuración centralizada en `urbanpulse.local.json` (ignorado) con `urbanpulse.config.example.json` sin secretos ni rutas absolutas obligatorias.
- [x] 10.5 [C] Portabilidad de pruebas (carpetas de bases temporales con `URBANPULSE_TEST_DB_DIR` o el temporal del sistema) y arneses E2E versionados en `scripts/e2e/`.
- [x] 10.6 [Verify] Resultados (2026-12-10, Node 24.22.3, `TZ=UTC`):

  | Verificación | Resultado |
  |---|---|
  | `npm run build` (backend `tsc`, frontend `tsc`, build oficial) | correcto |
  | Backend global | 1893 pruebas: 1889 aprobadas, 0 fallos, 4 omitidas |
  | M05B / M08 | 30/30 / 133/133 |
  | Frontend UX02 / CF01 / M08 / A52 / Incremento B | 35/35 / 6/6 / 5/5 / 2/2 / 4/4 |
  | Fronteras de módulos | 0 violaciones |
  | E2E de la composición oficial (base nueva aislada) | 28/28; persistencia tras reinicio 5/5 |
  | E2E API UX02 (base nueva aislada, composición oficial) | 37/37 |
  | Arranque, doble arranque, estado, detención doble, Enter y Ctrl+C en consola real | correctos, con cierre ordenado y puertos libres |
  | `openspec validate --all --strict` | 52/52 |
  | Base del responsable | sin modificar; `integrity_check` ok, `user_version` 8; copia de seguridad consistente fuera del repositorio |

## 11. Limpieza técnica del repositorio y corrección de CI (`REPOSITORY-CLEANUP-CI-AUTHORSHIP-01`)

Claude Code como único agente, en la rama `maintenance/repository-cleanup` sobre `7f5d0e7`. Sin funcionalidades nuevas, sin cambios de esquema (SQLite v8) ni de reglas. Sin Sync ni Archive: las tareas [A] y la sección 7 siguen abiertas.

- [x] 11.1 [C] CI del commit `7f5d0e7` (run 48716850448, job Backend Linux Verify): dos pasos fallidos, ambos reproducidos localmente y corregidos sin desactivar gates; el detalle está en `automatizar-integracion-continua-urbanpulse/approval.md`.
  - **Validate OpenSpec diff:** se leen los niveles de OpenSpec (`INFO` es aviso visible y no regresión) y la firma incluye la spec.
  - **Secretos:** 19 falsos positivos verificados, registrados por huella exacta en `.gitleaksignore`.
- [x] 11.2 [C] Inventario con evidencia (tsc `--listFilesOnly` de los cuatro tsconfig, grafo de imports del frontend desde `main.tsx`, `demo-publica.tsx`, pruebas y runners, y referencias en scripts, Dockerfile, CI y documentación). Se retiraron solo archivos sin consumidores vigentes:
  - `backend/src/app-usuarios.ts`: adaptador obsoleto; sus cuatro pruebas HTTPS y el supervisor usan ya `main.ts`;
  - `backend/src/app-demo-coleccion.ts`: subconjunto exacto de `app-demo-establecimientos.ts`, sin importadores ni pruebas;
  - `frontend/src/modules/disponibilidad/components/ComercialGrasSelectorPanel.tsx` y `PublicAgendaBlocksGrid.tsx`: sin consumidores desde `d452b13` (UX02 F2);
  - `frontend/src/assets/huamanga-futbol.webp`: sin consumidores desde UI/UX V1;
  - `frontend/scripts/e2e-incremento-b-https.mjs`: arnés sin consumidores, con composición propia, esquema V7 y rutas absolutas de otra máquina; lo sustituye `scripts/e2e/e2e-composicion-oficial.mjs`;
  - `scripts/demo-ux02.ps1`: obsoleto, sustituido por `npm run dev|stop|status`.
- [x] 11.3 [C] Se conservan, documentados en el README, los puntos de entrada pendientes de integración (solicitudes del Sprint 02 y piloto Socket.IO de ADR-013), la demo pública del Dockerfile, la herramienta de operador M04 y las herramientas M08.
- [x] 11.4 [C] `npm test` deriva la huella CF01 previa como CI (`CF01_REFERENCE_SHA`) si no recibe `URBANPULSE_CF01_HUELLA_PREVIA`, e incorpora la prueba de paginación de disponibilidad, que no ejecutaba ningún comando.
- [x] 11.5 [C] Autoría: `.claude/settings.json` desactiva la atribución automática en commits y `AGENTS.md` registra la directriz; `.gitignore` cubre bases SQLite locales y `dist-demo-publica/`.
- [x] 11.6 [Verify] Resultados (2026-12-11, Node 24.22.3, `TZ=UTC`):

  | Verificación | Resultado |
  |---|---|
  | `npm run build` | correcto |
  | Backend global | 1893 pruebas: 1889 aprobadas, 0 fallos, 4 omitidas |
  | M05B / M08 (huella CF01 derivada de `d592f6d`) | 30/30 / 133/133 |
  | Frontend UX02 / CF01 / M08 / A52 / Incremento B / paginación | 35/35 / 6/6 / 5/5 / 2/2 / 4/4 / 7/7 |
  | Fronteras de módulos / pruebas de los scripts de CI | 0 violaciones / 34/34 |
  | E2E composición oficial / persistencia tras reinicio / E2E API UX02 (base aislada) | 28/28 / 5/5 / 37/37 |
  | OpenAPI y Swagger | 56 operaciones en 42 rutas, OpenAPI 3.1.0; `/docs` 200 |
  | `npm run dev`, doble arranque, `status`, `stop` doble y reinicio | correctos, con cierre ordenado y puertos libres |
  | Demo pública: `tsc` de `tsconfig.demo-publica.json`, `test-runtime` y build web | correcto; 9/9 |
  | `openspec validate --all --strict` | 52/52 |
  | gitleaks 8.30.1 sobre todo el historial | 0 hallazgos |
  | Base del responsable | sin abrir ni modificar (hash y fecha idénticos); copia: `integrity_check` ok, `user_version` 8 |

  La huella de composición cambia con cualquier cambio del backend: el próximo `npm run dev` del responsable volverá a emitir la acreditación OBS01 de la demostración, como en cada cambio anterior.

## 12. Sync en `main` (`CONSOLIDATED-MAIN-RELEASE-01`, 2026-12-12)

Claude Code como único agente, con la autorización consolidada del responsable para Sync y Archive de los changes elegibles.

- [x] 12.1 [C] Tareas [A] 1.8, 2.4, 3.3, 4.3 y 5.3 marcadas con la evidencia ya registrada en 6.6, 8 y 9.8. No se ejecutaron recorridos nuevos.
- [x] 12.2 [C] Sync de los siete deltas en `openspec/specs/`, primero en el orden de dependencia UX02 → ADM01, con el motor de `openspec archive` 1.13.1 sobre una copia temporal (+12 requisitos añadidos y 4 modificados) y traslado solo de `openspec/specs/`. Capacidades nuevas `consulta-horarios-tarifas-gras` y `consulta-reservas-gras`, con su `Purpose` redactado. `openspec validate --all --strict`: 55/55.
- [ ] 12.3 Archive: **no ejecutado**. Las tareas 7.1–7.4 están abiertas por definición (perfil editable diferido, B6, deshacer divisiones y cambio de horario con compromisos futuros, PC-05/RF13/ADR-012/M08). No son entregables de UX02, pero marcarlas o reclasificarlas para archivar requiere una decisión del responsable. El change queda abierto en `main` con sus specs ya sincronizadas; al archivarlo, usar el flujo que reconoce el Sync previo (sin volver a aplicar los deltas).
