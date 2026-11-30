# Tareas R2 — Identidad y autorización para RF08

## 1. Aprobación y coordinación

- [x] 1.1 Cotejar las cinco huellas de [R2](approval.md) con la aprobación explícita y las decisiones de [diseño](design.md). Si falta una decisión que cambia el contrato o el alcance, suspender la tarea afectada y volver a revisión.
- [x] 1.2 Revisar HEAD e inventario con el responsable. Verificar las ocho rutas nuevas, las tres entradas de pruebas en `backend/tsconfig.json` y el alcance de `tasks.md` y `approval.md`. Registrar reconciliación futura con G7-F13 y excluir cambios preexistentes, N04 y superficies protegidas de esta implementación.

## 2. Identidad de Usuarios

- [x] 2.1 Implementar la frontera pública de cuenta, principal y roles efectivos. Verificar que Usuarios acredita cuenta y roles por solicitud y que Establecimientos consume su puerto sin importar repositorios ni acceder a tablas privadas de Usuarios.
- [x] 2.2 Implementar el adaptador efectivo en el entorno de demo y la emisión y revocación internas. Probar I01–I03, 32 bytes, huella exclusiva, vigencia por defecto y configurable, frontera de vencimiento, elegibilidad de emisión, duplicado sin sustitución, formato inválido sin consulta, entrega única y fallo técnico sin divulgación.

## 3. Titularidad y política de Establecimientos

- [x] 3.1 Implementar el repositorio y la asignación inicial interna con DDL aditivo y datos sintéticos. Probar T01–T02, operador autorizado, evidencia explícita, unicidad e integridad locales, elegibilidad vía puerto y ausencia de escritura si la unidad de trabajo falla. Acreditar claves foráneas por conexión y compatibilidad de legados sin vínculo.
- [x] 3.2 Implementar el control por operación y la proyección condicionada. Verificar A01–A03 y P01–P02, incluyendo precedencia, fallo técnico cerrado y ausencia de autoridad en identificadores, roles, privilegios o titularidad enviados por el cliente.
- [x] 3.3 Acreditar P03 en SQLite temporal de archivo con dos conexiones y el control transaccional candidato. Verificar cero efectos con evidencia obsoleta, una escritura auxiliar en control positivo, rollback tras un fallo posterior al efecto preparado y contención con nueva comprobación al reintentar. Comprobar que no se introduce una mutación de negocio de RF08.

## 4. Evidencia HTTP y regresiones

- [x] 4.1 Verificar I01–I03, A01–A03, P01–P02 y S02 mediante solicitudes HTTP reales donde corresponda, con servidor exclusivo de la suite en `127.0.0.1` y puerto efímero. Cerrar servidor y recursos incluso ante fallos. Comparar 401, 403, 404, 400 y error genérico de servicio según precedencia. Registrar igualdad de cabeceras funcionales en 404, ausencia de efectos y diagnósticos saneados.
- [x] 4.2 Ejecutar regresión y cotejar línea base reproducida con Node 24.22.3, npm 11.19.1, `TZ=UTC`, lockfile vigente y compilación limpia. Verificar S01, catálogo por ubicación, ficha y OpenAPI existente. Registrar la huella del lockfile y cualquier omisión del entorno.
- [x] 4.3 Confirmar que el servidor de prueba queda fuera de la composición operativa y que no se publicaron rutas nuevas. Registrar O01 pendiente para el futuro incremento que apruebe endpoints privados y los pruebe con HTTP real y Swagger UI.
- [x] 4.4 Ejecutar validación estricta, `check-sdd.ps1`, Verify semántico y revisión Git de inventario, diferencias e índice. Registrar evidencia y obtener revisión humana antes de seleccionar archivos. Staging, commit, push, Sync y Archive conservan sus autorizaciones separadas.
