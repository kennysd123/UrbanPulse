# Tareas del filtro de ubicación

## 1. Puerta de implementación

- [x] 1.1 Registrar aprobación humana explícita de la revisión identificada por las huellas en [approval.md](approval.md). Cotejar la rama, el commit base, el alcance y el estado Git del worktree antes de Apply.

## 2. Comportamiento del catálogo

- [x] 2.1 Añadir el parámetro opcional a la validación local del catálogo y al controlador. Verificar U05–U08 mediante las suites existentes de aplicación y HTTP, con decodificación única, límites por puntos de código y error 400 sin lectura.
- [x] 2.2 Añadir la coincidencia literal parametrizada al repositorio antes de paginar. Verificar U01–U06 y U09–U11 en SQLite sintético, incluidas referencia nula, doble coincidencia, visibilidad, AND, colección vacía y navegación.
- [x] 2.3 Acreditar U12 y los resultados HTTP de U01, U06, U07, U09 y U10 en las suites registradas del catálogo. Comparar las consultas sin parámetro, preservando orden, tarifas, navegación, cabeceras y filtros existentes.

## 3. OpenAPI y verificación interactiva

- [x] 3.1 Extender solo el GET del catálogo en OpenAPI y actualizar el README de la demo. Incluir ejemplos válidos e inválidos, reglas y respuestas 200, 400, 405, 500 y 503. Acreditar U13 con la prueba de correspondencia y preservar la documentación de la ficha y de Solicitudes.
- [x] 3.2 Ejecutar Try it out en Swagger UI con una base sintética aislada y un puerto propio. Registrar solicitud, código y resultado de U14 y comprobar que el catálogo sigue ausente de la documentación de las instancias que carecen de él.

## 4. Verificación y revisión del diferencial

- [x] 4.1 Compilar y ejecutar las suites de Establecimientos, OpenAPI y backend con `TZ=UTC`. Comparar con la línea base y registrar fallos u omisiones con su causa. Ejecutar validación estricta del change y Verify contra [los escenarios](specs/consulta-catalogo-por-ubicacion/spec.md).
- [x] 4.2 Revisar rutas, cambios sin seguimiento e índice antes de solicitar revisión Git. Confirmar el alcance del GET en el archivo OpenAPI compartido y la ausencia de cambios en Disponibilidad, Recursos, Reservas, operaciones de Solicitudes, esquemas, migraciones y `backend/tsconfig.json`. Registrar los riesgos pendientes de integración. Staging, commit, publicación e integración requieren autorizaciones separadas.

## Trazabilidad de aceptación

Todos los escenarios cubren el criterio de ubicación de HU01 → RF01. La parte de disponibilidad de RF01 permanece pendiente.

| Escenarios | Comportamiento | Evidencia prevista |
|---|---|---|
| U01–U04 | Dirección, referencia, referencia ausente, publicación y unicidad. | Repositorio SQLite con filas sintéticas y respuesta HTTP representativa. |
| U05–U08 | NFC, caso, tildes, literales, codificación y validación. | Aplicación y HTTP para validación y decodificación. Repositorio para la equivalencia y la coincidencia literal. |
| U09–U12 | AND, colección vacía, paginación y compatibilidad. | Repositorio SQLite y regresión HTTP antes y después de la extensión. |
| U13–U14 | Contrato documentado y ejecución interactiva. | Comparación de OpenAPI con HTTP real y ejecución manual en Swagger UI local. |
