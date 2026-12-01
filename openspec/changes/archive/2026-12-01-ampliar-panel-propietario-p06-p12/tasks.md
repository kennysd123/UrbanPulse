# Tasks

## 1. Preparación

- [x] 1.1 Registrar la aprobación de Apply de R1. Confirmar el SHA base, el OpenAPI de la instancia de prueba y una SQLite sintética propia fuera del checkout antes de cualquier escritura.
- [x] 1.2 Reutilizar la sidebar Glass, los componentes V1 y la sesión de propietario en memoria. Habilitar en el proxy únicamente las operaciones del incremento aprobado.

## 2. Prioridades de implementación

- [x] 2.1 Implementar P06 y P09 con selección de establecimiento, listado paginado y detalle de recurso. Verificar HTTP 200 y 404 neutral para un par inaccesible.
- [x] 2.2 Implementar P07 y P08 y la activación de P09. Verificar alta HTTP 201 inactiva, edición HTTP 200, activación HTTP 200 e idempotencia. Comprobar el 409 contractual al intentar desactivar un activo en la instancia aislada. Mantener esa acción fuera de la UI.
- [x] 2.3 Implementar P10 y P11 con paginación privada y detalle del registro seleccionado. Verificar HTTP 200, 401, aislamiento por titular y recuperación desde la bandeja al recargar.
- [x] 2.4 Implementar P12 solo tras la aprobación visual explícita. Verificar las dos lecturas HTTP 200, el bloque nocturno, la revisión vacía y la configuración indeterminada. Mantener el calendario de solo lectura.

## 3. Verificación

- [x] 3.1 Ejecutar TypeScript, build, validación OpenSpec strict y revisión Git. Verificar en navegador móvil y escritorio los recorridos privados aprobados y la regresión pública. Guardar evidencia saneada fuera del repo y revocar las credenciales temporales.
