# Proposal

Estado: propuesta documental R1 para revisión humana (mandato `URBANPULSE — G7-F11-PROPOSE-01`, 26/11/2026). No autoriza Apply, staging, commit, push, Sync ni Archive.

## Why

[G7-F10](../../specs/consulta-interna-bloques-configurados-cancha/spec.md) ya lee en SQLite de demo la identidad básica de cancha y sus bloques configurados por fecha civil, mientras que [G7-F9](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) evalúa disponibilidad sintética mediante `PuertoEvidenciasDisponibilidadCancha` sin adaptador de persistencia. Se requiere un incremento mínimo que conecte la lectura SQLite de G7-F10 con el puerto de evidencias de G7-F9 **sin fabricar datos, respaldos ni concesiones ficticias**, dejando explícitamente documentadas las limitaciones estructurales observadas entre ambos contratos.

## What Changes

- Diseñar un adaptador interno de solo lectura en Infraestructura (`AdaptadorEvidenciasBloquesCanchaSql`) que implemente `PuertoEvidenciasDisponibilidadCancha` reutilizando `PuertoLecturaBloquesCancha` (`RepositorioBloquesConfiguradosCanchaSql` de G7-F10), sin alterar los contratos aprobados de G7-F9 ni G7-F10.
- Traducir exclusivamente los hechos realmente acreditados por la lectura de G7-F10 (`lectura-fallida`, `datos-invalidos`, recurso inexistente, modalidad distinta de cancha, `0` revisiones, `1` revisión con bloques y `>1` revisiones), manteniendo `naturaleza: "sintetica"`.
- Representar explícitamente las evidencias ausentes o no inicializadas (`espacial`, `ocupaciones` y ausencia de cobertura/corte/concesiones en SQLite) sin inventar respaldos, concesiones sintéticas, universos ni estados incompatibles.
- Documentar formalmente las incompatibilidades y límites detectados entre la estructura de G7-F10/SQLite actual y `PaqueteEvidencias` de G7-F9 (ver sección de límites en [design.md](design.md)).
- Definir pruebas de integración entre G7-F10 (SQLite en memoria) y G7-F9 (`consultarDisponibilidadCancha`), cubriendo `0`, `1` y múltiples revisiones, modalidad ajena, recurso inexistente y fallos técnicos.

### Exclusiones explícitas

Quedan fuera de este change:

- Tablas de ocupaciones, compromisos externos o restricciones operativas.
- Inventarios, universos o concesiones sintéticas ficticias.
- Persistencia espacial o resolución de espacios compartidos.
- Reservas, pagos, retenciones o confirmaciones.
- Endpoints HTTP, API pública o Swagger.
- Selección automática de revisión vigente o política de caducidad.
- Garantías de disponibilidad real o concurrencia productiva.

No se modifican **PC-04**, **P04-05**, **PC-05**, **PC-11**, **RF13** ni **ADR-012**.

## Capabilities

### New Capabilities

- `integracion-bloques-evaluador-cancha`: adaptador puente de solo lectura que conecta la consulta SQLite de bloques configurados (G7-F10) con `PuertoEvidenciasDisponibilidadCancha` (G7-F9) en `naturaleza: "sintetica"`, traduciendo solo evidencia real y documentando la ausencia de corte, concesiones, espacio y ocupaciones.

### Modified Capabilities

Ninguna. Se conservan intactas `evaluacion-interna-disponibilidad-cancha`, `consulta-interna-bloques-configurados-cancha`, `confirmacion-consistente` y `documentacion-api-demo`.

## Impact

- **Fuentes y trazabilidad:** [Spec de G7-F9](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) · [Spec de G7-F10](../../specs/consulta-interna-bloques-configurados-cancha/spec.md) · [Confirmación consistente](../../specs/confirmacion-consistente/spec.md) · [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) · [RN y PC](../../../Doc/03-dise%C3%B1o-software/01-reglas-de-negocio.md).
- **Arquitectura:** Respeta ADR-001/002/008/009 (cuatro capas, dependencia hacia Aplicación/Dominio, lectura mediante puerto/repositorio). SQLite sigue acotado a la demo local. Redis/RabbitMQ no participan.
- **Código previsto para Apply futuro:** 1 adaptador nuevo en `backend/src/disponibilidad/infraestructura/` y 1 suite de integración en `backend/test/disponibilidad/infraestructura/` (más inclusión en `backend/tsconfig.json` si corresponde). Cero cambios en Dominio puro ni en los contratos de G7-F9/G7-F10.
