# Revisión R4 Focalizada candidata · Diferencias R3 → R4 y consolidación

- **Change:** `operar-inicio-comercial-reservas-gras`
- **Base Git:** `integration/urbanpulse-funcional` (`1e44a0973d2787f4e211e03f569868660ff8b4d8`, tree `75df898009bbcd8ecb7159c071a8718a771bd588`)
- **Preservación R3:** [SHA256SUMS-R3-APROBADA.txt](../SHA256SUMS-R3-APROBADA.txt) (`53580b54852c0edbb12cc73d3b2747fd550ed351ec5a511f61887a3687207da6`), [SHA256SUMS.txt](../SHA256SUMS.txt) y [approval.md](../approval.md) permanecen intactos.
- **Estado:** Preparación contractual candidata. **No aprobada ni aplicada.**

## 1. Matriz consolidada D1–D10 y fe de erratas O13

| ID | Resolución incorporada en R4 | Estado |
|---|---|---|
| **D1** | Fallo técnico `503` en GET M02/M03 documentado en OpenAPI y contrato HTTP. | Resuelta (documental) |
| **D2** | Cota comercial máxima de **24 bloques consecutivos** (mínimo 1) garantizada por backend en CF02 y M05; transporte conserva `maxHeaderSize = 16 384` B y POST `16 384` B (`BLQ-A4-04`). | Ratificada para R4 |
| **D3** | Elegibilidad temporal `DF-A02` en CF02 (`consultar` y `reevaluar`): `inicioMs > ahoraMs` y `[hoy, hoy+29]` Lima, rechazo total o parcial con `SELECCION_INCOMPATIBLE`, M04-R2 intacta. Parche `d3-df-a02-cf02.patch` referenciado sin aplicar. | Ratificada para R4 |
| **D4** | Alternativa mínima: tarifa por bloque sin prorrateo, modalidad y par de adelanto idénticos, `Revisiones.politica/configuracion` = último bloque, condicionado a las 10 garantías (`BLOQUEO-R4-D4-CANON` si falla alguna). | Ratificada para R4 |
| **D5** | Conservar `404`/`409` `politica_no_registrada` y documentarlo explícitamente. | Resuelta (documental) |
| **D6** | Opción 1: sin puerto adicional en Incremento A; protección sostenida en `I1–I5` + 600 s y acreditación obligatoria en Verify integrado. | Ratificada para R4 |
| **D7** | Versión sensible a titular y política preservada. | Cerrada en R3/A1 |
| **D8** | Consulta CF02 sin efectos preservada. | Cerrada en R3/A1 |
| **D9** | Paridad `400` / `413` / `415` en PUT M02/M03 y POST M05. Parche `d9-transporte-413-415.patch` referenciado sin aplicar. | Ratificada para R4 |
| **D10** | Cobertura OBS01 y productores reales dependen de A4 (`BLQ-A4-02`). | Ratificada para R4 |
| **O13** | Fe de erratas preservada: Aplicación M02/M03 sí valida patrón `^[A-Za-z0-9_-]{1,64}$` y devuelve `400`; se documenta `400` en GET M02/M03. | Resuelta (documental) |

## 2. Inventario único y matriz de diferencias R3 → R4

El expediente `openspec/changes/operar-inicio-comercial-reservas-gras/` contiene **30** archivos: **29** artefactos cubiertos por `SHA256SUMS-R4-CANDIDATA.txt` más el propio manifiesto (que no se incluye a sí mismo). De los **29** artefactos cubiertos: **10** se preservan intactos de R3, **18** se actualizan desde R3 y **1** es nuevo en R4 (`anexos/revision-r4-candidata.md`).

Responsables vigentes: Custodia R4 (**Antigravity**), A1 (**Claude**), A2 (**Antigravity**), A3 (**Antigravity**, anteriormente Codex 02), A4 y A5.1 (**Antigravity**, anteriormente Codex 01), A5.2 (postergada). Techo autorizado A1/A2/A3: `19/11/8` (`38`); efectivo entregado: `19/11/4` (`34`). A2 y A3 cuentan con recepción formal aceptada en A4; A1 conserva entrega modular y revisión contractual, con recepción definitiva post-R4 pendiente.

**Incidencia histórica R3 (`INCIDENCIA-CUSTODIA-R3-01`):** De los 27 originales R3 (`53580b54852c0edbb12cc73d3b2747fd550ed351ec5a511f61887a3687207da6`), se acreditan **24/27** bytes exactos (22 en `.ai-context/sprint03-backend-first/ratificacion-01/antecedentes/openspec/changes/operar-inicio-comercial-reservas-gras/` y 2 preservados en el expediente actual: `approval.md` y `anexos/canon-v2-vectores.json`). No se recuperaron los bytes exactos R3 de `anexos/canon-v2-referencia.md` (`84998a91...`), `anexos/decisiones-pendientes.md` (`f0c31339...`) ni `anexos/interfaz-backend-first.md` (`5dc4b1fe...`) tras consultar `.ai-context`, `D:\UrbanPulse-Worktrees`, `D:\UrbanPulse-Archivo` y `C:\Users\Jose Valentin\.codex`. Esta incidencia histórica es independiente de la integridad del expediente candidato R4 (29/29 verificado).

| Artefacto | Estado R3 → R4 | Decisión origen | Cambio exacto | Impacto | Carril responsable |
|---|---|---|---|---|---|
| `proposal.md` | Modificado (1/18) | 11 decisiones R4 | Actualiza alcance a R4 focalizada y delimita preparación vs Apply | Alto (OpenSpec) | Custodia (Antigravity) |
| `design.md` | Modificado (2/18) | 11 decisiones R4 + OBS-R4-03 | Incorpora D2, precedencia replay, D3, D4 min, D6 opt 1, D9, BLQ-A4-01..05, OBS-A4-01, A5.1 | Alto (OpenSpec) | Custodia (Antigravity) |
| `tasks.md` | Modificado (3/18) | 11 decisiones R4 + OBS-R4-01 | Traza 11 tareas (`0/11`, `5.2` postergada) y actualiza responsables A3/A4 a Antigravity | Medio | A1–A4, 5.1 |
| `specs/gestion-operativa-establecimientos/spec.md` | Modificado (4/18) | D6, D9, O13 | Añade `I1`, `I4`, `413`/`415` PUT, `400` IDs y 2 escenarios | Medio | A1 / A4 |
| `specs/gestion-operativa-recursos/spec.md` | Modificado (5/18) | D6, D9, O13 | Añade `I1`, `I4`, `413`/`415` PUT, `400` IDs y 2 escenarios | Medio | A1 / A4 |
| `specs/gestion-operativa-disponibilidad/spec.md` | Modificado (6/18) | D2, D3, D4, BLQ-A4-02, OBS-R4-04 | Añade `DF-A02` en CF02, cota 24, D4 por etapas (A1/A4), criterios OBS01 y escenarios | Alto | A1 / A4 |
| `specs/confirmacion-consistente/spec.md` | Modificado (7/18) | D2, D6, D9, BLQ-A4-01, OBS-R4-03 | Añade precedencia 5 pasos cota/replay, `WeakMap` M01, `I1–I5`, `413`/`415`/`400` | Alto | A2 / A4 |
| `anexos/decisiones-pendientes.md` | Modificado (8/18) | 11 decisiones R4 + OBS-R4-01 | Agrega 11 decisiones R4, actualiza DF-A10 (Antigravity) y preserva `DF-A01–DF-A10` | Alto | Custodia (Antigravity) |
| `anexos/contrato-http.md` | Modificado (9/18) | D1, D2, D5, D9, A5.1, O13, BLQ-A4-04, OBS-R4-03 | `400`/`413`/`415`/`405`/`503`, `politica_no_registrada`, `maxItems: 24`, precedencia replay, `3.0.3→3.1.0` | Alto | A1, A2, A5.1 |
| `anexos/openapi-incremento-a-v1.yaml` | Modificado (10/18) | D1, D2, D5, D9, A5.1, O13, OBS-R4-03/05 | Actualiza `3.0.3` con respuestas/ejemplos por módulo (`AdminError*`, `Cf02Error*`, M05), `maxItems: 24` y headers | Alto | A5.1, A1, A2 |
| `anexos/interfaz-backend-first.md` | Modificado (11/18) | D2–D6, BLQ-A4-01, OBS-A4-01, OBS-R4-02/03 | Aclara `Revisiones`, precedencia replay, `WeakMap`, `I1–I5`, techo `19/11/8` vs efectivo `19/11/4` | Medio | A1–A4 |
| `anexos/contratos-a1-a2-a3.md` | Modificado (12/18) | D2, D3, D4, BLQ-A4-02 | Alinea cota 24, elegibilidad temporal, D4 mínima y exclusión OBS01 | Medio | A1, A2, A3 |
| `anexos/contrato-transaccional-a4.md` | Modificado (13/18) | D2, D6, BLQ-A4-01, OBS-A4-01 | Detalla `WeakMap` M01, bloqueo previo a idempotencia, `I1–I5` y replay histórico | Medio | A4, A2, A3 |
| `anexos/matriz-autoridades.md` | Modificado (14/18) | D2, D3, D4, D6 | Precisa `compatible = idéntico` y `I1–I5` | Bajo | A1, A4 |
| `anexos/canon-v2-referencia.md` | Modificado (15/18) | D4 min, OBS-A4-01 | Nota semántica D4 mínima y ruta candidata `backend/test/fixtures/canon-v2-vectores.json` | Bajo | A4, A2 |
| `anexos/sqlite-obs01.md` | Modificado (16/18) | BLQ-A4-02, BLQ-A4-03 | Orden estricto de 6 tramos en transacción única y criterios de exclusión OBS01 | Medio | A4 |
| `anexos/inventario-por-agente.md` | Modificado (17/18) | OBS-A4-01, OBS-R4-01/02 | Responsables vigentes, techo `19/11/8` vs efectivo `19/11/4` (`34`) y fixture portátil candidato | Bajo | A1–A4 |
| `anexos/matriz-pruebas.md` | Modificado (18/18) | 11 decisiones R4 + OBS-R4-03/04 | Incorpora escenarios R4, precedencia replay y división D4 A1 modular / A4 integrado | Alto | A1–A4, 5.1 |
| `anexos/revision-r4-candidata.md` | **Nuevo (1/1)** | R4 + OBS-R4-01..06 | Consolida diferencias R3 → R4, inventario único, garantías D4 por etapa e invariantes `I1–I5` | Documental | Custodia (Antigravity) |
| `.openspec.yaml`, `approval.md`, `SHA256SUMS.txt`, `SHA256SUMS-R3-APROBADA.txt`, `anexos/canon-v2-vectores.json`, `anexos/ddl-consolidado-orden-y-obs01-r2.md`, `anexos/entornos.md`, `anexos/matriz-dependencias.md`, `specs/gestion-operativa-pagos/spec.md`, `specs/inicio-comercial-reservas-gras-web/spec.md` | **Preservados (10/10)** | Preservación R3 | Sin modificaciones respecto a R3 aprobada | Ninguno | Custodia / A3 / A5.2 |

## 3. Garantías de D4 mínima por etapa (`OBS-R4-04`)

`Revisiones.politica` y `Revisiones.configuracion` representan las revisiones aplicables al último bloque (`rÚlt`). Su aceptación se divide obligatoriamente en dos etapas:
- **Verify modular A1 (previo a aceptar A1):** (1) reconstrucción determinista `rb = max{ r <= rÚlt : desde_r <= inicio_b }`, (2) vigencias sin ambigüedad, (3) inmutabilidad solo anexión (`I1`), (4) tarifas individuales por bloque sin prorrateo, (5) compatibilidad de modalidad y adelanto (`compatible = idéntico`), (6) revisiones distintas con contenido idéntico, (7) detección de cambios intermedios relevantes (`desde <= inicio del último bloque`), y (8) ausencia de equivalencias canónicas indebidas en casos evaluables modularmente.
- **Verify integrado A4:** (1) canon real compartido (`CanonGrasV2`), (2) 12 vectores históricos exactos de canon v2, (3) nuevos casos multirrevisión, (4) compatibilidad M05–M08, (5) preservación de importes e identidad históricos, y (6) concurrencia, replay y recuperación.

Si alguna garantía no se sostiene en A1 o A4, detener la promoción y registrar **`BLOQUEO-R4-D4-CANON`** sin introducir canon v3 ni alterar los 12 vectores ni el DDL automáticamente.

## 4. Invariantes I1–I5 y matriz de cambios administrativos (D6, opción 1)

- **I1:** Historial M02/M03 de solo anexión y no retroactivo (`desde >= ahora`, `desde > último desde`, `revisionEsperada` exacta).
- **I2:** Instantánea comercial inmutable sellada con huella.
- **I3:** Replay y consulta histórica sin recalcular condiciones ni cota comercial.
- **I4:** Frontera transaccional serializada única (A4) para escrituras M02/M03 y adquisición M05 con cotejo de `condicionesVersion`.
- **I5:** Preservación del titular y receptor financiero histórico en M08.

| Cambio administrativo | Categoría | Efecto y respaldo |
|---|---|---|
| Nueva revisión M02/M03 con `desde` posterior al fin de bloques retenidos | Permitido (`F`) | Sin impacto en retenciones vigentes (`I1`). |
| Nueva revisión que alcanza bloques retenidos (tarifa/franja/modalidad/adelanto) | Permitido (`P`) | Instantánea, opción e importes ya fijados no cambian (`I2`, `I3`, `I5`). |
| Endurecimiento M02 que invalida override M03 vigente | Permitido (`P/F`) | Compromiso vivo protegido (`I2`); ofertas futuras pasan a `Por verificar`. |
| PUT M02/M03 concurrente con `POST /operaciones-gras` | Serializado (`P`) | Gana el primero en `I4`; el segundo con versión obsoleta recibe `409`. |
| Revisión retroactiva, edición de revisión existente o `revisionEsperada` obsoleta | Rechazado (`R`) | Rechazo seguro (`vigencia_invalida` / `revision_desactualizada`) por `I1`. |
| Transferencia de titularidad, retiro, desactivación o cambio de unidades CF01 | Reglas existentes | Se preservan reglas vigentes; M08 conserva receptor histórico (`I5`), sin habilitar `RF13`. |
