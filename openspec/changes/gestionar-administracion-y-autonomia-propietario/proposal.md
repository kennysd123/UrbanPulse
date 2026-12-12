# Proposal

**Estado:** Aprobada para Apply y Verify el 2026-12-11 (`CONSOLIDATED-APPROVAL-APPLY-VERIFY-01`). Las decisiones D-01 a D-12 de [design.md](design.md#2-decisiones-materiales) están aprobadas con las precisiones registradas en [approval.md](approval.md). Sync, Archive, merge y publicación siguen sin autorizar.

## Why

UrbanPulse ya permite que un propietario registre y opere su establecimiento, pero tres dependencias técnicas lo impiden fuera del entorno sembrado:

1. **No existe un camino autorizado para ser propietario ni una cuenta administradora utilizable.** El rol `propietario` y el rol `administrador` solo se asignan con `main.js --aprovisionar` desde la terminal del servidor. El entorno de demostración no contiene ninguna cuenta administradora, así que el panel `/admin` montado en la aplicación oficial no se puede usar.
2. **Un establecimiento nuevo nunca llega a ser reservable sin el operador.** La acreditación técnica OBS01 se emite por establecimiento y solo por CLI. El lanzador la emite únicamente para `huamanga-demo`. Sin ella, CF02 degrada a «Por verificar», M05 no inicia operaciones, el propietario no puede cambiar el horario y el asistente de canchas termina en `validacion_tecnica_pendiente`.
3. **Las modificaciones ordinarias bloquean aunque sean compatibles.** Cualquier compromiso futuro impide cualquier cambio de horario, incluida una ampliación. El editor avanzado de configuración espacial solo acepta propuestas acreditadas por el operador. No existe forma de deshacer una división ni de retirar una cancha.

El objetivo es que el administrador gestione la plataforma desde la aplicación, que un cliente pueda acceder al rol de propietario por un procedimiento autorizado y trazable, y que el propietario realice la gestión habitual sin terminal ni operador, conservando las garantías de reservas, pagos y concurrencia.

## Base y fuentes

- **Base Git verificada:** `main` = `origin/main` = `f7ee11f` (tree `8832a99`), CI de referencia `48790435393`. Rama de trabajo `claude/adm01-administracion-autonomia`.
- **Requisitos aprobados:** HU06/RF08 (propietario gestiona su establecimiento), HU07/RF09 (recursos, horarios y disponibilidad), HU11/RF15 (administrador gestiona establecimientos), ADR-007 (autorización por roles).
- **Specs vigentes:** `identidad-acceso-usuarios`, `identidad-autorizacion-propietario-rf08`, `gestion-operativa-establecimientos`, `gestion-operativa-disponibilidad`, `gestion-operativa-recursos` y sus variantes web.
- **Change abierto relacionado:** `perfeccionar-usabilidad-ux02` (aprobado e implementado, sin Sync ni Archive). Sus deltas modifican requisitos de `gestion-operativa-disponibilidad` y `gestion-operativa-recursos`. Este change modifica dos requisitos que UX02 añade («Declaración operativa del propietario sobre compromisos externos» y «Configuración compuesta de canchas independientes y divisibles») y uno que UX02 modifica («Autoridad operativa de acreditación del piloto HTTPS»), para no ocultar con requisitos añadidos las contradicciones con D-05, D-07 y D-08. Por eso su Sync debe hacerse después del de UX02.

### Contradicción resuelta

`Doc/01-analisis-de-sistema/01-actores.md`, `02-historias-del-usuarios.md` (HU11) y `AGENTS.md` §4 establecían que no existía HU ni RF que atribuyera al administrador la administración de usuarios. El responsable aprobó expresamente su ampliación acotada (D-01/D-02). El Apply incorpora HU15 «Solicitar el rol propietario», HU16 «Administrar cuentas de usuarios», RF21 «Gestionar solicitudes del rol propietario» y RF22 «Gestionar administrativamente cuentas de usuarios», sin renumerar requisitos anteriores. Otros documentos de etapas cerradas conservan frases históricas: se informan en approval.md sin editarlos.

## What Changes

### Conjunto A · Identidad y administración

- **Solicitud del rol propietario (D-02).** Un usuario autenticado sin rol propietario presenta una solicitud con datos mínimos. Queda `pendiente`; el administrador la aprueba o la rechaza con motivo. La aprobación añade el rol `propietario` conservando `cliente`, en una sola transacción, y el permiso es efectivo en la siguiente petición porque M01 resuelve los roles en cada solicitud. Una sola solicitud pendiente por cuenta.
- **Administración mínima de cuentas (D-01, D-03).** El administrador lista, busca por correo, filtra por rol y estado y consulta cuentas, y suspende o reactiva cuentas de cliente o propietario con motivo. La suspensión revoca sesiones y bloquea el acceso, pero no altera reservas, pagos, obligaciones, saldos, titularidades ni establecimientos. Se rechaza temporalmente (`409 operaciones_en_curso`) mientras la cuenta tenga una retención vigente o un intento de pago en curso o incierto. Las cuentas administradoras solo se gestionan por el operador.
- **Cuenta administrativa de demostración (D-10).** `administrador@urbanpulse.test` se crea con el aprovisionamiento oficial de M01: lo ejecuta el sembrador en las bases de demostración nuevas y el comando `npm run aprovisionar` (contraseña por entrada oculta) en las existentes. Ninguna ruta HTTP asigna el rol administrador.
- **Varios roles en una cuenta (D-11).** La autenticación HTTP de Reservas vincula el actor al rol que exige la ruta. Hoy una cuenta `cliente + propietario` recibe siempre `cliente` y la consulta de reservas del propietario responde `ROL_NO_PERMITIDO`.
- **Gestión administrativa de establecimientos (D-04).** La consulta administrativa existente gana búsqueda por nombre y ubicación, filtros por estado de publicación y estado administrativo, y datos del titular (correo). Se añaden la suspensión administrativa reversible, separada del estado de publicación, y las observaciones al propietario. La suspensión se rechaza temporalmente mientras haya retenciones vigentes, intentos de pago en curso o resultados inciertos, y nunca cancela pagos, libera retenciones ni confirma reservas. La retirada existente se conserva.
- **Resumen administrativo** con conteos reales obtenidos de la base.

### Conjunto B · Autonomía operativa

- **Acreditación técnica de ámbito de instancia (D-05).** El operador emite, con su principal del sistema y el mismo rigor de manifiesto que OBS01, una acreditación de la instancia completa (base, esquema, composición, entorno, aislamiento, fuentes y escritores). Se evalúa para cada establecimiento con su procedencia vigente. La acreditación por establecimiento conserva la precedencia y una revocada, vencida o inválida no se suple con la de instancia. Para la disponibilidad pública se exige además la declaración vigente del propietario del periodo. Vigencia máxima: 7 días en demostración y 24 horas en otros entornos. El lanzador oficial la emite en el entorno de demostración, como ya hace con OBS01.
- **Cambio compatible de horario (D-06).** Un cambio de horario se aplica si todas las Reservas confirmadas, retenciones vigentes y compromisos externos posteriores a su vigencia quedan dentro del horario nuevo. Si no, se rechaza con `409 horario_incompatible`, los primeros 20 conflictos (fecha, horas, cancha y tipo, sin datos personales), el total y una vigencia sugerida calculada sobre todos los conflictos. Se conserva la vigencia mínima de mañana.
- **Declaración que no caduca por cambiar el horario (D-07).** La declaración del propietario deja de vincularse a la revisión de horario. Se renueva cuando vence su ventana, cuando cambia la revisión espacial o cuando cambia la procedencia de la ficha. Las declaraciones existentes solo se reutilizan si siguen vigentes, no están revocadas y coinciden en instancia, procedencia y revisión espacial; las franjas que abra un cambio de horario posterior no quedan cubiertas.
- **Reorganización de canchas en la operación compuesta (D-08).** La operación «configuración de canchas» acepta, además de altas, divisiones y activaciones: dividir usando canchas independientes existentes, separar una división conservando la cancha completa o sus partes, y retirar una cancha de la distribución con vigencia inmediata o programada. Las revisiones siguen siendo históricas; los recursos no se borran. Los compromisos del recurso afectado posteriores a la vigencia bloquean o desplazan la vigencia. La disponibilidad se resuelve con la revisión aplicable al periodo de uso, de modo que una salida programada rechaza reservas posteriores a su vigencia aunque el recurso siga activo antes; la desactivación del recurso se materializa de forma idempotente al arrancar y periódicamente.
- El editor avanzado de bajo nivel (`PUT configuracion-espacial`) queda como vía técnica del operador. El propietario ya no lo necesita.

### Conjunto C · Experiencia e integración

- **Panel administrativo** integrado en la aplicación oficial: Inicio, Usuarios, Solicitudes de propietarios y Establecimientos.
- **Mi cuenta:** acción «Quiero ofrecer mi establecimiento» y estado de la solicitud.
- **Panel del propietario:** reorganización de canchas, mensajes de conflicto de horario y estado administrativo u observaciones del establecimiento, en la navegación existente.
- **Contratos:** 11 operaciones HTTP nuevas (método y ruta) y 6 grupos de contratos extendidos (E1–E6), que modifican 8 operaciones existentes: `GET /admin/establecimientos`, `GET /admin/establecimientos/{id}`, `GET` y `PATCH /propietario/establecimientos/{id}`, `PATCH /admin/establecimientos/{id}/estado-publicacion`, `GET` y `POST /propietario/establecimientos/{id}/configuracion-canchas` y `PUT /propietario/establecimientos/{id}/horarios-atencion`. Las 56 operaciones históricas se conservan con su método y ruta; total previsto: 67, todas en el OpenAPI y el Swagger únicos. D-11 corrige la autorización de M05 sin cambiar su contrato.
- **Persistencia SQLite v9 (D-09):** una migración aditiva con cinco tablas nuevas, aplicada por la autoridad de migraciones existente.

### Fuera de alcance

B6 (reservas manuales), registro de pagos presenciales, Socket.IO, solicitudes de evento del Sprint 02, salones, recreos y karaoke, Mercado Pago real o nuevas aplicaciones, cobros reales, perfil editable (DH-UX02-06), transferencia de titularidad, cancelación o reprogramación de reservas (RF13 sigue pendiente), retirada del rol propietario, desistimiento de solicitudes y un flujo de escalado humano para conflictos.

## Capabilities

### New Capabilities

Ninguna. Las capacidades nuevas se añaden a las especificaciones de los módulos que tienen la autoridad, para no crear un noveno módulo funcional.

### Modified Capabilities

- `identidad-acceso-usuarios`: alta del rol propietario por solicitud aprobada, administración mínima de cuentas, cuenta administrativa de demostración y actor según el rol exigido.
- `gestion-operativa-establecimientos`: consulta administrativa con búsqueda, filtros y titular, estado administrativo reversible y observaciones.
- `gestion-operativa-disponibilidad`: cambio compatible de horario, acreditación técnica de instancia y declaración independiente del horario.
- `gestion-operativa-recursos`: reorganización y retirada de canchas en la operación compuesta.
- `identidad-acceso-usuarios-web`: solicitud del rol propietario desde Mi cuenta y administración de cuentas en el panel.
- `gestion-operativa-establecimientos-web`: panel administrativo ADM01.
- `gestion-operativa-recursos-web`: reorganización de canchas sin validación del operador.
- `gestion-operativa-disponibilidad-web`: cambio de horario con conflictos explicados.

## Impact

- **Backend:** M01 (`usuarios`): casos de uso, repositorio y HTTP de solicitudes y administración. M02 (`establecimientos`): consulta administrativa, estado administrativo y observaciones. M04/CF01 (`disponibilidad`): autoridad de instancia, validación compatible de horario y contexto de declaración. M03/CF01: operación compuesta ampliada. M05 (`reservas`): solo la autenticación HTTP por rol exigido y una lectura de retenciones en curso; sin cambios en retención, confirmación ni idempotencia. M08: sin cambios.
- **Persistencia:** SQLite v9. Al cambiar la huella de esquema, se invalidan las acreditaciones técnicas vigentes y el lanzador las vuelve a emitir. La base personal del responsable se migrará solo cuando la arranque desde `main` tras el merge, con copia consistente previa (condición de D-09).
- **Frontend:** panel administrativo, Mi cuenta y panel del propietario en la aplicación raíz. Proxy Vite (lista blanca) y tipos compartidos coordinados por Claude.
- **Documentación normativa:** si se aprueba D-01, el Apply actualiza `01-actores.md`, `02-historias-del-usuarios.md`, `03-requisitos-funcionales.md` y `AGENTS.md` §4 con los identificadores que fije el responsable.
- **Pruebas:** suites focalizadas por conjunto y regresión integrada final con las referencias de `f7ee11f`.

## Ampliación ADM01-E — Fotografías de establecimientos y recursos (12/12/2026)

**Por qué:** las fichas públicas no tienen imágenes y el propietario no puede mostrar su local ni sus canchas o salas; además, la aceptación de ADM01 dejó observaciones pendientes (24.1–24.7), entre ellas que la ficha mostraba siempre «Sin horarios publicados».

**Qué cambia:**

- HU17/RF23: galerías opcionales por establecimiento (10) y por recurso (5) con portada, orden, reemplazo y eliminación; portada en el catálogo, galería en la ficha y en el detalle administrativo.
- ADR-015: imágenes optimizadas en un almacén de objetos (Cloudflare R2 por API S3; local y aislado como alternativas) con metadatos en SQLite (migración v10) y entrega por el backend.
- 12 operaciones nuevas y 3 ampliadas en OpenAPI; proxy Vite ampliado.
- Ficha pública con el horario vigente (24.1) y correcciones de presentación 24.2, 24.3 y 24.7.

**Impacto:** M02 y M03 (capacidad técnica compartida `multimedia`, sin noveno módulo), M04 (lectura del horario vigente para la ficha), frontend de propietario, portal público y panel administrativo. Sin cambios en M05–M08, Redis, RabbitMQ ni pagos.
