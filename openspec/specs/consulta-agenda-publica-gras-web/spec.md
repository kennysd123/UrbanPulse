# Consulta pública de agenda de gras web (M04 Gras R2)

## Purpose

Permitir al visitante o cliente en el perfil HTTPS consultar las canchas activas desde la ficha pública del establecimiento (`UI-C03 V3`) y revisar su agenda diaria de bloques de 60 minutos en `America/Lima` (`UI-C04 V3`) mediante `GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`, sin exigir sesión ni habilitar reservas, preservando el perfil `demo`, las observaciones `OBS-M04-R2-F01` a `OBS-M04-R2-F13` y la aprobación visual humana `12/12` otorgada el `2026-12-03`.

## Requirements

### Requirement: Sección Nuestras canchas en ficha pública de establecimiento

La ficha pública HTTPS (`/establecimientos/:establecimientoId`, `UI-C03 V3`) SHALL consumir `GET /api/v1/establecimientos/{establecimientoId}` y mostrar la sección **Nuestras canchas** para establecimientos de categoría `cancha` proyectando únicamente `recursoId`, `nombre` y `modalidad` de `establecimiento.recursos`, con la acción **Consultar horarios** hacia `/establecimientos/:establecimientoId/recursos/:recursoId`. SHALL omitir capacidad, tarifa, precio u ocupación ficticia, evitar fan-out de agendas, diferenciar inventario vacío de error técnico y preservar la ficha M02 para el resto de modalidades. Fuente: `consulta-agenda-publica-gras`, `OBS-M04-R2-F01/F03/F07`.

#### Scenario: Ficha de cancha con recursos, sin recursos o con error de carga

- **WHEN** un usuario consulta la ficha pública de un establecimiento de categoría `cancha` con canchas activas, sin canchas elegibles o ante error de red/servidor
- **THEN** la interfaz muestra respectivamente las tarjetas con **Consultar horarios**, el estado vacío sin canchas o la alerta de error técnico con reintento manual, sin emitir llamadas previas a `/agenda`.

### Requirement: Consulta pública de agenda diaria por cancha y fecha civil

La interfaz `/establecimientos/:establecimientoId/recursos/:recursoId` (`UI-C04 V3`) en perfil `https` SHALL funcionar sin sesión obligatoria, validar en runtime la respuesta cerrada de `GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD` (con `referenciaTemporal === "America/Lima"` y coherencia de `establecimientoId`, `recursoId` y `fecha`), permitir seleccionar cancha del establecimiento y fecha civil (por defecto `Hoy` en `America/Lima`), actualizar manualmente y soportar recarga, enlace directo y navegación atrás sin polling ni Socket.IO. Fuente: `consulta-agenda-publica-gras`, `OBS-M04-R2-F03/F04/F07/F08/F09/F10`.

#### Scenario: Consulta sin sesión, navegación directa y actualización manual

- **WHEN** un visitante abre directamente `/establecimientos/:establecimientoId/recursos/:recursoId?fecha=YYYY-MM-DD`, cambia la fecha o cancha, o pulsa **Actualizar horarios**
- **THEN** la interfaz sincroniza la URL, consulta el endpoint público sin exigir cookie de sesión y muestra los datos devueltos por el backend para la selección vigente.

### Requirement: Estados de configuración, bloques no reservables y neutralidad informativa

Para `estadoConfiguracion === "generada"`, `UI-C04 V3` SHALL mostrar la totalidad de los bloques devueltos por el servidor usando `bloqueId` como clave estable, con `inicio` y `fin` explícitos (indicando cruce de medianoche o arrastre desde la víspera) y etiqueta `Por verificar` para `estadoDisponibilidad === "indeterminado"`, manteniendo todos los bloques como no reservables y sin habilitar **Continuar con la reserva**. Para `cerrada` SHALL indicar jornada sin horarios de atención; para `indeterminada` SHALL diferenciar `horario_ausente`, `sin_revision_aplicable` y `procedencia_no_acreditada` sin exponer detalles internos de SQLite o acreditaciones. Fuente: `consulta-agenda-publica-gras`, `OBS-M04-R2-F03/F06`.

#### Scenario: Jornada generada, cerrada e indeterminada sin reservas habilitadas

- **WHEN** el backend responde `generada` (p. ej. 16 o 17 bloques, intervalos disjuntos o arrastre nocturno), `cerrada` o `indeterminada` (`horario_ausente`, `sin_revision_aplicable`, `procedencia_no_acreditada`)
- **THEN** la vista renderiza exactamente los bloques o el estado correspondiente sin generar bloques ni rellenar huecos localmente, manteniendo deshabilitada cualquier acción de reserva.

### Requirement: Concurrencia de solicitudes, errores HTTP, proxy HTTPS y separación demo

`UI-C04 V3` SHALL cancelar mediante `AbortController`/`AbortSignal` y descartar por generación de solicitud cualquier respuesta obsoleta al cambiar rápido de cancha o fecha sin exhibir datos de otra selección durante la carga, diferenciar `400`, `404`, `405` y `503` (y DTO inesperado), habilitar en `vite.config.ts` únicamente `^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/agenda(?:\?.*)?$` bajo el perfil `https` (`$env:URBANPULSE_PROPIETARIO_PERFIL = 'https'`), y preservar intactos `UI-P12A/B/C` y el comportamiento histórico del perfil `demo` sin crear ciclos entre `establecimientos` y `disponibilidad`. Fuente: `ADR-014`, `OBS-M04-R2-F05/F07/F11/F12/F13`.

#### Scenario: Cambio rápido de cancha/fecha, errores contractuales y separación de perfiles

- **WHEN** el usuario cambia rápidamente de cancha o fecha, ingresa una fecha inválida o recibe `400`/`404`/`503`, o se compilan los perfiles `https` y `demo`
- **THEN** solo la última solicitud vigente actualiza la vista, los errores contractuales se muestran diferenciados con recuperación manual, y el perfil `demo` mantiene su agenda histórica sin fallback desde `https`.
