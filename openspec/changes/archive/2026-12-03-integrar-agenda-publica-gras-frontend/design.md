# Design: integrar-agenda-publica-gras-frontend

## Contexto y fuentes contractuales

- **Base común:** `integration/sprint03-m04-r1-r2` (`c9b8dae15a0b388fec9a60a8f481b75a005c8182`, tree `d05780762813a7949d34c1d4874788a031fd9b4c`).
- **Contratos OpenAPI de referencia:** `22` operaciones con autorregistro deshabilitado (`567e895a0edf84e87608f0851dea4f3687e5cfb5814cbdcf91490a7ecde9a43c`) y `23` con autorregistro habilitado (`4a1e4a65592ca4957d68f396e87555cc240d6bd6271b8c77e6af6888f95a7e4b`).
- **Paquete visual:** `UrbanPulse-UIUX-V1-Complemento-M04-R2.zip` (`dbfd8ab8d283cd3b9a258ef7a2d93feaf67fb5a9716c65963acc6e795d2df7b0`), `15` vistas / `31` PNGs reutilizados como estados de interfaz (`UI-C03 V3` y `UI-C04A/D V3`), excluyendo `UI-C04G V3`, el panel Laboratorio y los fixtures del prototipo HTML.

## Observaciones obligatorias OBS-M04-R2-F01 a F07

- **F01:** Reutilizar logotipo, ilustraciones, iconografía (`M02Icon`) y assets originales de UrbanPulse.
- **F02:** Utilizar exclusivamente las tipografías instaladas Plus Jakarta Sans e Inter.
- **F03:** Consumir DTOs reales (`AgendaGrasRespuesta`, `M02RecursoPublico`), sin cadenas temporales ilustrativas, IDs artificiales ni precios/capacidades inventados.
- **F04:** Excluir panel Laboratorio, controles de simulación y fixtures del código productivo.
- **F05:** Cancelar con `AbortController`/`AbortSignal` y descartar por contador de generación cualquier respuesta obsoleta al cambiar cancha o fecha; no mostrar datos de otra cancha o fecha durante la carga.
- **F06:** Separar los estados actuales (`indeterminado` → `Por verificar`, bloques no reservables) de la propuesta futura (`UI-C04G`); no habilitar selección ni botón `Continuar con la reserva`.
- **F07:** Preservar navegación HTTPS, identidad M01, autorregistro deshabilitado por defecto y separación estricta con `demo` (usando `$env:URBANPULSE_PROPIETARIO_PERFIL = 'https'` en build/preview).

## Precisiones técnicas obligatorias OBS-M04-R2-F08 a F13

- **OBS-M04-R2-F08 (Coherencia de contexto):** Verificar que la ficha corresponda al `establecimientoId` de la ruta, que el recurso pertenezca a `establecimiento.recursos` con modalidad `gras_sintetico` y que la respuesta de agenda coincida con `establecimientoId`, `recursoId` y `fecha`; ante discrepancia mostrar estado neutral de cancha inaccesible sin combinar datos de otro establecimiento.
- **OBS-M04-R2-F09 (Fecha civil y navegación URL):** Validar fechas gregorianas reales (incluyendo bisiestos y rechazo de `?fecha=` repetida, vacía o inválida sin enviar petición); usar `Hoy` en `America/Lima` (nunca `toISOString().slice(0, 10)`), soportar `popstate`, recarga, enlaces directos y cambio de cancha conservando fecha, sin horizonte comercial arbitrario.
- **OBS-M04-R2-F10 (Validación runtime DTO):** Validar estrictamente la respuesta contra el esquema OpenAPI cerrado (`AgendaGrasRespuesta`) e invariantes (sin `bloqueId` duplicados, extremos civiles válidos, duración de 60 minutos, orden temporal, coherencia con la jornada consultada incluyendo medianoche/arrastres y correspondencia `estadoConfiguracion`/`bloques`), mostrando error técnico recuperable sin filtrar ni corregir silenciosamente DTOs defectuosos.
- **OBS-M04-R2-F11 (Cambios de visibilidad):** Ficha y agenda son consultas separadas; ante `404` en agenda tras ficha exitosa, limpiar bloques de la selección inaccesible, no revelar el motivo interno y permitir reintentar/recargar ficha o volver al catálogo sin ciclos automáticos indefinidos.
- **OBS-M04-R2-F12 (Actualización y concurrencia):** Combinar `AbortController`/`AbortSignal` y contador de generación para descartar respuestas exitosas o errores obsoletos; impedir doble clic en actualización manual, no mostrar agenda previa como vigente si falla la actualización y mostrar `consultadaEn` solo desde backend.
- **OBS-M04-R2-F13 (Proxy y métodos):** Habilitar exclusivamente `^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/agenda(?:\?.*)?$` en perfil `https`, preservando los 3 endpoints R1, separación `demo`, rechazo de métodos excluidos (`405`, `Allow: GET`, `HEAD` sin cuerpo en backend) y rutas fuera de alcance (`404`).

## Diseño modular, rutas SPA y proxy

- **Fronteras ADR-014 (`check-module-boundaries.mjs`):** Se amplía `frontend/src/modules/disponibilidad/` sin añadir dependencias nuevas ni crear ciclos `Establecimientos ↔ Disponibilidad`. `App.tsx` inyecta `getCourtAgendaUrl={courtAgendaRoute}` en `PublicPlaceDetailPage` (igual que en `PlaceDetailPage` de `demo`).
- **Rutas SPA:**
  - `UI-C03 V3`: `/establecimientos/:establecimientoId` (`PublicPlaceDetailPage` en perfil `https`).
  - `UI-C04 V3`: `/establecimientos/:establecimientoId/recursos/:recursoId?fecha=YYYY-MM-DD` (`CourtAgendaHttpsPage` en perfil `https`; `CourtAgendaPage` se preserva intacta en `demo`).
  - Manejo de query `fecha`: si falta, usa `limaTodayIso()` (`America/Lima`); si tiene formato inválido, muestra estado de fecha inválida con acción para volver a `Hoy` o al establecimiento; al cambiar cancha o fecha actualiza URL (`history.pushState` / `replaceState`) soportando recarga, enlace directo y navegación atrás (`popstate`).
- **Proxy HTTPS (`frontend/vite.config.ts`):** Habilitar únicamente `^/api/v1/canchas/[A-Za-z0-9_-]{1,64}/agenda(?:\?.*)?$` bajo `profile === "https"`, manteniendo los 3 endpoints R1 y el guard `404` para rutas no habilitadas.

## Contrato consumidor y estados

- **Ficha pública (`GET /api/v1/establecimientos/{establecimientoId}`):** Usa `establecimiento.recursos` proyectando solo `recursoId`, `nombre` y `modalidad`; sin fan-out de agendas; diferencia lista vacía (`sin-canchas`) de error técnico (`error-inventario`).
- **Agenda pública (`GET /api/v1/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`):** Valida en runtime la forma cerrada de `AgendaGrasRespuesta` (`establecimientoId`, `recursoId`, `fecha`, `referenciaTemporal === "America/Lima"`, `consultadaEn`, `estadoConfiguracion`, `bloques`).
  - `generada`: renderiza todos los bloques devueltos ordenados con clave `bloqueId`, extremos explícitos `inicio`/`fin` (mostrando fecha cuando hay cruce de medianoche o arrastre de víspera) y etiqueta `Por verificar` para `indeterminado` (mapeando preventivamente `libre`, `reservado`, `bloqueado`, `impedido` como no seleccionables).
  - `cerrada`: jornada sin horarios de atención.
  - `indeterminada`: diferencia `horario_ausente`, `sin_revision_aplicable` y `procedencia_no_acreditada` sin revelar detalles internos de SQLite ni acreditaciones.
  - Errores HTTP: diferencia `400` (fecha/recurso inválido), `404` (`cancha_no_encontrada`), `405` y `503` (`servicio_no_disponible` con reintento manual). Sin polling ni Socket.IO.

## Inventario técnico definitivo (`9` archivos)

1. **Nuevo:** `frontend/src/modules/disponibilidad/types/agendaPublica.https.ts`
2. **Nuevo:** `frontend/src/modules/disponibilidad/api/agendaPublica.https.api.ts`
3. **Nuevo:** `frontend/src/modules/disponibilidad/components/PublicAgendaBlocksGrid.tsx`
4. **Nuevo:** `frontend/src/modules/disponibilidad/pages/CourtAgendaHttpsPage.tsx`
5. **Modificado:** `frontend/src/modules/disponibilidad/index.ts`
6. **Modificado:** `frontend/src/modules/establecimientos/index.ts` *(justificado por ADR-014/`check-module-boundaries.mjs`: exportación pública de `getPublicEstablishmentHttps` y `M02Ficha` para consumo desde `CourtAgendaHttpsPage` sin import privado)*
7. **Modificado:** `frontend/src/modules/establecimientos/pages/PublicPlaceDetailPage.tsx`
8. **Modificado:** `frontend/src/app/App.tsx`
9. **Modificado:** `frontend/vite.config.ts`

## Decisiones pendientes / por ratificar

- Confirmar creación de la capability independiente `consulta-agenda-publica-gras-web`.
- Confirmar reutilización de la ruta `/establecimientos/:establecimientoId/recursos/:recursoId?fecha=YYYY-MM-DD` en perfil `https`.
- Confirmar que la política de exposición pública de `capacidadReferencial` y `tarifaReferencial` continúa diferida fuera de R2.
- Autorizar expresamente `Apply` tras revisar este expediente.
