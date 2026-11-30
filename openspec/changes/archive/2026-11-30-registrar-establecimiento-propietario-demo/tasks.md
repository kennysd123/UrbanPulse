# Tareas R1 — Registro privado de establecimientos en la demo

## 1. Revisión previa

- [x] 1.1 Cotejar las huellas de [R1](approval.md), su aprobación humana y la rama objetivo. Confirmar las rutas de Apply y las superficies compartidas con Antigravity antes de editar la composición, Swagger o configuración.

## 2. Caso de uso y transacción

- [x] 2.1 Implementar el alta mediante el puerto público de Usuarios y un permiso propio de Establecimientos. Verificar R01–R02 y reutilizar pruebas R2 de credencial y roles.
- [x] 2.2 Implementar la entrada, generación de ID, respuesta privada y evidencia derivada del principal. Verificar campos mínimos, opcionales y protegidos, colisiones y continuidad de T01–T02 (R03–R05).
- [x] 2.3 Implementar el puerto de escritura vinculado a la unidad. Acreditar H02 con el control positivo y el rechazo de participantes externos o inactivos, observados desde una conexión independiente (R03 y R08).
- [x] 2.4 Acreditar reversión de alta y vínculo ante fallo de asignación o confirmación y cierre ante rollback fallido. Reutilizar H01 y cubrir la escritura de registro que falta (R07–R09).

## 3. HTTP, Swagger y regresión

- [x] 3.1 Cablear el POST solo en la instancia habilitada. Ejecutar HTTP real para éxito, 401, 403, campos prohibidos, colisión y fallo saneado. Cotejar la ausencia de efectos en denegaciones.
- [x] 3.2 Documentar y verificar el POST en OpenAPI y Swagger UI usando la emisión interna efímera. Acreditar O01 con **Authorize** y **Execute**, respuestas reales, correspondencia HTTP y evidencias saneadas (R10–R11).
- [x] 3.3 Verificar la exclusión del borrador de catálogo y ficha y la compatibilidad de las composiciones. Ejecutar las regresiones aplicables de Establecimientos, OpenAPI y backend con el entorno declarado.
- [x] 3.4 Ejecutar OpenSpec, check-sdd y Verify de comportamiento, contrato, fronteras y Git. Registrar resultados, inventario y estado real de la autorización. Staging, commit, publicación y cierre respetan sus puertas.
