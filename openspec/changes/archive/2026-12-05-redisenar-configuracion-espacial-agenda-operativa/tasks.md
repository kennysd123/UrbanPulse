# Tasks

## 1. Preparación y utilidades de fecha/hora e iconografía

- [x] 1.1 Verificar disponibilidad de dependencias locales (`npm --prefix frontend ci` si falta `node_modules` en el worktree aislado) y comprobar que `npm --prefix frontend run typecheck` y `npm --prefix frontend run check:boundaries` pasan sin errores.
- [x] 1.2 Implementar el selector amigable de fecha y hora civil en `America/Lima` con precisión de segundos (`YYYY-MM-DDTHH:mm:ss`) sin dependencias externas, verificando mediante pruebas unitarias la conversión bidireccional y validación de formato.
- [x] 1.3 Incorporar los iconos SVG ligeros faltantes (equivalentes a espacio, calendario, cobertura, mantenimiento, historial y compromiso) reutilizando `M02Icon` y tokens `currentColor`, con `aria-hidden="true"` para decorativos y etiquetas accesibles en controles icon-only, verificando con `check:boundaries`.

## 2. Rediseño de UI-P18 — Configuración espacial

- [x] 2.1 Actualizar `OwnerSpatialConfigHttpsPage.tsx` con diseño amplio en dos columnas en escritorio y apilado en móvil, cabecera de establecimiento con resumen de cobertura (`acreditada`/`indeterminada`), revisión aplicable, última revisión registrada y vigencia en `America/Lima` (diferenciando vigente, futura y ausencia de revisión), y selector de consulta por instante con precisión de segundos. Verificar conservación de `useIdentityIsolation`, `PendingIdempotentOp` y bloqueo explícito sin autoacreditación cuando la cobertura es `indeterminada`.
- [x] 2.2 Rediseñar `SpatialLayoutDiagram.tsx` para construir el diagrama esquemático exclusivamente desde `unidades`, `asignaciones`, `resourceNames` y `categoria` real (`cancha` con esquema de césped y divisiones; `karaoke`/`salon`/`recreo` con esquema neutral), diferenciando unidades exclusivas/compartidas y recursos simples/compuestos sin inventar recursos ficticios ni dimensiones físicas, y verificar interactividad por teclado y selección.
- [x] 2.3 Integrar en UI-P18 el panel derecho de relaciones espaciales y formulario de propuesta espacial (`vigenciaDesde` amigable, `altasUnidades` por alias local, asignación explícita por recurso con nombres comprensibles en lugar de UUIDs crudos, botón «Editar distribución» conectado al flujo real) y mover el historial de revisiones y detalles técnicos a sección secundaria. Verificar manejo de `409`, `503`/timeout e idempotencia.

## 3. Rediseño de UI-P16 — Agenda operativa

- [x] 3.1 Implementar `frontend/src/modules/disponibilidad/utils/timelineLayout.ts` con proyección proporcional de ocupaciones en `America/Lima`, soporte de intervalos parciales, cruces de medianoche, recorte al rango `[desde, hasta]` visible y carriles multirrecurso basados exclusivamente en datos reales, verificando mediante pruebas unitarias deterministas en `frontend/tests/`.
- [x] 3.2 Actualizar `OwnerOccupationsHttpsPage.tsx` con layout de dos columnas (calendario/timeline principal a la izquierda y formulario lateral de registro a la derecha), cabecera de establecimiento/cobertura/fecha/conteo real, barra de filtros (`desde`, `hasta`, `recurso`, `tipo`, historial de revisiones, vista multirrecurso), leyenda por categoría/tipo con color + icono + etiqueta y lista accesible alternativa con acciones `Corregir (PATCH)` y `Revocar`.
- [x] 3.3 Adaptar el formulario lateral de registro en UI-P16 con selectores amigables de fecha/hora (precisión de segundos), contador de caracteres del motivo dentro del límite contractual, advertencias de que compromisos externos no son reservas confirmadas y vacíos no acreditan disponibilidad libre, y estados de carga, vacío, error HTTP, conflicto `409` e idempotencia. Verificar que no existan escrituras drag-and-drop ni ampliación de categorías.

## 4. Pruebas, verificación y revisión final

- [x] 4.1 Ejecutar `npm --prefix frontend run typecheck`, `npm --prefix frontend run check:boundaries`, `npm --prefix frontend run test:cf01` y `npm --prefix frontend run build`, incluyendo pruebas específicas para casos independiente/compuesto/sin asignación, vigencias futura/actual, cobertura indeterminada, filtros, ocupaciones parciales/multirrecurso/medianoche, conflicto `409`, error HTTP, autorización, teclado y responsive.
- [x] 4.2 Verificar en navegador (solo tras Apply autorizado) con capturas comparables a las referencias a `1440x900` y `390x844` sobre datos reales locales sin exponer secretos ni datos sensibles, comprobando ausencia de desbordamiento horizontal, contraste y foco visible.
- [x] 4.3 Ejecutar revisión Git (`git status --short`, `git diff --check`) y actualizar `.ai-context/session-handoff.md` antes de solicitar autorización para staging/commit.

## 5. Remediación UX R2

- [x] 5.1 Ampliar el ancho útil de `.up-portal-content` en `m02.css` (`max-width: 1520px`) y ajustar `.cf01-two-col` para aprovechar pantallas anchas sin perder diseño responsivo.
- [x] 5.2 Evolucionar UI-P18 (`OwnerSpatialConfigHttpsPage.tsx` y `SpatialLayoutDiagram.tsx`) a un asistente de 3 pasos con lenguaje comercial, diagrama visible directamente cuando hay configuración y detalles técnicos (UUIDs, `revisionEsperada`, `null`, alias técnicos, CF01) ocultos en `<details>` secundario.
- [x] 5.3 Evolucionar UI-P16 (`OwnerOccupationsHttpsPage.tsx` y `timelineLayout.ts`) para mostrar siempre el calendario incluso con 0 ocupaciones, añadir navegación por fechas (`Día anterior`, `Hoy`, `Día siguiente`), permitir clic en celdas horarias para prellenar el formulario sin escritura automática y etiquetar `Alquiler fuera de UrbanPulse`.
- [x] 5.4 Preparar instancia sintética limpia (`isolated-cf01-clean.sqlite`) preservando la base anterior, validar OpenSpec/pruebas/build y capturar las 4 evidencias visuales R2.
