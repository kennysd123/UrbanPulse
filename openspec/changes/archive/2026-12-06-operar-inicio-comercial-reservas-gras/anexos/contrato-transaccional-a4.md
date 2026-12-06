# Contrato candidato M05–M08 y composición A4 (R4)

## Interfaz y autoridades

- `SujetoInicio = { autoridad: "M05", procesoId }`. Los IDs son opacos y persistidos.
- `InstantaneaProvisional = { sujeto, clienteId, establecimientoId, recursoId, retencionId, propietarioId, revisionTitular, revisionesComerciales, condicionesVersion, bloques, unidades, inicioUsoMs, finUsoMs, adquiridaEnMs, venceEnMs, moneda: "PEN", modoPago, opcionEfectiva, totalCentimos, adelantoCentimos, requeridoCentimos, desglose, huella }`.
- `LectorM05.leerProvisional(scope, sujeto)` devuelve instantánea autorizada o ausencia, sobre la conexión activa. Ausencia, sujeto incorrecto o identidad/composición discrepante detienen la operación.
- `CanonFijacion = { version: 2, perfil: "https", claveInterna, huellaInstantanea }`.
- `fijarEnInicio(scope, { sujeto, canon }): ReferenciaFijacion` y `recuperarPorSujeto(scope, sujeto): ReferenciaFijacion | null`.
- `ReferenciaFijacion = { obligacionId, operacionId, receptor: { receptorId, propietarioId }, estado: "pendiente_de_aplicacion" }`. La respuesta REST proyecta `estadoObligacion: "pendiente"`, sin IDs privados de receptor o propietario.
- El `scope` (`Corte`/`Escritura`) es una capacidad acotada emitida por A4, vinculada de forma verificable a una conexión/transacción activa (`I4`). M08 falla antes de escribir si está ausente, vencida, ajena o incompatible. M08 jamás abre o confirma una transacción propia en este recorrido.

## Composición y revalidación M01 (`BLQ-A4-01`, `D6` opción 1, `D2`)

1. **Autenticación y vínculo privado M01:** En el adaptador HTTP A4, `autenticarSesion(token)` valida la cookie `__Host-urbanpulse_sesion` con `AccesoUsuarios.resolverPrincipal(token)`, deriva la huella SHA-256 con `SecretosUsuarios.huellaToken(token)` y la asocia a una instancia fresca de `Actor` mediante `WeakMap<Actor, string>` (nunca expuesta en DTOs, respuestas ni logs). La fábrica operativa A4 exige `autorizacion` (revalidador M01 obligatorio al arranque; falla de forma segura si falta contexto o si `Actor` es copiado/ajeno).
2. **Frontera serializada (`I4`) y bloqueo previo de sesión:** M05 valida DTO/sesión (incluyendo `1..24` bloques en `POST`, `413`/`415`/`400`) y abre por A4 la frontera de escritura serializada con una conexión (`BEGIN IMMEDIATE`). Dentro, revalida la sesión concreta mediante `consultarPrincipalPorHuella(db, huella, ahoraMs)` con la conexión y reloj del `Corte`/`Escritura` **antes** de consultar idempotencia HTTP o recuperar operaciones.
3. **Replay y consulta histórica (`I3`, `D2`):** Para replay equivalente recupera el recibo persistido y proyecta estado con el reloj backend sin recalcular condiciones ni revalidar la cota comercial de 24 bloques contra operaciones históricas ya consolidadas. Una clave divergente devuelve `409 CLAVE_IDEMPOTENTE_INCONGRUENTE`.
4. **Inicio nuevo (`D2`, `D3`, `D4`, `I2`):** M05 coteja titularidad, versión (`condicionesVersion`), malla/unidades, ámbito OBS01, cota de `1..24` bloques consecutivos, elegibilidad temporal `DF-A02`, colisiones, política y límites aprobados. Fija marcas temporales únicas (`600 s`) y escribe padres, unidades e instantánea provisional inmutable (`I2`).
5. **Fijación M08 (`I5`):** M08 lee la instantánea por `LectorM05` en ese mismo ámbito. Correlaciona actor, sujeto, titular y huella; verifica DF-M08. Emite o recupera receptor interno estable, preserva titular y receptor históricos (`I5`), fija obligación única, operación, deduplicación e historial. Nada invoca proveedor ni crea intento.
6. **Commit único (`I4`):** M05 escribe recibo y registro idempotente HTTP. A4 compromete una sola vez (`COMMIT`). Cualquier fallo previo revierte todas las escrituras (`ROLLBACK`). Tras pérdida de respuesta o incertidumbre se conserva la clave para replay/consulta sin renovar plazo.

## Canon v2 y pruebas de frontera

Se mantiene **canon v2** intacto y los **12 vectores históricos** (`30 417` bytes, SHA-256 `a9c25430ced55a8884cc1e7567d8929c5da3796d01ef5ce70e8cef7d6101f3f5`), con copia portátil candidata en `backend/test/fixtures/canon-v2-vectores.json` (`OBS-A4-01`, sin materializar aún). A4 acredita en Verify integrado los invariantes `I1–I5` (incluyendo concurrencia real M02/M03/CF02/M05/M08), las 10 garantías de `D4` mínima y los 10 escenarios de revalidación `BLQ-A4-01`.
