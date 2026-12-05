# Proposal

## Why

UrbanPulse necesita una demo web de lectura que pueda ejecutarse como una sola imagen, con datos reproducibles y recuperación comprobable. El servidor DEMO histórico compone Solicitudes y escucha en loopback, mientras que el perfil HTTPS operativo combina lecturas públicas con operaciones privadas.

## What Changes

- Incorporar una composición explícita para DEMO pública de lectura, con frontend React/Vite compilado y API en el mismo origen. Catalogar, consultar fichas publicadas y consultar agenda de gras serán las únicas lecturas de negocio candidatas, sujetas a evidencia integrada.
- Preparar Docker multistage con Node 24.22.3 y npm 11.19.1, HTTP interno en `0.0.0.0:8080`, HTTPS externo terminado por el proxy y `GET /healthz`.
- Ejecutar una instancia inicial sobre SQLite operativa v5 persistente, con datos sintéticos o expresamente autorizados, respaldo fuera del volumen y restauración ensayada. Fly.io queda como candidato prioritario.
- Documentar las operaciones servidas en un OpenAPI específico revisable fuera del sitio público y comprobarlo contra la superficie HTTP efectiva.
- Reunir F03, F04, F05 y F09-A en este Change, con expedientes, composición y aceptación bajo un único coordinador F04. F02 mantiene su trabajo independiente.

## Capabilities

### New Capabilities

- `runtime-despliegue-demo-publica` — ejecución reproducible, superficie de lectura, salud, persistencia recuperable y compatibilidad de perfiles para la DEMO alojable.

### Modified Capabilities

Ninguna. La documentación interactiva y las Solicitudes del perfil local mantienen su alcance. La agenda pública conserva su contrato al reutilizarse en el perfil alojable.

## Impact

- Base del mandato `URBANPULSE — DEVOPS — PARALLEL-DEPLOYMENT-PLAN-01`, rama `integration/sprint03-cf01-m08-sec01`, commit `b601d583a3c3660a92c5cec5565c08bcd7195bae`, árbol `8422c34cd75dd93479a4d29290e4f3d65766d2f7`.
- La aprobación de coordinación fija las condiciones de esta demo. La revisión concreta del diseño, rutas de entrega y contratos requiere aprobación para Apply. RC04 conserva su alcance general de persistencia relacional. SQLite v5 corresponde a la base operativa indicada para la demo.
- Los [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) 001, 002, 005 y 008 sustentan el monolito, las cuatro capas, REST y el acceso mediante repositorios. ADR-010/011 conservan su alcance conceptual. ADR-012 sigue propuesta. CF01 y M08-R1 se preservan; CF02 y M08-R2 siguen independientes.
- La [agenda pública](../../specs/consulta-agenda-publica-gras/spec.md) traza HU03/RF03 y sus condiciones de evidencia. Se conserva la [documentación local](../../specs/documentacion-api-demo/spec.md) y la [demo web histórica](../../specs/aplicacion-web-demo/spec.md).
- La DEMO alojable excluye escrituras públicas, Solicitudes, cuentas, registro, administración, operaciones privadas de propietario, reservas reales, pagos reales, Swagger/OpenAPI público y canales en tiempo real. Se preservan los cuatro blobs de [seguridad de dependencias](../../specs/dependency-security/spec.md).
