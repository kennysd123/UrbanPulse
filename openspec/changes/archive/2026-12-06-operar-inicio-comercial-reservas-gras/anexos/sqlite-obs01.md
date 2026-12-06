# SQLite y OBS01 · coordinación candidata (R4)

[DDL externo preservado byte a byte](ddl-consolidado-orden-y-obs01-r2.md), SHA-256 `c45044a84ce4ad3c22119751522c0b6ad6a0c2039223f9afcd89b5bf796e55a3`. Bajo `D4` mínima y `D6` opción 1, R4 **conserva exactamente el inventario de 13 tablas y 2 índices explícitos**, sin modificar el DDL funcional, sin asignar todavía SQLite `v6` y sin modificar `PRAGMA user_version`.

## Migraciones por tramos en transacción única (`BLQ-A4-03`)

Un solo coordinador operativo A4 controla `BEGIN IMMEDIATE`, `COMMIT` y `ROLLBACK` en una única transacción de migración, siguiendo el orden estricto:

| Tramo | Contenido / función candidata | Dueño del delta |
|---|---|---|
| 1 | Verificación de padres SQLite existentes (`v5`: `establecimientos`, `recursos`, `usuarios_cuenta`, `cf01_unidades`, `application_id = 0x55504d31`, `huella_esquema`, `PRAGMA foreign_key_check` vacío) | A4 |
| 2 | M02/M03 de A1: `m02_a_politicas_gras`, `m03_a_configuraciones_gras` | A1 |
| 3 | `MIGRACION_PADRES_INICIO_GRAS`: `m05_a_inicios_gras`, `m05_a_retenciones_gras`, `m05_a_retencion_unidades`, `m05_a_instantaneas_gras`, índice `m05_a_retencion_por_unidad` | A2 |
| 4 | `aplicarTramo3M08`: `m08_a_receptores`, `m08_a_obligaciones`, `m08_a_operaciones`, índice `m08_a_obligacion_por_actor` | A3 |
| 5 | `aplicarTramo4M08` (`m08_a_idempotencia_inicio`, `m08_a_historial_inicio`) y `MIGRACION_RESULTADO_INICIO_GRAS` (`m05_a_resultados_inicio`, `m05_a_idempotencia_inicio`, respetando dependencias FK hacia `m08_a_operaciones`) | A3 + A2 |
| 6 | Validación de integridad (`foreign_key_check`) y registro global coordinado con CF01 y M08 independientes (sin asignar `v6` aún) | A4 |

Criterios obligatorios de verificación futura: migración fresca, upgrade desde `v5`, integridad referencial, inyección de fallo y rollback tras cada tramo, respaldo coherente y restauración en ruta aislada. Prohibido ejecutar el inicializador experimental M08-R1/R2A en el piloto.

## Exclusión acreditada OBS01 para perfil aislado (`BLQ-A4-02`)

La ratificación de `BLQ-A4-02` habilita exclusivamente el diseño contractual de una exclusión explícita de productores de reservas comerciales confirmadas para el perfil aislado del Incremento A; **no equivale a una acreditación OBS01 emitida**. Su futura emisión exige demostrar conjuntamente:

1. Ausencia de productores de confirmación comercial habilitados en la composición.
2. Inventario completo de escritores (`v5` preservados + `m02-politica-comercial-gras`, `m03-configuracion-comercial-gras`, `m05-inicio-retencion-gras` y `m08-obligacion-inicio` dentro de la unidad M05).
3. Límites de entorno y vigencia explícitos.
4. Esquema y versión efectivos.
5. Huellas de composición (`huella_esquema` y binarios/adaptadores efectivos).
6. Recurso, establecimiento y unidades pertinentes.
7. Ventana temporal acreditada.
8. Ausencia de efectos de reservas confirmadas no cubiertos.
9. Mecanismo de invalidación ante cambios relevantes.

Las ocupaciones `CF01` y retenciones `M05` permanecen como impedimentos pertinentes (nunca excluidas por ausencia de confirmaciones). No se reutilizan automáticamente las acreditaciones históricas `v4`/`v5`. Mientras la nueva cobertura no esté efectivamente acreditada: sin impedimento concluyente CF02 conserva `Por verificar`, con impedimento concluyente aplica el resultado conservador correspondiente, y no se habilita inicio comercial.
