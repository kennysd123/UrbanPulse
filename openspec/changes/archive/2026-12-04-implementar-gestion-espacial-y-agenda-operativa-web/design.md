# Design: implementar-gestion-espacial-y-agenda-operativa-web (FE-CF01)

## 1. Evaluación de capabilities y ubicación modular (`ADR-014`)
- Se reutilizan `gestion-operativa-recursos-web` (`UI-P18`) y `gestion-operativa-disponibilidad-web` (`UI-P16`) en lugar de crear capabilities nuevas, evitando fragmentación y respetando el grafo permitido en `check-module-boundaries.mjs`:
  - `recursos` depende únicamente de `establecimientos` y `usuarios`: aloja **UI-P18** (cliente API `espacio.https.api.ts`, tipos `espacio.https.ts`, componente de representación visual `SpatialLayoutDiagram.tsx`, páginas `OwnerSpatialEntryPage.tsx` y `OwnerSpatialConfigHttpsPage.tsx` exportadas con `React.lazy` desde `modules/recursos/index.ts`).
  - `disponibilidad` depende de `establecimientos`, `recursos` y `usuarios`: aloja **UI-P16** (cliente API `ocupaciones.https.api.ts`, tipos `ocupaciones.https.ts`, páginas `OwnerOccupationsEntryPage.tsx` y `OwnerOccupationsHttpsPage.tsx` exportadas con `React.lazy` desde `modules/disponibilidad/index.ts`, pudiendo consultar `getSpatialConfigurationHttps` desde `modules/recursos` para la vista multicancha opcional sin violar fronteras ni crear ciclos).
- **Carga diferida (`DT-FE-01`):** Las páginas nuevas se exponen mediante `React.lazy` en los barriles públicos y se montan dentro de `PortalShellLayout` + `ChunkErrorBoundary`, preservando chunks `<= 500,000` bytes y aislamiento respecto de `demo`.

## 2. Rutas frontend propuestas y navegación
- `/cuenta/espacio` → `OwnerSpatialEntryPage` (selector de establecimiento propio con `EstablishmentSelector`).
- `/cuenta/establecimientos/:establecimientoId/espacio` → `OwnerSpatialConfigHttpsPage` (**UI-P18**).
- `/cuenta/ocupaciones` → `OwnerOccupationsEntryPage` (selector de establecimiento propio).
- `/cuenta/establecimientos/:establecimientoId/ocupaciones` → `OwnerOccupationsHttpsPage` (**UI-P16**).
- En `App.tsx`, `PortalShellLayout` añade dos ítems en el menú lateral del propietario: **Configuración espacial** y **Agenda operativa**, verificando accesibilidad en desktop (`1440`), tablet (`768`) y mobile (`390`) incluso cuando el menú lateral se desplaza horizontalmente.

## 3. Contratos CF01 consumidos (`/api/v1/propietario/establecimientos/{establecimientoId}`)
Todas las rutas usan sesión HTTPS M01 (cookie `HttpOnly` + `credentials: "include"`), rol `propietario` y titularidad verificada por backend (el rol `administrador` no habilita escrituras `CF01`; no enviar identidad/roles en cabeceras o DTOs):
- **P18 `GET /configuracion-espacial?fechaHora=...`:** devuelve `200` con `unidades`, `asignaciones`, `revision` (aplicable a `fechaHora`, `null` si aún no aplica composición), `revisionUltima`, `vigenteDesde` (UTC ISO), `historial` y `cobertura` (`acreditada` | `indeterminada`).
- **P18 `PUT /configuracion-espacial`:** headers `Origin` + `Idempotency-Key`; cuerpo `{ vigenciaDesde, revisionEsperada, altasUnidades, asignaciones: [{ recursoId, unidades }] }`. Devuelve `201` (alta inicial) o `200` (nueva revisión) con IDs opacos estables asignados por el servidor a `altasUnidades`. Requiere acreditación operativa previa del operador (`app-acreditaciones-m04.js emitir-cf01`); el propietario no puede autoacreditarse. Si falta acreditación (`409` / `cobertura: indeterminada`), la UI explica explícitamente que la propuesta requiere acreditación operativa externa antes de poder aplicarse.
- **P16 `GET /ocupaciones?desde=...&hasta=...&zona=America/Lima&recursoId=...&tipo=...&cursor=...&limite=...`:** devuelve `200` con `periodo`, `cobertura`, `ocupaciones` (cada fila con `ocupacionId`, `revision`, `revisionEspacial`, `recursoId`, `tipo`, `periodo`, `estado` (`vigente` | `revocada`), `efectivaEn` UTC ISO, `esRevisionActual`) y `cursorSiguiente`.
- **P16 `POST /ocupaciones`:** headers `Origin` + `Idempotency-Key`; cuerpo `{ tipo, recursoId, periodo: { inicio, fin, zona: "America/Lima" }, revisionEspacialEsperada, categoria|canal, motivo? }`. Restricciones: `mantenimiento`, `limpieza`, `reparacion`, `cierre_temporal`, `otra` (`otra` requiere `motivo`). Externos: `presencial`, `telefono`, `whatsapp`, `otro` (`otro` requiere `motivo`). Campos no aplicables omitidos.
- **P16 `PATCH /ocupaciones/{ocupacionId}`:** headers `Origin` + `Idempotency-Key`; cuerpo `{ revisionEsperada, recursoId, periodo, revisionEspacialEsperada, categoria|canal, motivo }` (corrección prospectiva obligatoria con motivo; conserva la clase/tipo).
- **P16 `POST /ocupaciones/{ocupacionId}/revocacion`:** headers `Origin` + `Idempotency-Key`; cuerpo `{ revisionEsperada, motivo }` -> devuelve `200` con nueva revisión `revocada` y `efectivaEn`, preservando revisiones anteriores.
- **Proxy `frontend/vite.config.ts`:** añadir bajo `profile === "https"` las rutas proxy `^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/configuracion-espacial(?:\\?.*)?$` y `^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/ocupaciones(?:/[A-Za-z0-9_-]{1,64}(?:/revocacion)?)?(?:\\?.*)?$`.

## 4. Estados, idempotencia, aislamiento e identidad
- **Idempotencia y recuperación controlada:**
  - Cada intento de mutación crea un `Idempotency-Key` (`[A-Za-z0-9_-]{1,64}`) y guarda en memoria de operación el par `{ idempotencyKey, canonicalPayload }`.
  - Ante `503` (`contencion_temporal` u otro fallo técnico), timeout o error de red: **conserva exactamente la misma `Idempotency-Key` y el mismo DTO**, ofreciendo botón explícito **Reintentar misma operación** sin generar otra solicitud distinta automáticamente.
  - Ante `409 revision_desactualizada`: recarga `GET`, muestra el conflicto y cambios actuales al usuario, limpia la clave anterior y genera una **nueva** `Idempotency-Key` únicamente cuando el usuario confirma una nueva solicitud.
  - Manejo diferenciado de códigos HTTP `400` (entrada inválida), `401` (sesión expirada -> reautenticación), `403` (sin permiso/origen inválido), `404` (fuera de ámbito), `409` (`revision_desactualizada`, `vigencia_invalida`, `compromisos_no_acreditados`, `ocupacion_incompatible`, `clave_idempotencia_reutilizada`, `establecimiento_retirado`, `modalidad_incompatible`), `413`, `415` y `503`.
- **Aislamiento de contexto (`useIdentityIsolation`):** Al cambiar de sesión o de `establecimientoId`, se limpian inmediatamente estados previos, claves de idempotencia pendientes y borradores en vuelo, descartando respuestas asíncronas tardías de peticiones anteriores.
- **Semántica operativa estricta:**
  - El diagrama espacial en `UI-P18` (modos independiente, divisible y mixto) es exclusivamente visual y no declara disponibilidad.
  - `UI-P16` usa precisión de segundos en `America/Lima` (`YYYY-MM-DDTHH:mm:ss`), distingue `esRevisionActual` del historial, nunca presenta una lista vacía como disponibilidad libre, nunca muestra `libre`/`reservado`/`retenido` sin autoridad backend ni confunde compromisos externos con reservas confirmadas de UrbanPulse.
  - La vista multicancha en `UI-P16` se ofrece como vista complementaria basada únicamente en `GET /configuracion-espacial` + `GET /ocupaciones` sin inventar endpoints ni inferir incompatibilidades si la cobertura es `indeterminada`.

## 5. Ajustes visuales trasladados desde M05-R2 y plan de pruebas
- Usar `@fontsource-variable/inter` y `@fontsource-variable/plus-jakarta-sans` ya presentes en `frontend/`.
- Mantener la foto limpia sin marca de agua (no copiar la imagen watermarked del prototipo) y asegurar `favicon.ico` sin `404`.
- **Matriz de verificación planificada:**
  1. Estático y modular: `npm run typecheck`, `npm run check:boundaries` (`0` violaciones, `0` ciclos), `npm run build` (`https` y `demo` `<= 500,000` B por chunk, `0` advertencias), `openspec validate --all --strict --no-interactive`, `check-sdd.ps1`.
  2. Unitarias/estado: lógica de `Idempotency-Key` (conservación ante `503`/timeout, renovación tras `409 revision_desactualizada`), formateo `America/Lima` con segundos, descarte ante cambio de identidad/establecimiento.
  3. Navegador real (`Chrome` + `CDP`, `1440` / `768` / `390` px) contra backend HTTPS real + SQLite sintética v5 + acreditación vía `app-acreditaciones-m04.js` (`emitir-cf01` / `revocar-cf01`):
     - `UI-P18`: consulta inicial (`revision: null`), alta con `altasUnidades`, revisión aplicable vs `revisionUltima`, historial, `409` sin acreditación/compromisos, cambio `independiente`/`divisible`/`mixta`.
     - `UI-P16`: filtros recurso/tipo/periodo, paginación por cursor, alta restricción/externo, corrección prospectiva (`PATCH`), revocación (`POST .../revocacion`), vista multicancha con cobertura acreditada vs `indeterminada`, replay `503` con misma clave, `409 revision_desactualizada`.
     - Visual/a11y: fuentes reales (`Plus Jakarta Sans` e `Inter`), `0` overflow horizontal en `1440`/`768`/`390`, accesibilidad de navegación lateral en mobile/tablet, `0` errores de consola/red no provocados.

## 6. Inventario de archivos previstos (`11` archivos)
1. **Modificado:** `frontend/vite.config.ts` (proxy HTTPS para `configuracion-espacial` y `ocupaciones`).
2. **Modificado:** `frontend/src/app/App.tsx` (rutas `/cuenta/espacio`, `/cuenta/establecimientos/:id/espacio`, `/cuenta/ocupaciones`, `/cuenta/establecimientos/:id/ocupaciones` y enlaces en `PortalShellLayout`).
3. **Nuevo:** `frontend/src/modules/recursos/types/espacio.https.ts`.
4. **Nuevo:** `frontend/src/modules/recursos/api/espacio.https.api.ts`.
5. **Nuevo:** `frontend/src/modules/recursos/components/SpatialLayoutDiagram.tsx`.
6. **Nuevo:** `frontend/src/modules/recursos/pages/OwnerSpatialEntryPage.tsx`.
7. **Nuevo:** `frontend/src/modules/recursos/pages/OwnerSpatialConfigHttpsPage.tsx`.
8. **Modificado:** `frontend/src/modules/recursos/index.ts` (exportación lazy de P18 + API pública para `disponibilidad`).
9. **Nuevo:** `frontend/src/modules/disponibilidad/types/ocupaciones.https.ts`.
10. **Nuevo:** `frontend/src/modules/disponibilidad/api/ocupaciones.https.api.ts`.
11. **Nuevo:** `frontend/src/modules/disponibilidad/pages/OwnerOccupationsEntryPage.tsx`, `frontend/src/modules/disponibilidad/pages/OwnerOccupationsHttpsPage.tsx` y **Modificado:** `frontend/src/modules/disponibilidad/index.ts`. *(Total: `13` archivos si se separan Entry y Page de P16, ajustables en Apply conservando fronteras ADR-014).*

## 7. Decisiones abiertas o dependientes
- No se habilitan reservas, retenciones ni pagos (`M05` / `M08` permanecen fuera de alcance).
- `M04-R2` conserva su agenda pública informativa (`Por verificar`).
- La acreditación de propuestas `P18` en entorno operativo requiere intervención del operador autorizado (`emitir-cf01`), nunca autoacreditación desde la UI.
