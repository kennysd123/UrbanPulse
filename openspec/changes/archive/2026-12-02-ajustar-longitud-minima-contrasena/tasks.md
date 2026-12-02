# Tareas

## 1. Revisión y validador

- [x] 1.1 Cotejar el SHA integrado `7cac2b73014c4017da87e24c376cc32f515619e6` y obtener autorización explícita de Apply sobre los artefactos y sus huellas.
- [x] 1.2 Ajustar a 8 el mínimo del validador de dominio y conservar el máximo 128, la contraseña exacta y la validación Unicode. Comprobar el flujo compartido de registro, inicio de sesión y aprovisionamiento CLI de los dos roles privilegiados.

## 2. Contrato y frontend

- [x] 2.1 Actualizar `Credenciales` a `minLength: 8` y `maxLength: 128`, mantener sus demás propiedades y documentar la excepción del piloto en la guía backend. Cotejar Swagger y OpenAPI con registro habilitado y deshabilitado.
- [x] 2.2 Alinear login, registro y confirmación de contraseña con el conteo de puntos de código en el módulo Usuarios. Corregir las restricciones HTML basadas en UTF-16, sincronizar textos de ayuda y error, preservar identidad visual y enviar solo el DTO actual. Confirmar que la sonda y mensajes HTTP mantienen su conducta.

## 3. Pruebas dirigidas y Verify

- [x] 3.1 Cubrir 7, 8, 128 y 129 puntos de código en dominio, login y registro HTTP, aprovisionamiento CLI y los dos formularios. Incluir 128 caracteres suplementarios, 512 bytes en CLI, bloqueo de envíos inválidos y rechazo de la confirmación que no coincide.
- [x] 3.2 Acreditar login con credencial previa y continuidad de una sesión vigente creada antes del cambio sobre una copia aislada. Verificar que no hay migración o cambio de derivada, que se conservan scrypt, sal, parámetros, límites de intentos y Retry-After, y que cookie y origen HTTPS siguen protegidos.
- [x] 3.3 Ejecutar compilación, typecheck, fronteras del frontend, pruebas dirigidas y smoke HTTPS con captura OpenAPI y huella. Registrar el estado de PC-11 y la revisión pendiente previa a apertura pública. Cerrar Verify y revisar Git antes de cualquier staging autorizado.
