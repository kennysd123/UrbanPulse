# Delta de confirmacion-consistente

## ADDED Requirements

### Requirement: Inicio deliberado de gras, cota comercial y retención compatible

M05 SHALL requerir un comando explícito de cliente autenticado, selección canónica de **1 a 24 bloques consecutivos** para nuevas adquisiciones (garantizada por backend sin depender de la interfaz; permitiendo cruce de medianoche cuando sea compatible), opción efectiva y `condicionesVersion` esperada. En `POST /operaciones-gras`, el esquema base del DTO mantiene `minItems: 1`, unicidad, patrones y estructura cerrada ≤ `16 384` bytes **sin** `maxItems: 24` incondicional en el esquema estructural, y SHALL aplicar estrictamente la precedencia: (1) seguridad y límites técnicos de transporte (`415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` > `16 384` bytes, JSON UTF-8, `Idempotency-Key`), (2) validación estructural imprescindible del DTO base (campos obligatorios, patrones, `clavesDeBloque` no vacío y único), (3) autenticación y revalidación concreta M01 (`401`/`403` antes de acceder a idempotencia), (4) resolución idempotente autorizada (`200` preservando operaciones consolidadas sin revalidar cota comercial, o `409 CLAVE_IDEMPOTENTE_INCONGRUENTE` si difiere el comando), y (5) validación comercial de nuevas adquisiciones (`1..24` bloques: `400 ENTRADA_INVALIDA` para nuevas adquisiciones >24 bloques o `409 SELECCION_INCOMPATIBLE` en validaciones de dominio). `GET /operaciones-gras/{procesoId}` preserva operaciones históricas sin cota comercial.

#### Scenario: Cota comercial, replay histórico superior a 24 bloques y no duplicación

- **WHEN** se ejecutan: (1) nueva adquisición de 24 bloques, (2) nueva adquisición de 25 bloques, (3) replay equivalente superior a 24 bloques sobre fixture histórico aislado, (4) replay divergente, (5) replay con sesión revocada, (6) GET histórico autorizado y (7) verificación de efectos durante replay
- **THEN** (1) adquiere `201`, (2) rechaza con `400 ENTRADA_INVALIDA` (o `409 SELECCION_INCOMPATIBLE` en dominio), (3) devuelve `200` preservando la operación histórica, (4) devuelve `409 CLAVE_IDEMPOTENTE_INCONGRUENTE`, (5) devuelve `401` antes de consultar idempotencia, (6) devuelve `200` sin cota comercial y (7) produce cero nuevas retenciones, obligaciones o renovaciones durante el replay.

M05 SHALL revalidar cobertura, autoridades, titulares y compatibilidad física y temporal dentro de la frontera transaccional serializada única (`I4`). El compromiso SHALL fijar proceso, retención (600 s), instantánea comercial inmutable (`I2`), obligación M08 (`I5`), auditoría pertinente y resultado idempotente como un solo efecto atómico. La operación SHALL NOT representar una reserva confirmada. Fuentes DF-M05, D04–D05, D2, D6 (I1–I5), D9 y N07.

#### Scenario: Adquisición íntegra de 1 a 24 bloques y rechazo de 25 bloques

- **WHEN** un cliente autorizado elige 1, 6, 23 o 24 bloques consecutivos válidos (incluso cruzando medianoche e identificadores de longitud máxima), frente a una solicitud de 25 bloques, discontinuos o duplicados
- **THEN** las selecciones de 1 a 24 bloques adquieren retención de 600 s y obligación pendiente conservando todas las identidades, mientras que 25 bloques, discontinuos o duplicados son rechazados sin efectos parciales.

#### Scenario: Competidores incompatibles, compatibles y carrera contra M02/M03/CF01

- **WHEN** dos procesos compiten o un escritor concurrente cambia M02, M03, horario, espacio, titularidad o una ocupación CF01 sobre la frontera serializada (`I4`)
- **THEN** se observa un corte serializable válido, exactamente uno compromete ante intersección o cambio de versión (`409`), y no quedan filas parciales ante fallo previo al commit.

#### Scenario: Paridad de transporte 413, 415 y validación GET 400

- **WHEN** se envía a `POST /operaciones-gras` un `Content-Type` no admitido o un cuerpo > 16 384 bytes, o a `GET /operaciones-gras/{procesoId}` una query no vacía, escape inválido o `procesoId` fuera de patrón
- **THEN** M05 responde `415 tipo_contenido_no_admitido`, `413 solicitud_demasiado_grande` o `400 ENTRADA_INVALIDA`, respectivamente.

### Requirement: Revalidación M01 por petición, vencimiento efectivo y recuperación histórica

M05 SHALL usar reloj backend y conservar `adquiridaEn` y `venceEn` originales, con inactividad a partir de `ahora >= venceEn`. SHALL revalidar la sesión concreta mediante M01 por cada petición sobre la conexión y reloj del `Corte`/`Escritura` (vínculo privado `WeakMap<Actor, string>` obligatorio en fábrica operativa A4, sin exponer token ni huella en DTOs/logs y sin aceptar `actor.id` aislado), bloqueando `replay` y `GET` **antes** de consultar idempotencia o recuperar la operación cuando la sesión sea revocada, expirada, deshabilitada, carezca de rol `cliente` o falte el contexto privado.

M05 SHALL recuperar un resultado comprometido equivalente por actor, perfil, comando y clave sin recalcular condiciones ni revalidar la cota comercial de 24 bloques contra operaciones históricas ya consolidadas (`I3`), y devolver conflicto `409` con contenido distinto. `GET`, recarga, reinicio y replay SHALL NOT renovar la retención. Fuentes DF-M05, D06, D2 y BLQ-A4-01.

#### Scenario: Sesión A revocada con sesión B vigente, expiración exacta, rol y aislamiento

- **WHEN** se revoca la sesión A mientras la sesión B de la misma cuenta sigue vigente, o `ahoraMs === vence_en`, o se retira el rol `cliente`, o falta/se copia el `Actor` sin vínculo privado
- **THEN** M05 rechaza con `401` (`WWW-Authenticate`) o `403` antes de consultar idempotencia o leer la operación, mientras la sesión B vigente opera normalmente.

#### Scenario: Umbral de expiración, respuesta perdida y recuperación histórica sin recálculo

- **WHEN** el commit tuvo éxito, se pierde la respuesta y el mismo actor autorizado reintenta o consulta a los 599 s, a los 600 s o tras un cambio comercial/cota posterior
- **THEN** se recuperan `procesoId`, `retencionId`, `obligacionId`, `operacionId`, `adquiridaEn` y `venceEn` originales con estado `retenida`/`expirada` sin recalcular importes ni renovar el plazo (`I3`).

#### Scenario: Clave incompatible o consulta ajena neutral

- **WHEN** se repite `Idempotency-Key` con contenido distinto o se consulta una operación de otro cliente o inexistente
- **THEN** se devuelve `409 CLAVE_IDEMPOTENTE_INCONGRUENTE` en el primer caso y `404 NO_ENCONTRADO` indistinguible en el segundo, sin renovar, duplicar ni filtrar datos.
