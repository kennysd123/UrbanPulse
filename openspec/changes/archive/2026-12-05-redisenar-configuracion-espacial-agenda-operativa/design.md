# Design

## Context

El frontend privado del propietario en perfil HTTPS ya implementa los flujos funcionales completos de **UI-P18** (`frontend/src/modules/recursos/pages/OwnerSpatialConfigHttpsPage.tsx`, `frontend/src/modules/recursos/components/SpatialLayoutDiagram.tsx`) y **UI-P16** (`frontend/src/modules/disponibilidad/pages/OwnerOccupationsHttpsPage.tsx`) bajo `PortalShellLayout` y los estilos base de `m02.css` y `styles.css`. Los contratos CF01 (`espacio.https.ts`, `ocupaciones.https.ts`), la idempotencia (`shared/api/idempotency.ts`), el aislamiento de identidad (`useIdentityIsolation`) y las fronteras modulares (`frontend/scripts/check-module-boundaries.mjs`) están vigentes y acreditados en la rama `integration/urbanpulse-funcional`.

Ver motivación y alcance funcional en `proposal.md`.

## Goals / Non-Goals

**Goals:**
- Transformar UI-P18 y UI-P16 hacia la dirección visual de `referencias/UI-P18-propuesta.png`, `referencias/UI-P16-propuesta.png` y `GUIA-VISUAL.md` usando componentes React/TypeScript reales conectados a los endpoints CF01 existentes.
- Sustituir la captura manual de texto ISO crudo por selectores amigables de fecha y hora manteniendo exactamente la precisión de segundos (`YYYY-MM-DDTHH:mm:ss`) en zona `America/Lima`.
- Incorporar un diagrama esquemático interactivo por categoría en UI-P18 y un timeline proporcional diario/multirrecurso en UI-P16 con cálculos deterministas y testeables.
- Garantizar accesibilidad (WCAG AA en contraste, teclado, foco visible, doble codificación color + texto + icono) y diseño responsivo (`1440x900` y `390x844`) sin desbordamiento horizontal de página.

**Non-Goals:**
- Modificar backend, OpenAPI (`/openapi.json`), esquema SQLite, acreditación OBS01, titularidad o roles.
- Instalar librerías nuevas de UI, iconos, calendarios o datepickers en `frontend/package.json`.
- Implementar drag-and-drop de escrituras en UI-P16 (no existe contrato separado y las escrituras requieren `revisionEspacialEsperada`, motivo e idempotencia explícita).
- Habilitar reservas, pagos reales, laboratorio OAuth o flujo de incorporación de propietarios.
- Inferir dimensiones físicas en metros o disponibilidad libre a partir de espacios vacíos.

## Decisions

### 1. Composición en dos columnas y reutilización de tokens
- **Decisión**: Estructurar UI-P18 y UI-P16 con cuadrículas CSS de dos columnas en escritorio (`>= 960px`) y apilamiento vertical en pantallas estrechas, reutilizando las variables CSS existentes (`--m02-violet`, `--m02-violet-deep`, `--m02-lavender`, `--m02-glass-bg`, `--m02-glass-border`, `--m02-ink`, `--m02-muted`) y los tokens de `styles.css`. Solo se ajustará el ancho máximo del contenedor de contenido en `m02.css` si la regla actual restringe el panel a una columna estrecha, preservando intactos el logotipo original y el shell global.
- **Alternativas consideradas**: Modificar `PortalShellLayout.tsx` globalmente o migrar estilos a clases nuevas incompatibles con M02. Descartado para evitar regresiones en otras pantallas del propietario y administrador.

### 2. Selectores amigables de fecha y hora (`America/Lima`, precisión de segundos)
- **Decisión**: Implementar un componente/utilidad pura sin dependencias externas que combine `<input type="date">` y `<input type="time" step="1">` (con fallback/validación explícita) sincronizado con el formato canónico `YYYY-MM-DDTHH:mm:ss` exigido por `isValidCivilSecondIso` e `isValidPeriodo`.
- **Alternativas consideradas**: Instalar una librería externa de datepicker o restringir a minutos (`HH:mm`). Descartado por restricción de dependencias y por requisito de precisión de segundos del contrato CF01.

### 3. Diagrama esquemático `SpatialLayoutDiagram` guiado por datos reales y categoría
- **Decisión**: Ampliar `SpatialLayoutDiagram.tsx` para aceptar `categoria?: M02Categoria` (obtenida de `getOwnerEstablishmentHttps`), mantener la clasificación pura (`classifySpatialConfiguration`) y renderizar:
  - Para `categoria === "cancha"` con asignaciones reales: esquema visual de césped con divisiones proporcionales al número real de unidades físicas, marcando unidades exclusivas vs compartidas, badges de recursos simples y llaves/agrupadores de recursos compuestos.
  - Para `karaoke`, `salon`, `recreo` o estados sin asignaciones: esquema neutral sin estética de cancha de fútbol y estado vacío explícito.
  - Etiquetas legibles (`Unidad 1`, `Unidad 2`, o nombre de alias local en borrador) en lugar de UUIDs crudos en los controles principales; los UUIDs quedan únicamente en atributos `title` o en la sección secundaria de detalles técnicos.
  - El botón «Editar distribución» desplaza/enfoca el formulario real de propuesta espacial (`#p18-editor-title`) y la lista de asignación por recurso, evitando simular una edición libre sin respaldo contractual.
- **Alternativas consideradas**: Usar imágenes estáticas o SVG fijos con `Cancha A`/`Cancha B`. Descartado porque violaría el principio de construir el diagrama exclusivamente con datos reales del backend.

### 4. Timeline proporcional diario y multirrecurso en UI-P16
- **Decisión**: Extraer a `frontend/src/modules/disponibilidad/utils/timelineLayout.ts` la lógica pura de proyección temporal:
  - Parseo civil `YYYY-MM-DDTHH:mm:ss` sin desplazamientos implícitos del navegador.
  - Recorte (`clip`) de ocupaciones que cruzan medianoche o exceden el rango `[desde, hasta]` visible.
  - Cálculo de posición y duración proporcionales sobre la escala real derivada de la ventana consultada (o rango horario del día en vista diaria).
  - Agrupación por carriles en vista multirrecurso usando únicamente `resources` y `espacio.asignaciones` reales.
  - Coexistencia con una **lista accesible alternativa** (con las acciones reales `Corregir (PATCH)` y `Revocar`) y una **leyenda** explícita por categoría/tipo (`mantenimiento`, `limpieza`, `reparacion`, `cierre_temporal`, `otra`, `compromiso_externo`) con color + icono + etiqueta textual.
- **Alternativas consideradas**: Grilla fija `08:00–22:00` de 14 bloques o librería de calendario externa. Descartado porque ocultaría ocupaciones fuera de `08–22` / cruces de medianoche y añadiría dependencias no autorizadas.

### 5. Iconografía y cumplimiento de fronteras modulares
- **Decisión**: Priorizar `M02Icon` y añadir iconos SVG ligeros (24x24, `currentColor`, `aria-hidden="true"`) dentro del alcance de cada módulo (`recursos` y `disponibilidad`) o `shared/` cuando falte equivalente (calendario, cobertura, mantenimiento, historial, compromiso externo, espacio), sin importar entre módulos prohibidos según `check-module-boundaries.mjs`.
- **Alternativas consideradas**: Importar iconos directamente desde `iconos/` fuera del repo o añadir `lucide-react`. Descartado por regla de no instalar dependencias ni copiar rutas externas sin integración limpia.

## Risks / Trade-offs

- **[Worktree sin `node_modules` instalado]** → En la fase `Apply` se deberá ejecutar `npm --prefix frontend ci` (o enlazar dependencias locales acreditadas) antes de correr `typecheck`, `check:boundaries`, `test:cf01` y `build`.
- **[Ocupaciones con duración muy corta (segundos/pocos minutos) en timeline]** → En el cálculo proporcional, establecer una altura mínima visual accesible para bloques válidos sin perder la etiqueta exacta del periodo civil (`inicio – fin`) en su contenido y en la lista accesible alternativa.
- **[Desbordamiento horizontal en vista multirrecurso en móvil (`390px`)]** → Encapsular exclusivamente la grilla del timeline en un contenedor con `overflow-x: auto` y mantener cabecera, filtros, leyenda, formulario lateral y lista alternativa a ancho completo de columna única.
- **[Mensajes de error o motivos largos del servidor]** → Conservar el saneamiento de `describeCf01Error` y el contador de caracteres del motivo conforme al contrato actual.

## Remediación UX R2

- **UI-P18**: Asistente de 3 pasos (`1. Añadir espacios físicos`, `2. Relacionar espacios con recursos comercializables`, `3. Revisar y confirmar la configuración`) con lenguaje comercial, diagrama visible directamente cuando hay configuración, y ocultación de UUIDs/detalles CF01 en `<details>` secundario.
- **UI-P16**: Calendario siempre visible incluso con 0 ocupaciones, navegación por fechas (`← Día anterior`, `Hoy`, `Día siguiente →`), celdas horarias clicables que prellenan el formulario lateral sin escritura automática, y etiqueta comercial `Alquiler fuera de UrbanPulse` para `compromiso_externo`.
- **Aprovechamiento de pantalla**: Ampliación del ancho útil de `.up-portal-content` (`max-width: 1520px`) para evitar concentración en columna estrecha en escritorio, manteniendo diseño responsivo.

## Backlog futuro acordado (sin implementar en este Change)

- **UX02**: Selector global de establecimiento para evitar repetir su selección al cambiar entre recursos, horarios, espacios y agenda.
- **UX03**: Perfil de usuario comprensible sin UUIDs visibles.
- **UX04**: Listado de establecimientos mediante tarjetas identificables, estado y acciones.
- **OWN01**: Solicitud para convertirse en propietario y aprobación administrativa.
- **GEO01**: Google Maps como proveedor de mapas y ubicación.
- **GEO02**: Mapa del catálogo público.

## Inventario mínimo para GEO01 (solo diagnóstico)

- **Componentes existentes**: `OwnerHttpsFormPage.tsx` (alta/edición de ubicación) y `PublicPlaceDetailPage.tsx` (visualización pública).
- **Campos y contratos existentes (`M02Ubicacion` en `establecimiento.https.ts`)**: `distrito`, `direccionCivil`, `referencia?` y `coordenadas?: { latitud: number; longitud: number }`.
- **Reutilización REST**: Los contratos actuales `POST /api/v1/propietario/establecimientos`, `PATCH /api/v1/propietario/establecimientos/{id}` y `GET /api/v1/establecimientos/{id}` ya transportan `latitud`, `longitud` y dirección, por lo que **pueden reutilizarse sin cambios** para Maps JavaScript API, Places API (New), geocodificación, marcador arrastrable, botón *Cómo llegar* (Maps URLs) y fallback manual.
- **Restricciones**: Respetar políticas de almacenamiento/caché y atribución visible de Google Maps; no activar servicios facturables ni claves API todavía.
