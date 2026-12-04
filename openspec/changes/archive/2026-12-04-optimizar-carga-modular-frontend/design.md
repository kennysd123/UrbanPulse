# Design: optimizar-carga-modular-frontend (DT-FE-01)

> Revisión focalizada **R1-TechPrecisions**: incorpora `OBS-DT-FE-01` a `OBS-DT-FE-06` preservando la Opción D recomendada en R1.

## Diagnóstico base y umbral efectivo (`OBS-DT-FE-01`)

- **Línea base histórica:** M04-R2 emite un único chunk JS de entrada de `607,279` B (`https`) y `607,278` B (`demo`), `157.42` kB gzip.
- **Criterio efectivo de Vite (`8.4.0`):** `build.chunkSizeWarningLimit` tiene valor por defecto `500` (en kilobytes decimales SI: **`500,000` bytes**, no `512,000` bytes / `500 KiB`), evaluado por `viteReporterPlugin` cuando `warnLargeChunks` está activo (`minify && !lib && consumer === "client"`).
- **Regla inequívoca:** Todo archivo `.js` emitido en `dist/assets/` para ambos perfiles (`https` y `demo`) debe medir `<= 500,000` bytes y generar `0` advertencias de tamaño de chunk, **sin elevar `chunkSizeWarningLimit` ni desactivar advertencias**.

## Estrategia de aislamiento efectivo y fronteras ADR-014 (`OBS-DT-FE-02`)

- **Regla de fronteras (`frontend/scripts/check-module-boundaries.mjs`):** `app/` solo puede importar desde `modules/<modulo>/index.ts` (o `index.tsx`), con `JUSTIFIED_EXCEPTIONS = []`. No se añadirán importaciones profundas ni excepciones en `check-module-boundaries.mjs`.
- **Riesgo de barrels y dependencias estáticas compartidas:** `App.tsx` importa actualmente desde `modules/*/index.ts` tanto constantes de ruta (`loginRoute`, `catalogPath`, `courtAgendaRoute`, etc.) y hooks (`AuthProvider`, `useUserSession`, `useOwnerSession`, `useIdentityIsolation`) como páginas completas. Si un barrel reexporta código estático de entrada junto con páginas pesadas o `CourtAgendaPage` (`socket.io-client`), el árbol estático o `modulepreload` de Vite puede seguir arrastrando chunks diferidos hacia la entrada.
- **Mecanismo de aislamiento efectivo:**
  1. Cargar las páginas de ruta mediante `React.lazy` dentro de `App.tsx` y `OwnerLayout.tsx` respetando los barrels públicos `modules/<modulo>/index.ts`.
  2. Verificar el grafo real de Rolldown/Vite y `<link rel="modulepreload">` emitidos en `dist/index.html`: si la entrada estática sigue alcanzando módulos diferidos por reexportaciones en un barrel, se extraerán wrappers lazy o módulos de constantes/tipos puros internos sin dependencias de UI/realtime (manteniendo la exportación pública en `index.ts` o justificando cada ajuste adicional), preservando `0` violaciones y `0` ciclos.
  3. En `vite.config.ts` (`build.rolldownOptions.output.manualChunks`), aislar `react`/`react-dom` en `vendor-react` y `socket.io-client`/`engine.io-client` en `vendor-realtime`.

## Separación HTTPS y demo (`OBS-DT-FE-05`)

Se distinguen explícitamente cuatro niveles de verificación:
1. **Código emitido por el build (`dist/assets/*.js`):** Evaluar en `App.tsx` y `modules/disponibilidad` la bifurcación en tiempo de compilación mediante `__URBANPULSE_PROFILE__ === "demo"` (ya definido por `vite.config.ts`) para que el dead-code elimination excluya `OwnerLayout` (`demo`) y `CourtAgendaPage` (`socket.io-client`) del conjunto emitido en `https` si no exige cambios excesivos; en caso contrario, garantizar al menos su aislamiento estricto en chunks separados no referenciados desde rutas `https`. No afirmar exclusión del bundle emitido si solo se acredita ausencia de descarga en red.
2. **Código solicitado por el navegador:** Ninguna ruta del perfil `https` solicita `vendor-realtime`, `socket.io-client`, `engine.io-client` ni chunks exclusivos `demo`.
3. **Código evaluado en ejecución:** Ninguna ruta `https` evalúa módulos `demo` ni `socket.io-client`.
4. **Conexiones realtime iniciadas:** `0` conexiones `/socket.io` en `https`; el perfil `demo` conserva intacto su comportamiento realtime previamente acreditado.
- La comprobación no se basará únicamente en el nombre `vendor-realtime`: se inspeccionará el grafo real y la ubicación de `socket.io-client`, `engine.io-client` y sus dependencias transitivas exclusivas en los artefactos emitidos. No se modifica ADR-013.

## Recuperación controlada ante fallo de chunks (`OBS-DT-FE-04`)

- **Por qué un reset simple de `ErrorBoundary` no basta:** `React.lazy(factory)` cachea la promesa rechazada tras un fallo de red; limpiar `hasError` sin recrear la instancia lazy vuelve a lanzar el mismo rechazo.
- **Diseño de `ChunkErrorBoundary.tsx`:**
  1. **Detección selectiva:** Distinguir errores de carga de módulo dinámico/red (`isChunkLoadError(error)`: `ChunkLoadError`, `Failed to fetch dynamically imported module`, `Importing a module script failed`, etc.) de errores de programación no relacionados; estos últimos no se presentan como fallo de red.
  2. **Reintento efectivo y recarga explícita:** El boundary coordina un `retryKey` (recreando el wrapper `React.lazy` en memoria para fallos transitorios) y, cuando el chunk ya no existe en el servidor tras un nuevo despliegue (reintento fallido), ofrece recarga explícita de la URL actual (`window.location.assign(window.location.href)`), documentando cuándo aplica recarga completa. Sin bucles automáticos.
  3. **Layout e identidad:** `PublicLayout` y `PortalShellLayout` permanecen montados fuera de `Suspense` durante `Loading` y `ReadError`. Se preservan `pathname`, `?fecha=YYYY-MM-DD`, sesión activa y `useIdentityIsolation`, sin exponer datos privados de una identidad anterior durante estados de espera o error.
- **Prueba real en navegador (7 pasos):** (1) interceptar/bloquear una solicitud real de chunk dinámico; (2) verificar `ReadError` dentro del layout; (3) restablecer disponibilidad del recurso; (4) ejecutar reintento; (5) verificar navegación recuperada; (6) verificar ausencia de bucles; (7) verificar sesión, identidad y parámetros conservados.

## Medición antes/después y criterios de aceptación (`OBS-DT-FE-03`)

- **Entorno reproducible:** Node `24.22.3`, npm `11.19.1`, mismas dependencias, lockfiles y perfiles (`https` y `demo`).
- **A. Métricas de build (antes y después, `https` y `demo`):** tamaño de `index.js`, listado y bytes de **todos** los chunks `.js` emitidos, chunk máximo (bytes), total JS emitido (bytes, registrándolo aunque aumente por separación), cantidad de chunks, gzip reproducible (indicando método exacto, sin equipararlo a transferencia de un servidor sin compresión) y advertencias de Vite.
- **B. Métricas de navegador (caché fría vs caché caliente, sin duplicar recursos compartidos):** chunks descargados al entrar directamente a `/`, `/establecimientos`, `/establecimientos/:id`, `/establecimientos/:id/recursos/:recId`, `/iniciar-sesion`, `/cuenta/establecimientos`, `/cuenta/disponibilidad`, `/admin`; dependencias de entrada; chunks en `modulepreload`; suma de JS solicitado; solicitudes adicionales en navegación; y recursos reutilizados en caché caliente.
- **Criterios:** reducción efectiva de JS solicitado en carga inicial pública HTTPS (sin porcentaje arbitrario ni exigir un número fijo como 3 chunks); `<= 500,000` bytes por chunk emitido en ambos perfiles; `0` advertencias; `0` violaciones/ciclos ADR-014; preservación integral M01–M04.

## Inventario técnico candidato (ajustable si el grafo lo exige)

El inventario de 5 archivos es **candidato** y no restrictivo si el aislamiento de barrels o wrappers internos requiere ajustes adicionales justificados:
1. **Nuevo:** `frontend/src/shared/components/ChunkErrorBoundary.tsx` (y helper `lazyWithRetry` si se separa para reutilización limpia).
2. **Modificado:** `frontend/src/app/App.tsx`.
3. **Modificado:** `frontend/src/app/layouts/OwnerLayout.tsx`.
4. **Modificado:** `frontend/src/modules/disponibilidad/index.ts` (y wrapper interno si es necesario para aislar `CourtAgendaPage` / `socket.io-client`).
5. **Modificado:** `frontend/vite.config.ts` (`manualChunks` selectivo para `vendor-react` y `vendor-realtime`).
*(Posibles ajustes adicionales justificados en barrels `modules/*/index.ts` si el análisis de árbol estático en Apply detecta arrastre hacia entrada o entre rutas).*

## Base común e integración (`OBS-DT-FE-06`)

- La integración técnica M04-R2 frontend existe localmente en `integration/sprint03-m04-completo` (`HEAD`: `fd8d52f1e2dba018708f41479481b5700922bfd9`, `Tree`: `6900130e89e7590137e5e13fc385d19c557e78ef`), coincidente con la base actual de esta rama antes del cierre documental separado de cuatro documentos de planificación.
- Al disponerse del handoff final de `integration/sprint03-m04-completo`, y antes de `Apply`, se cotejarán `HEAD`, `Tree`, backend, frontend, lockfiles, OpenSpec, planificación, ADR, `vite.config.ts`, proxy y SQLite operativo. Si las diferencias son únicamente de planificación, se registrará que no afectan al diseño técnico. No se ejecutará rebase, merge ni cherry-pick sin autorización.
