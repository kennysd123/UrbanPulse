# consulta-reservas-gras Specification

## Purpose

Consultar de forma autorizada las Reservas confirmadas de gras de un cliente y de un establecimiento propio, distinguiendo el estado de la Reserva, la operación financiera, la aplicación, el pendiente y la recepción posterior (RF14, HU10, N09).

## ADDED Requirements

### Requirement: Consulta de reservas propias del cliente

El sistema SHALL permitir al cliente autenticado, con la sesión revalidada mediante M01 en cada petición, listar y consultar únicamente sus Reservas de gras mediante `GET /api/v1/reservas-gras` y `GET /api/v1/reservas-gras/{reservaId}`. El listado SHALL ordenarse por inicio de uso ascendente con `reservaId` como desempate determinista y paginarse con `limite` de 1 a 50 (20 por defecto) y un `cursor` opaco ligado al ámbito autorizado; un cursor ajeno, alterado o de otro ámbito SHALL responder `400 ENTRADA_INVALIDA`. Cualquier otro parámetro de consulta SHALL rechazarse con `400`. Una Reserva ajena o inexistente SHALL responder `404 NO_ENCONTRADO` indistinguible. Las consultas no SHALL producir efectos, renovar retenciones ni recalcular condiciones. Fuentes: RF14, HU10; R4 BLQ-A4-01.

#### Scenario: Listado propio paginado

- **WHEN** un cliente con 25 Reservas consulta `GET /api/v1/reservas-gras?limite=20`
- **THEN** recibe sus 20 primeras Reservas por inicio ascendente y un `siguienteCursor`, sin Reservas de otros clientes

#### Scenario: Consulta ajena neutral

- **WHEN** un cliente consulta el `reservaId` de otro cliente o uno inexistente
- **THEN** recibe `404 NO_ENCONTRADO` con el mismo cuerpo en ambos casos

#### Scenario: Sesión revocada

- **WHEN** la sesión concreta fue revocada o carece del rol `cliente`
- **THEN** se responde `401` con `WWW-Authenticate` o `403` antes de leer ninguna Reserva

### Requirement: Resumen financiero separado y proyectado por M08

El detalle de una Reserva SHALL presentar, separados, el estado de la Reserva, los valores fijados en la instantánea (total, modalidad, opción, requerido, moneda) y el resumen financiero obtenido del puerto de lectura de M08 en el mismo corte: importe verificado y aplicado, pendiente contractual y recepción posterior cuando exista. M05 no SHALL calcular ni inferir estados o importes financieros propios. Si el resumen M08 no puede obtenerse de forma verificable (ausente, incoherente con la instantánea, con importes no exactos o con fallo del puerto), el detalle SHALL responder `503 RESULTADO_INCIERTO` con `Retry-After` en lugar de presentar datos incompletos como definitivos. En los listados, el elemento afectado SHALL marcar su resumen como `no_verificable` sin importes. El DTO no SHALL exponer huellas ni identificadores financieros internos (aplicación, operación, obligación, intento). Fuentes: N09, N10; RF14, RF19, RF20; DP-04/DP-08.

#### Scenario: Reserva con adelanto aplicado

- **WHEN** se consulta una Reserva con total T y adelanto A verificado y aplicado
- **THEN** el detalle muestra total T, aplicado A y pendiente T − A según M08, sin recepción posterior ni comisión descontada

#### Scenario: Resumen no verificable

- **WHEN** M08 no devuelve resumen o devuelve un total distinto del fijado en la instantánea
- **THEN** el detalle responde `503 RESULTADO_INCIERTO` y el listado presenta ese elemento con resumen `no_verificable`

#### Scenario: Pago total aplicado

- **WHEN** se consulta una Reserva cuyo pago aplicado cubre el total
- **THEN** el pendiente informado por M08 es cero y no aparece recepción ficticia

### Requirement: Consulta del propietario titular

El sistema SHALL permitir al propietario titular vigente del establecimiento, autorizado por M02 y con la sesión revalidada por M01, listar las Reservas de gras de ese establecimiento mediante `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras`, con la misma paginación y el mismo resumen financiero separado. El listado no SHALL exponer datos personales ni el identificador del cliente; SHALL presentar una referencia opaca estable por establecimiento y no correlacionable entre establecimientos (DH-B09). La titularidad SHALL revalidarse en cada petición y el cursor SHALL ligarse al titular y a la revisión de titularidad vigentes. Un establecimiento ajeno o inexistente SHALL responder `404` neutral. Fuentes: RF14, HU14 (contexto de consulta); RN-19.

#### Scenario: Propietario titular

- **WHEN** el titular vigente consulta las Reservas de su establecimiento
- **THEN** recibe solo las de ese establecimiento, con periodo, recurso, estado y resumen financiero separado

#### Scenario: Propietario no titular

- **WHEN** otro propietario consulta ese establecimiento
- **THEN** recibe `404` neutral sin indicios de existencia

### Requirement: Documentación OpenAPI de las operaciones de Incremento B

Toda operación nueva o modificada de Incremento B SHALL publicarse en el OpenAPI agregado y en Swagger UI con método, ruta, actor, parámetros, esquemas, ejemplos y errores (`400`, `401` con `WWW-Authenticate`, `403`, `404`, `405`, `409` con motivo, `429` con `Retry-After` cuando aplique y `503` con `Retry-After`), con los encabezados comunes `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. No SHALL publicar rutas financieras de comando M08 ni dobles de proveedor. Fuentes: RC03/ADR-005; requisitos vigentes de documentación API; requisito vigente «Protección de la consulta y aislamiento de perfiles» de gestión de pagos.

#### Scenario: Correspondencia entre rutas servidas y documentación

- **WHEN** se compara el conjunto de rutas servidas por la composición HTTPS con el OpenAPI agregado
- **THEN** cada operación de Incremento B aparece en ambos con los mismos códigos y esquemas, y no aparece ninguna ruta de comando financiero
