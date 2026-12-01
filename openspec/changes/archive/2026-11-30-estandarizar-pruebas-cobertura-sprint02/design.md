# Diseño de pruebas y cobertura

## Context

Se conserva el flujo real de [backend/README.md](../../../../backend/README.md): TypeScript NodeNext, imports relativos con extensión `.js`, `node:test` y `node:sqlite`. La base contiene 24 archivos de prueba versionados. Algunas suites abren puertos loopback y bases temporales o comprueban permisos de symlinks. El experimento de Fase 02 se registra por separado en [approval.md](approval.md).

## Goals / Non-Goals

Un manifiesto reproducible de archivos ejecutados, un resultado fiable de salida y trazabilidad de cobertura al SHA y las fuentes. Preservar el aislamiento por proceso, todas las pruebas existentes, los contratos y el `tsconfig.json`. La medición corresponde a la demo, con el motor y runtime del laboratorio.

## Decisions

1. **Compilar una vez y reutilizar el mismo lanzador.** `npm --prefix backend test` compila con el TypeScript fijado en el lockfile mediante `tsc -p tsconfig.json --sourceMap`; los comandos de cobertura usan el mismo build. El lanzador Node fijará `TZ=UTC` para sus procesos hijos y pasará `dist/test/**/*.test.js` como argumento literal a `node --test --test-reporter=tap`. Conservará el aislamiento predeterminado y el código de salida. Ejecutar desde un checkout limpio sin `dist` previo y comprobar el inventario de archivos compilados contra las pruebas TypeScript. Las omisiones existentes por plataforma se incluyen en el reporte con su causa.
2. **c8 candidato a reporte principal.** Fijar la versión ensayada en `devDependencies` y el lockfile tras la aceptación técnica. `npm --prefix backend run coverage` envolverá el mismo lanzador, con `--all --src=dist/src --include=dist/src/**/*.js` antes del remapeo. Los reporteros `html`, `lcov` y `text-summary` usarán una carpeta de evidencias construida fuera del checkout. Comprobar que todas las entradas LCOV corresponden a `src/**/*.ts`, que el HTML muestra las líneas originales y que un módulo de producto no ejercitado aparece sin hits. Guardar el TAP asociado. Documentación: [c8 y source maps](https://github.com/bcoe/c8).
3. **Modo nativo independiente.** `npm --prefix backend run coverage:native` reutilizará el lanzador y añadirá `--experimental-test-coverage`, el filtro de producto, reportero TAP a stdout y LCOV a archivo. Registrar las rutas que emite esa versión y las diferencias de denominador con c8. Si falla c8 o su remapeo, publicar el respaldo utilizable con sus límites. [Cobertura Node.js v24](https://nodejs.org/docs/latest-v24.x/api/test.html#collecting-code-coverage).
4. **Reproducción y aceptación.** Desde la raíz del SHA seleccionado, ejecutar `npm --prefix backend ci --ignore-scripts`, y después `npm --prefix backend test`, `npm --prefix backend run coverage` y `npm --prefix backend run coverage:native`. Son contratos propuestos para Apply. Registrar SO, Node, npm, c8, SHA, hora, archivos/suites, totales y omisiones. La evidencia se acepta solo si el runner completó la suite y sus métricas se vinculan al artefacto del mismo modo. El usuario podrá comprobar los tres comandos desde un checkout limpio.

## Risks / Trade-offs

- Shell de Windows: pasar flags con valores como un solo argumento, glob literal y rutas absolutas. Evitar depender de la expansión del shell.
- Aislamiento del host: si se bloquean subprocesos o puertos loopback, identificar el error de entorno y repetir en un laboratorio autorizado con el mismo aislamiento de pruebas.
- No sumar métricas de diferentes herramientas ni usar un reporte generado después de un fallo de arranque como evidencia de cobertura.
- El lockfile cambia únicamente al adoptar c8. Los mapas y artefactos generados se excluyen de la selección Git.
