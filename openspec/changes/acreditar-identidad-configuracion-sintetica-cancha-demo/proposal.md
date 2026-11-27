# Proposal

Estado: propuesta documental R2 corregida para revisión humana (`URBANPULSE — G7-F12-PROPOSE-R2-CORRECTION-01`, 26/11/2026, `America/Lima`). Fase estrictamente limitada a `Propose`: no autoriza `Apply`, cambios de código, esquemas SQLite, pruebas ejecutables, `staging`, `commit`, `push`, `Sync` ni `Archive`.

## Why

Tras [G7-F9](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md), [G7-F10](../../specs/consulta-interna-bloques-configurados-cancha/spec.md) y [G7-F11](../../specs/integracion-bloques-evaluador-cancha/spec.md), el adaptador puente actual detiene toda lectura válida de SQLite en la Etapa 2 del evaluador (`no-determinable` por `vision-no-coherente`), ya que:
1. `PuertoLecturaBloquesCancha` (G7-F10) omite `establecimientoId` y colapsa las modalidades distintas de cancha en `"otra"`.
2. Las tablas SQLite existentes carecen de corte, visión, concesiones y vigencias sintéticas, y G7-F11 prohíbe acertadamente inventarlas mediante identificadores de relleno.

Se requiere un incremento mínimo (**G7-F12**, Alternativa A) que recupere la identidad completa existente en `demo_recursos_establecimiento`, reutilice la configuración y bloques de G7-F10 y defina un modelo aditivo mínimo y verificable de metadatos sintéticos en SQLite (corte, versiones, concesiones y testigos de identidad/configuración) para avanzar legítimamente hasta las Etapas 4, 6, 9 y 10 de G7-F9 sin fabricar hechos, sin añadir tablas de ocupaciones ni espacio y sin prometer disponibilidad real.

## What Changes

- Proponer un esquema SQLite aditivo mínimo exclusivo del entorno sintético de demo (cinco tablas normalizadas `demo_*_sinteticos_cancha` con claves foráneas `ON DELETE RESTRICT` hacia `demo_recursos_establecimiento` y `demo_configuraciones_cancha`) que justifique de forma verificable el corte, las versiones de fuentes, las concesiones sintéticas, la vigencia y la cobertura de bloques, sin alterar las tablas ni los contratos de G7-F9, G7-F10 o G7-F11.
- Proponer un adaptador/repositorio de solo lectura en Infraestructura (`RepositorioEvidenciasSinteticasCanchaSql` implementando `PuertoEvidenciasDisponibilidadCancha`) cuya vía principal ejecuta todas las lecturas SQLite de forma síncrona dentro de una única transacción `BEGIN DEFERRED` (instantánea fijada en el primer `SELECT` y cerrada con `ROLLBACK`); en su vía opcional con puerto de bloques externo, comprueba `data_version`/`total_changes` e identidad/recurso/fecha/revisiones y degrada siempre a evidencia no acreditada (`coherencia: "no-acreditada"`) al no existir instantánea común ni protocolo de versiones compartido, manteniendo `naturaleza: "sintetica"`.
- Preservar la ausencia de selección automática ante múltiples revisiones (`>1` revisiones en `demo_configuraciones_cancha` producen `configuracion: contradictoria` incluso si alguna posee testigo sintético) y mantener `espacial` y `ocupaciones` como `desconocida` (`no-inicializada`).
- Habilitar resultados condicionados legítimos en `consultarDisponibilidadCancha` cuando los metadatos sintéticos en SQLite los sustenten: `fuera-de-alcance` (`modalidad-no-incluida`), `no-determinable` (`seleccion-desactualizada`), `entrada-invalida` (`seleccion-no-corresponde-al-bloque`) y `no-determinable` (`cobertura-de-ocupaciones-insuficiente`), conservando `no-determinable` en los demás casos sin emitir jamás `impedido` ni `compatible-segun-evidencia` en este alcance.

### Exclusiones explícitas

Quedan fuera de este change:
- Persistencia de reservas confirmadas (`compromiso-confirmado`).
- Tablas de ocupaciones, compromisos externos, tiempos operativos o restricciones operativas.
- Persistencia de unidades espaciales (`unidadesUso`) y relaciones entre recursos.
- Concesiones de autoridad operativa real, autenticación o permisos de usuario.
- Pagos, retenciones o confirmaciones.
- Endpoints HTTP, API pública o Swagger.
- Selección automática de revisión vigente.
- Garantías de disponibilidad operativa real o de concurrencia productiva.

No se modifican ni cierran por suposición **PC-04**, **P04-05**, **PC-05**, **PC-11**, **RF13** ni **ADR-012**. Ninguno constituye bloqueo normativo para esta definición siempre que las concesiones, vigencias y cortes permanezcan estrictamente circunscritos a `naturaleza: "sintetica"` de la demo local.

## Capabilities

### New Capabilities

- `acreditacion-sintetica-identidad-configuracion-cancha`: adquisición coherente en solo lectura desde SQLite de identidad completa, bloques configurados y metadatos sintéticos verificables de corte, concesión y vigencia para el evaluador interno de canchas, sin persistencia de ocupaciones ni espacio.

### Modified Capabilities

Ninguna. Se conservan intactas [evaluacion-interna-disponibilidad-cancha](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md), [consulta-interna-bloques-configurados-cancha](../../specs/consulta-interna-bloques-configurados-cancha/spec.md), [integracion-bloques-evaluador-cancha](../../specs/integracion-bloques-evaluador-cancha/spec.md), [confirmacion-consistente](../../specs/confirmacion-consistente/spec.md) y [documentacion-api-demo](../../specs/documentacion-api-demo/spec.md).

## Impact

- **Trazabilidad:** [HU](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RF](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) (HU03/RF03 consulta informativa en fase sintética; HU07/RF09 contexto de bloques configurados; RN-02 duraciones variables) · [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) (ADR-001/002/003/004/008/009) · [RN y PC](../../../Doc/03-dise%C3%B1o-software/01-reglas-de-negocio.md).
- **Fronteras de código previstas (para futuro Apply autorizado):** 1 módulo de infraestructura nuevo (`backend/src/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.ts`), 1 suite de pruebas de integración y coherencia (`backend/test/disponibilidad/infraestructura/repositorio-evidencias-sinteticas-cancha-sql.test.ts`) y registro en `backend/tsconfig.json`. Cero modificaciones en Dominio, Aplicación ni en los adaptadores previos de G7-F10 y G7-F11.
