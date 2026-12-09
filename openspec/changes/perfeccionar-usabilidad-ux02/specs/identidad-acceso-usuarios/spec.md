## ADDED Requirements

### Requirement: Correo del principal autenticado

El principal que devuelven `GET /api/v1/usuarios/sesion` y el inicio de sesión `POST /api/v1/usuarios/sesion` SHALL incluir `correo`, el correo normalizado de la cuenta habilitada a la que pertenece la sesión vigente, junto con `usuarioId` y los roles efectivos. El correo SHALL resolverse desde la fuente autorizada en cada petición. SHALL NOT incluir contraseñas, derivaciones, huellas, tokens ni datos de otros usuarios. Los roles SHALL seguir siendo de solo lectura para el frontend. OpenAPI SHALL documentar `correo` en el esquema `Principal`. Fuente: DH-UX02-05.

#### Scenario: Correo del usuario autenticado

- **WHEN** un cliente o un propietario con sesión vigente consulta la sesión o inicia sesión
- **THEN** recibe su propio `correo`, su `usuarioId` y sus `roles`, con `Cache-Control: no-store`.

#### Scenario: Sesión ausente o revocada

- **WHEN** la sesión no existe, ha vencido o fue revocada
- **THEN** responde `401` sin correo ni datos de cuenta.
