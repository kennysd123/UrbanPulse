# Tareas — M03 R1

## 1. Revisión y composición

- [x] 1.1 Obtener aprobación expresa del responsable sobre las huellas R1 y las decisiones del acta. Identificar reutilizaciones concretas y preservación del perfil RF09-A/B antes de implementar.
- [x] 1.2 Componer el adaptador privado HTTPS y los puertos mínimos de Recursos. Reusar sesión M01, guarda de propietario y autoridad M02 por operación. Probar 401/403/404, origen, identidad declarada, aislamiento entre titulares y asociación cruzada.

## 2. Persistencia e inventario

- [x] 2.1 Agregar migración v3 al coordinador único. Probar base nueva, v2 a v3, FK, copia y restauración, rechazo de base demo/versiones incompatibles y fallo de migración con rollback. Cotejar cuentas, credenciales, cookies vigentes, establecimientos y vínculos previos.
- [x] 2.2 Adaptar alta/listado/detalle. Probar alta inactiva en cuatro categorías, derivación exacta, modalidad suministrada rechazada, paginación determinista, lista vacía y Location. Probar campos extras y valores referenciales inválidos.
- [x] 2.3 Adaptar PATCH con DTO cerrado. Probar omisión, null, opcionales, estado activo e identificadores preservados, modalidad persistida incompatible y rollback.

## 3. Actividad y condiciones concurrentes

- [x] 3.1 Adaptar activación y desactivación conservadora. Probar primera activación, repetición sin escritura, activo con compromisos no determinables, no-op de inactivo y 409 antes de no-op en retirado o modalidad incompatible.
- [x] 3.2 Acreditar la unidad atómica. Probar revocación de sesión, pérdida de permiso o vínculo y retirada antes de la escritura. Probar activaciones concurrentes con un único efecto, rollback y acceso privado de solo consulta tras retirada.

## 4. Contrato y Verify

- [x] 4.1 Documentar Swagger/OpenAPI combinado y cotejar las seis operaciones por HTTPS, ejemplos por modalidad, DTO, errores, cabeceras y Location. Verificar M01 R2, preservación de las nueve operaciones y proyección M02, y exclusión de Bearer y rutas demo.
- [x] 4.2 Compilar y ejecutar suites nuevas dirigidas de dominio, SQLite y HTTP, y comprobar recorridos representativos RF09-A/B, M01 y M02. Registrar resultados, OpenSpec strict, check-sdd y revisión Git. Cierre Git requiere autorización separada.
