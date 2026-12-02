# Propuesta — Ajustar longitud mínima de contraseña

## Why

El responsable decidió bajar de 15 a 8 puntos de código Unicode el mínimo de contraseña para el piloto controlado de UrbanPulse. El máximo inclusivo sigue siendo 128. Revisar la política antes de abrir el piloto al público, especialmente mientras no haya MFA. PC-11 sigue abierto.

## What Changes

- Aplicar el intervalo 8–128 al registro de clientes, inicio de sesión y aprovisionamiento CLI de propietarios y administradores. El conteo conserva la semántica de puntos de código y la contraseña se procesa íntegra.
- Reflejar el nuevo mínimo en `Credenciales` de OpenAPI, Swagger UI y la documentación operativa. Sincronizar los mensajes que mencionen el umbral y conservar el error HTTP genérico y su esquema.
- Verificar los límites 7, 8, 128 y 129, el acceso con credenciales existentes y la continuidad de sesiones válidas.
- Alinear los formularios de alta e inicio de sesión con el intervalo 8–128 puntos de código Unicode. Conservar validación de correo, confirmación local del registro, estado de sesión, navegación, identidad visual y errores vigentes.
- Preservar scrypt, sal, parámetros, limitación de intentos, Retry-After, cookie, validación de origen y activación explícita del autorregistro. El incremento no requiere migración, rotación de credenciales ni invalidación de sesiones.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `identidad-acceso-usuarios` — longitud mínima para las credenciales HTTP y CLI del piloto.
- `identidad-acceso-usuarios-web` — los formularios de login y registro aplican el mismo conteo y límites.

## Impact

Base integrada `7cac2b73014c4017da87e24c376cc32f515619e6` en `integration/sprint03-m01-m02-r1`. Se prevén cambios en el validador de dominio, OpenAPI y guía del backend, formularios M01 y pruebas dirigidas. El aprovisionamiento CLI y los adaptadores HTTP reutilizan el validador. Swagger UI carga el esquema habilitado en el mismo origen. No se introduce configuración, migración ni dependencia nueva.

La decisión expresa del responsable corresponde al piloto controlado. Se preparan deltas de las dos capabilities vigentes y el alcance de Apply queda pendiente de revisión. Los cuatro incrementos R1 archivados conservan su evidencia y su política histórica.
