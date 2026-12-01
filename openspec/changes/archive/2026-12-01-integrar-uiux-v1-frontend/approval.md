# Revisión del change

- **Estado** — R1 cerrada formalmente tras Apply, Tests, Verify y aceptación técnica con observaciones.
- **Validación estructural** — `openspec validate integrar-uiux-v1-frontend --strict --no-interactive` pasó el 01/12/2026 en America/Lima.
- **Aprobación Apply** — El responsable aprobó explícitamente las seis huellas de R1. El 01/12/2026 se cumplió la condición de cierre público sobre e64f953915b8c8041f5e85d3f6d6e0ae29c78bba.
- **Verify y aceptación técnica** — Conforme con observaciones el 01/12/2026. El responsable aceptó las siete tareas, las verificaciones HTTP, la regresión pública y las evidencias responsive.
- **Git y cierre** — Staging y commit técnicos autorizados sobre las 39 rutas del índice aprobado. Sync, Archive y commit documental autorizados el 01/12/2026. La integración requiere autorización separada.

## Huellas de Propose R1

| Artefacto | SHA-256 |
|---|---|
| `.openspec.yaml` | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [Propuesta](proposal.md) | `d52a6e913a9231effd2c46415693b1bab78969baa7a7a266d74ab3445ea24733` |
| [Diseño e inventario](design.md) | `0b48822834d46d052338fbd42c42166047dc6d4850bb0a7922c47a30e02ac7c9` |
| [Spec del panel](specs/panel-propietario-web-demo/spec.md) | `04083381b637eb197d7a3f71f7cade0940955356cfab798f7c36bd9738e0fd2e` |
| [Spec de presentación](specs/presentacion-uiux-v1/spec.md) | `1612c43d54749691077aa6218f676b1c198f3b0c64e70dc08ecada12b94de492` |
| [Tareas](tasks.md) | `2f632b2f4a0339fa7ea3ceef91be80976e698be1f841cd3efacce01ff453a571` |

## Historial

01/12/2026. Se creó la propuesta con distribución de recursos, fases privadas y públicas y verificación de contratos. Figma MCP devolvió las páginas y alcanzó el límite del plan Starter al consultar los frames. La revisión visual inicial se hizo con las láminas locales y una prueba de marca en Chrome.

01/12/2026. Tras verificar las seis huellas, se corrigió exclusivamente el enlace de proposal.md al Sprint 02 archivado. Las huellas registradas corresponden a la aprobación original. El ajuste documental no modifica el alcance, las tareas ni los contratos.

## Evidencia de Apply y Verify

- Base preservada: `e64f953915b8c8041f5e85d3f6d6e0ae29c78bba`. Rama de trabajo: `codex/frontend-uiux-v1`. Las siete tareas de R1 se comprobaron, con las excepciones previstas para el acceso a Figma, fotografías y tipografías.
- P01 se implementó con la referencia `UI-P01-dashboard.png`, P02 con `UI-P02-establecimientos.png`, P03 con `UI-P03-registrar.png`, P04 con `UI-P04-editar.png` y P05 con `UI-P05-detalle.png`. C01 usa la referencia de inicio, C02 la de catálogo y C03 sus cuatro variantes por categoría. Las láminas aportaron composición y la UI utiliza componentes y resultados de API. El límite Starter impidió cotejar los frames en detalle.
- Se incorporaron 14 recursos usados. Dos PNG de marca, un favicon ICO, ocho SVG de categorías y tres WebP de estados. Se reutilizaron los iconos de contorno en tarjetas y fichas, y se conservaron los controles nativos de filtro. El fondo es CSS y las fuentes temporales son Segoe UI Semibold y Segoe UI de sistema. El inventario deja pendientes las fuentes V1 y las fotografías sin derechos acreditados.
- Contra el OpenAPI de 30207 se verificaron listado, detalle y bandeja privada HTTP 200, alta 201 y edición 200, preservación de campos omitidos y limpieza de referencia con null. Chrome comprobó los cinco flujos privados, teclado, 401 y 403 reales, 404 neutral, 503 inducido, recarga y descarte de sesión a 375 y 1280 px. Se comprobó paginación adicional a 390 y 1440 px.
- En una copia SQLite sintética aislada con dos titulares, el backend devolvió 200 para un borrador propio y 404 indistinguibles para uno ajeno y otro inexistente. El listado propio excluyó el borrador ajeno. Las credenciales emitidas para las pruebas se revocaron.
- La instalación desde lockfile, TypeScript, build, OpenSpec estricto y Git diff check pasaron. Las 17 comprobaciones de regresión del portal y las dos consultas reales de cancha R2 se ejecutaron sin alterar los contratos públicos. La instancia 30207 devolvió disponibilidad pública indeterminada para la fixture probada.
- Alcance de Verify completo.

## Observaciones de aceptación técnica

1. La cuota Starter de Figma MCP impidió cotejar los frames en detalle. La verificación visual se limita a las referencias inspeccionadas.
2. La implementación utilizó las láminas locales autorizadas como referencia.
3. Se utilizó temporalmente Segoe UI de sistema.
4. Plus Jakarta Sans e Inter quedan pendientes de procedencia y licencias documentadas.
5. Se utilizaron fondos CSS en lugar de fotografías pendientes de permisos.
6. RF08 mantiene su alcance sobre borradores propios.
7. RF09, calendario privado, publicación, confirmación de reservas y pagos quedan fuera del incremento frontend actual.

## Cierre formal

- Commit técnico: `203d223493850a330113bc6d680ac8bb9e2c3cff`, descendiente directo del frontend público `e64f953915b8c8041f5e85d3f6d6e0ae29c78bba`. Se cotejaron las 39 rutas y la huella SHA-256 autorizada del índice.
- Se sincronizaron las specs principales de [panel-propietario-web-demo](../../../specs/panel-propietario-web-demo/spec.md) y [presentacion-uiux-v1](../../../specs/presentacion-uiux-v1/spec.md). Se archivó el change con sus siete tareas completas.
- Las seis huellas de Propose R1 se conservan como evidencia histórica. En el archivo solo se ajustaron enlaces relativos y se agregó este registro. Las siete observaciones y las pruebas acreditadas se conservan.
