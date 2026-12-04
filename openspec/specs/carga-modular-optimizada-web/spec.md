# carga-modular-optimizada-web Specification

## Purpose
Especificación técnica transversal de carga modular diferida efectiva, aislamiento real entre perfiles `https` y `demo`, recuperación controlada ante fallos de chunks y preservación de fronteras modulares ADR-014 en el frontend web de UrbanPulse.

## Requirements

### Requirement: Carga diferida efectiva por rutas y módulos sin violar ADR-014
El frontend de UrbanPulse SHALL cargar de forma diferida (`React.lazy` + `Suspense`) las páginas secundarias, privadas, administrativas y `demo` desde `App.tsx`, `OwnerLayout.tsx` y wrappers modulares cuando corresponda, manteniendo montados los layouts persistentes (`PublicLayout`, `PortalShellLayout`) y preservando las fronteras ADR-014 (`modules/<modulo>/index.ts`, `0` violaciones, `0` ciclos, `0` excepciones nuevas en `check-module-boundaries.mjs`).

#### Scenario: Reducción efectiva de JavaScript solicitado en carga inicial pública HTTPS
- **WHEN** un visitante accede directamente a `/`, `/establecimientos` o `UI-C04` en perfil `https` con caché fría
- **THEN** el navegador descarga únicamente la entrada ligera, dependencias compartidas necesarias y el chunk público correspondiente
- **AND** no descarga chunks exclusivos privados, administrativos ni `demo`, acreditando reducción efectiva de JavaScript solicitado respecto de la línea base sin exigir un número fijo arbitrario de chunks.

#### Scenario: Transición, recarga, navegación de historial e identidad en carga diferida
- **WHEN** el usuario navega hacia una ruta diferida, recarga la página, usa atrás/adelante (`popstate`) o cambia de identidad mientras una ruta privada está cargando
- **THEN** el layout persistente permanece visible durante `Loading`
- **AND** se conservan los parámetros de consulta (`?fecha=YYYY-MM-DD`), la fecha civil `America/Lima`, la sesión autorizada y el aislamiento de identidad (`useIdentityIsolation`) sin exponer datos privados de una identidad anterior.

---

### Requirement: Umbral estricto de 500000 bytes y aislamiento de perfil HTTPS y demo
El empaquetado de Vite `8.4.0` (`vite.config.ts`) SHALL aislar `react`/`react-dom` en `vendor-react` y `socket.io-client`/`engine.io-client` en `vendor-realtime` sin elevar `chunkSizeWarningLimit` ni desactivar advertencias, y SHALL aislar `CourtAgendaPage` y vistas `demo` para que el perfil `https` nunca solicite ni evalúe `socket.io-client` ni dependencias exclusivas de `demo`.

#### Scenario: Todos los chunks JS emitidos en HTTPS y demo respetan 500000 bytes sin advertencias
- **WHEN** se ejecuta `vite build` para los perfiles `https` y `demo` con las mismas dependencias y lockfiles
- **THEN** cada archivo `.js` emitido en `dist/assets/` mide `<= 500,000` bytes (`500` kB decimales en Vite `8.4.0`, distinto de `500` KiB = `512,000` bytes)
- **AND** el build finaliza con `0` advertencias de tamaño de chunk.

#### Scenario: Perfil HTTPS libre de solicitud, evaluación y conexión de socket.io-client y demo conservando realtime
- **WHEN** se inspecciona la composición real del grafo emitido y la ejecución en navegador del perfil `https` y del perfil `demo`
- **THEN** ninguna ruta `https` solicita, evalúa ni abre conexiones `/socket.io` mediante `socket.io-client`, `engine.io-client` o dependencias transitivas exclusivas de `demo`
- **AND** el perfil `demo` conserva su comportamiento realtime previamente acreditado.

---

### Requirement: Recuperación controlada ante fallos de carga de chunks dinámicos
El frontend SHALL envolver los límites `Suspense` de rutas diferidas con `ChunkErrorBoundary`, diferenciando fallos de carga de chunks/red de errores de programación no relacionados, reutilizando `Loading` y `ReadError` dentro del layout activo, evitando bucles automáticos y sin exponer datos privados previos.

#### Scenario: Fallo real de red al descargar un chunk dinámico y reintento recuperado
- **WHEN** se intercepta o bloquea la solicitud de un chunk dinámico en navegador y luego se restablece su disponibilidad antes de activar el reintento
- **THEN** `ChunkErrorBoundary` muestra `ReadError` dentro del layout activo sin perder URL ni contexto autorizado
- **AND** al pulsar la acción de reintento recrea la importación controlada (o ejecuta recarga explícita de la URL actual cuando el chunk sea obsoleto tras un despliegue), recuperando la navegación sin bucles automáticos.
