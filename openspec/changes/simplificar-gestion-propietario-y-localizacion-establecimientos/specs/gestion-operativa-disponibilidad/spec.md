## MODIFIED Requirements

### Requirement: Generación horaria determinista para gras sintético

Disponibilidad SHALL derivar todos los bloques de 60 minutos de una cancha `gras_sintetico` a partir del horario general aplicable intersectado con la limitación semanal vigente del recurso cuando exista, con inicios y fines en horas exactas, extremos semiabiertos y referencia `America/Lima`. SHALL devolver solo tramos completos dentro de ese horario, con fecha de inicio consultada y fechas explícitas en ambos extremos. SHALL recuperar arrastres aplicables de la víspera y SHALL omitir la captura manual diaria. Fuente ratificación funcional de gras sintético y alcance mínimo PC-04.

#### Scenario: Jornada de dieciséis bloques

- **WHEN** el horario aplicable es 07:00–23:00
- **THEN** genera 16 bloques, incluido 07:00–08:00 y 22:00–23:00, sin generar fuera de horario. Si la apertura cambia a 06:00 se incluye 06:00–07:00.

#### Scenario: Cruce de medianoche y fecha de inicio

- **WHEN** el horario aplicable abre a las 22:00 y cierra a las 02:00 del día siguiente
- **THEN** se generan cuatro bloques. Los de 22:00–23:00 y 23:00–00:00 se listan el primer día, con fecha final explícita para el segundo tramo. Los de 00:00–01:00 y 01:00–02:00 se listan al día siguiente por arrastre.

#### Scenario: Invariantes de alineación y duración

- **WHEN** se cotejan extremos de los bloques generados y las variantes 07:00–09:30, 07:30–08:30 o 07:00–07:45 como bloque individual
- **THEN** solo aparecen bloques alineados de una hora. Esas variantes nunca se aceptan ni se producen como bloques individuales.

## ADDED Requirements

### Requirement: Restricción semanal individual de cancha

M04 SHALL admitir una limitación por cancha propia versionada, o herencia completa, manteniendo D-05 a D-08 y el control de compromisos sobre el horario efectivo. Vista previa, agenda, condiciones e inicio y confirmación SHALL usar el mismo corte. RF09 como contexto, ampliación OBS-ACE-04.

#### Scenario: Restricción y herencia

- **WHEN** dos canchas heredan 08:00–20:00 y una se limita a 10:00–18:00
- **THEN** solo la segunda pierde los extremos al entrar en vigor y ninguna ofrece bloques fuera del general.

#### Scenario: Conflicto futuro

- **WHEN** una reducción excluye un bloque comprometido
- **THEN** se rechaza con horario_incompatible y detalle y se indica vigencia compatible cuando pueda calcularse.

#### Scenario: Ampliación

- **WHEN** aparecen horas fuera de cobertura válida
- **THEN** no se declaran libres ni se extiende la declaración.

#### Scenario: Trasnoche

- **WHEN** el cierre del domingo invade la apertura del lunes
- **THEN** se rechaza el solapamiento semanal sin cambiar la revisión.

#### Scenario: Restricción más amplia que la semana general
- **WHEN** se prepara un intervalo individual fuera del general
- **THEN** se conservan las horas solicitadas y se advierte la intersección efectiva antes de confirmar.
