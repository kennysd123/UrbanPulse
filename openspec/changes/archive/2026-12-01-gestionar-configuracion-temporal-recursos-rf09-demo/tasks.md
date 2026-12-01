# Tasks

Iniciar Apply después de la aprobación explícita de las cinco huellas de Propose R1.

## 1. Consultas privadas

- [x] 1.1 Integrar identidad, titularidad, pertenencia, modalidad y lecturas en una misma instantánea SQLite. Reutilizar el modelo de horario de Establecimientos y el lector y validador G7-F10. Conservar esquema y FK.
- [x] 1.2 Implementar y documentar los dos GET del perfil privado con los DTO, estados, parámetros, errores y ejemplos aprobados. Actualizar Swagger/OpenAPI y README, y conservar las rutas privadas y públicas existentes.

## 2. Pruebas y Verify

- [x] 2.1 Cubrir con `node:test` CT-01 a CT-04. Probar credenciales, titularidades cruzadas, categoría y modalidad, estados de publicación y actividad, horarios existentes/vacíos/inválidos, fechas bisiestas, extremos inválidos, medianoche, solapamientos, orden y cardinalidad de revisiones.
- [x] 2.2 Verificar correspondencia HTTP/OpenAPI, lecturas sin escrituras y disponibilidad pública indeterminada si faltan testigos. Ejecutar TypeScript, las pruebas dirigidas, regresión de RF08/RF09-A/RF09-B/Disponibilidad/Panel R1, OpenSpec strict, diff check y Verify. Presentar el diferencial para revisión Git antes de solicitar staging.
