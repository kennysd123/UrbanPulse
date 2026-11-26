# Design

## Context

`demo_recursos_establecimiento` ya tiene una clave por `recurso_id` y un campo `modalidad`. El sembrador existente registra las canchas con el literal `gras_sintetico`. El [núcleo temporal](../../../backend/src/disponibilidad/dominio/periodo-temporal.ts) ya define fechas, extremos y validación de periodos en la referencia funcional America/Lima.

## Goals / Non-Goals

- **Goals.** Separar la operación de Aplicación de su adaptador de Infraestructura y almacenar configuración de demo con identidad verificable.
- **Non-Goals.** Integrar estos datos como evidencias de G7-F9, asociarlos a horarios comerciales o gestionar publicación, vigencia, permisos u ocupaciones. El alcance de comportamiento se fija en la [spec propuesta](specs/consulta-interna-bloques-configurados-cancha/spec.md).

## Decisions

### Aplicación

- `consultar-bloques-configurados-cancha.ts` define el contrato, el puerto de lectura y el caso de uso. Entrada: `{ recursoId: string, fecha: FechaCivil }`. El identificador es opaco y se emplea tal como se recibe. La validación de fecha reutiliza el calendario del núcleo temporal mediante la extracción de un predicado puro en `periodo-temporal.ts`, conservando el comportamiento de `evaluarPeriodo`.
- En una sola llamada, el puerto devuelve identidad, modalidad normalizada (`cancha` u `otra`) y la configuración observada, o un fallo. Infraestructura traduce el literal de cancha `gras_sintetico` de la demo y distingue un campo de modalidad mal formado de un literal válido de otra modalidad. Aplicación comprueba el identificador devuelto y exige modalidad `cancha`. Un recurso de cancha inactivo todavía puede tener configuración registrada.
- Resultados propuestos: `entrada-invalida`, `recurso-inexistente`, `modalidad-fuera-de-alcance`, `configuracion-ausente`, `multiples-revisiones`, `configuracion-registrada` con `revision` y `bloques`, y `fallo-tecnico` con causa `lectura-fallida` o `datos-invalidos`. Una identidad incongruente o un encabezado mal formado es un fallo de datos. Con varios encabezados válidos y distintos se devuelve `multiples-revisiones` sin interpretar ni devolver sus bloques. Una revisión registrada es una observación de demo y carece de significado de vigencia.
- Para una única revisión, Aplicación usa `evaluarPeriodo` y verifica pertenencia al inicio consultado y unicidad de `bloqueId`. Rechaza datos inválidos como conjunto. El adaptador entrega los bloques ordenados por inicio y luego por `bloque_id COLLATE BINARY`. Se descartan la selección por máximo ID o fecha de inserción y la introducción de un campo de vigencia, porque requerirían una política adicional.

### Persistencia SQLite de la demo

| Tabla propuesta | Identidad y vínculos | Datos |
|---|---|---|
| `demo_configuraciones_cancha` | PK `(recurso_id, fecha_inicio, revision)`. FK de `recurso_id` a `demo_recursos_establecimiento(recurso_id)`. | `fecha_inicio` como texto civil canónico `YYYY-MM-DD` y `revision` como identificador de texto opaco. Una fila representa una revisión incluso si carece de bloques. |
| `demo_bloques_configurados_cancha` | PK `(recurso_id, fecha_inicio, revision, bloque_id)`. FK compuesta a la cabecera por las primeras tres columnas. | `bloque_id` de texto opaco. El inicio usa la fecha de la clave y `inicio_minuto`. El fin usa `fecha_fin` explícita y `fin_minuto`. Los minutos enteros del día conservan la precisión civil vigente. |

- Las columnas son obligatorias y se declaran `NOT NULL`. Los IDs y la revisión tienen comprobaciones de tipo texto y contenido no vacío. La lectura rechaza también identificadores compuestos solo de espacios. Las fechas llevan una comprobación de forma canónica y los minutos se restringen a enteros de 0 a 1439. Se exige `fecha_fin > fecha_inicio` o, si coinciden, `fin_minuto > inicio_minuto`. El calendario gregoriano y la pertenencia del periodo se validan en Aplicación. La modalidad se comprueba mediante el recurso existente, ya que la FK acredita relación de identidad.
- Las claves foráneas usan `ON DELETE RESTRICT` y se habilitan por conexión al preparar los datos, fuera de una transacción. La PK compuesta impide repetir `bloque_id` dentro de la revisión y permite reutilizarlo entre revisiones. La estructura cabecera–detalle permite representar el vacío incluso cuando un `LEFT JOIN` produce columnas de bloque nulas. [Claves foráneas de SQLite](https://www.sqlite.org/foreignkeys.html)
- `repositorio-bloques-configurados-cancha-sql.ts` usa una conexión SQLite de la demo inyectada, siguiendo el patrón local. Una consulta parametrizada parte del recurso y hace uniones izquierdas a cabeceras por recurso/fecha y a bloques por la clave compuesta completa. Conserva el recurso sin cabecera y la cabecera sin detalle. Los filtros de fecha y pertenencia quedan en las uniones. El adaptador distingue columnas nulas por ausencia de detalle de un bloque presente con datos inválidos y traduce los fallos de lectura. La operación ejecuta únicamente el `SELECT`.
- El DDL se prepara fuera de la consulta, en el mismo archivo del repositorio para este incremento. Las tablas son aditivas. Los datos sintéticos se cargan desde el montaje de pruebas sobre SQLite en memoria. La integración interna queda demostrada al invocar el caso de uso con su repositorio real. Los puntos de entrada HTTP de la demo quedan fuera de este incremento.

## Risks / Trade-offs

- **Etiqueta de modalidad propia de la demo.** Una futura modalidad de cancha con otro literal necesitará una decisión explícita sobre el mapeo. El adaptador no deduce modalidad del nombre, del identificador ni de la categoría del establecimiento.
- **Integridad.** Las restricciones SQL protegen el esquema local y la lectura comprueba los datos que usa. La consulta carece de alcance para auditar toda la base, reparar datos o certificar cobertura de ocupaciones.
- **Revisiones múltiples.** El resultado explícito detiene la proyección de bloques mientras no exista una política revisada. La lectura de configuración no acredita el mecanismo de concurrencia de PC-05.

## Migration Plan

En una implementación autorizada, aplicar el DDL aditivo al preparar el entorno local que usa la consulta, después del esquema de recursos. Una demo ya existente puede conservar sus recursos y comenzar con las tablas nuevas vacías. Las tablas vacías producen ausencia de configuración, mientras que un esquema sin preparar produce fallo de lectura. No se requiere alterar ni rellenar tablas históricas.

## Open Questions

Quedan fuera de la demo la selección operativa de revisión vigente, su efecto sobre compromisos existentes, los permisos de edición y lectura operativa y las garantías ante concurrencia. Se mantienen PC-04, P04-05, PC-05 y PC-11 abiertos, RF13 pendiente y ADR-012 propuesta.
