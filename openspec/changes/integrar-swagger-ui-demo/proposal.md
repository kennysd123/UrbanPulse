# Swagger UI para la API de demostración

## Why

El backend dispone de registro y consulta de solicitudes de evento, pero carece de una interfaz para probarlos desde el navegador. El responsable solicita instalar Swagger UI para interactuar con los endpoints del proyecto.

## What Changes

- Proponer Swagger UI local en `/docs` y `/docs/`, con especificación OpenAPI en `/openapi.json`.
- Documentar y permitir ejecutar POST `/api/v1/solicitudes-evento` y GET `/api/v1/solicitudes-evento/{solicitudId}` cuando el servidor tenga puerto de lectura configurado.
- Incorporar recursos locales mediante `swagger-ui-dist`, ejemplos de entrada y respuestas reales, guía de uso y verificaciones HTTP.
- Mantener el servidor ligado a `127.0.0.1`, los contratos actuales y las cuatro capas; no ampliar operaciones de negocio.

## Capabilities

### New Capabilities

- `documentacion-api-demo`: documentación interactiva de las operaciones HTTP existentes en la demo.

### Modified Capabilities

Ninguna. `confirmacion-consistente` permanece intacta.

## Impact

Alcance futuro: `backend/package.json`, lockfile, Presentación, composición de `app-demo.ts`, pruebas, `tsconfig.json` si requiere declarar pruebas nuevas y una guía `backend/README.md`. No se modifica Dominio, Aplicación, Infraestructura ni documentación cerrada.

Fuentes: [servidor actual](../../../backend/src/solicitudes/presentacion/servidor-solicitudes-http.ts), [entrada demo](../../../backend/src/app-demo.ts), [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md), [SDD](../../../SDD.md).

Hechos aprobados: ADR-001/002/005 establecen monolito modular, cuatro capas y REST. Hecho observado: existe una demo Node.js/TypeScript con SQLite; su existencia no aprueba ese stack para el producto. El contexto OpenSpec y los documentos históricos conservan tecnologías sin seleccionar: esta propuesta se limita a la demo y no resuelve esa diferencia convirtiéndola en adopción general. Swagger UI fue solicitado expresamente; rutas, paquete e integración son propuestas pendientes de aprobación de esta revisión.

No se añaden pagos, confirmaciones, cancelaciones, autenticación, CORS, despliegue ni otros endpoints de negocio. PC-01–PC-12, RF13 y ADR-012 conservan sus estados. La trazabilidad es técnica hacia ADR y código observado; no se inventan HU/RF para esta herramienta.
