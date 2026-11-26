# Proposal

**Estado** — Propuesta documental G4, pendiente de revisión humana G5.

## Why

R2 exige disponibilidad válida al confirmar y distingue la coordinación de la confirmación, pero deja pendientes los extremos temporales y la precisión de qué datos se exigen en cada etapa. El responsable seleccionó A-01–A-05 para que esos límites sean revisables mediante escenarios en las cuatro modalidades del MVP.

## What Changes

- **A-01.** Comparar periodos válidos y comparables como intervalos semiabiertos `[inicio, fin)`. La adyacencia y el cruce interior describen únicamente la relación temporal entre los periodos comparados.
- **A-02.** Usar `America/Lima` como referencia funcional común y aclarar referencias ambiguas o contradictorias antes de acreditar comparabilidad.
- **A-03.** Exigir fechas y horas explícitas y un inicio anterior al fin cuando la operación requiere un periodo completo. Al cruzar medianoche, exigir fecha final explícita.
- **A-04.** Permitir horarios parciales en la solicitud inicial de salón o recreo cuando constan la fecha, la cantidad de personas y los servicios requeridos por RF07. El horario puede completarse durante la coordinación.
- **A-05.** Antes de iniciar la evaluación destinada a determinar si procede confirmar un evento, exigir un periodo completo y válido correspondiente a las condiciones aceptadas por el cliente dentro de UrbanPulse. Las consultas preliminares durante la coordinación se rigen por N02. La confirmación sigue sujeta a N03 y N04.

### Fuentes y alcance

- La [spec principal R2](../../specs/confirmacion-consistente/spec.md) es la línea base LB-4. Se conservan sus diez requisitos y veintisiete escenarios. N01–N04 aportan las modalidades y guardas vigentes. N05–N10 conservan el tratamiento financiero.
- [HU](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) y [RF](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) documentan la solicitud de evento. RF07 fija sus datos iniciales. [DF-01–DF-04](../../../Doc/01-analisis-de-sistema/05-restricciones.md) y [RN-01–RN-13](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) respaldan modalidades, coordinación y guardas según el nivel de cada regla. La cobertura detallada de DF-02 en HU/RF sigue pendiente.
- D01–D03, T1, la aclaración D02 y P04-05 proceden del [expediente PC-04](../../../decision-workspace/PC-04-decisiones-y-antecedentes.md). Son elecciones conversacionales y antecedentes para el delta. El [diseño](design.md) registra la trazabilidad y el alcance de cada escenario.
- La revisión deberá comprobar, entre otros casos, adyacencia, cruce interior, medianoche, solicitud inicial parcial y diferencia entre el periodo aceptado y el evaluado. El [delta](specs/confirmacion-consistente/spec.md) contiene los resultados candidatos.

### Exclusiones

- P04-01–P04-04 y P04-06/P04-07. Quedan fuera relaciones y criterios espaciales, permisos, comunicación operativa, ocupación efectiva, preparación, desmontaje, liberación entre tramos y contratación por día completo.
- Emisión y efectos de cotización, versiones, mecanismos de aceptación, tratamiento de cambios, reapertura, reprogramación y cancelación. PC-01, PC-03, PC-09, PC-11 y RF13 conservan sus pendientes aplicables.
- Mecanismos de concurrencia, retención y priorización, pagos, conciliación, devoluciones, proveedor, API, DTO, persistencia, estados operativos y cambios de uso de Redis o RabbitMQ.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `confirmacion-consistente` — cinco requisitos candidatos adicionales en un delta `ADDED Requirements` de la capability existente.

## Impact

La propuesta precisa la interpretación y validez de periodos y la etapa en que se exige completitud. Cancha conserva recurso, fecha y bloque configurado de duración variable. Karaoke conserva sala, fecha e intervalo. Salón y recreo conservan el flujo de evento y recreo opera sobre el ambiente definido por el propietario. R2 sigue vigente durante la revisión.

Un periodo válido puede seguir careciendo de disponibilidad acreditada. El [diseño](design.md) distingue esta frontera y reserva para G5/G6 el tratamiento de la nota histórica de N04 sobre los extremos pendientes. PC-04, P04-05 y PC-05 permanecen abiertos. La propuesta no incorpora normativa ni cambia arquitectura, código, interfaces o infraestructura. G5 requiere revisar el texto exacto y G6/G7 requieren decisiones y autorizaciones propias.
