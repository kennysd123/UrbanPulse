# Design

## Context

El calendario P12 (`OwnerCalendar.tsx`) consume `GET /api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion` y `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/bloques?fecha=YYYY-MM-DD`. El backend integrado (`http://127.0.0.1:30218/openapi.json`) publica `POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques` (`registrarRevisionBloquesCanchaDemo`) bajo `bearerPropietarioDemo`.

## Goals / Non-Goals

- **Goals:** Integrar la edición completa de bloques dentro de `OwnerCalendar.tsx` reutilizando UrbanPulse V1, validar entrada civil `America/Lima`, prevenir doble envío y respuestas obsoletas, manejar `201`/`200`/`409`/`503`/`401`/`403`/`404` conservando el borrador ante errores recuperables, y resolver `UI-OBS-01` y `UI-OBS-02`.
- **Non-Goals:** No modificar `backend/`, no crear una pantalla separada si la ampliación de P12 basta, no habilitar alta inicial cuando la configuración es indeterminada ni eliminación completa (conjunto vacío), no implementar Socket.IO, UI-C04, reservas ni pagos.

## Decisions

### 1. Propuesta visual y flujo en P12 (`OwnerCalendar.tsx`)
- Conservar la barra superior (establecimiento, cancha propia, fecha civil `America/Lima`, `Hoy`, `Cambiar establecimiento`), el selector mensual de fecha y el panel lateral de `Horarios de atención`.
- En el panel de detalle `Bloques configurados · YYYY-MM-DD`:
  - Modo lectura (por defecto): muestra `Configuración registrada`, `Revisión: <id>`, referencia `America/Lima`, lista de bloques (con badge `Bloque nocturno` cuando `fin.fecha !== inicio.fecha`) y el botón **`Editar bloques`** cuando se cumplen las condiciones acreditables.
  - Modo edición (inline en el mismo panel, responsive en escritorio y móvil):
    - Banner de contexto con `fecha`, `revisionEsperada` (`revisionConfiguracion`) y advertencia de cambios sin guardar.
    - Lista editable de filas de bloque: `inicio.hora` (`HH:mm`, `inicio.fecha` fija a `fecha`), `fin.fecha` (`YYYY-MM-DD`, por defecto `fecha` o `fecha + 1` para nocturnos), `fin.hora` (`HH:mm`), indicador `Bloque nocturno` y botón `Retirar`.
    - Botón `+ Agregar bloque` (agrega un bloque editable con duración variable).
    - **Resumen de cambios** (altas, retiros y modificaciones respecto a la revisión leída) y casilla/paso de **confirmación explícita antes del envío**.
    - Acciones: `Guardar nueva revisión` y `Cancelar edición` (con confirmación si hay cambios sin guardar).

### 2. Elegibilidad, disponibilidad del contrato y limitación documentada
- **Detección OpenAPI (`OwnerPanel.tsx`):** Comprobar `paths["/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques"]?.post?.responses?.["201"]` en `/openapi.json`, diferenciando estado `loading`/`error` de operación no publicada.
- **Condiciones acreditables en frontend para habilitar `Editar bloques`:**
  - Cancha propia seleccionada, `activo === true`, `modalidad === "gras_sintetico" || modalidad === "cancha"`.
  - `estadoConfiguracion === "registrada"` con `revisionConfiguracion` no vacía y `bloques.length > 0` (sin alta inicial ni eliminación completa del conjunto).
- **Limitación documentada sobre establecimiento publicado:** Los endpoints privados RF08 solo listan borradores propios y no exponen un estado de publicación del establecimiento consultado en RF09. Por tanto, el frontend no puede acreditar por sí solo si el establecimiento está publicado sin inventar consultas o estados; muestra aviso informativo y delega en el backend la decisión definitiva de elegibilidad (`409 recurso_no_elegible`).

### 3. Validaciones frontend (`America/Lima`, sin UTC)
Antes de habilitar/enviar `POST`:
- `fecha` civil válida (`YYYY-MM-DD`), todas las horas con formato `HH:mm` (`00:00`–`23:59`).
- Cada `inicio.fecha === fecha` (perteneciente a la fecha configurada) y `fin.fecha` explícita (`YYYY-MM-DD`).
- `fin` estrictamente posterior a `inicio` (comparación lexicográfica/numérica de fecha+hora civil, sin conversión UTC).
- Conjunto no vacío (`bloques.length >= 1`).
- Sin bloques duplicados (`inicio` y `fin` idénticos) ni solapamientos internos (ordenando por inicio: `siguiente.inicio < anterior.fin` es rechazo; `siguiente.inicio === anterior.fin` es adyacencia permitida).
- Duración variable libre (sin máximo artificial). Aviso explícito de que validar en frontend no acredita ausencia de compromisos ni arrastres externos.

### 4. Manejo de respuestas, concurrencia y sesión
- **Bloqueo de doble envío y secuencia:** `AbortController` + `inFlight` + verificación de secuencia/generación de sesión para descartar respuestas obsoletas.
- **`201` (`cambioAplicado: true`):** Mostrar confirmación con la nueva `revisionConfiguracion`, salir del modo edición, releer `GET .../bloques?fecha=YYYY-MM-DD` y actualizar los bloques visibles.
- **`200` (`cambioAplicado: false`):** Informar que no hubo modificación efectiva y mantener coherencia con la lectura vigente.
- **`409 revision_desactualizada`:** Conservar el borrador en memoria, releer `GET .../bloques`, mostrar comparación lado a lado entre la configuración nueva del servidor y el borrador local, y exigir revisión explícita del propietario (sin reenvío automático ni sustitución silenciosa de `revisionEsperada`).
- **Otros `409` (`compromiso_pertinente`, `cobertura_insuficiente`, `recurso_no_elegible`, `revision_no_determinable`, `solapamiento_configuracion`, `fuente_incoherente`):** Conservar el borrador y mostrar el motivo contractual correspondiente sin afirmar guardado.
- **`503` / timeout / error de red:** Conservar el borrador, informar resultado incierto y exigir releer `GET .../bloques` antes de reintentar.
- **`401` / `403` / `404`:** Reutilizar `PrivateError` / `session.expired()` sin exponer datos ajenos. Al cambiar credencial (`session.generation`), todo estado y borrador en memoria se descarta automáticamente.

### 5. Proxy, archivos candidatos y ajustes visuales
- **`frontend/vite.config.ts`:** Ampliar explícitamente `/recursos/[A-Za-z0-9_-]{1,64}` para admitir `/revisiones-bloques` (sin abrir rutas no autorizadas).
- **`frontend/src/api/owner.ts`:** Agregar `revisionBlocksApiPath` y tipos `OwnerBlocksRevisionInput`, `OwnerBlocksRevisionResponse`.
- **`frontend/src/pages/OwnerPanel.tsx`:** Detectar `canEditBlocks` desde `/openapi.json` y pasarlo a `OwnerCalendarPage`.
- **`frontend/src/pages/OwnerCalendar.tsx` (y helper opcional de validación/comparación si reduce complejidad):** Implementar editor RF09-D.
- **`frontend/src/pages/owner.css`:** Estilos del editor responsive, comparador de conflicto `409`, **`UI-OBS-01`** (evitar recorte derecho de `.owner-access` a `1280×800` asegurando ancho/padding dentro de `.owner-main`) y **`UI-OBS-02`** (`white-space: nowrap` en `.status-badge` y `.draft-badge` para evitar salto de línea en `Activo`, `Inactivo` y `Revisión: r1`).

## Risks / Trade-offs

- La demo estable `5180 → 30218` no debe alterarse durante Apply; todas las pruebas de escritura se ejecutarán en `5181` contra una instancia backend y SQLite sintética independientes sembradas con el escenario RF09-D (`demo-est-cancha-01` / `demo-rec-cancha-01-a`, `2026-12-10`, revisión `r1` y fuente sintética vigente).
