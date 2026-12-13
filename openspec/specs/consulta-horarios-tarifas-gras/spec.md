# consulta-horarios-tarifas-gras Specification

## Purpose
Ofrecer al cliente, en una única consulta pública y sin efectos, los bloques, estados y tarifas de una cancha de gras para una fecha civil de Lima, resueltos con la misma fuente CF02 que usa la retención y sin exponer datos personales (UX02, B2).

## Requirements

### Requirement: Consulta pública unificada de horarios y tarifas

El sistema SHALL ofrecer `GET /api/v1/canchas/{recursoId}/horarios-tarifas?fecha=YYYY-MM-DD`, una consulta pública y sin efectos de una cancha de gras activa de un establecimiento publicado. Resolverá, en un único corte coherente de lectura, todos los bloques que M04 genera para la fecha civil de Lima.

Cada bloque SHALL resolverse con la misma fuente CF02 que usa M05 al crear la retención. Esa fuente reutiliza:

- la malla M04;
- la composición espacial;
- las ocupaciones CF01, las retenciones vigentes y las Reservas confirmadas;
- OBS01;
- la política comercial efectiva M02/M03.

El sistema SHALL NOT duplicar reglas de negocio ni requerir una petición por bloque.

La respuesta SHALL incluir:

- el establecimiento, el recurso, la fecha, la referencia temporal y el instante de consulta;
- el estado de configuración (`generada`, `cerrada` o `indeterminada`, con su motivo);
- la moneda `PEN`;
- las condiciones de pago efectivas comunes a los bloques libres: la modalidad y el adelanto configurado, o `null` si no son uniformes;
- por cada bloque: el identificador `g1`, el inicio, el fin, el estado, la franja y la tarifa en céntimos.

La agenda `GET /api/v1/canchas/{recursoId}/agenda` SHALL conservar su contrato y su degradación inicial. Fuentes: RF03, RF09, RN-12/13, DA de disponibilidad y DH-UX02-03.

#### Scenario: Jornada con bloques libres y tarifas

- **WHEN** se consulta una fecha con horario de 6:00 AM a 11:00 PM, política diurna de S/ 80,00 y nocturna de S/ 100,00, OBS01 vigente y sin ocupaciones
- **THEN** cada bloque futuro de la ventana comercial figura `libre` con su franja y su tarifa (8000 o 10000 céntimos), y las condiciones de pago reflejan la política efectiva.

#### Scenario: Jornada cerrada o sin configuración

- **WHEN** el día no tiene intervalos de atención, no existe horario aplicable o el recurso no tiene procedencia
- **THEN** la respuesta indica `cerrada` o `indeterminada` con su motivo y no inventa bloques.

#### Scenario: Recurso no público

- **WHEN** el recurso no existe, está inactivo, no es de gras o su establecimiento no está publicado
- **THEN** responde `404` neutral.

### Requirement: Atribución de estados por bloque sin datos personales

Cada bloque SHALL clasificarse como:

- `libre`, solo cuando CF02 resuelve `Libre` con cobertura íntegra;
- `reservado`, cuando el único impedimento es una Reserva confirmada;
- `bloqueado`, cuando el único impedimento es una ocupación CF01, sea una restricción o un compromiso externo de cualquier canal;
- `no_disponible`, con `motivo`:
  - `en_proceso`, cuando solo hay una retención vigente;
  - `ocupado`, cuando concurren varios impedimentos;
  - `fuera_de_ventana`, cuando el bloque ya empezó o está fuera del horizonte comercial;
- `por_verificar`, cuando falta cobertura, configuración o evidencia.

La tarifa y la franja SHALL informarse solo en los bloques `libre`. El sistema SHALL NOT presentar como libre una ocupación desconocida y SHALL NOT revelar identidad, contacto, canal, motivo ni referencia de clientes o compromisos.

#### Scenario: Principal y divisiones

- **WHEN** «Cancha A» tiene una Reserva confirmada de 6:00 PM a 7:00 PM
- **THEN** ese bloque figura `reservado` en Cancha A, `reservado` en la principal y `libre` en Cancha B, si no existe otro impedimento.

#### Scenario: Compromiso externo presencial

- **WHEN** Cancha 2 tiene un compromiso externo presencial de 6:00 PM a 8:00 PM
- **THEN** los dos bloques figuran `bloqueado` en Cancha 2 sin canal ni motivo, y Cancha 1, independiente, no se ve afectada.

#### Scenario: Cobertura ausente

- **WHEN** OBS01 está ausente o vencida y no existe ningún impedimento conocido
- **THEN** los bloques figuran `por_verificar`, sin tarifa.

### Requirement: Continuidad hacia la selección y la retención

La consulta SHALL ser una instantánea informativa: seleccionar bloques SHALL NOT crear retenciones, y el estado mostrado SHALL NOT garantizar la disponibilidad futura. La selección de 1 a 24 bloques consecutivos, el total, el adelanto exacto, la `condicionesVersion` y la revalidación de precio, de espacio y de disponibilidad SHALL seguir en `GET /api/v1/recursos/{recursoId}/condiciones-gras`. La retención de 600 s, idempotente, SHALL seguir en `POST /api/v1/operaciones-gras`, y el checkout M08 integrado SHALL conservarse.

#### Scenario: Cambio de disponibilidad antes de retener

- **WHEN** un bloque figuró `libre` y otro cliente lo retiene antes de que el primero continúe al pago
- **THEN** `condiciones-gras` y `POST operaciones-gras` revalidan y rechazan o degradan la selección sin crear una retención incompatible.

### Requirement: Contrato documentado de horarios y tarifas

OpenAPI y Swagger UI del piloto HTTPS SHALL documentar la ruta con el método, el parámetro `fecha`, el DTO, los estados, los motivos, los errores `400`, `404`, `405` y `503`, los ejemplos, la seguridad pública vacía y `Cache-Control: no-store`. Las pruebas SHALL verificar la correspondencia entre la ruta servida y la documentación.

#### Scenario: Correspondencia HTTP

- **WHEN** se consulta la ruta montada y el documento OpenAPI servido
- **THEN** coinciden el parámetro, los estados, los campos y los códigos, sin exponer datos privados.
