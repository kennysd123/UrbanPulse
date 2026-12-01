# Proposal

## Why

La identidad gráfica UI/UX V1 permite unificar el portal público y el espacio del propietario. Las cinco pantallas privadas requieren alcance propio porque el frontend Sprint 02 aprobado cubre el portal público y el formulario autónomo.

## What Changes

- Aplicar la identidad V1 a UI-C01–C03. Conservar los recorridos públicos de Sprint 02 y reconstruir contenido, navegación y controles en React.
- Priorizar UI-P01–P05. Proponer un inicio privado, listado paginado, registro en borrador, edición y detalle de borradores propios. Usar una navegación Glass clara común en escritorio y móvil.
- Seleccionar marca, favicon, iconos e ilustraciones requeridos. Usar fotografías solo con procedencia y permiso documentados y en contexto editorial verificable.
- Limitar los controles a operaciones aprobadas para la revisión. Los nombres, precios, métricas, fotografías y estados de las láminas son referencias visuales. Los botones de publicación, reservas, cobros y carga de imágenes quedan fuera de las cinco pantallas propuestas. Inventario RF09 y calendario se conservan como capacidades separadas.

## Capabilities

### New Capabilities

- `presentacion-uiux-v1` — Identidad, recursos y estados de la presentación pública y privada.
- `panel-propietario-web-demo` — Cinco recorridos de UI del propietario respaldados por contratos privados.

### Modified Capabilities

Ninguna.

## Impact

- `frontend/` será la única superficie de implementación. Se reaprovecharán las páginas, estados, estilos y el cliente REST existentes. Backend mantiene identidad, autorización y titularidad según ADR-007, y el navegador consume REST conforme a RC03/ADR-005. [ADR del proyecto](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- El OpenAPI de 30207 expone listado, alta, detalle y edición de borradores propios para RF08, y una bandeja privada de solicitudes por titular. Las láminas muestran estados y controles más amplios que el contrato RF08, que trabaja con borradores. El diseño limita los recorridos a los datos y permisos servidos. [Sprint 02 público](../archive/2026-12-01-sprint02-frontend-mvp/proposal.md) · [Catálogo de requisitos](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md)
- El paquete gráfico se revisó localmente. Su LEEME identifica P04/P05 como propuestas visuales y los SVG como reconstrucciones. Figma MCP devolvió las páginas del archivo y limitó la lectura de los nodos por cuota Starter. [Fuente Figma](https://www.figma.com/design/7ynlYNaQI2BywfQ1Xyak7K)
