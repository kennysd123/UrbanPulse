# ADR-015 — Almacenamiento de fotografías en un almacén de objetos (Cloudflare R2)

- **Estado:** Adoptada para el alcance de fotografías de establecimientos y recursos (mandato `ADM01-E — MEDIA-R2-COHESIVE-APPLY-VERIFY-01`, 12/12/2026). Su despliegue y operación productiva corresponden a INF01 y siguen pendientes.
- **Fecha:** 2026-12-12
- **Contexto:** HU17/RF23 incorporan galerías de fotografías. Guardar imágenes en la base relacional (BLOB o Base64) aumentaría su tamaño, sus copias y el coste de cada consulta; el disco del servidor no se conserva al redesplegar. Se necesita un almacenamiento de objetos sustituible que no exponga el contenido privado.

## Decisión

1. Las imágenes optimizadas (principal y miniatura) se guardan en un **almacén de objetos** detrás de una interfaz pequeña de Infraestructura (guardar, leer y eliminar por clave). La base relacional conserva solo los **metadatos** (galería, orden, portada, dimensiones, tamaño, huella del original, proveedor, estado y obligaciones de limpieza). Sin BLOB ni Base64.
2. Proveedor remoto: **Cloudflare R2** mediante su API compatible con S3, con un bucket privado por entorno (desarrollo: `urbanpulse-media-dev`), sin acceso público, sin dominio propio ni `r2.dev`. Adaptadores adicionales: **local persistente** (desarrollo, directorio configurado) y **aislado en memoria** (pruebas). Por defecto el almacenamiento está deshabilitado y las galerías se muestran sin carga.
3. **Entrega por el backend**: el navegador nunca recibe credenciales, claves de objeto ni URL firmadas permanentes. El backend autoriza cada lectura (público solo si el establecimiento está publicado y no suspendido y el recurso está activo; si no, titular o administrador) y responde con `Cache-Control: private, no-cache`.
4. **Claves generadas por el servidor** bajo un prefijo de entorno; el nombre del archivo del usuario no forma parte de la clave.
5. **Consistencia sin transacciones distribuidas**: registro `pendiente` que reserva el cupo, carga de objetos fuera de toda transacción SQLite, publicación en una transacción corta. Los fallos, resultados inciertos, eliminaciones y reemplazos dejan **obligaciones persistentes de limpieza** que un conciliador interno procesa con reintentos crecientes y que sobreviven a reinicios. Nunca se borra una clave no registrada ni una todavía en uso; la fotografía anterior no se retira hasta que su reemplazo está guardado.
6. Credenciales en un **archivo privado fuera del repositorio** (ruta indicada por `URBANPULSE_MEDIA_R2_ARCHIVO`) o variables de entorno del proceso; nunca en Git, OpenAPI, registros ni variables `VITE_`.

## Consecuencias

- Se añade una dependencia externa de almacenamiento; su indisponibilidad degrada solo las imágenes (catálogo y ficha siguen respondiendo con metadatos y las reservas y pagos no dependen de ella).
- La capacidad multimedia es una capacidad técnica compartida por M02 (Establecimientos) y M03 (Recursos), no un noveno módulo funcional. No usa Redis ni RabbitMQ (ADR-010/ADR-011 no cambian).
- No se adoptan: CDN, Workers, Pages, D1, otros productos de Cloudflare ni servicios de imágenes de terceros.

## Pendientes

Bucket y credenciales de producción, alertas de presupuesto, ciclo de vida y copias del bucket, política de retención de fotografías eliminadas, supervisión del conciliador y despliegue (INF01). La revocación de acceso a una fotografía no es instantánea en cachés privadas del navegador ya revalidadas.
