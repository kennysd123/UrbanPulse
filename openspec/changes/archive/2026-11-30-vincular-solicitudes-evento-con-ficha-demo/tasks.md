# Tasks

Iniciar después de la aprobación explícita de la revisión identificada en `approval.md` y de la autorización de Apply.

## 1. Alta contextual y bandeja

- [x] 1.1 Implementar los puertos, casos de uso, tabla contextual y FK del par. Validar vínculo publicado/activo, modalidad derivada, identidad de cliente y duplicados en la transacción de alta. Añadir sembrado de unidades con titularidad verificada vía operador local.
- [x] 1.2 Implementar la bandeja paginada con rol propietario y filtro de titularidad real en la misma lectura, preservando la colección y consultas autónomas.
- [x] 1.3 Integrar POST y GET en el servidor demo, trasladar los errores al contrato HTTP y actualizar Swagger/OpenAPI, ejemplos y README.

## 2. Verificación

- [x] 2.1 Verificar con `node:test` ambos roles, credenciales inválidas/vencidas/revocadas, campos protegidos, pareja cruzada, unidad inactiva y ficha no publicada, duplicados y rollback, dos propietarios aislados, paginación y ausencia de datos privados.
- [x] 2.2 Probar ficha → alta → bandeja y separación de los registros autónomos. Comprobar HTTP contra OpenAPI y Swagger. Compilar TypeScript, ejecutar regresión, validar OpenSpec estricto y `git diff --check`, completar Verify y preparar revisión Git.
