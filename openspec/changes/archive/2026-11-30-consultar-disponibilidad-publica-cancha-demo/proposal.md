# Proposal

## Why

UrbanPulse ya cuenta en `disponibilidad/` con la evaluación pura de disponibilidad de cancha (`G7-F9` + `BLQ-2 R3`), la lectura de bloques configurados (`G7-F10`/`G7-F11`) y la acreditación sintética transaccional en SQLite de identidad, configuración y ocupaciones (`G7-F12` y `G7-F13`), pero toda esa cadena permanece interna y sin exposición REST (`RC03`, `ADR-005`) ni proyección en Swagger/OpenAPI para satisfacer la consulta pública del cliente por fecha y horario (`HU03`, `RF03`). Exponer ahora una consulta HTTP estrictamente informativa y de solo lectura sobre la base consolidada `417a931bcf49847f419041af87939c0ad3f2055f` permite cerrar verticalmente la línea funcional del Sprint 02 sin crear retenciones ni reservas (`RN-12`, `N02`), sin inventar disponibilidad cuando falte evidencia (`D2`–`D5`) y sin comprometer confirmaciones mientras sigan abiertas `PC-04`, `PC-05`, `PC-11` y `ADR-012`.

## What Changes

- **Nueva operación REST pública de solo lectura (`GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD`):** expone para una cancha activa perteneciente a un establecimiento `'publicado'` los bloques horarios configurados de la fecha civil consultada en `America/Lima` (incluyendo duraciones variables `RN-02` y fecha final explícita en `fin.fecha` al cruzar medianoche `D1`) junto con el dictamen individual de cada bloque emitido por el evaluador existente (`compatible-segun-evidencia`, `impedido` o `no-determinable`), sin mutar estado, sin crear retenciones ni reservas (`RN-12`, `N02`) y con `Cache-Control: no-store`.
- **Puerta de publicación neutral y separación de modalidad (`RF02`, `RF03`, `RF08`, `D1`):** devuelve `404 Not Found` (`cancha_no_encontrada`) de forma neutral cuando el `recursoId` no exista, esté inactivo (`activo = 0`) o pertenezca a un establecimiento en `'borrador'` o `'retirado'`, sin revelar recursos no publicados; cuando el recurso esté activo en un establecimiento `'publicado'` pero pertenezca a otra modalidad (`karaoke`, `salon`, `recreo`), devuelve `400 Bad Request` (`modalidad_fuera_de_alcance`) conforme a `D1`.
- **Representación honesta de evidencia insuficiente o contradictoria:** cuando la cancha está publicada pero falta acreditación sintética de identidad, corte o configuración de bloques para la fecha (o es incoherente/contradictoria), responde `200 OK` con `estadoConfiguracion: "no-determinable"`, `motivosNoDeterminable` tipados y `bloques: []` (diferenciado explícitamente de `estadoConfiguracion: "acreditada"` con `bloques: []`); por cada bloque configurado cuya evidencia espacial u ocupacional no alcance compatibilidad ni impedimento concluyente (como ocurre en SQLite puro de `G7-F13`, donde `espacial` es `desconocida: no-inicializada`), reporta `resultado: "no-determinable"` con sus motivos cerrados sin convertirlo jamás en disponible ni en ocupado.
- **Saneamiento estricto de salida pública (`D5`, `PC-11`):** omite identificadores internos de bloques, testigos, hechos, universos, cortes, concesiones, referencias `ev:*`/`ref:*`, terceros, clientes o importes; expone únicamente extremos temporales públicos y discriminantes normativos cerrados.
- **Integración aditiva en caso de uso de Aplicación, adaptador SQLite de instantánea única, servidor HTTP demo y OpenAPI 3.0.3 (`crearOpenApiDemo`):** añade un caso de uso de lectura pública en `backend/src/disponibilidad/aplicacion/`, un repositorio/adaptador de lectura conjunta en una única transacción `BEGIN DEFERRED ... ROLLBACK` sobre SQLite, un controlador HTTP en `backend/src/disponibilidad/presentacion/`, su despacho opcional en `ServidorDemoSolicitudesHttp` (habilitado únicamente con el controlador de disponibilidad configurado, preservando Solicitudes, Establecimientos y RF08) y su documentación condicional en `/openapi.json` y `/docs`.

### Alcance excluido (Non-Goals)

- **No confirma ni inicia reservas directas (`RF04`), solicitudes (`RF07`), pagos (`RF11`, `RF18`, `RF19`, `ADR-012`) ni cancelaciones (`RF13` pendiente).**
- **No crea bloqueos, retenciones temporales ni garantías de disponibilidad futura (`RN-12`, `N02`, `PC-05`).**
- **No acredita evidencia espacial `D2` en tablas SQLite ni resuelve espacios compartidos o tiempos operativos post-uso (`PC-04`, `P04-05`).**
- **No añade endpoints de escritura o administración del propietario (`RF08`, `RF09`, `PC-11`), ni utiliza Redis o RabbitMQ (`ADR-010`, `ADR-011`).**
- **No modifica `backend/package.json`, `backend/package-lock.json`, scripts de pruebas ni escenarios k6/cobertura asignados a Codex.**

### Fuentes, niveles de aprobación y ausencia de contradicciones

- **Aprobados y vigentes:** [actores](../../../../Doc/01-analisis-de-sistema/01-actores.md), [HU02/HU03/HU06/HU07](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md), [RF02/RF03/RF08/RF09](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [RC01/RC03/RC04/RC06](../../../../Doc/01-analisis-de-sistema/05-restricciones.md), [ADR-001 a ADR-009](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md), [RN-01/RN-02/RN-12/RN-13/RN-19/RN-22](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md), y las specs principales [confirmacion-consistente](../../../specs/confirmacion-consistente/spec.md) (`N01`, `N02`, `N04`), [documentacion-api-demo](../../../specs/documentacion-api-demo/spec.md), [evaluacion-interna-disponibilidad-cancha](../../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) (`D1`–`D6` con `BLQ-2 R3`), [consulta-interna-bloques-configurados-cancha](../../../specs/consulta-interna-bloques-configurados-cancha/spec.md), [integracion-bloques-evaluador-cancha](../../../specs/integracion-bloques-evaluador-cancha/spec.md) y [acreditacion-sintetica-identidad-configuracion-cancha](../../../specs/acreditacion-sintetica-identidad-configuracion-cancha/spec.md), junto con `G7-F13` ([aceptación y cierre archivados](../2026-11-30-acreditar-ocupaciones-sinteticas-cancha-demo/approval.md), commit técnico `91bcebef1b6161fa36188439432e76581de64ebc` e integrado desde `a41571a`).
- **Aprobados conceptualmente en alcance acotado (no tocados aquí):** `ADR-010` (Redis solo fichas públicas de Establecimientos) y `ADR-011` (RabbitMQ solo invalidaciones de dichas fichas).
- **Propuestos o pendientes (preservados abiertos):** `ADR-012` (propuesta), `RF13` (pendiente), `PC-01`–`PC-12` y `P04-05`.
- **Base de Apply:** `G7-F13` ya está incorporado. R2 queda pendiente de revisión humana sobre las huellas y de autorización de Apply.

## Capabilities

### New Capabilities
- `consulta-publica-disponibilidad-cancha`: Consulta HTTP `GET` pública de solo lectura y contrato OpenAPI para inspeccionar por fecha civil los bloques configurados de una cancha publicada y el resultado epistémico (`compatible-segun-evidencia`, `impedido` o `no-determinable`) de cada bloque sin crear retenciones ni inventar disponibilidad.

### Modified Capabilities
<!-- Ninguna capability existente cambia sus requisitos normativos; la ampliación condicional de crearOpenApiDemo sigue el mismo patrón aditivo opt-in de G7-F5 a R1 sin alterar openspec/specs/documentacion-api-demo/spec.md ni evaluacion-interna-disponibilidad-cancha/spec.md. -->

## Impact

- **Presentación (`backend/src/disponibilidad/presentacion/`, `backend/src/solicitudes/presentacion/`):** nuevo controlador `controlador-disponibilidad-publica-cancha.ts`, cableado opcional `conDisponibilidadCancha` en `servidor-demo-solicitudes-http.ts`, definición de ruta y esquemas en `openapi-demo.ts` y punto de entrada/integración en `app-demo-establecimientos.ts` (o arranque demo unificado) más actualización de `backend/README.md`.
- **Aplicación (`backend/src/disponibilidad/aplicacion/`):** nuevo caso de uso `consultar-disponibilidad-publica-cancha.ts` que valida parámetros públicos, verifica condiciones de publicación y delega la evaluación por bloque en `evaluarDisponibilidadCancha` / `consultarDisponibilidadCancha` sin duplicar reglas de Dominio.
- **Infraestructura (`backend/src/disponibilidad/infraestructura/`):** adaptador/lector transaccional de solo lectura sobre SQLite reutilizando las tablas de `esquema-establecimientos-sql.ts`, `G7-F10`, `G7-F12` y `G7-F13` sin modificar el DDL de Establecimientos (evitando colisiones con el desarrollo paralelo de `RF08`).
- **Compilación y pruebas (`backend/tsconfig.json`, `backend/test/disponibilidad/`):** nuevas suites con `node:test` para HTTP, reglas de negocio, no regresión y correspondencia `/openapi.json`, sin tocar `package.json`, `package-lock.json` ni scripts de Codex.
