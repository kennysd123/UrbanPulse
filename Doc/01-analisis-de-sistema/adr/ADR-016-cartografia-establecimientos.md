# ADR-016 · Cartografía de establecimientos y navegación externa

**Decisión del responsable del 14/12/2026** en GEOAPIFY-PRODUCTION-COMPLETION-01 para UX03-GEO01. Actualiza D-GEO01-01 de la copia operativa. R1.1 y la evaluación intermedia de Google Maps JavaScript API se conservan como antecedentes. La decisión de proveedor y su verificación operativa se registran por separado.

## Necesidad y alcance

El titular identifica voluntariamente la entrada sin tener que transcribir coordenadas. La ficha muestra el punto público confirmado y permite abrir navegación externa. Se conservan dirección, distrito, referencia, confirmación, titularidad, concurrencia, revisión administrativa y protección de compromisos de D-GEO01-02–04 y D-07/08.

## Decisión

Leaflet renderiza en el navegador teselas raster estándar osm-bright de Geoapify bajo demanda. La carga comunica al proveedor IP, origen y zona visible. No se solicita geolocalización al visitante. El centro inicial es ilustrativo. Un cambio por clic, toque, arrastre, GPS voluntario o edición manual invalida la confirmación anterior. Solo el titular confirma. M02 valida y conserva el par en SQLite v11 mediante el contrato existente. En publicados se requiere aprobación administrativa para cambiarlo. No se añaden identificadores de proveedor, endpoints ni servicios de ubicación.

El cliente abre por acción expresa Google Maps URLs con destino confirmado y codificado, sin adjuntar origen, sesión ni clave. Google calcula distancia, tiempo y recorrido. No se integra geocodificación, búsqueda de lugares, seguimiento ni API de rutas. Si falla la cartografía, siguen disponibles texto, edición manual, fotos, disponibilidad y reserva.

## Datos y condiciones comerciales

Fuentes oficiales consultadas el 14/12/2026.

- [Planes](https://www.geoapify.com/pricing/) y [condiciones](https://www.geoapify.com/terms-and-conditions/). Free admite producción comercial limitada por uso, prestaciones y atribución. La descripción comercial explicita las condiciones que los términos generales remiten a consultar. Referencia de 3.000 créditos diarios y hasta 5 solicitudes por segundo por cuenta. No hay garantía de continuidad del plan gratuito. Los planes de pago son recurrentes y requieren decisión separada. No se supone bloqueo automático por cuota ni verificación de facturación privada.
- [Map Tiles](https://apidocs.geoapify.com/docs/maps/map-tiles/). Una solicitud estándar cuesta 0,25 créditos. Mostrar junto al mapa los enlaces [Powered by Geoapify](https://www.geoapify.com/), [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) y [© OpenMapTiles](https://openmaptiles.org/). No descargar para uso fuera de línea, almacenar teselas en SQLite o R2 ni crear conjuntos de datos mediante extracción.
- Coordenadas manuales y GPS son declaraciones del titular tras confirmación. Para un punto elegido visualmente Leaflet calcula el par a partir de la interacción local. UrbanPulse conserva de forma permanente esa declaración de entrada, sin copiar geometrías, direcciones, nombres ni otros atributos del mapa. Esta interpretación técnica está limitada a la declaración individual. Las fuentes consultadas no conceden expresamente una licencia general de almacenamiento de clics o reutilización de contenido cartográfico. No se procesan resultados de geocodificación ni se trasladan permisos entre APIs. Cualquier uso de contenido derivado exige revisar sus propias condiciones.
- [Claves](https://myprojects.geoapify.com/help/api-keys/). La clave de navegador es observable. Restringir por entorno y comprobar Referer, Origin, CORS y política de imágenes. CORS regula lectura y no garantiza rechazo de peticiones. Una clave independiente deberá restringirse al dominio definitivo. Las credenciales R2 permanecen en el servidor.

## Operación y crecimiento

El lanzador selecciona real, simulado de pruebas o deshabilitado. Captura y visualización se controlan por separado. Preservar la alternativa textual si falta configuración. Para evitar consumo innecesario, cargar al solicitar el mapa, cancelar al desmontar y evitar reintentos automáticos. Medir solicitudes reales antes de decidir cambios de capacidad. Los contratos de M02 y M04 son independientes del renderizador.

En ensayos reales explícitos, reservar antes del envío hasta 100 peticiones de smoke y 500 de integración, máximo conjunto de 600 en 24 horas, a dos por segundo entre todos los procesos. Incluir reintentos, detener ante 429 y contrastar el consumo con el panel. Esta política usa solo el precio de la tesela estándar. INF01 deberá acreditar el controlador definitivo para k6. Pruebas masivas solo con mapa simulado o apagado, SQLite sintética, pagos simulados y fotos locales.

## Extensión autorizada del 14/12/2026

FINAL-UX-POLISH-MAIN-RELEASE-01 extiende al detalle del cliente la navegación voluntaria de la ficha. La condición de proveedor de OBS-VP-09 queda satisfecha por esta decisión. M05 identifica datos actuales sin señal de confirmación. La web solo usa como destino el par válido del mismo establecimiento coincidente con la publicación de M02, incluida la dirección, distrito y referencia. La propuesta pendiente y el historial restringido no son destinos. La lista no carga mapas. Se reutilizan el constructor de enlaces, el componente de consulta, las atribuciones y la configuración única. El detalle no tiene permiso de captura. La apertura y el redimensionamiento no modifican reserva, pago ni ubicación.

Las claves de navegador se restringen por origen y se mantienen fuera del repositorio. Sin configuración autorizada se conserva el texto y la ruta válida. El mapa ampliado del titular usa la instancia ya cargada, con confirmación explícita. Las etiquetas originales del proveedor, incluidas algunas paradas con «indefinido», se conservan.
