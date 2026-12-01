# Tasks

Iniciar Apply después de la aprobación explícita de la revisión registrada en `approval.md`.

## 1. Acciones privadas de actividad

- [x] 1.1 Implementar la matriz de acciones en Recursos y la actualización condicional de `activo` en una unidad de trabajo SQLite con identidad, titularidad y alcance. Preservar las FK, aplicar la guarda de desactivación y revertir fallos.
- [x] 1.2 Integrar las dos rutas en el servidor privado sin colisiones con RF08/RF09-A. Documentar estados, errores, seguridad, ejemplos y comportamiento de proyección en Swagger/OpenAPI y README.

## 2. Verificación

- [x] 2.1 Cubrir con `node:test` activación en borrador/publicado, repeticiones sin escritura, desactivación bloqueada aun sin registros y preservación de asociaciones con y sin datos relacionados. Probar titular ajeno, par cruzado, credenciales inválidas, vencidas y revocadas, rol incorrecto, retirado, modalidad incompatible, FK y rollback.
- [x] 2.2 Comprobar correspondencia HTTP/OpenAPI y efectos sobre ficha, catálogo, disponibilidad indeterminada sin evidencia y alta contextual. Ejecutar TypeScript, pruebas dirigidas, regresión de RF08, RF09-A, disponibilidad y Panel R1, OpenSpec estricto, `git diff --check` y Verify.
