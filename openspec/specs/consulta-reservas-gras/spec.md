# consulta-reservas-gras Specification

## Purpose
Permitir que el propietario consulte las Reservas de sus canchas filtradas por fecha de uso y recurso antes de paginar, y que el cliente identifique cada Reserva propia con sus datos actuales, sin ampliar la visibilidad autorizada (UX02, B3 y OBS-VP-09).

## Requirements

### Requirement: Filtros por fecha de uso y recurso en la consulta del propietario

`GET /api/v1/establecimientos/{establecimientoId}/reservas-gras` SHALL admitir, además de `limite` y `cursor`, los parámetros opcionales `desde` y `hasta`, fechas civiles `YYYY-MM-DD` de America/Lima, y `recursoId`. Cada parámetro SHALL aparecer como máximo una vez.

Reglas de los parámetros:

- `hasta` sin `desde` SHALL responder `400 ENTRADA_INVALIDA`;
- `desde` sin `hasta` SHALL equivaler a un rango de 31 fechas civiles desde `desde`;
- un rango invertido o mayor de 31 fechas civiles SHALL responder `400 ENTRADA_INVALIDA`.

Una Reserva SHALL incluirse cuando su intervalo de uso `[inicioUso, finUso)` intersecta el intervalo civil `[desde 00:00, hasta + 1 día 00:00)` de Lima. Así, una Reserva que cruza medianoche figura en las consultas de ambas fechas. `recursoId` SHALL restringir a las Reservas de ese recurso, y un recurso ajeno o inexistente SHALL producir una página vacía.

Los filtros SHALL aplicarse antes de paginar. SHALL conservarse:

- el orden por inicio de uso y `reservaId`;
- el DTO y el resumen financiero separado;
- la referencia opaca del cliente;
- la titularidad y la revalidación de sesión.

El cursor SHALL ligarse al titular, a la revisión de titularidad y al conjunto exacto de filtros. Un cursor emitido con otros filtros SHALL responder `400 ENTRADA_INVALIDA`.

La consulta sin filtros SHALL conservar su comportamiento. El listado del cliente `GET /api/v1/reservas-gras` SHALL seguir rechazando cualquier parámetro distinto de `limite` y `cursor`.

Fuentes: RF14, HU14 (contexto) y DH-UX02-04. Este requisito revierte la omisión de `desde` de DEC-B14 solo para el propietario.

#### Scenario: Agenda de hoy por cancha

- **WHEN** el titular consulta `?desde=2026-12-10&hasta=2026-12-10&recursoId=cancha-2`
- **THEN** recibe solo las Reservas de Cancha 2 cuyo uso intersecta el 10 de diciembre en Lima, ordenadas por inicio, con importe total, importe acreditado, saldo y estado financiero.

#### Scenario: Cruce de medianoche

- **WHEN** una Reserva va del 10 de diciembre a las 11:00 PM al 11 de diciembre a la 1:00 AM
- **THEN** figura en las consultas del 10 y del 11 de diciembre, y no figura en la del 12.

#### Scenario: Rango y cursor inválidos

- **WHEN** se envía un rango de 32 fechas, `hasta` sin `desde`, un parámetro repetido o un cursor obtenido con otros filtros
- **THEN** responde `400 ENTRADA_INVALIDA` sin efectos.

#### Scenario: Paginación filtrada

- **WHEN** 25 Reservas cumplen el filtro y se consulta con `limite=20`
- **THEN** la primera página devuelve 20 y un cursor; la segunda, con los mismos filtros, devuelve las 5 restantes y `siguienteCursor: null`.

### Requirement: Identificación de la Reserva en la consulta del cliente

Cada Reserva del cliente devuelta por `GET /api/v1/reservas-gras` y `GET /api/v1/reservas-gras/{reservaId}` SHALL incluir `identificacion`, o `null` si no puede leerse. `identificacion` SHALL contener:

- `fuente: "datos_actuales"`;
- `recurso`: nombre y estado activo de la cancha reservada, o `null`;
- `establecimiento`: nombre, distrito, dirección, referencia y coordenadas registradas (o `null` sin coordenadas), o `null`.

Son datos actuales del catálogo, no una instantánea histórica de la Reserva: un cambio de nombre o la desactivación de la cancha SHALL reflejarse en consultas posteriores, y la interfaz SHALL NOT presentarlos como históricos. Importes, periodo y estado de la Reserva SHALL conservarse sin cambios.

SHALL conservarse la titularidad del cliente: un cliente SHALL NOT obtener la identificación de Reservas ajenas (`404` neutral). La identificación SHALL NOT incluir datos personales del propietario ni de otros clientes. La consulta del propietario SHALL NOT incorporar este campo.

La interfaz SHALL mostrar como encabezado el nombre real de la cancha y SHALL NOT inventar coordenadas ni direcciones. Mientras no se apruebe un proveedor de mapas (AGENTS.md §2), «Ver ubicación» SHALL limitarse a la dirección, la referencia, el distrito y las coordenadas registradas, sin enlaces a servicios externos.

Fuentes: HU de consulta de reservas del cliente (contexto), OBS-VP-09 y la extensión contractual compatible (D) autorizada en R3.

#### Scenario: Tarjeta identificable

- **WHEN** el cliente consulta sus Reservas
- **THEN** cada tarjeta muestra la cancha como encabezado, el establecimiento, la dirección y el distrito, la fecha, el horario, la duración, el estado, Total, Pagado y Saldo pendiente, y una referencia abreviada.

#### Scenario: Datos actuales

- **WHEN** el propietario renombra o desactiva la cancha después de la Reserva
- **THEN** la consulta del cliente muestra el nombre actual y el aviso de cancha inactiva, con los mismos importes.

#### Scenario: Sin coordenadas registradas

- **WHEN** el establecimiento no tiene coordenadas
- **THEN** «Ver ubicación» muestra la dirección y la referencia y no ofrece copiar coordenadas.

#### Scenario: Reserva ajena

- **WHEN** un cliente solicita el detalle de una Reserva de otro cliente
- **THEN** recibe `404` sin identificación.

### Requirement: Navegación voluntaria desde el detalle de la reserva del cliente

Con ADR-016 y UX-F07, el detalle autenticado SHALL mostrar el nombre, dirección, distrito y referencia disponibles como datos actuales y ofrecer copia de dirección. Las coordenadas registradas válidas y su copia SHALL permanecer como información secundaria de soporte. La lista SHALL NOT cargar cartografía. El detalle SHALL habilitar Cómo llegar y Ver mapa únicamente para el mismo establecimiento con dirección, distrito, referencia y par válido coincidentes en la identificación actual y en la ficha pública confirmada. La consulta SHALL conservar titularidad, fecha, bloques, importes, estado y saldo.

#### Scenario: Entrada publicada coincidente

- **WHEN** el cliente abre el detalle de su reserva y ambas lecturas coinciden
- **THEN** puede abrir explícitamente Google Maps URLs solo con el destino, sin ubicación de origen, sesión, clave, referencia privada ni escritura sobre la reserva.

#### Scenario: Mapa de consulta

- **WHEN** solicita Ver mapa
- **THEN** se carga la cartografía de ADR-016 en modo de solo lectura con zoom, desplazamiento y atribución. Ante fallo se ofrece reintento y se conservan dirección, copia y enlace autorizado.

#### Scenario: Datos no verificables o corrección

- **WHEN** el par falta, es inválido o las lecturas divergen o la publicación no está disponible
- **THEN** se conserva el texto sin ruta ni marcador. Una propuesta pendiente no sustituye al punto vigente y una corrección aprobada solo se usa al coincidir las lecturas actuales.

#### Scenario: Reserva de otra cuenta

- **WHEN** otro cliente solicita el detalle
- **THEN** recibe el 404 neutral sin datos de ubicación ni enlace.
