# Tareas

## 1. Revisión e instalación

- [x] 1.1 Obtener aprobación humana de esta revisión antes de Apply; registrar evidencia y contrastar hashes de propuesta, diseño, spec y tareas en approval.md.
- [x] 1.2 Instalar swagger-ui-dist con versión exacta en backend y actualizar lockfile; verificar instalación y revisar el diferencial de dependencias.

## 2. Integración

- [x] 2.1 Crear especificación OpenAPI de POST y GET opcional con esquemas, ejemplos y respuestas observadas; verificar concordancia con controladores y probar que la lectura ausente se omite.
- [x] 2.2 Servir interfaz y recursos locales mediante lista permitida, conectando el manejador al servidor HTTP; verificar GET de docs, JSON, JS y CSS, tipos MIME, métodos no admitidos y rutas ajenas.
- [x] 2.3 Añadir URL de documentación al arranque y guía backend/README.md; comprobar comandos documentados con configuración SQLite fuera del checkout y puerto configurable.

## 3. Verificación y entrega

- [x] 3.1 Compilar y ejecutar suite existente y pruebas de integración documental; verificar POST 201, GET 200, duplicado 409, contratos anteriores y servidor local, usando almacenamiento temporal aislado.
- [x] 3.2 Abrir Swagger en navegador y ejecutar registro y consulta con datos sintéticos; comprobar ausencia de errores de carga y de dependencias remotas durante el uso, o registrar bloqueo verificable si no hay navegador disponible.
- [x] 3.3 Ejecutar Verify contra los artefactos aprobados, revisar fronteras de capas, git diff --check, diff, archivos nuevos e índice; entregar resultados y handoff sin staging, commit, push, Sync ni Archive no autorizados.
