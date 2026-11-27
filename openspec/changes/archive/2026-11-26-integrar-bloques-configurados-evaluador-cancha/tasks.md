# Tasks

La ejecución de estas tareas requiere aprobación explícita de la revisión de los artefactos y autorización para Apply. [Registro de revisión](approval.md)

## 1. Adaptador puente en Infraestructura

- [x] 1.1 Crear `backend/src/disponibilidad/infraestructura/adaptador-evidencias-bloques-cancha-sql.ts` implementando `PuertoEvidenciasDisponibilidadCancha` mediante `PuertoLecturaBloquesCancha`, sin modificar `contrato-evaluacion-cancha.ts`, `evaluar-disponibilidad-cancha.ts`, `consultar-disponibilidad-cancha.ts` ni `consultar-bloques-configurados-cancha.ts`.
- [x] 1.2 Implementar la traducción de fallos técnicos (`lectura-fallida`, `datos-invalidos` e identidad incongruente a `contrato-de-evidencia-invalido`), la representación explícita de `coherencia: "no-acreditada"`, `espacial`/`ocupaciones: "no-inicializada"`, `recurso` (`ausente`/`sin-acreditacion`) y `configuracion` (`ausente`, `sin-acreditacion` para 1 revisión, `contradictoria` para >1 revisiones) con `naturaleza: "sintetica"` y sin fabricar respaldos ni concesiones.

## 2. Pruebas de integración G7-F10 + G7-F9

- [x] 2.1 Crear `backend/test/disponibilidad/infraestructura/adaptador-evidencias-bloques-cancha-sql.test.ts` integrando `RepositorioBloquesConfiguradosCanchaSql` (SQLite en memoria) con `AdaptadorEvidenciasBloquesCanchaSql` y `consultarDisponibilidadCancha`, verificando: `0` revisiones, `1` revisión (vacía y con bloques), `>1` revisiones sin selección automática, recurso inexistente, modalidad distinta de cancha, error de lectura/esquema sin preparar y datos inválidos.
- [x] 2.2 Verificar en la suite que `consultarDisponibilidadCancha` nunca devuelve `contrato-de-evidencia-invalido` ante lecturas válidas de G7-F10, nunca devuelve `compatible-segun-evidencia`, y no realiza escrituras en SQLite.

## 3. Verificación técnica y fronteras

- [x] 3.1 Actualizar `backend/tsconfig.json` únicamente si es necesario incluir el nuevo adaptador/prueba en el proyecto TypeScript, compilar con `npx tsc -p tsconfig.json` y ejecutar la suite nueva y las regresiones de disponibilidad en `TZ=UTC`.
- [x] 3.2 Ejecutar Verify contra la spec, validar que no se modificaron PC-04, P04-05, PC-05, PC-11, RF13 ni ADR-012 y revisar el diferencial Git sin ejecutar staging, commit, push, Sync ni Archive sin autorización.
