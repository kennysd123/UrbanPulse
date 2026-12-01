# Tareas

## 1. Preparar ejecución reproducible

- [x] 1.1 Confirmar Apply explícito sobre las huellas de [approval.md](approval.md), fijar el SHA y registrar las versiones de Node y npm del entorno de entrega.
- [x] 1.2 Añadir el lanzador y los scripts npm de [design.md](design.md). Desde una instalación limpia, comprobar que `npm --prefix backend test` incluye todos los archivos de prueba compilados, fija UTC y propaga el estado del runner. Registrar las omisiones con su causa.

## 2. Generar y verificar cobertura

- [x] 2.1 Fijar c8 en dependencias de desarrollo y lockfile tras aceptar la prueba de compatibilidad. Ejecutar `npm --prefix backend run coverage` y cotejar TAP, HTML y LCOV con el SHA, las rutas TypeScript y un módulo de producto no ejercitado.
- [x] 2.2 Ejecutar `npm --prefix backend run coverage:native` y verificar TAP y LCOV. Etiquetar si mide JavaScript compilado. Documentar las diferencias de ámbito y el uso del respaldo.
- [x] 2.3 Actualizar `backend/README.md` con los tres comandos, los prerrequisitos y la ubicación de evidencias. Comprobar la reproducción desde checkout limpio y guardar versiones y resultados fuera del índice.

## 3. Verify y revisión Git

- [x] 3.1 Revisar las salidas de Tests y Verify ante los criterios de diseño. Confirmar que `backend/tsconfig.json`, código, pruebas de producto y contratos REST no cambian. Revisar rutas nuevas, diff e índice. Esperar autorizaciones de selección, commit y publicación.
