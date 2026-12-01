# agenda-publica-cancha-ui-c03-c04 Specification

## Purpose
Permitir a los visitantes consultar las canchas de un establecimiento desde tarjetas individuales (UI-C03) y revisar la agenda pública R3 de cada cancha en una página independiente (UI-C04) sin mezclar flujos de eventos ni afirmar reservas en tiempo real.

## Requirements

### Requirement: Tarjetas individuales de canchas en UI-C03

La ficha pública de un establecimiento de categoría `cancha` SHALL conservar su información general publicada y presentar cada recurso de `establecimiento.recursos` en una tarjeta individual con nombre, capacidad referencial (si existe) y tarifa referencial (si existe). Cuando la agenda R3 esté habilitada en `/openapi.json`, cada tarjeta SHALL ofrecer un enlace `Ver disponibilidad` hacia `/establecimientos/:establecimientoId/recursos/:recursoId`; cuando R3 no se publique en el entorno, SHALL aplicarse la degradación controlada hacia R2 sin ofrecer enlaces muertos a UI-C04.

#### Scenario: Navegar desde la ficha general hacia una cancha

- **WHEN** el usuario abre `/establecimientos/demo-est-cancha-01` y pulsa `Ver disponibilidad` en una tarjeta de cancha
- **THEN** navega a `/establecimientos/demo-est-cancha-01/recursos/:recursoId` sin mostrar el formulario de disponibilidad incrustado al final de la ficha general.

#### Scenario: Degradación controlada cuando el backend no publica R3 (diferencial de compatibilidad)

- **WHEN** `/openapi.json` del origen conectado no incluye `/api/v1/demo/canchas/{recursoId}/agenda`
- **THEN** las tarjetas de cancha indican explícitamente que la agenda R3 no está habilitada sin ofrecer enlace muerto a UI-C04 y degradan al módulo R2 existente sin inventar estados R3.

### Requirement: Página independiente de agenda R3 en UI-C04

La ruta `/establecimientos/:establecimientoId/recursos/:recursoId` SHALL validar que el recurso pertenece al establecimiento mediante la ficha pública, mostrar enlace de retorno al establecimiento, nombre, capacidad y tarifa referenciales, selector de fecha (`YYYY-MM-DD`), tabla de horarios, leyenda visual, botón `Actualizar disponibilidad` y la marca temporal de última consulta (`consultadaEn` presentada en horario legible junto con `referenciaTemporal: America/Lima`).

#### Scenario: Consulta de los cinco estados y bloque nocturno

- **WHEN** el usuario selecciona `2026-12-10` en `demo-rec-cancha-01-a`
- **THEN** la aplicación consulta automáticamente `GET /api/v1/demo/canchas/demo-rec-cancha-01-a/agenda?fecha=2026-12-10` y muestra los bloques con estado `Libre` (`libre`), `Reservado` (`reservado`), `Bloqueado` (`bloqueado`), `No disponible` (`impedido` con `motivo`) y `Por verificar` (`indeterminado` con `motivos[]`), conservando las fechas de fin nocturnas.

#### Scenario: Revisión vacía, configuración indeterminada y errores HTTP

- **WHEN** se consultan `2026-12-11`, `2026-12-12` o ocurre un error HTTP (`400`, `404`, `500`, `503`)
- **THEN** la interfaz distingue explícitamente la revisión acreditada sin bloques (`2026-12-11`), la configuración `no-determinable` (`2026-12-12`) y el error HTTP de lectura sin mezclar estados ni mostrar respuestas obsoletas de selecciones previas.

### Requirement: Selección visual y límites contractuales en UI-C04

La interfaz SHALL permitir selección visual únicamente de bloques en estado `libre`, limpiar o revalidar la selección cuando cambie la agenda o fecha, mantener deshabilitado `Continuar con la reserva` hasta contar con contrato de inicio, no conectar canchas a `/solicitudes/nueva` y comunicar que los datos son sintéticos sin disponibilidad garantizada.

#### Scenario: Selección de bloque libre y actualización periódica segura

- **WHEN** el usuario selecciona un bloque `libre` y luego cambia la fecha o se ejecuta una actualización manual o periódica mientras la pestaña está visible
- **THEN** las solicitudes previas se cancelan o descartan, la selección previa se limpia o revalida contra la nueva respuesta y `Continuar con la reserva` permanece deshabilitado.
