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
- [ ] 1.8 [A] Asistente de canchas con la operación compuesta y la declaración. No se habilita antes de 1.4 ni de la entrega del contrato.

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
- [ ] 2.4 [A] Tabla única «Horarios y tarifas» alimentada por la consulta y selección por `condiciones-gras`.

## 3. B3 · Reservas del propietario

- [x] 3.1 [C] Filtros `desde`, `hasta` y `recursoId` en el SQL antes de paginar, con un cursor ligado a los filtros.
- [x] 3.2 [C] Pruebas (`horarios-reservas-ux02.test.ts`, B3, y `rango-civil-reservas.test.ts`): rango, cruce de medianoche, 31 y 32 días, `hasta` sin `desde`, parámetros repetidos, cursor incompatible, paginación filtrada, recurso ajeno, compatibilidad sin filtros y listado del cliente sin cambios.
- [ ] 3.3 [A] Agenda «Hoy», «Mañana», fecha y rango por cancha, con acceso a los compromisos externos CF01.

## 4. B4 · Identidad y Mi cuenta

- [x] 4.1 [C] `correo` en el principal de `GET` y `POST /usuarios/sesion`, y en OpenAPI.
- [x] 4.2 [C] Pruebas (`usuarios-https.test.ts`): el correo es del propio usuario, la sesión revocada no lo expone y no se exponen secretos.
- [ ] 4.3 [A] Mi cuenta por roles con el correo, sin formularios de perfil (DH-UX02-06 diferida).

## 5. B5 · Transversal

- [x] 5.1 [C] `scripts/certificados-desarrollo.ps1` (DH-UX02-07): generar, renovar, huella y eliminar, sin instalar en almacenes de Windows. Ejercitado en una carpeta temporal fuera del repositorio:
  - la hoja verifica con `-purpose sslserver` y lleva SAN `localhost` y `127.0.0.1`, EKU `serverAuth` y `CA:FALSE`;
  - una ruta dentro del repositorio se rechaza;
  - `Cert:\CurrentUser\Root` tiene 53 certificados antes y después.
- [x] 5.2 [C] `.gitattributes` `eol=lf` focalizado para los dos archivos de huella de `test-m05b`. Acreditar 30/30 en Windows y con materialización LF. Windows: 30/30. LF: 30/30 sobre `git -c core.autocrlf=false archive` del commit `87259ef`, con 0 bytes CR en los dos archivos.
- [ ] 5.3 [A] Formato es-PE, 12 horas, terminología, iconos del login, accesibilidad y diseño adaptable.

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
