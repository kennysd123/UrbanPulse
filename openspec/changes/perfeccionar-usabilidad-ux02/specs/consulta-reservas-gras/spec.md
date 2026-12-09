## ADDED Requirements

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
