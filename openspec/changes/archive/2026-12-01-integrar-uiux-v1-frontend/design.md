# Design

## Context

`frontend/src/app/main.tsx` centraliza la navegación pública. Home, Catalog, PlaceDetail, CourtAvailability, EventRequest y RequestDetail ya consumen la API o componen los recorridos R1. Places, States y styles.css proporcionan componentes y estilos reutilizables. La aplicación aún carece de rutas privadas y de `frontend/public/`. [Propuesta](proposal.md)

## Goals / Non-Goals

**Objetivo.** Incorporar una sola identidad visual y priorizar los flujos privados P01–P05 con datos reales. La navegación y los textos siguen siendo accesibles e interactivos en React.

**Límite.** Los cinco flujos privados se orientan a borradores RF08 y a una vista previa de solicitudes propias cuando el contrato la permita. Los controles de RF09 y el calendario privado quedan fuera de este change.

## Decisions

### Inventario selectivo

Rutas fuente relativas al paquete `UrbanPulse-UIUX-V1`, encontrado dentro del checkout principal del proyecto. Los originales permanecen allí.

| Selección de origen | Destino propuesto bajo `frontend/` | Uso |
|---|---|---|
| `01-branding/logo/logo-horizontal.png` y `simbolo.png` | `src/assets/brand/`, con los mismos nombres | Encabezado público y sidebar de propietario. Símbolo para navegación compacta. |
| `01-branding/logo/favicon.ico` | `public/favicon.ico` | Pestaña del navegador. |
| `01-branding/iconografia/glass/{canchas,karaokes,salones,recreos}.svg` | `src/assets/icons/categories/glass/` | Accesos de categoría C01 y tarjetas de P02. |
| `01-branding/iconografia/contorno/{canchas,karaokes,salones,recreos}.svg` | `src/assets/icons/categories/outline/` | Filtros de C02 y distintivos de C03 y P05. |
| `01-branding/ilustraciones/webp-512/sin-resultados.webp`, `error-conexion.webp` e `inicio-sesion.webp` | `src/assets/states/`, una variante por ilustración | Vacíos de C02 y P01/P02, fallo de conexión reutilizable y acceso privado, respectivamente. |
| `01-branding/banner/arco-del-triunfo-noche-referencia.png` | `src/assets/photography/ayacucho/arco-del-triunfo-noche.webp`, condicionado a permiso | Fondo editorial de C01 y cabeceras privadas que lo necesiten. Usar un fondo CSS si el permiso sigue pendiente. |

Se visualizaron 21 muestras en Chrome. Los trazados del logotipo horizontal y el símbolo pierden definición a 160 px y 32 px frente a los PNG oficiales, por lo que el inventario elige PNG. El favicon se reconoce como marca a 16 px y sus detalles finos se simplifican. Los SVG Glass y de contorno se revisaron a 24 y 32 px. Se reservan los de contorno para superficies claras, con etiqueta textual cuando tengan significado.

Las láminas UI-C01–C03 y P01–P05, los banners con texto incrustado y las variantes PNG de iconos e ilustraciones funcionan como referencias externas. Las fotografías por categoría y las demás fotografías de Ayacucho quedan pendientes de origen, derechos y marcas de agua. Sin evidencia de relación con un establecimiento, cualquier imagen autorizada de categoría se limitará a un contexto editorial identificado. Los WOFF2 de Plus Jakarta Sans e Inter requieren procedencia y licencias documentadas porque el paquete carece de fuentes.

### UI y contratos propuestos para la demo

Usar los colores V1 en las variables CSS y títulos Plus Jakarta Sans con cuerpo Inter. Reusar Site Header, tarjetas, filtros y estados existentes. Mantener las fechas civiles, el significado de disponibilidad y los datos HTTP actuales. En las cinco pantallas del propietario, aplicar un layout Glass claro, incluido P03, cuya lámina muestra sidebar oscura.

| Pantalla | Ruta web propuesta | Contrato o alcance real |
|---|---|---|
| P01 Inicio privado | `/propietario` | Acciones hacia los flujos de RF08 y vista previa de borradores propios. Si el entorno publica la bandeja por titular, vista previa por `GET /api/v1/propietario/solicitudes-evento`. Los totales globales, notificaciones e indicadores comerciales carecen de contrato acreditado. |
| P02 Lista de borradores | `/propietario/establecimientos` | `GET /api/v1/propietario/establecimientos`, paginado según respuesta. La ruta devuelve borradores propios. Se descartan los filtros y el orden de la lámina que el endpoint no admite. |
| P03 Alta | `/propietario/establecimientos/nuevo` | `POST` sobre la colección RF08. El formulario envía los campos admitidos y muestra el borrador devuelto por el servidor. |
| P04 Edición | `/propietario/establecimientos/:id/editar` | `GET` y `PATCH` sobre el borrador propio. Conservar los campos omitidos y usar `null` donde OpenAPI permita limpiar datos. |
| P05 Detalle | `/propietario/establecimientos/:id` | `GET` privado del borrador propio. Mostrar los datos devueltos, con retorno al listado o edición. |
| C01/C02/C03 | `/`, `/establecimientos`, `/establecimientos/:id` | Usar el catálogo y ficha públicos ya implementados. El formulario autónomo continúa usando su contrato. |

La demo usa el bearer temporal emitido por consola en el backend. El frontend lo mantiene en memoria durante la navegación privada, fuera de URL, almacenamiento persistente, telemetría y logs. Enlace directo o recarga pueden solicitar el bearer otra vez. La autorización y la titularidad se deciden en el servidor. El proxy debe enrutar las operaciones privadas revisadas al origen de demo seleccionado, reutilizando la configuración de mismo origen. Prever casos 401, 403, 404 neutral, 503, vacío y éxito sin materializar credenciales dentro de evidencias.

## Risks / Trade-offs

- **Figma.** El archivo se pudo identificar por MCP. Los frames desktop y móvil P01–P05 de la página Interfaces, identificados en `LEEME-CODEX.md`, requieren cotejo de detalle cuando vuelva a estar disponible MCP o se faciliten exportaciones autorizadas. Las láminas locales ya permiten acotar cada recorrido. [Figma](https://www.figma.com/design/7ynlYNaQI2BywfQ1Xyak7K)
- **P04/P05.** Son propuestas gráficas en el paquete. El alcance y sus decisiones visuales se someten a revisión de este change.
- **Frontera REST.** El OpenAPI servido en 30207 confirma RF08 y la bandeja privada. Verificar versión y permisos de la instancia seleccionada durante Apply. La colección general de demo carece de filtro de titularidad. [Specs RF08](../../../specs/identidad-autorizacion-propietario-rf08/spec.md)
