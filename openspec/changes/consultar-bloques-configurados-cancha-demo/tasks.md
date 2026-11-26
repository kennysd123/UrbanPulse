# Tasks

La ejecución de estas tareas requiere aprobación explícita de la revisión de los artefactos y autorización para Apply. [Registro de revisión](approval.md)

## 1. Contrato y aplicación

- [x] 1.1 Extraer el predicado de fecha civil en `backend/src/disponibilidad/dominio/periodo-temporal.ts` y construir el puerto y caso de uso en `backend/src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.ts`. Verificar con `backend/test/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.test.ts` la fecha válida e inválida, la búsqueda exacta, la exclusión de otras modalidades, los resultados por cardinalidad y los fallos separados de la ausencia.
- [x] 1.2 Completar en la misma suite las variantes de integridad, incluidos IDs repetidos, encabezado incoherente y extremos inválidos. Verificar que un daño en la revisión única impide devolver una lista parcial.

## 2. Persistencia e integración de demo

- [x] 2.1 Definir las dos tablas aditivas y el adaptador de lectura en `backend/src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.ts`. Verificar en `backend/test/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.test.ts`, con SQLite en memoria, las claves foráneas, la unicidad por revisión, el rechazo de minutos o extremos inválidos y la coexistencia con el esquema histórico de recursos.
- [x] 2.2 En esa suite, invocar el caso de uso con el adaptador real y verificar aislamiento por recurso, fecha y revisión, ausencia frente a cabecera vacía, revisiones múltiples con el mismo ID de bloque, extremos adyacentes y cruce de medianoche, orden de empates, recurso inactivo, horario comercial sin revisión, error por esquema sin preparar y consulta sin escrituras.

## 3. Regresión y Verify

- [x] 3.1 Compilar el backend y ejecutar las suites nuevas y las regresiones en `TZ=UTC` con el entorno declarado. Registrar versiones y omisiones por plataforma según L1–L6. Verificar las fronteras de importación y que el caso de uso carece de dependencia del evaluador y del puerto sintético de G7-F9.
- [x] 3.2 Completar Verify contra los escenarios y revisar el diferencial e índice. Confirmar que el alcance se limita a la lectura interna y que cualquier selección de archivos posterior se somete a autorización independiente.
