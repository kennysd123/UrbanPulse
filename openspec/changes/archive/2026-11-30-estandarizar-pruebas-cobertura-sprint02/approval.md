# Revisión del change

- Estado metodológico: Propuesta R1 validada estructuralmente, pendiente de revisión humana.
- Base de revisión: f01f7aa2d6e623bb0a40af1683c5d02e826a8b52.
- Validación técnica: `openspec validate estandarizar-pruebas-cobertura-sprint02 --strict --no-interactive` completó sin fallos.
- Evidencia del responsable: aprobación de estrategia Fase 01 y autorización para preparar worktree, propuestas y evaluación técnica. Apply pendiente para esta revisión exacta.
- Verify de implementación, staging, commit y publicación: pendientes de autorización según su fase.
- Sync y Archive: sujetos al flujo SDD. Este change omite specs porque su alcance es de herramientas.

## Evaluación de compatibilidad en Fase 02

Se exportaron `backend/` y `Doc/` del SHA base a un directorio temporal aislado. Se reutilizaron copias de TypeScript y dependencias del backend. Se instaló `c8@12.0.0` solo en el temporal, sin scripts de instalación. Las versiones medidas fueron Node 24.14.0 y npm 11.9.0. El manifiesto declara 24.22.3 y 11.19.1, respectivamente. Queda pendiente repetir en esas versiones o registrar la aceptación explícita del entorno ensayado para la evidencia de entrega.

- Compilación con `tsc -p tsconfig.json --sourceMap` completada. Se descubrieron los 24 archivos de prueba de la base.
- c8 y cobertura nativa ejecutaron por separado la suite completa con `TZ=UTC`: 1 214 pruebas, 1 210 aprobadas, 0 fallidas y 4 omitidas por las comprobaciones de symlinks en Windows. Esto incluye pruebas de SQLite y contratos HTTP. El ensayo usó la CLI directamente, sin los scripts npm propuestos.
- c8 generó `index.html` y `lcov.info` con 39 entradas `src/**/*.ts`, incluido `app-demo-establecimientos.ts` sin hits. El nativo generó TAP y LCOV con rutas `dist/src/**/*.js`. No se usaron reportes de ejecuciones fallidas. El sandbox bloqueó inicialmente los subprocesos de Node con `spawn EPERM`; la ejecución aislada autorizada completó ambos modos.
- Consolas de reproducción, ejecutadas desde el backend temporal tras compilar, con `$env:TZ='UTC'` y variables absolutas para las salidas:

```powershell
node $rutaCliC8 --all --src=dist/src --include=dist/src/**/*.js --reporter=html --reporter=lcov --reporter=text-summary "--reports-dir=$rutaReporte" "--temp-directory=$rutaV8" node --test --test-reporter=tap 'dist/test/**/*.test.js'
node --test --experimental-test-coverage --test-coverage-include=dist/src/**/*.js --test-reporter=tap --test-reporter-destination=stdout --test-reporter=lcov "--test-reporter-destination=$rutaLcov" 'dist/test/**/*.test.js'
```

Recomendación para revisión: aceptar c8 12.0.0 como candidato de desarrollo y mantener la cobertura nativa como respaldo. HTML y LCOV se conservan como evidencia fuera de Git. Los porcentajes de la futura entrega deberán corresponder a su SHA ensayado.

## Huellas SHA-256 de R1

| Artefacto | SHA-256 |
| --- | --- |
| .openspec.yaml | 5ff0ce32e8c6afe52367781760fc0606a097c4a6ec8034a812529e20485ef661 |
| proposal.md | 87379263e89fe2d6d354025a0bdeadf44d8b5fbe7ff7afb1ff2d9157b6b58873 |
| design.md | eba219ccfd23fb24ffb2b90bc87fa0df371789f39d89d074cfc5106b6ebd47b3 |
| tasks.md | d3c5293b9cd9a6dd0b8185a2e0cda471098871b6a3394304161c79ca3afde5da |

## Apply autorizado — Fase 03

El responsable aprobó expresamente Apply sobre estas huellas R1 y fijó el orden de ejecución. Se cotejaron ambas R1 antes de editar, con HEAD en la base aprobada e índice vacío. Se comprobó c8 12.0.0 como dependencia de desarrollo autorizada. Se prepararon Node 24.22.3 y npm 11.19.1 en un directorio temporal, con integridad verificada contra las distribuciones oficiales. Las huellas anteriores identifican R1 antes de actualizar las casillas de ejecución.

## Tests y Verify — Fase 03

- Reinstalación limpia con lockfile y ejecución de los tres comandos con Node 24.22.3 y npm 11.19.1 en Windows. Los tres devolvieron 0. En cada uno: 24 archivos, 1 214 pruebas, 1 210 aprobadas, cero fallidas y cuatro omisiones de symlinks. En Ubuntu WSL, con filesystem Linux y las mismas versiones declaradas, pasaron las 1 214 pruebas, incluidas las cuatro omitidas en Windows.
- Una copia temporal con una prueba que falla y un artefacto obsoleto en dist comprobó que npm devuelve 1 y que la compilación anterior queda excluida. El primer intento de c8 bajo contención del equipo registró un timeout HTTP. Limitar a dos archivos concurrentes mantuvo el aislamiento por proceso y las aserciones existentes. Las tres ejecuciones de verificación posteriores pasaron.
- c8 12.0.0: 89,36 % statements (8 421/9 423), 87,90 % branches (1 985/2 258), 96,08 % functions (221/230), 89,36 % lines (8 421/9 423). LCOV contiene 39 archivos originales de producto; se comprobó un módulo sin hits y la ausencia de archivos de pruebas y dependencias. Cobertura nativa produjo LCOV de JavaScript compilado.
- Verify de completitud, comportamiento y coherencia: 6/6 tareas, tres comandos activos y cobertura por proceso reproducida. El código de dominio, contratos, pruebas existentes y tsconfig no presentan cambios frente a la base. Evidencias en la carpeta externa de entrega, preliminares sobre la base f01f7aa más el diff local. Acciones Git de escritura y cierre pendientes de autorización separada.


## Aceptación técnica humana — Fase 04

- Fecha: 30 de noviembre de 2026, America/Lima.
- Registro: SPRINT02-FASE04-TECHNICAL-ACCEPTANCE-STAGING-01. Dictamen del responsable: **CONFORME CON OBSERVACIONES**.
- Alcance: resultados de Apply, Tests y Verify de R1 y huellas de implementación y evidencias de Fase 03 sobre f01f7aa2d6e623bb0a40af1683c5d02e826a8b52 más el diferencial verificado.
- Trazabilidad: manifiesto externo de Fase 03, SHA-256 ee9ece701b88ac7a551a1d8bb3ac4aae5da8baeccc08c41d88ce3b09cff99114. Las 16 huellas coincidieron antes de incorporar este registro.
- Observación: los resultados son preliminares y deben reproducirse sobre el SHA final integrado. El ensayo EQ-01 corresponde a la demo local. El asunto N04 conserva su tratamiento separado.
- Autorización de Git: selección explícita y staging de las 16 rutas cotejadas de ambos changes. El commit y las operaciones de integración y publicación requieren autorización humana independiente.


## Cierre humano y autorización de Archive

- Fecha: 30 de noviembre de 2026, America/Lima.
- El responsable aprobó el commit de implementación 5f16fb83273b8bdaf2b1e169fccb82b2a878ee42 y autorizó el cierre humano, Archive y commit documental de ambos changes de evidencias.
- Base del cierre: Apply, Tests, Verify y aceptación técnica de R1 registrados en las fases anteriores. Se conserva la trazabilidad al commit de implementación y las huellas originales de la revisión.
- El change declara skip_specs y carece de deltas para Sync. La integración local fue autorizada para integration/catalogo-disponibilidad-r1, condicionada a su estado limpio y disponibilidad. La publicación queda pendiente de autorización.
