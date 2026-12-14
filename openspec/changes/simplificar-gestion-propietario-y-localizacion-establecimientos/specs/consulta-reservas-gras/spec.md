## ADDED Requirements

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
