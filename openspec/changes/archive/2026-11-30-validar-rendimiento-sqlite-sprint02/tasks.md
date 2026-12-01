# Tareas

## 1. Preparar el laboratorio y SQLite

- [x] 1.1 Confirmar Apply explícito sobre las huellas de [approval.md](approval.md), registrar el SHA y comprobar `k6 version`, Node, npm, permisos de loopback y espacio para resultados.
- [x] 1.2 Implementar el script/fixture de laboratorio en `backend/performance/sqlite-eq01.mjs`. Verificar que rechaza destinos preexistentes y dentro del checkout, usa datos sintéticos y reproduce cardinalidades y distribución con la misma semilla.
- [x] 1.3 Ejecutar y conservar los planes y tiempos SQLite especificados en [design.md](design.md). Adjuntar consultas, valores, versión, journal, índices y límites del calentamiento. Cotejar que los planes corresponden a las consultas reales del repositorio.

## 2. Medir EQ-01

- [x] 2.1 Implementar los dos perfiles en `backend/performance/eq01.k6.js`, con mezcla y etapas documentadas. Levantar la demo existente, comprobar los cinco paths en OpenAPI y verificar el smoke HTTP con datos conocidos.
- [x] 2.2 Ejecutar la rampa de laboratorio, archivar fuera de Git los datos de cada etapa y registrar VU objetivo y real, error, percentiles, RPS y recursos del entorno. Si no se llega al objetivo, dejar registrado el último escalón sostenido, motivo y resultados parciales.
- [x] 2.3 Actualizar la sección de evidencia y demo de `backend/README.md`. Adjuntar comandos ejecutables, manifiesto, matriz EQ con estados actualizados y la distinción entre SQLite y la estrategia de Redis/RabbitMQ. Comprobar que se puede repetir el smoke siguiendo la guía.

## 3. Verify y revisión Git

- [x] 3.1 Revisar la evidencia contra los escenarios y el SHA evaluado. Confirmar que SQL de producto, controles de disponibilidad, contratos y reglas existentes se preservan. Revisar rutas nuevas, diff e índice y esperar autorizaciones de selección, commit y publicación.
