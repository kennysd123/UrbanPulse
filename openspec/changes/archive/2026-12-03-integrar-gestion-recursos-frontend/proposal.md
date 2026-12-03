# Proposal: integrar-gestion-recursos-frontend

## 1. Contexto y propósito

Integrar en el frontend del piloto HTTPS la gestión operativa privada de recursos (`UI-P06 V2` a `UI-P09 V2`) sobre el backend M03 ya integrado en `integration/sprint03-m02-m03-r1` (`0856e95475571ad157a64982c20d1b964feff2c4`), preservando la identidad visual de UrbanPulse, la arquitectura modular Feature-Based (ADR-014), el aislamiento de identidad M01, las pantallas M02 y la separación estricta entre los perfiles `https` y `demo`.

## 2. Alcance incluido

- **Capability nueva:** `gestion-operativa-recursos-web`.
- **Pantallas V2 normalizadas al contrato HTTPS:**
  - Entrada permanente en menú lateral (`Recursos` → `/cuenta/recursos` o `/cuenta/establecimientos/:establecimientoId/recursos` cuando existe contexto): resuelve 0 establecimientos (estado vacío + acceso a `Nuevo establecimiento`), 1 establecimiento en colección completa (acceso directo al inventario) o varios establecimientos/páginas (selector paginado de establecimientos propios sin fan-out de inventarios).
  - `UI-P06 V2` (`/cuenta/establecimientos/:establecimientoId/recursos`): Inventario privado paginado por establecimiento autorizado, acceso desde establecimientos propios de M02, selector de establecimiento autorizado (sin fan-out masivo), filtros locales explícitos sobre la página cargada y conteos únicamente cuando la colección esté acreditada como completa.
  - `UI-P07 V2` (`/cuenta/establecimientos/:establecimientoId/recursos/nuevo`): Alta de recurso inicialmente inactivo (`activo: false`) con establecimiento y modalidad derivada (`gras_sintetico`, `karaoke_box`, `salon`, `recreo`) en solo lectura, capacidad referencial opcional y tarifa referencial opcional (`concepto`, `montoCentimos` exacto sin punto flotante, `moneda: "PEN"`, `criterio: "por_hora" | "por_evento" | "por_persona"`).
  - `UI-P08 V2` (`/cuenta/establecimientos/:establecimientoId/recursos/:recursoId/editar`): Edición exclusiva de `nombre`, `capacidadReferencial` y `tarifaReferencial` (con `null` para limpiar opcionales, omitiendo campos sin cambios y bloqueando `PATCH` vacío), establecimiento/modalidad/actividad en solo lectura y diálogo `Cambios sin guardar`.
  - `UI-P09 V2` (`/cuenta/establecimientos/:establecimientoId/recursos/:recursoId`): Detalle individual, enlace a edición y gestión explícita de actividad con advertencia previa obligatoria antes de activar, desactivación restringida en R1 (`409 compromisos_no_acreditados`) para activos y preservación de semántica idempotente en inactivos elegibles.
- **Proxy HTTPS:** Habilitación exacta de las 6 operaciones M03 en `frontend/vite.config.ts` bajo perfil `https`, preservando `apiNotEnabledGuard`, TLS/CA y el perfil `demo` (`/propietario/**`).

## 3. Exclusiones explícitas (fuera de alcance)

- No modificar `backend/`, OpenAPI ni SQLite.
- No habilitar carga o cambio de imágenes de recursos (sin soporte backend M03).
- No habilitar descripciones largas, galerías, indicadores de negocio, reportes ni notificaciones.
- No habilitar eliminación de recursos ni traslado entre establecimientos.
- No habilitar `horarios-atencion`, `bloques`, `revisiones-bloques`, disponibilidad (M04), reservas (M05), solicitudes (M06), servicios (M07) ni pagos (M08).
- No habilitar `RF09-C/D` HTTPS ni proyección pública de recursos en la ficha M02 (`recursos: []` preservado).

## 4. Referencias normativas y de autoridad

- Base común: `integration/sprint03-m02-m03-r1` (`0856e95475571ad157a64982c20d1b964feff2c4`).
- `AGENTS.md`, `SDD.md`, `ADR-014`, `Plan Maestro Modular V2`.
- Capabilities activas: `gestion-operativa-recursos`, `gestion-operativa-establecimientos-web`, `identidad-acceso-usuarios-web`.
- Contratos acreditados: `.ai-context/handoff-m03-recursos-frontend.md`, `.ai-context/openapi-m03-https-registro-habilitado.json` (`80d7aeb9...`) y `.ai-context/openapi-m03-https-registro-deshabilitado.json` (`479df29f...`).
- Referencias visuales V2: `UI-P06-V2-inventario-recursos.png`, `UI-P07-V2-registrar-recurso.png`, `UI-P08-V2-editar-recurso.png`, `UI-P09-V2-detalle-recurso.png` y documentos `05-especificaciones-visuales/M03-*.md`.
