# Diseño — Incremento B M05: confirmación, ciclo de vida y disponibilidad real de gras

## Context

**Base:** `integration/urbanpulse-funcional` `b463f047dc302be75b9aac85acbf4f8d0ea84af0` (árbol `2607c7634e639be4887edbe6549fb59ff50b4201`), con SQLite global v6 (`MIGRACIONES_HTTPS_V6` en `backend/src/piloto/infraestructura/base-https.ts`) y regresión acreditada por la coordinación (backend 1861 PASS / 0 FAIL / 4 SKIP; M08 29/29; Verify integrado R4 4/4). Esa regresión no se reejecutó en esta actuación.

El change `operar-inicio-comercial-reservas-gras` (R4, ratificado) no está versionado en HEAD; existe sin seguimiento en el checkout custodio y se cita por nombre. Este change no lo modifica.

### Capacidades existentes reutilizadas (verificadas por lectura de código y specs)

| Capacidad | Evidencia | Uso en B |
|---|---|---|
| N01–N10 y periodos semiabiertos America/Lima | [confirmacion-consistente](../../specs/confirmacion-consistente/spec.md) (spec vigente) | Normas de confirmación, idempotencia, evidencia y pendiente; B las especializa sin duplicarlas |
| Inicio comercial, retención de 600 s, instantánea inmutable, replay | `reservas/aplicacion/iniciar-operacion-gras.ts`, `consultar-operacion-gras.ts`, `puertos-inicio-gras.ts` | Origen de la confirmación; la instantánea fija las condiciones históricas |
| Expiración derivada del reloj (`ahora >= venceEn`), sin columna de estado ni proceso de barrido | `m05_a_retenciones_gras` (`vence_en_ms = adquirida_en_ms + 600000`) | La liberación de la retención ya es implícita: B no añade ningún barrido |
| Coordinador transaccional único (`BEGIN IMMEDIATE`, capacidades `WeakSet`) | `piloto/infraestructura/coordinador-inicio-gras.ts` | Frontera compartida de la confirmación, preservada sin cambios |
| Revalidación M01 por petición (`WeakMap<Actor,string>`) | R4 BLQ-A4-01; `RevalidacionAutorizacionM01` | Reutilizada en `POST` de confirmación y en las consultas |
| Obligación M08 pendiente y receptor interno histórico | `pagos/aplicacion/obligacion-inicio-gras.ts`; tablas `m08_a_*` | Correlación sujeto ↔ obligación ↔ operación |
| Cadena intento → evidencia → aplicación única (experimental) | `pagos/aplicacion/gestion-pagos.ts`; tablas `m08_*` R1/R2A; spec [gestion-operativa-pagos](../../specs/gestion-operativa-pagos/spec.md) | Modelo de referencia para M08. **No se monta en el piloto**: la promoción corresponde a Codex |
| CF02 (cobertura y condiciones) y lector de retenciones M05 | `disponibilidad/aplicacion/condiciones-gras-cf02.ts`; `LecturaRetencionesM05` | Se amplía con reservas confirmadas |
| Evaluador OBS01 de exclusión de confirmadas | `composicion-inicio-gras.ts` (`evaluadorObs01PorDefecto`), `autoridad-piloto-m04.ts` (`evaluarComercialGras`) | Debe dejar de aceptar `excluida` cuando el productor exista |

### Formalizado pero no implementado

RF12/RF19 y N03/N06/N08 para gras (confirmación, aplicación única y aprobado sin confirmar); RF14/HU10 (consulta de reservas); la protección de compromisos frente a reservas existentes en los escritores operativos (spec vigente de disponibilidad, hoy satisfecha por la exclusión OBS01 porque no hay productor).

### Requiere decisión nueva

Véase [Open Questions](#open-questions): DH-B01 a DH-B12.

## Goals / Non-Goals

**Goals:** confirmación consistente, atómica e idempotente de gras; ciclo de vida mínimo respaldado; reservas confirmadas como ocupación autoritativa; contrato candidato M05 ↔ M08; contratos REST y OpenAPI para el futuro frontend; plan SQLite sin asignar versión.

**Non-Goals:** Apply; cobros reales o integración del proveedor (ADR-012 propuesta); cancelación, expiración, finalización o reembolso de Reserva (RF13/RN-23/PC-10); devoluciones; recepción posterior RF20 (M08); karaoke y eventos (PC-01/PC-03); habilitación pública; frontend; asignación de v7.

## Decisions

Las decisiones DH-B01 a DH-B12 fueron ratificadas en `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01` y consolidadas en el [contrato común M05 ↔ M08 R1](anexos/contrato-comun-m05-m08-r1.md) (véase [Open Questions](#open-questions)). Ninguna adopta un mecanismo de PC-05 o PC-08 fuera del perfil piloto SQLite.

1. **Confirmación como caso de uso M05 dentro de una sola frontera** (`AmbitoInicioGras.enEscritura`). Orden: M01 → operación propia → Reserva existente (replay) → vigencia de la retención → titularidad M02 → disponibilidad física → situación M08 → aplicación M08 → Reserva y evaluación → commit. Las llamadas al proveedor ocurren **fuera**, en M08 (verificación y recuperación) y en transacciones previas. *Alternativa descartada:* aplicar primero y confirmar después en otra transacción. Generaría «aplicado sin Reserva», contrario a la lectura de AP1 («no aplicar a ciegas antes de validar disponibilidad»). Esa decisión se somete como DH-B04.
2. **La disponibilidad al confirmar no se reprecifica.** Se usa una variante de solo cobertura física (unidades e intervalo de la instantánea frente a retenciones ajenas, reservas, CF01 y OBS01), sin reevaluar las tarifas de CF02, para conservar I2/I3 y N07.
3. **Idempotencia por recurso.** `POST …/{procesoId}/confirmacion` no tiene cuerpo. La unicidad `proceso_id` de la Reserva hace equivalente toda repetición, por lo que no se necesita `Idempotency-Key` ni tabla de idempotencia HTTP. La recuperación ante una respuesta incierta se hace repitiendo la petición o con `GET` de la operación.
4. **Ocupación de la Reserva = unidades de su retención.** Se reutiliza `m05_a_retencion_unidades` y su índice: la Reserva referencia `retencion_id` y la ocupación se obtiene por join. Hay una alternativa con tabla propia (DH-B05).
5. **Dependencias sin ciclos.** M05 declara los puertos que consume (`SituacionFinancieraM08`, `AplicacionConfirmacionM08`, `ResumenFinancieroM08`) y M08 declara los suyos (`LectorProvisionalM05`, `LectorVigenciaM05`, `LectorEvaluacionesM05`). Las aplicaciones no se importan entre sí; los adaptadores se conectan en la composición. M08 nunca invoca la confirmación: si se habilita el disparador posterior a la verificación, lo invoca la composición en una transacción nueva (DH-B02).
6. **Estados.** La operación proyecta `retenida | expirada | confirmada`, con precedencia de `confirmada`. La Reserva persiste solo `confirmada`. Esto equivale a la fila «B. Reserva» del documento de estados (Pendiente de confirmación ≈ operación sin Reserva; Confirmada), sin añadir Expirada ni otros estados a la Reserva.

### Máquina de estados candidata

```mermaid
stateDiagram-v2
    direction LR
    [*] --> retenida: POST /operaciones-gras\n(Incremento A, 600 s)
    retenida --> expirada: ahora >= venceEn\n(derivado, sin escritura)
    retenida --> confirmada: C1 confirmación\n(guardas N03/N04 + aplicación M08 atómica)
    retenida --> retenida: C1 no procede\n(sin efectos; evaluación si hay aprobado)
    expirada --> expirada: C1/C2 no procede\n(evaluación si hay aprobado)
    confirmada --> confirmada: repetición idempotente (200)
    note right of confirmada
      Reserva persistida «confirmada».
      Sin cancelación, expiración,
      finalización ni reembolso
      (RF13 / RN-23 / PC-10).
    end note
```

| ID | Origen | Disparador | Guardas | Efecto |
|---|---|---|---|---|
| T0 | — | Inicio comercial (A) | R4 | `retenida`; obligación M08 pendiente |
| T1 | retenida | Reloj | `ahora >= venceEn` | `expirada` (proyección); unidades liberadas para terceros |
| C1 | retenida | `POST confirmacion` o disparador de servicio | M01, propiedad, vigencia, titular, disponibilidad, `aprobado_verificado` concordante | Aplicación M08, Reserva `confirmada`, evaluación `confirmada` |
| C1′ | retenida / expirada | Ídem | Guarda incumplida | Sin efectos; con `aprobado_verificado`, evaluación durable con motivo (N08) |
| C2 | expirada | Ídem | DH-B01 ratificada: prohibida | No procede (`RETENCION_EXPIRADA`); con aprobado, evaluación durable y aprobación pendiente de aplicar para conciliación |
| C3 | confirmada | Repetición | — | `200` con la misma Reserva, sin efectos |

## Risks / Trade-offs

- **Integración M05 ↔ M08 no acreditada.** El Verify modular usa el tramo DDL M08 entregado como fixture físico y dobles de comportamiento de sus puertos; no es evidencia de integración real hasta el Verify conjunto.
- **Contención SQLite.** La confirmación añade escrituras `BEGIN IMMEDIATE`. El riesgo es acotado por el patrón de A (`timeout` 1000 ms, `503` con `Retry-After`). Requiere medir la concurrencia real en Verify.
- **Cambio aditivo del contrato de A** (`estado` y `reservaId` en `GET /operaciones-gras/{procesoId}`): un consumidor A5.2 con enumeración cerrada podría fallar. Hay que coordinarlo con Antigravity antes del Apply.
- **Reacreditación OBS01 obligatoria.** Al habilitar el escritor de confirmación, toda composición vuelve a `Por verificar` hasta la nueva acreditación, lo que bloquea también los inicios de A. Hay que planificar la emisión junto con el despliegue.
- **Garantía de concurrencia limitada al piloto:** escritor único SQLite y conexión única. No prueba PC-05 para otros motores ni para despliegues múltiples.

## Migration Plan

Detalle en [anexo SQLite y OBS01](anexos/sqlite-obs01-incremento-b.md). Resumen:

1. Tramo M08 de verificación y aplicación (Codex).
2. Tramo M05 `m05_b_reservas_gras` y `m05_b_evaluaciones_confirmacion` (Claude, con FK hacia M08).
3. Registro en el arreglo de migraciones y actualización de `huella_esquema` (coordinación; el número de versión no se asigna aquí).
4. Pruebas de migración fresca, actualización desde v6, inyección de fallo y rollback, y respaldo y restauración.
5. Reacreditación OBS01 antes de habilitar.

Rollback: restaurar el respaldo v6. No hay rollback in situ de un DDL aplicado.

## Contradicciones detectadas

| ID | Fuentes | Conflicto | Criterio aplicado | Efecto |
|---|---|---|---|---|
| CT-01 | [Estados y transiciones](../../../Doc/03-diseño-software/02-estados-y-transiciones.md) §«Estados y transiciones no aprobados»; PC-05 en [reglas](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) frente a DF-A01 (R4) | Los documentos oficiales no aprueban la retención ni la expiración; R4 ratificó 600 s y `expirada` para la operación de A | B no añade Expirada a la Reserva y usa la retención solo como hecho ratificado de A. No declara cerrado PC-05 | Se solicita confirmar el alcance (DH-B12) |
| CT-02 | D6 opción 1 (R4) frente a las reservas confirmadas durables | I1–I5 + caducidad de 600 s no protegen compromisos que no caducan | Protección explícita en los escritores (delta de disponibilidad), derivada del requisito vigente «SHALL NOT cancelar ni alterar una reserva existente» | Reabre D6 para B (DH-B07) |
| CT-03 | Requisito vigente M08 «Protección de la consulta y aislamiento de perfiles» («R1 … fuera del transporte HTTP») frente a RF14 | La consulta de la Reserva exige mostrar el resumen financiero | El resumen se proyecta por un puerto de lectura de M08, sin rutas M08 | Requiere el consentimiento del titular de M08 (DH-B10) |
| CT-04 | Comentario de `coordinador-inicio-gras.ts` («permanece en 5») y requisito vigente «Aislamiento del fundamento de reservas» («SQLite operativo v4») frente a v6 registrada | Textos históricos desfasados | No se corrigen (fuera de alcance) | Solo informativo |
| CT-05 | `evaluadorObs01PorDefecto` y `evaluarComercialGras` exigen `excluida` | Con productor real, esa exclusión es inválida según el propio BLQ-A4-02 | Delta «Reacreditación OBS01» | Archivos compartidos (inventario) |
| CT-06 | Change R4 sin seguimiento en el custodio, pero su código está integrado en `435c3b9` | Las referencias relativas al change R4 no resuelven en el worktree | Se cita por nombre | Custodia pendiente de la coordinación |

## Apply modular — conformidad con CONTRATO-COMUN-M05-M08-R1

- **Contrato común:** [copia local byte a byte](anexos/contrato-comun-m05-m08-r1.md), UTF-8/LF sin BOM y sin salto final, SHA-256 `f1dc0d8cd9369f26493f0bdf1111d61a9eebef54adcc626cea0b8a71426b8d25`. Coincide con la copia de Codex y con la huella verificada por la coordinación (`CONTRACT-DDL-TRANSFER-01`).
- **DDL M08 de referencia:** `DDL_M08_CONTINUIDAD_GRAS` (`backend/src/pagos/infraestructura/migracion-continuidad-gras.ts` del worktree de Codex, SHA-256 `1158316a7096ef4233c26b5b35622f75713ed25c6cc231cf1e911be93a49fdf5`). Se usa solo como fixture contractual de pruebas (copia exacta en `backend/test-m05b/contractual-m08/`), sin incorporarlo al módulo `reservas` ni al registro global.
- **Firmas cotejadas contra la base real:** `Corte`/`Escritura`, `Resultado`, `RevalidacionAutorizacionM01`, `LectorProvisionalM05` y los aliases `Id`/`Sha256`/`MsUtc`/`Centimos` se reutilizan de `puertos-inicio-gras.ts`. `IdentidadA3`, `SujetoM05` y los puertos del §7 se declaran en `reservas/aplicacion/puertos-confirmacion-gras.ts` sin importar la aplicación M08 (sin ciclos).
- **Tx-C implementada** en `confirmar-reserva-gras.ts` con el orden del §8: revalidar → operación propia → replay → vigencia → titularidad (propietario y revisión) → disponibilidad física y cobertura → situación M08 → concordancia → pase de destino → aplicación participante → Reserva + evaluación `CONFIRMADA` → commit del coordinador.
- **`AutoridadDestinoM05`:** acredita solo con un pase emitido por la misma instancia, dentro de la misma capacidad de escritura y para el mismo `procesoId`, tras superar las guardas; exige identidad A3 exacta y ausencia de Reserva. Rechaza scopes fabricados, revocados, de otra instancia o conexión.
- **T2:** `confirmarComoServicio` exige un principal de servicio auténtico verificado por el puerto `AutorizacionServicioConfirmacion`; sin ese puerto el disparador queda deshabilitado (`403`). No fabrica sesión M01.

### Resolución de la contradicción «cero efectos parciales» frente a evaluaciones durables

Las dos reglas regulan hechos distintos:

1. **Guarda de negocio incumplida** (vigencia, titularidad, disponibilidad, cobertura, discordancia): la Tx-C **se compromete** con una única escritura intencionada, la evaluación durable `(proceso, motivo)`, solo si M08 informa `aprobado_verificado` (N08, DH-B11). Nunca hay aplicación ni Reserva.
2. **Fallo técnico o rechazo de la aplicación M08** (excepción, contención, `destino_no_acreditado`, `discordante` u otro motivo devuelto por el participante): la Tx-C **se revierte completa**. Cero aplicaciones, Reservas y evaluaciones; la evidencia Tx-V previa permanece.

«Cero efectos parciales» se refiere al segundo caso. La evaluación del primero es un efecto completo y deliberado, no parcial.

### Adaptaciones documentadas (sin alterar garantías)

| ID | Adaptación | Motivo |
|---|---|---|
| AD-01 | `RevalidacionSesionM01.revalidar(corte, ahora, actor, rolExigido)` | El revalidador vigente de la composición exige `cliente`; E5 necesita `propietario`. La composición deberá implementarlo con la misma huella privada por petición (BLQ-A4-01) |
| AD-02 | `DisponibilidadExternaConfirmacion.evaluar → acreditada \| impedimento \| no_acreditada` | Agrupa CF01, validez espacial y OBS01, que son ajenos a M05. Las retenciones activas ajenas y las Reservas se evalúan en M05 con su propio repositorio |
| AD-03 | `SituacionFinancieraM08` alineada a la forma entregada por M08 | Véase CT-07 |
| AD-04 | La Reserva referencia además `m08_a_operaciones(operacion_id, obligacion_id, proceso_id)` y la instantánea A | Exige la correspondencia A3 completa (proceso, retención, obligación, operación) por FK, como pide el contrato §13 |
| AD-05 | Resumen no verificable: `503` en E4; marca `no_verificable` en E3/E5 | E4 sigue la spec; el marcador por elemento evita que un resumen ausente bloquee todo un listado. **Propuesta pendiente de revisión** |
| AD-06 | `LecturaReservasConfirmadasM05` con evidencia aportada por la acreditación | Productor autoritativo para CF02/CF01/M04/M03/OBS01. Una lista vacía sin evidencia no acredita ausencia |

### Discrepancias detectadas en la transferencia M08

| ID | Fuentes | Discrepancia | Tratamiento | Efecto |
|---|---|---|---|---|
| CT-07 | Contrato §5 frente a `continuidad-gras.ts` (Codex) | Las variantes de M08 sin aprobación no transportan identidad. El instante se llama `verificadaEnMs`. `aplicado` incluye `constancia` e `incidencia` | M05 alinea su tipo a la forma entregada y solo exige identidad en `aprobado_verificado` (concordancia completa) | No material. Compatibilidad estructural pendiente de compilar en la composición |
| CT-08 | Contrato §10 frente a la guarda M08 | M08 devuelve `replay: true` si ya existe aplicación del mismo intento. Con Tx-C atómica no puede haber aplicación sin Reserva | M05 trata ese replay o la situación `aplicado` sin Reserva como anomalía de integridad: `503`, sin efectos | No material. Señala un estado que debe investigarse por conciliación |
| CT-09 | DDL M08 entregado | `m08_c_aplicaciones` incluye `obligacion_id` y `proceso_id` únicos | Compatible: la FK `(aplicacion_id, operacion_id)` acordada basta; la correspondencia A3 se cierra con la FK hacia `m08_a_operaciones` | Ninguno |
| CT-10 | Delta de disponibilidad («la adquisición M05 SHALL obtener las Reservas») frente a la frontera de archivos | La adquisición A obtiene la cobertura por CF02 (compartido); `iniciar-operacion-gras.ts` no se modificó | Impedimento disponible por `LecturaReservasConfirmadasM05`; cableado en CF02 por la composición | Tarea 3.1 abierta |

## Open Questions

Todas resueltas por el responsable en `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01` (contrato común §2). La columna «Recomendación» conserva el texto del Propose; la decisión vigente es la de la columna «Ratificado».

| ID | Pregunta | Opciones | Recomendación (Propose) |
|---|---|---|---|
| **DH-B01** | ¿Puede confirmarse un proceso con la retención expirada si el pago se aprueba después? | A) Sí, si todas las guardas valen al evaluar (una retención o reserva ajena lo impide). B) Nunca: queda aprobado sin confirmar y pasa a conciliación | **A.** No inventa tolerancias, cumple N03/N04 y reduce los casos que dependen de políticas de devolución inexistentes. Mientras no se decida, la spec aplica B en forma no terminal |
| **DH-B02** | ¿Qué disparadores de confirmación se habilitan? | T1 cliente `POST`; T2 hook de composición tras la verificación M08; T1+T2 | **T1+T2** sobre el mismo caso de uso; T2 queda condicionado a M08 |
| **DH-B03** | ¿M08 debe rechazar nuevos despachos con la retención expirada? | Sí / No | **Sí** (frontera M08). Los intentos en vuelo se resuelven normalmente |
| **DH-B04** | ¿Aplicación y confirmación en la misma transacción? | 1) Atómica en la frontera compartida; 2) aplicar y luego confirmar | **1** |
| **DH-B05** | ¿Ocupación de la Reserva por unidades de la retención o por una tabla propia? | Reutilizar `m05_a_retencion_unidades` / `m05_b_reserva_unidades` | **Reutilizar** |
| **DH-B06** | ¿Deben los escritores CF01, M04 y M03 rechazar también los cambios sobre **retenciones activas**? | Sí (cierra una brecha de A) / No (la confirmación lo detecta y deniega) | **Sí**, con `409 compromisos_no_acreditados`. Cambia comportamiento de A y exige revisión |
| **DH-B07** | Reapertura de D6 para compromisos durables: transferencia de titularidad, desactivación de recurso o cambio de unidades con reservas futuras | Rechazar `409` / otra política | **Rechazar `409`**, sin cancelar (derivado del requisito vigente) |
| **DH-B08** | Número y orden de la migración posterior a v6 | Coordinación | M08 antes que M05; un solo registro |
| **DH-B09** | Datos del cliente visibles para el propietario e inclusión de su endpoint en B | Referencia opaca / datos de contacto; en B o posterior | **Referencia opaca, en B** |
| **DH-B10** | Exposición HTTP del resumen financiero (consentimiento M08) | Proyección por puerto de lectura / diferir | **Proyección por puerto**, sin rutas M08 |
| **DH-B11** | Granularidad del registro de evaluaciones no confirmadas | Una por proceso y motivo / cada intento | **Proceso y motivo** (acotado) |
| **DH-B12** | Mapeo de nombres: «Pendiente de confirmación» = operación `retenida/expirada` sin Reserva; retención solo en el alcance de A | Confirmar / ajustar | **Confirmar**, sin cerrar PC-05 |

### Decisiones ratificadas

| ID | Ratificado | Implementación modular |
|---|---|---|
| DH-B01 | Prohibir confirmar tras el vencimiento; conservar el aprobado para conciliación | `retencionVigente`; motivo `RETENCION_EXPIRADA`; evaluación durable |
| DH-B02 | T1 cliente y T2 servicio autorizado por el mismo caso de uso | `confirmarComoCliente` / `confirmarComoServicio`; T2 no montado |
| DH-B03 | Sin nuevos despachos tras el vencimiento | Frontera M08; M05 expone `LectorVigenciaM05` |
| DH-B04 | Aplicación y confirmación atómicas | Aplicación participante dentro de Tx-C |
| DH-B05 | Reutilizar las unidades de la retención | Join con `m05_a_retencion_unidades` |
| DH-B06 | Proteger las retenciones activas frente a escritores incompatibles | Productor M05 listo; guardas en escritores pendientes de composición |
| DH-B07 | Proteger las Reservas con `409`, sin cancelarlas | Productor M05 listo; guardas en escritores pendientes de composición |
| DH-B08 | v7 conjunta, condicionada | `aplicarTramoM05B` no registrado; orden M08 → M05 |
| DH-B09 | Referencia opaca del cliente para el propietario | HMAC-SHA256 por establecimiento (`cli_…`) |
| DH-B10 | Resumen financiero por puerto M08 | `ResumenFinancieroPuertoM08`; sin rutas M08 |
| DH-B11 | Evaluación durable por proceso y motivo | PK `(proceso_id, resultado)`, inmutable |
| DH-B12 | Estados propuestos aceptados sin cerrar PC-05 | `retenida \| expirada \| confirmada`; Reserva solo `confirmada` |
