# Tasks

Las tareas solo se ejecutan tras la aprobación consolidada registrada en [approval.md](approval.md). [B] = backend (Claude). [F] = frontend (Antigravity). [I] = integración (Claude). Las tareas que dependen de D-01 quedan suspendidas si no se aprueba.

## 0. Preparación

- [x] 0.1 [I] Registrar en approval.md la aprobación, las decisiones D-01 a D-12 con sus condiciones y los identificadores de HU y RF que fije el responsable.
- [x] 0.2 [I] Preparar en `_runtime/ADM01/` las bases aisladas, la política operativa y los puertos propios (API 5743, web 5488). No usar la base del responsable.
- [x] 0.3 [B] Migración v9 (`MIGRACION_ADM01`, `MIGRACIONES_HTTPS_V9`): guarda v8, claves foráneas, huella de esquema, `identidad()` con versión 9 y escritores. Prueba de migración sobre una copia v8 y de apertura repetida.
- [x] 0.4 [I] Lanzador: copia consistente `VACUUM INTO` antes de migrar una base existente. Comando `npm run aprovisionar` con contraseña por entrada oculta.

## 1. Conjunto A · Identidad y administración

- [x] 1.1 [B] (D-01) Actualizar `01-actores.md`, `02-historias-del-usuarios.md`, `03-requisitos-funcionales.md` y AGENTS.md §4 con los HU y RF aprobados, sin renumerar los existentes.
- [x] 1.2 [B] (D-02) Solicitud del rol propietario en M01: dominio y validación, repositorio, casos de uso N1, N2, N3, N4 y N5, con la concesión del rol en la misma transacción.
- [x] 1.3 [B] (D-01, D-03) Administración de cuentas en M01: N6, N7 y N8. La suspensión revoca sesiones; las cuentas administradoras quedan protegidas.
- [x] 1.4 [B] (D-11) Autenticación HTTP de M05 por rol exigido. Pruebas multirol en las rutas de cliente y de propietario.
- [x] 1.5 [B] (D-04) M02: E1, E2, N10 y N11 con filtros, titular, estado administrativo, guarda de retenciones en curso (lectura M05) y observaciones. La proyección suspendida deja de ser `publicado` para catálogo, ficha, agenda, CF02 y M05.
- [x] 1.6 [B] (D-12) M02: E3 (edición publicada limitada, con evento) y E4 (publicación bloqueada por suspensión, cierre de observaciones).
- [x] 1.7 [B] N9: resumen administrativo en un solo corte, incluido el estado de la acreditación técnica.
- [x] 1.8 [B] (D-10) Sembrador: `administrador@urbanpulse.test` en bases de demostración nuevas mediante el aprovisionamiento oficial.

## 2. Conjunto B · Autonomía operativa

- [x] 2.1 [B] (D-05) Acreditación técnica de instancia: emisión, consulta y revocación por CLI (`emitir-instancia`, `revocar-instancia`); evaluación con precedencia de la acreditación de establecimiento; invalidaciones. Emisión en el sembrador de demostración.
- [x] 2.2 [B] (D-06) Cambio compatible de horario: recopilación de compromisos en la transacción, comprobación por fecha, `409 horario_incompatible` con `conflictos[]` y `vigenciaSugerida`.
- [x] 2.3 [B] (D-07) Contexto de la declaración sin revisión de horario, aceptando el contexto anterior.
- [x] 2.4 [B] (D-08) Operación compuesta: divisiones con canchas existentes, `separaciones`, `retiros`, guarda por recurso, vigencia desplazada, desactivación al ser vigente y estado con retiros programados.
- [x] 2.5 [B] (D-08) CF02 y el inventario público: recurso fuera de la distribución vigente = «No disponible» y excluido del listado.

## 3. Conjunto C · Experiencia e integración

- [x] 3.1 [B] OpenAPI y Swagger: 11 operaciones nuevas y 6 grupos extendidos (8 operaciones), con su inventario aparte de las 56 existentes y sus pruebas.
- [x] 3.2 [I] Proxy Vite, tipos compartidos, rutas y navegación en `App.tsx` y contexto de sesión (archivos compartidos).
- [x] 3.3 [F] Panel administrativo: Inicio, Usuarios, Solicitudes y Establecimientos (mandato frontend, grupos A, B y C).
- [x] 3.4 [F] Mi cuenta: solicitud del rol propietario y estado; refresco de la sesión tras la aprobación.
- [x] 3.5 [F] Panel del propietario: reorganización de canchas, conflictos de horario, estado administrativo, observaciones y edición publicada. El editor avanzado sale de la navegación del propietario.
- [x] 3.6 [I] Integración `--no-ff` en `integration/adm01`. E2E de los escenarios A–G en el runtime integrado.
- [x] 3.7 [I] Regresión integrada (§9 del diseño), OpenSpec estricto, `git diff --check` y gitleaks.
- [ ] 3.8 [I] Entrega para la validación personal del responsable. Commit, push, merge, Sync y Archive solo con autorizaciones separadas. **2026-12-12:** entrega realizada; aceptación personal **parcial** registrada en `approval.md` (integración en `main` autorizada, seis observaciones trasladadas a UX03-GEO01). Abierta hasta la aceptación definitiva: el responsable no comunicó comprobaciones personales del panel administrativo.

## Estado de ejecución (2026-12-11)

- Backend (conjuntos A y B, 3.1) aplicado en `claude/adm01-administracion-autonomia`, con la suite `backend/test/adm01/` (21 pruebas).
- 3.2: proxy Vite actualizado; `refreshSession` ya existe en el contexto de sesión. Las rutas y la navegación de `App.tsx` y los tipos compartidos se integran con el parche que entregue Antigravity (mandato §8).
- 3.3–3.5 dependen de la entrega de Antigravity; 3.6–3.8 se completan tras esa entrega.

### Verificación focalizada del backend (rama Claude, 2026-12-11)

| Comprobación | Resultado |
|---|---|
| Suite ADM01 (`backend/test/adm01/`) | 21/21 |
| Regresión global del backend (ejecución previa a las tres correcciones de abajo) | 1914 pruebas: 1907 aprobadas, 3 fallidas, 4 omitidas |
| Tras corregir las tres expectativas afectadas por ADM01 (m04-agenda-publica: conteo histórico sin las 11 operaciones nuevas; m04-piloto: D-06 rechaza el cambio incompatible con `horario_incompatible`; composición oficial: módulo de las rutas administrativas de establecimientos) | 3/3 suites en verde |
| M05-B / M08 | 30/30 · 133/133 |
| Frontend: TypeScript, fronteras, UX02, CF01, M08, A5.2, Incremento B, paginación | OK · 0 violaciones · 35/35 · 6/6 · 5/5 · 2/2 · 4/4 · 7/7 |
| OpenSpec estricto | 53/53 |
| E2E API por la web aislada (5488 → 5743, base v9 nueva) | 58/58 (escenarios A–G y recorrido de 16 pasos) |
| OpenAPI 3.1 en el runtime | 67 operaciones (11 nuevas, 8 ampliadas); Swagger `/docs` 200 |
| SQLite del runtime | `integrity_check` ok, `foreign_key_check` 0, `user_version` 9 |
| Gitleaks 8.30.1 sobre el historial de la rama | 0 hallazgos |
| `git diff --check` | sin errores |

La regresión integrada única (3.7) se ejecuta en `integration/adm01`.

### Verificación integrada del backend (`integration/adm01`, merge 5c25df1, 2026-12-11)

| Comprobación | Resultado |
|---|---|
| Regresión global del backend | 1914 pruebas: 1910 aprobadas, 0 fallidas, 4 omitidas (referencia f7ee11f: 1893/1889/0/4, más las 21 de ADM01) |
| M05-B / M08 | 30/30 · 133/133 |
| Frontend: TypeScript, fronteras, UX02, CF01, M08, A5.2, Incremento B, paginación | OK · 0 violaciones, 0 ciclos · 35/35 · 6/6 · 5/5 · 2/2 · 4/4 · 7/7 |
| Build del frontend | correcto |
| OpenSpec estricto | 53/53 |
| E2E API por la web integrada (base v9 nueva) | 58/58 |
| OpenAPI / Swagger / SQLite | 67 operaciones (11 nuevas, 8 ampliadas) · `/docs` 200 · `integrity_check` ok, FK 0, v9 |
| Aprovisionamiento (`main.js --aprovisionar` por entrada estándar) | cuenta creada e inicio de sesión 200; duplicado y contraseña corta rechazados |
| Gitleaks 8.30.1 (historial de la rama) · `git diff --check` | 0 hallazgos · sin errores |

3.6 y 3.7 quedan completas para el backend. Falta integrar la entrega del frontend (3.3–3.5) y repetir sobre ella la regresión y el E2E con navegador.

### Verificación integrada con el frontend (`integration/adm01`, 2026-12-11)

Merge `--no-ff` 9b3f7a3 de `antigravity/adm01-administracion-autonomia` (c977393, sin conflictos). Parche de archivos compartidos aplicado tras `git apply --check` (79dc2cc: rutas y navegación de `App.tsx`). Correcciones menores de integración: suite ADM01 del frontend en `npm test` y en CI (17a25ea); modal administrativo con desplazamiento, foco atrapado y acciones a ancho completo en móvil (78189dd); renovación de la manifestación y aviso de horas nuevas tras ampliar el horario, según D-07 (2e59070); texto de la guarda de suspensión del establecimiento (d60c83f); lanzador de aprovisionamiento sin BOM en la entrada redirigida (9706627).

| Comprobación | Resultado |
|---|---|
| Regresión integrada única (`npm test`) | Backend 1914: 1910 aprobadas, 0 fallidas, 4 omitidas · M05-B 30/30 · M08 133/133 · Frontend: TypeScript OK, fronteras OK, UX02 35/35, CF01 6/6, M08 5/5, A5.2 2/2, Incremento B 4/4, ADM01 14/14, paginación 7/7 |
| Suite backend ADM01 (incluye migración v8→v9, atomicidad y FK) | 21/21 |
| Build oficial | correcto |
| OpenSpec estricto | 53/53 |
| E2E API por la web (base v9 nueva) | 58/58 |
| E2E histórico UX02 (base v9 nueva) | 37/37 |
| OpenAPI / Swagger / SQLite | 67 operaciones (11 nuevas, 8 ampliadas) · `/docs` 200 · `integrity_check` ok, FK 0, v9 |
| Paridad de contratos | Todas las operaciones de la API pasan por el proxy Vite, salvo los dos retornos externos de Mercado Pago, excluidos por diseño. Las rutas ADM01 consumidas por el frontend tienen su operación OpenAPI. |
| Persistencia tras reinicio | datos, salidas programadas, reservas y resumen conservados; sin nueva migración |
| E2E con navegador real (CDP, escritorio 1280 y móvil 360) | solicitud del rol (duplicada, rechazo con motivo, decisión concurrente 409, nueva solicitud y aprobación con refresco de sesión), cuentas (suspensión con revocación, historial y reactivación; administradores protegidos), establecimientos (observación, publicación, guarda `operaciones_en_curso`, suspensión fuera del catálogo con reservas conservadas y reactivación), autonomía con acreditación de instancia, configuración espacial (combinación, separación en ambos sentidos, divisible, retiro programado rechazado por el backend tras su fecha), horarios (ampliación aceptada, reducción con panel de conflictos y vigencia sugerida confirmada), acceso cruzado 403/404, estado incierto sin reenvío y reinicio |
| Aprovisionamiento por CLI (base aislada) | alta, inicio de sesión 200, duplicado y contraseña corta rechazados |
| Gitleaks 8.30.1 (historial f7ee11f..HEAD) · `git diff --check` | 0 hallazgos · sin errores |

Pendiente: 3.8, la aceptación personal del responsable en el runtime de validación (`urbanpulse.adm01-validacion.json`). Commit, push, merge, Sync y Archive requieren autorizaciones separadas. El change sigue abierto.

## 4. Ampliación ADM01-E · Fotografías y observaciones

- [x] 4.1 [I] Registrar D-13–D-20, HU17, RF23 y ADR-015; actualizar documentos normativos, AGENTS.md y deltas.
- [x] 4.2 [B] Migración v10, autoridad e identidad con el escritor `m02-m03-multimedia`.
- [x] 4.3 [B] Capacidad `multimedia`: dominio, casos de uso, repositorio, procesador Sharp, almacenes R2/local/memoria, conciliación y composición.
- [x] 4.4 [B] HTTP, OpenAPI (12 nuevas, 3 ampliadas) y proxy Vite.
- [x] 4.5 [B] Catálogo con portada, ficha con galerías y horario vigente (24.1), revisión administrativa con fotografías.
- [x] 4.6 [B] Suite `backend/test/adm01-e/` (10 pruebas) con almacenes aislados.
- [x] 4.7 [B] Regresión global del backend y ajustes de las pruebas que fijan v9 o el inventario de operaciones (1925: 1921 aprobadas, 0 fallidas, 4 omitidas; M05-B 30/30; M08 133/133).
- [x] 4.8 [I] Prueba acotada en R2 y recorrido integrado por la API con R2.
- [x] 4.9 [F] Frontend según el mandato ADM01-E (asistente, edición, recursos, asistente compuesto, portal, revisión, 24.2, 24.3, 24.7 y suite `adm01-e-*`). Integrado (`0467c0f`) con los ajustes de integración §6–§8 y la suite en `npm test` y CI.
- [ ] 4.10 [I] Observaciones 24.4, 24.5 y 24.6. 24.4 acreditada (prueba automatizada y E2E: 23 cuentas → 20 + 3); 24.6 se conserva como D-08 con explicación al propietario; **24.5 pendiente de ejecución manual por el responsable** (contraseña con entrada oculta; procedimiento en la guía de aceptación). Sin evidencia de su ejecución al 2026-12-12: se conserva el procedimiento manual (`npm run aprovisionar`).
- [x] 4.11 [I] Integración en `integration/adm01`, regresión integrada, OpenSpec estricto, gitleaks, `git diff --check`, paridad del proxy, E2E con navegador y runtime de aceptación.
- [ ] 4.12 [I] Entrega para la validación personal del responsable. **2026-12-12:** aceptación personal **parcial** registrada (registro inicial del establecimiento y fotografías valorados favorablemente; observaciones pendientes en UX03-GEO01). Abierta hasta la aceptación definitiva.

### Verificación del backend ADM01-E (`claude/adm01-e-multimedia`, 2026-12-12)

| Comprobación | Resultado |
|---|---|
| Regresión oficial (`npm test`) | Backend 1925: 1921 aprobadas, 0 fallidas, 4 omitidas (1914 previas + 10 multimedia + 1 de paginación) · M05-B 30/30 · M08 133/133 · Frontend: TypeScript OK, fronteras OK, UX02 35/35, CF01 6/6, M08 5/5, A5.2 2/2, Incremento B 4/4, ADM01 14/14, paginación 7/7 |
| Suite `backend/test/adm01-e/` | 11/11 (migración v10, formatos, validación, cupos y concurrencia, autorización, catálogo/ficha/horario, consistencia, persistencia, configuración, horario público, paginación 24.4) |
| Prueba acotada en R2 (fuera de las suites) | 7/7: autenticación, carga, metadatos, recuperación, integridad, eliminación de lo creado y prefijo vacío; sin valores de credenciales en la salida |
| Recorrido integrado por la web (5588 → 5843) con R2 | 35/35, incluida la conciliación sin pendientes y 0 de 10 objetos residuales en el bucket |
| OpenAPI / Swagger / SQLite del runtime | 79 operaciones (67 + 12), multipart documentado, sin datos del proveedor · `/docs` 200 · `integrity_check` ok, FK 0, `user_version` 10 |
| Paridad del proxy Vite | Todas las operaciones salvo los dos retornos externos de Mercado Pago (excluidos por diseño) |
| OpenSpec estricto · gitleaks (42126fb..HEAD) · `git diff --check` | válido · 0 hallazgos · sin errores |

### Verificación integrada ADM01-E (`integration/adm01`, 2026-12-12)

| Comprobación | Resultado |
|---|---|
| Regresión oficial (`npm test`) | Backend 1925: 1921 aprobadas, 0 fallidas, 4 omitidas (enlaces simbólicos sin privilegio en Windows; no se cuentan como aprobadas) · M05-B 30/30 · M08 133/133 · Frontend: TypeScript y fronteras OK, UX02 35/35, CF01 6/6, M08 5/5, A5.2 2/2, Incremento B 4/4, ADM01 14/14, ADM01-E 16/16, paginación 7/7 |
| OpenSpec estricto · gitleaks (42126fb..HEAD) · `git diff --check` | 53/53 válidos · 1 hallazgo, falso positivo (clave de idempotencia sintética en una prueba) · sin errores |
| Contratos | OpenAPI 3.1.0 con 79 operaciones (12 de fotografías), sin datos del proveedor · `/docs` 200 · paridad del proxy salvo los dos retornos de Mercado Pago |
| SQLite (runtimes E2E y de aceptación) | `integrity_check` ok, FK 0, `user_version` 10; persistencia tras reinicio verificada |
| E2E con Chrome (CDP), R2 real, sesiones independientes, 1280 y 360 px | A 10/10 + 9/9 · B–D 14/14 + 14/14 · E 8/8 + 8/8 · F (§6 con y sin configuración, compuesta sin cruces) 10/10 · G–I 40/40 · reserva, pago de demostración y confirmación 5/5 · Mis reservas y agenda 8/8 · J (24.7, 24.4) · K 3/3 · fallos de red 5/5 · limpieza 4/4 (prefijo de pruebas vacío) |
| Fallo del almacenamiento (proveedor local aislado, no R2) | 4/4: error claro y reintentable, sin fotos a medias, recuperación sin duplicar |
| Runtime de aceptación | Base limpia v10, R2 con prefijo exclusivo `urbanpulse/aceptacion-adm01-e/` (vacío al inicio), tres cuentas verificadas; pendiente la aceptación personal (4.12) |

## 5. Consolidación en `main` (`CONSOLIDATED-MAIN-RELEASE-01`, 2026-12-12)

- [x] 5.1 [I] Aceptación personal parcial registrada en `approval.md`, sin declarar resueltas las observaciones.
- [x] 5.2 [I] Gitleaks del rango `f7ee11f..6319fe2`: un hallazgo `generic-api-key` en `85a83af`, `frontend/tests/adm01-e-cola-y-contratos.test.ts:168`, valor sintético de la cabecera `Idempotency-Key` de una prueba con `fetch` simulado (no es una credencial). Se sustituyó el literal del árbol actual por un valor de baja entropía (suite ADM01-E 16/16) y se registró la huella exacta del commit histórico en `.gitleaksignore`; el rango queda sin hallazgos.
- [x] 5.3 [I] Sync en `openspec/specs/` después de UX02 (+20 requisitos añadidos y 8 modificados). El motor de OpenSpec rechazó el MODIFIED de «Declaración operativa del propietario sobre compromisos externos» porque el delta renombraba el escenario «Renovación ante un cambio de contexto» que añadió UX02; se conserva el título histórico con el contenido de D-07 (el cambio de revisión espacial exige una declaración nueva; el horario ya no forma parte del contexto). `openspec validate --all --strict`: 55/55.
- [ ] 5.4 Archive: no elegible mientras 3.8, 4.10 y 4.12 sigan abiertas.
