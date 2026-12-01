# Tasks

## 1. Preparar la integración

- [x] 1.1 Registrar la aprobación humana de Apply para la revisión exacta, incluida la pila propuesta. Preparar el worktree aislado en `codex/sprint02-frontend-mvp` con el SHA común confirmado. Verificar rama, HEAD inicial e integridad de los artefactos trasladados.
- [x] 1.2 Cotejar el OpenAPI servido y el arranque de la demo con el equipo de backend. Registrar operaciones, origen HTTP, datos de catálogo e identificadores sintéticos para ambas modalidades de evento. Si cambia el contrato o el alcance, actualizar la propuesta y renovar su revisión antes de integrar la parte afectada.
- [x] 1.3 Crear el proyecto en `frontend/` con dependencias fijadas, configuración del origen, proxy local y adaptador HTTP. Verificar instalación reproducible, compilación, comprobación de tipos y consulta real del catálogo desde el navegador.

## 2. Construir los recorridos

- [x] 2.1 Implementar inicio, navegación, estilos y estados de interfaz. Verificar acceso a cada categoría y operación por teclado en móvil y escritorio.
- [x] 2.2 Implementar búsqueda, filtros, paginación y ficha pública. Demostrar una búsqueda combinada, una página adicional si la API la indica, restauración de filtros, carga, vacío, 404 y recuperación tras un error de lectura.
- [x] 2.3 Implementar formulario y consulta por ID con la API de demo. Demostrar POST 201 seguido de GET 200 y recarga para salón y recreo, 404 al consultar un ID ausente y manejo de 400/409 y resultado incierto del POST. Verificar que el envío pendiente impide un POST simultáneo.
- [x] 2.4 Implementar el panel de cancha si el contrato está aprobado, habilitado y cubierto por esta revisión. Verificar límites civiles, los estados documentados y errores con la API de demo. Si la operación sigue pendiente para la entrega, verificar el mensaje de ficha y dejar registrada la condición sin consultar esa ruta.

## 3. Preparar la demostración

- [x] 3.1 Documentar ejecución, URL y recorrido en `frontend/README.md`. Ejecutar comprobación de tipos, build y recorrido real con DevTools a 375 px y 1280 px. Registrar respuestas de red y recorridos que pudieron demostrarse, incluidos los límites de datos o contratos.
- [x] 3.2 Ejecutar Verify del change y revisar rutas nuevas, diferencial, índice y `git diff --check`. Verificar que el trabajo de producto se concentra en `frontend/` y solicitar autorización separada para staging, commit y push.
