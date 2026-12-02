# Diseño — Ajustar longitud mínima de contraseña

## Context

La implementación usa `validarDatosAcceso`, en `backend/src/usuarios/dominio/datos-acceso.ts`. El adaptador HTTP lo invoca para las dos escrituras con credenciales y la CLI lo invoca después de decodificar la entrada estándar UTF-8. La aplicación ya recibe `DatosAcceso` y usa la contraseña completa con el adaptador scrypt. El esquema `Credenciales`, en `backend/src/usuarios/presentacion/openapi-usuarios.ts`, comparte el contrato de alta e inicio de sesión. Swagger UI carga esa descripción y el piloto combinado incorpora los esquemas de Usuarios. En la base integrada, `LoginPage.tsx` y `RegisterPage.tsx` usan mínimos propios de 15 y `String.length`, que cuenta unidades UTF-16.

## Goals / Non-Goals

**Objetivo.** Cambiar únicamente el mínimo y comprobar la coherencia de los consumidores del validador, el esquema, Swagger y la documentación.

**Fuera de alcance.** Cambios criptográficos o de persistencia, recuperación de contraseña, MFA, ajustes de rate limiting, cambios de rutas o respuestas, activación del autorregistro y cambios visuales del frontend o edición de los expedientes archivados R1.

## Decisions

1. **Reutilizar el validador de dominio.** Cambiar el mínimo vigente a 8 y conservar el máximo 128, el conteo por puntos de código, la contraseña sin recortes ni normalización y el rechazo de sustitutos Unicode aislados. Conservar la normalización actual del correo y el manejo de datos de Aplicación, sin duplicar validación en cada entrada.
2. **Conservar la semántica de transporte.** HTTP mantiene `400` genérico para una entrada sintácticamente inválida, `202` uniforme para el alta válida y `200` para el inicio con credencial correcta. Un login bien formado con credencial incorrecta conserva el `401` genérico. Se mantiene la precedencia de ruta, método y origen. El CLI conserva la lectura UTF-8 privada por entrada estándar y el límite de 512 bytes, que admite 128 puntos de código de cuatro bytes. Preservar la salida de operación inválida y evitar eco de credenciales. Documentar el intervalo en el manual y en la descripción del campo de OpenAPI.
3. **Publicar el contrato en el esquema existente.** `Credenciales.properties.contrasena` anuncia `minLength: 8`, `maxLength: 128`, `format: password` y `writeOnly: true`. Verificar el documento de la instancia y Swagger UI con el autorregistro habilitado y deshabilitado. La UI documenta el esquema y el backend aplica el límite. Conservar el contrato demo.
4. **Preservar las cuentas y sesiones.** Conservar los registros y parámetros de scrypt, las sales, la comprobación de derivadas y el mecanismo de sesión. Una cuenta previa debe iniciar sesión con su contraseña original y una sesión previa válida debe seguir resolviendo su principal, hasta su vencimiento o revocación normales. No hay migración de contraseñas.
5. **Igualar el conteo en formularios web.** Compartir el conteo por puntos de código dentro del módulo Usuarios. Los atributos HTML de longitud cuentan unidades UTF-16 y podrían truncar o rechazar 128 puntos de código suplementarios. Eliminar restricciones nativas incompatibles en los campos de contraseña y confirmación y conservar validación explícita y mensajes accesibles 8–128. Mantener el valor exacto, la comparación local de confirmación, los códigos HTTP, la sesión y la estructura visual.
6. **Coordinar el despliegue por SHA.** La medida corresponde al piloto controlado. Antes de su apertura pública debe revisarse su política con el responsable, en particular en ausencia de MFA. PC-11 permanece abierto.

## Risks / Trade-offs

Si se revierte el mínimo después de emitir credenciales de 8–14 puntos de código, la versión anterior las rechazará en nuevos inicios de sesión. Coordinar cualquier reversión teniendo en cuenta esas cuentas. El cambio de contrato debe desplegarse conjuntamente para evitar que un cliente R1 rechace localmente contraseñas aceptadas por el backend R2.
