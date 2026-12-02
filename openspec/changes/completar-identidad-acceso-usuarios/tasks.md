# Tareas R1 — Usuarios

## 1. Revisión previa

- [x] 1.1 Obtener aprobación humana de la revisión identificada por huellas. Ratificar política de altas, concesión controlada de roles, alcance sin recuperación/verificación, mecanismo de sesión, desafío HTTP, derivación y parámetros operativos. Si cambia el alcance o contrato, revisar los artefactos y renovar la aprobación antes de Apply.

## 2. Acceso persistido

- [x] 2.1 Reutilizar principal, roles efectivos y puerto de elegibilidad. Incorporar cuentas, roles, credenciales derivadas y sesiones con repositorios relacionales y migración versionada. Probar unicidad bajo registros concurrentes, transacciones fallidas, reinicio y revocación persistida.
- [x] 2.2 Incorporar alta cliente y aprovisionamiento restringido del operador. Probar que una entrada pública no eleve roles ni altere una cuenta existente. Verificar diagnóstico y aprovisionamiento sin secretos expuestos.
- [x] 2.3 Implementar inicio, resolución, expiración y cierre con cookie y origen acordados. Probar intento inválido uniforme, límites, reloj en frontera, reemplazo y revocación, múltiples sesiones, cuenta deshabilitada, cambio de rol y fallo del repositorio.

## 3. Fronteras HTTP

- [x] 3.1 Componer solo rutas revisadas para perfil público. Mantener la composición demo y comprobar ausencia de rutas, siembra, credenciales y documentación exclusivas de demo en el nuevo perfil.
- [x] 3.2 Probar autorización privada por rol, operación y titularidad con guardas reutilizadas sobre una instancia de prueba. Cubrir propietario propio, ajeno, ausente y legado sin evidencia, precedencia HTTP y fallo cerrado. Probar revalidación atómica ante cambio de titularidad antes de un efecto habilitado en la prueba. El cierre de M01 no habilita por sí mismo nuevos contratos privados de M02.
- [x] 3.3 Publicar OpenAPI de la instancia habilitada y cotejar JSON y Swagger UI controlado con HTTP real. Ejercitar 202/200/204, 400/401/403/429/503, 404 neutral en la prueba de recurso, atributos de cookie y `no-store`. Contrastar regresiones del perfil demo y documentar ejemplos saneados.

## 4. Cierre del incremento

- [x] 4.1 Ejecutar pruebas pertinentes y Verify de comportamiento, contrato y fronteras. Conservar evidencias y corregir hallazgos antes de la revisión Git.
- [x] 4.2 Confirmar la revisión del contrato por Antigravity y documentar diferencias respecto al handoff. Revisar el diff y el índice antes de solicitar selección explícita. Mantener publicación, Sync y Archive sujetos a sus puertas SDD.
