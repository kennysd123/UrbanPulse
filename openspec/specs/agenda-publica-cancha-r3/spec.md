# agenda-publica-cancha-r3 Specification

## Purpose

Permitir una agenda pública de demostración por cancha y fecha que proyecte estados respaldados y conserve incertidumbre, privacidad y consulta sin garantía.

## Requirements

### Requirement: AG-01 — Agenda pública por recurso y fecha

El perfil sintético R3 SHALL exponer GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD de solo lectura. SHALL aplicar la validación y el alcance neutral de C01–C02, Cache-Control no-store y publicar la operación condicionalmente en Swagger/OpenAPI. SHALL conservar R2 y los contratos existentes.

#### Scenario: Consulta válida y errores de alcance

- **WHEN** se consulta una fecha gregoriana para una cancha publicada activa, o se presenta una entrada inválida, un recurso fuera de publicación o un método excluido
- **THEN** devuelve respectivamente 200, 400, 404 neutral o 405 con Allow: GET, sin escrituras

### Requirement: AG-02 — Configuración y lectura consistente

El sistema SHALL aplicar G7-F10 y devolver la configuración acreditada, incluso vacía, separada de la indeterminada. SHALL usar una instantánea lógica coherente, indicar consultadaEn, ordenar los bloques y conservar duraciones variables, extremos semiabiertos y fin civil completo en America/Lima. Fallos técnicos SHALL responder 503 sin entregar una lista parcial.

#### Scenario: Cruce nocturno y revisiones

- **WHEN** hay un bloque nocturno acreditado, una revisión acreditada vacía, ausencia o contradicción de acreditación, o un fallo estructural en variantes separadas
- **THEN** se conserva fin.fecha del día siguiente, se diferencia vacío acreditado de no-determinable, y el fallo estructural devuelve 503

#### Scenario: Consulta repetida tras un cambio del fixture

- **WHEN** se consulta otra vez después de un cambio confirmado de testigo de la demo
- **THEN** la lectura se recalcula desde otra instantánea y cada respuesta conserva consistencia entre recurso, configuración y evidencia

### Requirement: AG-03 — Estado derivado de evidencia suficiente

El perfil R3 SHALL preservar la precedencia de D2–D5. Libre exige compatibilidad concluyente. Reservado y bloqueado exigen impedimento concluyente atribuible inequívocamente al testigo sintético de reserva confirmada o de restricción operativa, respectivamente. Con un impedimento concluyente sin atribución única SHALL devolver impedido. Ante insuficiencia semántica SHALL devolver indeterminado con motivos tipados. SHALL indicar naturalezaEvidencia sintetica, garantiaReserva false y retencionCreada false.

#### Scenario: Casos positivos y negativos de atribución

- **WHEN** se evalúan testimonios explícitos suficientes de compatibilidad, reserva sintética o restricción sintética, un impedimento genérico, o cobertura insuficiente
- **THEN** devuelve respectivamente libre, reservado, bloqueado, impedido o indeterminado y conserva la naturaleza sintética

#### Scenario: Inventario vacío sin respaldo o dos causas concluyentes

- **WHEN** faltan pruebas de cobertura aunque no haya filas, o concurren dos categorías concluyentes incompatibles con una clasificación singular
- **THEN** la primera variante queda indeterminada y la segunda se conserva como impedida, sin seleccionar una atribución por orden

### Requirement: AG-04 — Saneamiento e invariantes

El contrato público SHALL omitir identificadores internos de bloque o compromiso, testigos, identidades de terceros, importes y textos libres de conflicto. SHALL usar semillas relativas a una fecha civil elegida en una SQLite externa nueva. Consultar SHALL NOT asignar, retener, confirmar, crear operaciones ni cobrar.

#### Scenario: Privacidad y siembras reproducibles

- **WHEN** se repite el sembrado autorizado con la misma fecha base en bases nuevas y se consultan los casos resultantes
- **THEN** la proyección reproduce los casos documentados sin revelar referencias privadas, mutar persistencia ni generar compromisos
