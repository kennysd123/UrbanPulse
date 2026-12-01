# Tasks

Iniciar Apply después de la aprobación explícita de la revisión registrada en `approval.md`.

## 1. Inventario privado de recursos

- [x] 1.1 Implementar los cuatro casos de uso, regla de modalidad, validación de campos y proyecciones, con puertos para identidad, titularidad y persistencia. Implementar la unidad de trabajo SQLite, vínculos y edición acotada.
- [x] 1.2 Integrar las rutas y contratos en el servidor demo preservando el despacho RF08. Documentar las cuatro operaciones, errores, ejemplos, paginación y uso de credencial temporal en Swagger/OpenAPI y README.

## 2. Pruebas y revisión

- [x] 2.1 Cubrir con `node:test` las cuatro categorías, alta inactiva, listado/detalle y paginación, PATCH parcial y limpieza, propiedad cruzada y credenciales inválidas, vencidas o revocadas. Comprobar campos protegidos, conflictos de estado, FK, validaciones referenciales y rollback.
- [x] 2.2 Verificar correspondencia HTTP/OpenAPI y el recorrido propietario → alta → detalle → edición → listado. Comprobar visibilidad de ficha, integridad de solicitudes existentes y regresión de RF08, disponibilidad y Panel R1. Ejecutar TypeScript, pruebas del backend, OpenSpec estricto, `git diff --check` y Verify.
