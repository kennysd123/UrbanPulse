# Revisión del change

- **Estado metodológico.** R1 aprobada por el responsable. Apply y Verify completados en el worktree aislado y aceptados por el responsable. Staging y un commit local autorizados bajo verificación.
- **Alcance autorizado el 27/11/2026.** Crear el worktree y la rama `codex/catalogo-ubicacion-publica` desde `f581293134cb551c6f43074f671a418617c951b6`, preparar artefactos y validar la línea base. El responsable autorizó el alcance funcional de ubicación de HU01 → RF01 y reservó la aprobación de Apply.
- **Aprobación de artefactos y Apply.** Autorización explícita «UrbanPulse — Aprobación R1 y autorización de Apply», 27/11/2026. Al iniciar Apply se cotejaron las cuatro huellas de R1, el worktree, la rama y el commit base.
- **Operaciones Git y OpenSpec posteriores.** Staging explícito de las quince rutas revisadas y un único commit local autorizados si el índice, las huellas R1 y las pruebas resultan conformes. Push, integración, Sync y Archive requieren autorización posterior.

## Revisión R1

| Artefacto | SHA-256 |
|---|---|
| [proposal.md](proposal.md) | `B185CAD31757737BE75C84C92D98D333130013E54A8C016294874BBC5A2FA2B3` |
| [design.md](design.md) | `E71F678F79EFD38824A12725E8A091D5F50C66EB509C94D768C5F58D967C5C8F` |
| [spec.md](specs/consulta-catalogo-por-ubicacion/spec.md) | `26D6F8D054B2E4E310EE4D445D3B9AC56F5192B8B8EBE952E80CD891084E4B1F` |
| [tasks.md](tasks.md) | `60128D702E76D969F236CC64635CAF5BFBE4A90F442442D1113CC1354BCE57AB` |

## Evidencia de preparación

- OpenSpec 1.13.1, `openspec validate filtrar-catalogo-ubicacion-publica --strict --no-interactive`, válido. Validación global aislada con 9 elementos válidos y 0 fallidos. La advertencia preexistente del requisito duplicado `N04` sigue en `formalizar-contratos-confirmacion-mvp`. `check-sdd.ps1` conforme.
- Línea base de `f581293` con compilación TypeScript y `TZ=UTC`. Backend completo, 24 archivos, 1.131 aprobadas, 0 fallos y 4 omitidas por permisos de enlaces simbólicos en Windows. Establecimientos, 6 archivos y 128 aprobadas. Su prueba de correspondencia OpenAPI aporta 4 de esas 128 pruebas y se ejecutó también por separado. Las suites HTTP del catálogo utilizaron SQLite sintético y puertos loopback efímeros.
- La instalación offline usó el lockfile con scripts deshabilitados. El entorno ejecutado fue Node 24.14.0 y npm 11.9.0. Los engines fijados por el proyecto son Node 24.22.3 y npm 11.19.1. La ejecución interactiva del filtro desde Swagger UI corresponde a Apply.

## Historial

- 27/11/2026, America/Lima. R1 documentada en el worktree aislado. Los cuatro requisitos y los catorce escenarios quedan sujetos a revisión. Las ocho tareas de implementación están pendientes.
- 27/11/2026, America/Lima. El responsable aprobó R1 y autorizó su implementación y validación local. La autorización se limita a las ocho tareas de R1.
- 27/11/2026, America/Lima. Mediante «UrbanPulse — Autorización de staging y commit local», el responsable aceptó los resultados de Apply y Verify de R1 y autorizó preparar nueve archivos de implementación, pruebas y documentación más los seis artefactos del change. El único commit local queda condicionado a la revisión íntegra del índice y a repetir compilación, pruebas y validación estricta en `codex/catalogo-ubicacion-publica` sobre `f581293134cb551c6f43074f671a418617c951b6`.

## Resultado de Apply y Verify

- **Completitud.** 8/8 tareas y 4/4 requisitos de la revisión aprobada. Las huellas de propuesta, diseño y especificación coinciden con R1. El listado de tareas coincide al normalizar únicamente las casillas marcadas.
- **Corrección.** U01–U13 se acreditaron en las suites de aplicación, SQLite, HTTP y OpenAPI según la [matriz de tareas](tasks.md#trazabilidad-de-aceptación). U14 se ejecutó desde Chrome en la demo con datos sintéticos y una base SQLite externa al worktree. El GET enviado por **Try it out → Execute** al mismo origen en `127.0.0.1:60512` fue:

  ```http
  GET /api/v1/demo/establecimientos?ubicacion=parque%20sint%C3%A9tico&servicio=Estacionamiento&q=cancha&limite=20&desplazamiento=0&categoria=cancha&distrito=ayacucho
  ```

  Swagger mostró **200**, `estado: "consultada"` y el establecimiento `demo-est-cancha-01`, con referencia «Frente al parque sintético». La captura de URL, código y cuerpo quedó en el registro de herramientas de la sesión. Las peticiones directas sobre esa demo confirmaron el mismo 200, 200 con colección vacía y navegación final ante `?ubicacion=sin-coincidencia-r1`, y 400 `parametros_invalidos` ante `?ubicacion=%C3`. Una prueba HTTP consultó `/openapi.json` de una segunda instancia sin catálogo y comprobó que este GET está ausente.
- **Coherencia.** Aplicación valida antes de leer, Presentación decodifica una vez y el repositorio conserva la comparación literal con parámetros enlazados antes de paginar. El diff de OpenAPI se limita a la operación GET del catálogo. Verify sin hallazgos del change.
- **Regresión.** `tsc -p tsconfig.json` y `node --test` con `TZ=UTC`: backend 1.138 aprobadas, 0 fallos y las mismas 4 omisiones de Windows frente a 1.131 aprobadas de base. Establecimientos 135 frente a 128. OpenAPI de Establecimientos 5 frente a 4 y se ejecutó además por separado. Las siete pruebas nuevas se añadieron en las suites registradas. Resultados iguales con Node 24.14.0 y 24.22.3. Swagger UI se probó con Node 24.14.0. npm local 11.9.0, sin reinstalar ni alterar dependencias.
- **Validación y revisión Git.** OpenSpec estricto del change, global 9/9, `check-sdd.ps1` y `git diff --check` conformes. La advertencia preexistente por `N04` permanece en otro change. El worktree aislado conserva `f581293` e índice vacío. El checkout original estaba en `b3a6035` al inicio y al cierre de Apply, con índice vacío y sus archivos locales. No se incorporaron cambios de esa rama.
- **Integración pendiente.** Revisar eventuales cambios concurrentes en el GET de `openapi-demo.ts` y ejecutar la regresión combinada cuando se autorice integrar. La búsqueda usa una función síncrona por fila candidata en la demo. Su rendimiento en producción y el filtro por disponibilidad de RF01 quedan pendientes.
