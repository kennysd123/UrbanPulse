# Proposal

**Estado:** decisiones DH-UX02-01 a DH-UX02-07 resueltas por el responsable en `COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2` (2026-12-09). Los términos y condiciones de cada decisión están en [approval.md](approval.md). El mandato autoriza Apply tras la validación estricta del expediente. No autoriza Sync, Archive ni push.

## Why

La validación personal del responsable sobre UrbanPulse integrado (base `6981153`) detectó problemas de usabilidad en cuatro áreas: la configuración de canchas, la consulta de horarios y tarifas, las reservas del propietario y Mi cuenta. Se reprodujeron y diagnosticaron. Dos de ellos no son defectos de la interfaz: derivan de requisitos aprobados que impiden el recorrido completo del propietario.

En los establecimientos deportivos de Huamanga predominan los locales con una o varias canchas independientes. La cancha grande divisible es un caso adicional, no la norma. El producto debe permitir al propietario mantener su negocio actualizado desde UrbanPulse, sin terminal ni operador para la configuración habitual.

1. **Configuración espacial (B1).** Las escrituras CF01 exigen una acreditación de cobertura que solo emite un operador del piloto por CLI. UI-P18 R2 prohíbe además la autoacreditación. Crear «Cancha A» o «Cancha B» con la acreditación OBS01 del entorno (`incluirNuevosRecursos: false`) invalida OBS01. Desde ese momento, toda escritura devuelve `409 compromisos_no_acreditados` y toda consulta de condiciones degrada a «Por verificar». Además, cualquier compromiso futuro de cualquier cancha bloquea la configuración espacial completa, aunque el cambio no lo afecte.
2. **Programación diaria (B2).** `GET /api/v1/canchas/{recursoId}/agenda` emite `indeterminado` en todos los bloques. Así lo exige el requisito «Clasificación sustentada y degradación inicial» de `consulta-agenda-publica-gras`. La disponibilidad autoritativa solo se calcula en `condiciones-gras` (CF02), para la selección enviada. De ahí los dos paneles duplicados.
3. **Reservas del propietario (B3).** El listado solo admite `limite` y `cursor`. No permite consultar la agenda de un día, un rango o una cancha.
4. **Mi cuenta (B4).** El principal de sesión no incluye el correo del usuario.

### Reproducción (2026-12-09, base `6981153`)

- **B2.** Las consultas se hicieron con GET, sin efectos sobre la demo del responsable en marcha.
  - `GET /canchas/cancha-demo/agenda` devolvió entre 16 y 17 bloques `indeterminado` para el 9, el 10 y el 11 de diciembre de 2026.
  - Para esos bloques, `condiciones-gras` respondió `Libre`, con S/ 80,00 en la franja diurna y S/ 100,00 en la nocturna.
- **B1.** Se reprodujo en una demo propia con datos sintéticos.
  - `GET configuracion-espacial` devolvió `cobertura: indeterminada`.
  - Las PUT de la división respondieron `409 compromisos_no_acreditados`.
  - `POST recursos` creó las divisiones inactivas.
  - A continuación, `condiciones-gras` de la principal pasó a `Por verificar`.
- **Login.** Hay un conflicto de especificidad CSS que anula el relleno reservado al icono. Se corrige solo en el frontend.
- **HTTPS local.** El certificado autofirmado tiene un SAN y una vigencia correctos, pero Windows no confía en él.

## What Changes

Los cambios se agrupan por bloque cohesivo. B1, B2 y B3 forman un recorrido comercial relacionado. B4 avanza en paralelo, B5 es transversal y B6 se registra como alcance futuro.

### B1 · Gestión de recursos y configuración de canchas

- **DH-UX02-01 (aprobada con condiciones) · Declaración operativa del propietario.** El propietario titular declara sobre los compromisos externos de su establecimiento, para una revisión espacial y una ventana, una de estas tres situaciones:
  - **(A)** No existen compromisos externos pendientes de registrar.
  - **(B)** Existen compromisos externos y están registrados en CF01. El backend comprueba que estén representados.
  - **(C)** La información requiere revisión. No concede cobertura.

  El backend registra la declaración como acreditación CF01 con el origen `declaracion-propietario`. La declaración es trazable: queda registro del declarante, la fecha, la revisión, el contexto, la huella, la ventana, el vencimiento y la revocación. La acreditación técnica OBS01 sigue siendo exclusiva del operador, y la declaración no la sustituye ni la falsifica. La declaración no afirma que el backend pueda verificar la inexistencia de reservas externas no registradas.
- **DH-UX02-02 (aprobada y ampliada) · Operación compuesta y atómica de configuración de canchas.** Un único coordinador SQLite admite canchas independientes y divisibles en dos. La operación realiza, en una sola transacción o en ninguna, estas acciones:
  - revalida la identidad y la titularidad;
  - comprueba la revisión y la idempotencia;
  - crea o reutiliza recursos y unidades físicas;
  - valida las asignaciones;
  - verifica las ocupaciones, las reservas y las retenciones;
  - registra los compromisos externos declarados;
  - registra la nueva revisión espacial y la declaración del propietario;
  - activa los recursos que cumplen los requisitos comerciales.

  Por defecto, una cancha nueva es independiente y la división es opcional y se configura por cancha. Los compromisos futuros solo bloquean el cambio cuando afectan a recursos cuya composición física cambia. Ver el requisito modificado «Revisión espacial protegida e histórica».
- **Estado de configuración de canchas.** Una consulta privada orienta al propietario sobre lo que falta en cada cancha (horario, política comercial, distribución, declaración, activación y validación técnica del entorno) y sobre el siguiente paso.
- **Continuidad de la cobertura.**
  - Ya no invalidan la declaración del propietario: crear recursos sin asignar, registrar o revocar compromisos externos y los cambios de código del piloto.
  - Sí la invalidan legítimamente, con renovación desde la interfaz: cambiar el horario, cambiar la titularidad o la ubicación, o crear una revisión espacial nueva.

### B2 · Disponibilidad, horarios y tarifas

- **DH-UX02-03 (aprobada) · `GET /api/v1/canchas/{recursoId}/horarios-tarifas?fecha=YYYY-MM-DD`.** Es una consulta pública y sin efectos. Resuelve, en un único corte de lectura, todos los bloques que M04 genera para la fecha. Cada bloque se resuelve con la misma fuente CF02 que usa M05 al crear la retención.
  - **Estados:** `libre`, `reservado`, `bloqueado`, `no_disponible` y `por_verificar`.
  - **Atribución:** `reservado` y `bloqueado` solo aparecen con una atribución autoritativa única, y nunca se revelan datos personales.
  - **Datos:** la respuesta incluye la tarifa en céntimos PEN de los bloques libres y las condiciones de pago efectivas.
  - **Selección:** la selección completa, el total, la `condicionesVersion` y la retención de 600 s siguen en `condiciones-gras` y `POST operaciones-gras`.
  - **Agenda:** la agenda vigente conserva su contrato y sus garantías.

### B3 · Agenda operativa y reservas del propietario

- **DH-UX02-04 (aprobada) · Filtros de `GET /api/v1/establecimientos/{id}/reservas-gras`.**
  - **Parámetros nuevos:** `desde` y `hasta` (fechas civiles de Lima, con un rango máximo de 31 días) y `recursoId`.
  - **Medianoche:** se aplica la intersección del intervalo de uso con el rango civil, así que una reserva que cruza medianoche aparece en las dos fechas.
  - **Paginación:** los filtros se aplican antes de paginar, y el cursor se liga al conjunto de filtros.
  - **Se conservan:** la titularidad, el orden, el DTO, el resumen financiero y la consulta sin filtros.
  - **Compromisos externos:** se consultan con la capacidad CF01 existente.

### B4 · Identidad y Mi cuenta

- **DH-UX02-05 (aprobada) · `correo` en el principal de `GET /api/v1/usuarios/sesion`.** También se añade en la respuesta del inicio de sesión. Corresponde exclusivamente al usuario autenticado. No requiere migración.
- **DH-UX02-06 (diferida) · Perfil editable.** No se implementan campos nuevos de nombre o teléfono, fotografía, cambio de contraseña ni migración v9.

### B5 · Estandarización transversal y calidad profesional

- Lo aplica Antigravity en el frontend: formato es-PE, horas de 12 horas, terminología, navegación, accesibilidad y la corrección de los iconos del login. No es normativo: no altera los valores HTTP ni los persistidos.
- **DH-UX02-07 (aprobada la preparación técnica) · HTTPS local de confianza.** Script de CA local exclusiva de desarrollo: certificado hoja con SAN `localhost` y `127.0.0.1`, EKU `serverAuth`, vigencia acotada y clave fuera del repositorio. Incluye huella verificable, renovación y eliminación. No se instala la CA en `CurrentUser\Root`. La instalación requiere una autorización humana específica.
- **Reproducibilidad de `test-m05b`.** Una regla `.gitattributes` focalizada (`eol=lf`) se aplica a los dos archivos con huella contractual. Así se preservan su significado y su huella histórica.

### B6 · Evolución futura: reservas manuales multicanal (no se implementa)

Se registra como requisito candidato futuro en [design.md](design.md#b6--evolución-futura-reservas-manuales-multicanal). Mientras tanto, los compromisos externos CF01 mantienen la ocupación de los canales presencial, teléfono, WhatsApp y otros. No se añaden tablas, endpoints ni formularios especulativos.

## Capabilities

### New Capabilities

- `consulta-horarios-tarifas-gras`: consulta pública unificada de horarios, disponibilidad atribuida y tarifas por bloque (DH-UX02-03).

### Modified Capabilities

- `gestion-operativa-recursos`: operación compuesta de canchas independientes y divisibles, estado de configuración y revisión espacial que preserva los recursos no afectados (DH-UX02-02).
- `gestion-operativa-disponibilidad`: declaración operativa del propietario como fuente de acreditación CF01 del ámbito propio, separada de OBS01 (DH-UX02-01).
- `consulta-reservas-gras`: filtros por fecha de uso y recurso para el propietario (DH-UX02-04). La capability se introduce en el change `confirmar-reservas-gras-ciclo-vida`, aún no sincronizado. Este delta solo añade un requisito y debe sincronizarse después de ese change.
- `identidad-acceso-usuarios`: correo del principal autenticado (DH-UX02-05).
- `redisenio-configuracion-espacial-ui-p18`: sustituye la prohibición de autoacreditación por la declaración trazable del propietario. Conserva la prohibición de acreditar ámbitos ajenos y de falsificar OBS01.
- `confirmacion-consistente` (`FINAL-REMEDIATION-M05-01`): una operación pendiente por cliente; la retención de una Reserva ya confirmada y persistida por M05 deja de contar en `RETENCION_ACTIVA_EXISTENTE`. Sustituye la formulación «Una retención activa por cliente» de DF-A02, con trazabilidad en el delta.

## Impact

- **SQLite:** la v8 es suficiente y no hay migración. La justificación está en [design.md](design.md#sqlite-v8).
- **OpenAPI y Swagger:**
  - rutas nuevas: `configuracion-canchas` (GET y POST), `declaraciones-compromisos` (GET y POST), la revocación de una declaración y `horarios-tarifas`;
  - rutas modificadas: los parámetros de `reservas-gras` del propietario y el esquema `Principal`.
- **M05–M08:** sin cambios de contrato. Se conservan la retención de 600 s, la idempotencia, la confirmación única y el checkout M08 integrado. CF02 informa internamente la atribución del impedimento, sin alterar la versión canónica.
- **OBS01:** sin cambios de semántica. La demo del responsable no se modifica. El sembrador de demostración UX02 emite OBS01 con inclusión explícita de recursos nuevos (`incluirNuevosRecursos: true`), una opción ya prevista en el contrato del operador. Los cambios de composición exigen reacreditar OBS01, como antes.
- **Pendientes sin cerrar:** PC-05, RF13, ADR-012 y las tareas 2.21 y 2.26 de M08.
