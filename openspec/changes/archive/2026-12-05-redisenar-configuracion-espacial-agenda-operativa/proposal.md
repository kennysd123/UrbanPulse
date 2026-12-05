# Proposal

## Why

Las vistas operativas actuales del propietario en perfil HTTPS —**UI-P18 (Configuración espacial)** y **UI-P16 (Agenda operativa)**— presentan una composición vertical estrecha, controles crudos de texto ISO (`YYYY-MM-DDTHH:mm:ss`), identificadores internos/UUID expuestos en checkboxes de asignación y listados planos sin representación temporal proporcional ni diagrama espacial esquemático legible (`referencias/UI-P18-actual.png` y `referencias/UI-P16-actual.png`). Esto dificulta que el propietario comprenda de un vistazo las relaciones espaciales entre unidades físicas y recursos, así como los solapamientos y duraciones reales de restricciones operativas y compromisos externos.

Este cambio propone el rediseño integral de **UI-P18** y **UI-P16** en React/TypeScript (`frontend/`) siguiendo la dirección visual de `referencias/UI-P18-propuesta.png`, `referencias/UI-P16-propuesta.png` y `GUIA-VISUAL.md`, preservando íntegros los contratos REST existentes, la acreditación/autorización OBS01, la zona horaria `America/Lima` con precisión de segundos y la trazabilidad FE-CF01.

## What Changes

- **Rediseño de UI-P18 — Configuración espacial** (`OwnerSpatialConfigHttpsPage.tsx` y `SpatialLayoutDiagram.tsx`):
  - Ampliación del contenedor útil del panel y cabecera con nombre real del establecimiento, resumen de cobertura (`acreditada` / `indeterminada`), revisión aplicable, última revisión registrada y vigencia en `America/Lima`, diferenciando claramente revisión vigente, futura y ausencia de revisión.
  - Selector amigable de fecha y hora para consulta por instante conservando precisión de segundos (`YYYY-MM-DDTHH:mm:ss`) y opción de limpiar instante.
  - Diagrama esquemático interactivo (`SpatialLayoutDiagram`) construido estrictamente a partir de las unidades y asignaciones reales del backend: representación de césped con divisiones para categoría `cancha` (cuando los datos reales lo permitan) y representación neutral apropiada para otras categorías (`karaoke`, `salon`, `recreo`), sin inferir dimensiones físicas ni dibujar recursos ficticios (`A`/`B` o cancha completa cuando no existan).
  - Visualización clara de unidades físicas independientes y compartidas, recursos simples y compuestos, selección interactiva de unidad/recurso y compatibilidades/incompatibilidades derivadas, con etiquetas comprensibles en lugar de UUIDs crudos.
  - Panel derecho con resumen de relaciones espaciales y formulario de nueva propuesta espacial (vigencia prospectiva con selector amigable fecha/hora, alta de unidad física por alias local y asignación explícita por recurso, conservando `revisionEsperada`, idempotencia y recuperación ante resultado incierto).
  - Historial de revisiones y detalles técnicos en sección secundaria colapsable/ordenada, más aviso explícito de bloqueo cuando la cobertura es `indeterminada` (sin permitir autoacreditación del propietario) y botón de edición conectado únicamente a interacciones reales soportadas.

- **Rediseño de UI-P16 — Agenda operativa** (`OwnerOccupationsHttpsPage.tsx`):
  - Layout en dos columnas en escritorio (calendario/timeline operativo principal a la izquierda y formulario lateral de registro a la derecha) y apilamiento responsivo en pantallas estrechas.
  - Barra de filtros visibles: rango `desde`/`hasta` (America/Lima con precisión de segundos), recurso, tipo (`restriccion` / `compromiso_externo`), historial de revisiones anteriores y vista multirrecurso/multicancha basada exclusivamente en datos reales.
  - Calendario/timeline operativo diario y multirrecurso con bloques visuales proporcionales a su duración real, soporte de intervalos parciales, cruces de medianoche y recorte al rango visible, sin fijar `08–22` ni `14` bloques ni datos de maqueta.
  - Identificación accesible por color + etiqueta textual + icono por categoría (`mantenimiento`, `limpieza`, `reparacion`, `cierre_temporal`, `otra`) y compromisos externos (`compromiso_externo`), acompañada de leyenda y lista accesible alternativa con acciones reales de corrección (`PATCH`) y revocación.
  - Formulario lateral de registro de ocupaciones con selectores amigables de fecha y hora (conservando precisión de segundos), contador de motivo y estados explícitos de carga, error HTTP, conflicto `409` con recarga, operación incierta con idempotencia, estado vacío y cobertura `indeterminada`.
  - Diferenciación explícita entre restricción operativa y compromiso externo (nunca mostrado como reserva confirmada) y advertencia permanente de que los espacios vacíos no acreditan disponibilidad libre.

- **Identidad visual, accesibilidad y restricciones**:
  - Conservación del logotipo original de UrbanPulse (`logo-horizontal.png`, `logo-con-eslogan.png`, `simbolo.png`), tipografías (`Inter Variable`, `Plus Jakarta Sans Variable`), paleta violeta/lila y tokens existentes en `styles.css` y `m02.css`, sin instalar nuevas dependencias npm.
  - Reutilización prioritaria de `M02Icon` y componentes existentes; incorporación opcional de trazos SVG equivalentes a los 6 ejemplos de `iconos/` solo donde falte equivalente, con `aria-hidden="true"` cuando son decorativos y nombre accesible en controles icon-only.
  - No se modifican backend, endpoints, OpenAPI, esquema SQLite, OBS01, titularidad, roles, `main`, Fly.io ni otros worktrees; no se habilitan reservas, pagos reales ni incorporación de propietarios.

### Alcance, fuentes y niveles de aprobación

- **Hechos aprobados (base vigente)**:
  - `Doc/01-analisis-de-sistema/01-actores.md`, `02-historias-del-usuarios.md`, `03-requisitos-funcionales.md` (19 RF aprobados; `RF13` pendiente), `04-atributos-de-calidad.md`, `05-restricciones.md` (`DF-01`–`DF-06`, `DP-01`–`DP-12` aprobadas).
  - `Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`: `ADR-001`–`ADR-009` adoptadas; `ADR-010` y `ADR-011` aprobadas conceptualmente y cerradas documentalmente en su alcance acotado; `ADR-012` propuesta.
  - Specs vigentes en `openspec/specs/` (`gestion-operativa-recursos-web`, `acreditacion-sintetica-ocupaciones-cancha`, `presentacion-uiux-v1`, etc.) y base funcional `integration/urbanpulse-funcional` (`af1ad6c80036bfd903e8cf3622cd129f1b0d6371`) con FE-CF01 acreditado localmente.
- **Consecuencias derivadas**:
  - La UI debe mantener las fronteras modulares de `frontend/scripts/check-module-boundaries.mjs` (`disponibilidad` -> `establecimientos`, `recursos`, `usuarios`; `recursos` -> `establecimientos`, `usuarios`), las validaciones de formato `YYYY-MM-DDTHH:mm:ss` en `America/Lima` y la semántica de cobertura (`acreditada` / `indeterminada`).
- **Propuestas en este Change**:
  - Rediseño visual e interactivo de UI-P18 y UI-P16 en dos columnas, diagrama esquemático por categoría y timeline proporcional diario/multirrecurso.
- **Pendientes preservados (no resueltos aquí)**:
  - `RF13` (cancelación/expiración/reapertura), `PC-01`–`PC-12` (concurrencia, precisión monetaria, etc.) y `ADR-012` (pagos reales). Ninguno se habilita ni se decide en este Change.
  - No se detectan conflictos con ADR ni etapas cerradas siempre que se respeten los contratos API existentes sin alterarlos.

## Capabilities

### New Capabilities
- `redisenio-configuracion-espacial-ui-p18`: Rediseño visual, interactivo y accesible de UI-P18 (Configuración espacial) con cabecera de cobertura/revisión/vigencia, diagrama esquemático basado en datos reales por categoría, editor de propuestas espaciales con selectores amigables y sección secundaria de historial, preservando contratos CF01 e idempotencia.
- `redisenio-agenda-operativa-ui-p16`: Rediseño visual, interactivo y accesible de UI-P16 (Agenda operativa) con calendario/timeline proporcional diario y multirrecurso, filtros completos, leyenda por categoría/tipo, lista accesible alternativa y formulario lateral de registro/corrección/revocación, preservando contratos CF01, `America/Lima` y advertencias de cobertura.

### Modified Capabilities
<!-- Ninguna spec existente cambia sus requisitos de negocio o contratos API; este Change introduce las capacidades de rediseño UI-P18 y UI-P16 conservando intactos los contratos vigentes. -->

## Impact

- **Código afectado (solo `frontend/`)**:
  - `frontend/src/modules/recursos/pages/OwnerSpatialConfigHttpsPage.tsx`
  - `frontend/src/modules/recursos/components/SpatialLayoutDiagram.tsx`
  - `frontend/src/modules/disponibilidad/pages/OwnerOccupationsHttpsPage.tsx`
  - Componentes auxiliares y estilos dentro de `frontend/src/modules/recursos/`, `frontend/src/modules/disponibilidad/` y `frontend/src/modules/establecimientos/components/m02.css` (o hojas de estilo modulares dedicadas para P18/P16 sin alterar el shell global salvo ajuste mínimo de ancho útil si es necesario).
  - Pruebas unitarias/contrato en `frontend/tests/`.
- **APIs y backend**: Sin cambios en backend, rutas REST, OpenAPI (`/openapi.json`), SQLite, OBS01 ni perfiles de despliegue.
- **Dependencias**: Sin nuevas dependencias en `frontend/package.json`.
