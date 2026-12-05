# Design

## Context

La base tiene dos ensamblajes distintos. [El DEMO histórico](../../../backend/src/app-demo-establecimientos.ts) abre SQLite directamente, ejecuta DDL propio y compone Solicitudes. [El perfil HTTPS de Usuarios](../../../backend/src/app-usuarios.ts) usa el [coordinador v5](../../../backend/src/piloto/infraestructura/base-https.ts) y monta en el mismo servidor lecturas, identidad y operaciones privadas. El [frontend](../../../frontend/src/app/App.tsx) incluye navegación privada y de solicitudes; el [proxy de Vite](../../../frontend/vite.config.ts) pertenece al entorno local. Se requiere una composición separada y optativa para alojar la DEMO. La semántica de agenda mantiene las condiciones de evidencia de su spec, incluida la indeterminación.

## Goals / Non-Goals

El perfil alojable reutiliza adaptadores y casos de uso públicos compatibles con v5, bajo la misma arquitectura modular y REST. La composición ocurre en los puntos de entrada de backend y frontend. Los módulos de dominio conservan sus fronteras. El alcance excluye publicar los perfiles locales, habilitar callbacks o canales en tiempo real, instalar servicios adicionales, seleccionar un proveedor definitivo o provisionar recursos cloud.

Los aportes de diseño `DEVOPS-F03 — DOCKER-DESIGN-01`, `DEVOPS-F05 — SQLITE-PERSISTENCE-DESIGN-01` y `DEVOPS-F09A — MINIMAL-OBSERVABILITY-DESIGN-01` se recibieron sobre el mismo HEAD y árbol y se consolidan aquí. Su evidencia de Explore y la evidencia SEC01/CF01/M08-R1 de la base se conservan como antecedentes de pruebas, con los criterios del nuevo perfil aún pendientes de ejecución.

## Decisions

### Composición y superficie

F04 es el único escritor del punto de entrada. El build público usa una configuración separada y emite en `backend/dist-demo-publica/`. La función `huellaComposicionPiloto` recorre todos los JS de la raíz compilada histórica. Añadir allí el entrypoint o el logger cambiaría la huella, con impacto en acreditaciones CF01/M04. El build histórico conserva su conjunto de entradas y archivos emitidos. El build separado reutiliza las fuentes necesarias, y sus tests se ejecutan por separado de la regresión histórica dentro del mismo Verify. Propuesta de composición `demo-publica`: mismo proceso HTTP para estáticos, rutas de navegación admitidas y API. Usar el contrato M02/agenda de la rama integrada, con repositorios v5, y los componentes de lectura del frontend desacoplados de acciones privadas. Los perfiles locales `demo` y `https` conservan sus valores por defecto, loopback, rutas y políticas actuales. Los indicadores privados históricos carecen de efecto sobre la composición pública.

| Método y ruta | Respuesta y verificación |
| --- | --- |
| `GET /api/v1/establecimientos` | Catálogo M02, filtros y paginación del contrato vigente. Probar 200, vacío, entrada inválida y fallo de lectura. |
| `GET /api/v1/establecimientos/{establecimientoId}` | Ficha publicada M02. Probar 200, ID inválido y 404 neutral para ausencia o ficha fuera de publicación. |
| `GET /api/v1/canchas/{recursoId}/agenda?fecha=AAAA-MM-DD` | Agenda pública de gras en America/Lima. Probar 200, fecha inválida, 404 neutral, 503 técnico y ausencia de afirmación de disponibilidad sin evidencia. |
| `GET /healthz` | Nuevo. 200 JSON `{"status":"ok"}` con escucha confirmada, arranque completo, fuera de apagado y señal SQLite positiva. 503 JSON `{"status":"unavailable"}` si responde sin estar listo o la señal es negativa, ausente o falla. `Cache-Control: no-store`. Sin rutas internas, datos, versiones ni detalle de errores en el cuerpo. Sin listener, la sonda observa fallo de conexión o timeout. La entrada se limita a GET sin parámetros ni cuerpo, con rechazo 400 ante entrada inválida. |

Lista positiva por método y ruta antes del despacho. Una ruta HTTP admitida con otro método responde 405 y `Allow: GET` en API y salud, con HEAD sin cuerpo. Una ruta API excluida responde 404 neutral, incluso si la petición trae autorización. El perfil no registra controladores privados, Socket.IO, Swagger ni un servidor de documentación. Sin CORS habilitante ni autoridad funcional derivada de cabeceras del proxy. Los GET de negocio preservan forma, validación y códigos documentados. La generación OpenAPI reutiliza las definiciones de los tres GET públicos y agrega salud; se valida fuera del sitio y se cotejan solo esas cuatro operaciones con sus pruebas.

Despacho en este orden: salud, API con su propio espacio, archivos estáticos del build, navegación pública permitida y 404. El fallback de SPA se limita a `/`, `/establecimientos`, ficha y agenda de un recurso de la ficha. Los estáticos se limitan a archivos del build, con tipos de contenido correctos. Las rutas de API, docs, infraestructura, assets inexistentes y rutas privadas conservan su 404. El frontend usa `/api` del mismo origen y solo presenta navegación y acciones de lectura. El perfil desplegable funciona sin descubrimiento HTTP de OpenAPI y sin servidor Vite. La disponibilidad muestra los estados que entrega el contrato. No se presenta como promesa de reserva. [Referencia de build de Vite](https://vite.dev/guide/build).

### Observabilidad y ciclo de vida

F05 entrega una señal binaria de la conexión activa, mediante una lectura de `disponibilidad_instancia` sin mutación y con espera acotada en SQLite. F09-A define la respuesta y su fragmento OpenAPI y F04 incorpora ambos al servidor y al documento compuesto. Propuesta de coordinación para revisión: presupuesto de espera SQLite de 250 ms para la señal, timeout de sonda de 2 s, drenaje de hasta 5 s y ventana de terminación de al menos 10 s. El timeout HTTP de la sonda no interrumpe operaciones síncronas dentro de Node. F03 parametriza la sonda y la terminación alrededor del contrato.

F04 completa la inicialización y confirma escucha antes de marcar listo. Ante un fallo fatal de arranque, libera recursos y sale con código no cero. Ante SIGTERM/SIGINT, marca no listo primero, deja de admitir conexiones, drena hasta el plazo acordado y después cierra SQLite. Las señales repetidas disparan un único cierre. Los logs de F09-A usan stdout/stderr, fecha UTC, nivel, evento y categoría fija opcional. Las transiciones de salud emiten diagnóstico acotado. Los errores de configuración, volumen, permisos, base, escucha y cierre usan categorías controladas. Los logs excluyen excepciones y trazas crudas, rutas del sistema, URLs de petición, cabeceras, cuerpos, secretos y datos personales. Se utilizan las dependencias de base.

### Interfaces entre frentes

| Contrato | Responsable y consumidores | Acuerdo de esta revisión |
| --- | --- | --- |
| Proceso | F04 → F03, F09-A | Entrada propuesta `backend/dist-demo-publica/src/app-demo-publica.js`. Un proceso Node, HTTP `0.0.0.0:8080`, `GET /healthz`, cierre ordenado del servidor y la conexión SQLite ante SIGTERM/SIGINT. |
| Artefactos | F04 → F03 | Build React/Vite en `frontend/dist/`. El punto de entrada recibe la raíz estática absoluta `URBANPULSE_WEB_DIST`. Solo origin-relative `/api`. |
| Volumen | F05 → F04, F03, F09-A | Montaje candidato `/data`, `URBANPULSE_SQLITE_PATH=/data/urbanpulse.sqlite`, volumen escribible por el usuario de la imagen y base provisionada explícitamente. Comprobar montaje exacto en Linux y manifiesto de provisión vinculado a la identidad DEMO. Rechazar rutas redirigidas, archivos no regulares y montajes de solo lectura. El usuario no root debe poder crear y retirar auxiliares. F03 y F05 acuerdan UID/GID fijo en la imagen y validan sobre el montaje real. |
| Provisionamiento | F05 → F04 | Herramientas de operador separadas del HTTP. Crear v5 temporal y sembrar transaccionalmente antes de publicar la base y el manifiesto. Validar antes de delegar al coordinador: `application_id=0x55504d31`, `user_version=5`, identidad de `disponibilidad_instancia` y huella del esquema. Un estado incompleto se rechaza. Conservar el coordinador común y el ámbito de `huellaComposicionPiloto`. No cargar DDL M08 ni usar bases privadas. |
| Empaquetado | F03 → F04, F05, F09-A | Docker multistage, instalación con lockfiles y compilación por etapas. Imagen Linux de aplicación sin llaves, SQLite, backups ni datos de máquina, con proceso no root. Anotar versión, origen y digest de imagen base resoluble. |
| Hosting | F03 → F04 | `fly.toml` candidato con un servicio, una instancia inicial, un volumen, proxy HTTPS y verificación de `/healthz` hacia 8080. La configuración candidata se verifica localmente. El provisionamiento del volumen se realiza en la instancia con montaje disponible, fuera de release_command. Fly.io conserva prioridad y Railway queda como alternativa del plan aprobado. |

### Propiedad exclusiva y ramas candidatas

Todas las ramas candidatas parten del SHA de la propuesta. La ruta relativa de cada grupo corresponde a su checkout. Los nombres de archivo nuevos se proponen para evitar solapamientos y se congelan con la revisión antes de Apply. Solo está autorizada la creación de F04 en Propose.

| Frente | Rama y carpeta bajo `C:/Users/Jose Valentin/.codex/worktrees/` | Archivos exclusivos propuestos |
| --- | --- | --- |
| F03 · Imagen | `codex/devops-f03` · `devops-f03/UrbanPulse` | `Dockerfile`, `.dockerignore`, `fly.toml` candidato y `Doc/runtime-demo-publica.md`. El contexto de imagen excluye Git, contexto local, builds del host, dependencias del host, cobertura, SQLite, env reales y TLS privado. |
| F04 · Coordinación y composición | `codex/devops-f04` · `devops-f04/UrbanPulse` (creado) | Este expediente; `backend/src/app-demo-publica.ts`, `backend/src/demo-publica/presentacion/`, `backend/test/demo-publica/`, `backend/tsconfig.demo-publica.json` para el build aislado, `frontend/vite.config.ts`, `frontend/src/app/`, `frontend/src/shared/api/httpClient.ts` y pruebas del perfil público. F04 reserva cualquier ajuste en adaptadores compartidos para revisión explícita de rutas antes de la escritura. |
| F05 · SQLite | `codex/devops-f05` · `devops-f05/UrbanPulse` | `backend/scripts/demo-sqlite.mjs`, `backend/scripts/demo-sqlite-seed.mjs`, `backend/test-runtime/demo-sqlite.test.mjs`. El artefacto F03 copia los scripts operativos necesarios fuera del árbol compilado que recorre la huella de CF01. F04 pasa al adaptador el acceso al coordinador compilado del perfil público. |
| F09-A · Observabilidad | `codex/devops-f09a` · `devops-f09a/UrbanPulse` | `backend/src/runtime/presentacion/salud-runtime.ts`, `backend/src/runtime/infraestructura/log-runtime.ts`, `backend/test/runtime/presentacion/salud-runtime.test.ts`, `backend/test/runtime/infraestructura/log-runtime.test.ts`. |

`backend/package.json` `594274e9016f14752ed5ee8e7c9c59ae5af724fb`, `backend/package-lock.json` `6b04f3d4d096c3c5af37d125a94eb06b725d4677`, `frontend/package.json` `c86c0d832dc6dd4501efb40043dcf6b71fb103c6` y `frontend/package-lock.json` `1fac63d5507cb510f56f62809777ded313149dcf` son blobs protegidos. Cotejar base, índice y archivos efectivos. Se preservan los worktrees existentes, los archivos de F02 en `.github/` y `scripts/test-cf01-m08-r1.ps1`, CF02, M08-R2 y el código y contratos de CF01/M08-R1. Un cambio de ruta compartida requiere asignación expresa a F04. Se detiene esa parte si aparece una colisión fuera de lo autorizado.

### Mandato consolidado de Apply paralelo

1. Para Apply, F04 requiere un handoff por frente con SHA base, propuesta de rutas exclusivas, contrato consumido y ofrecido, decisiones abiertas y evidencia disponible. F04 contrasta cada aporte con la base y lo incorpora al mismo expediente. Al cambiar alcance, contrato o arquitectura, F04 publica revisión y manifiesto nuevos para aprobación humana.
2. Una vez aprobado el expediente exacto y autorizado Apply, F04 comprueba ruta y rama disponibles para cada frente. Cada responsable trabaja solo en sus archivos exclusivos y devuelve inventario de rutas, huellas/diff, pruebas y límites. Se usan stubs o fixtures locales únicamente para trabajo independiente cuando una interfaz todavía no está disponible. Su evidencia no acredita la composición final.
3. Orden de incorporación por dependencias: F05 y F09-A (1 y 2, intercambiables para sus pruebas aisladas) → F04 conecta SQLite, lecturas, estáticos, observabilidad y OpenAPI → F03 integra imagen, sonda, volumen y cotejo del candidato Fly.io. F04 incorpora solo rutas revisadas, desde la misma base y con un escritor por worktree. El expediente y el punto de entrada son de F04. La incorporación Git queda bajo autorización específica.
4. F04 ejecuta Tests y un único Verify integrado con la matriz de tasks. Registra evidencia por versión de imagen, SHA, fixtures, entorno, comandos y resultados. El cierre local exige revisión humana de Verify y Git. Staging, commit, Sync, Archive, merge, push y despliegue conservan sus autorizaciones separadas.

## Risks / Trade-offs

- Una sola instancia y un volumen pueden sufrir indisponibilidad o pérdida; exigir respaldo externo al volumen y recuperación demostrada. Los snapshots del proveedor son auxiliares. [Fly Volumes](https://docs.fly.io/volumes/overview).
- Los perfiles históricos y las variantes de SQLite tienen contratos distintos. Reutilizar únicamente lecturas del ensamblaje v5, conservar las fronteras de dominio y ejecutar regresión de perfiles. Las specs locales de Solicitudes y Swagger se aplican a sus perfiles existentes.
- Las versiones fijadas constan en la evidencia SEC01 sobre Linux. F03 acreditó en Explore cliente y servidor Docker 29.8.0, motor Linux x86_64 y contexto desktop-linux. La resolución de la imagen base exacta y la construcción efectiva quedan para Apply y Verify. Cualquier sustitución de versiones pasa por revisión. Un fallo de apertura o carga se hace visible como indisponibilidad.
- La configuración candidata usa los conceptos de servicio HTTP, puerto interno, check HTTP y montaje. Las opciones definitivas, la región, la identidad de la app y el volumen dependen de F09-A y de autorización de publicación. [Configuración oficial de Fly.io](https://docs.fly.io/reference/configuration).

## Migration Plan

En Apply autorizado, preparar un volumen desechable con fixtures aprobados, comprobar identidad/esquema v5, iniciar la imagen y verificar superficie pública y navegación. Reiniciar y recrear el contenedor conservando el volumen y cotejar los mismos registros. Agregar mediante herramienta de operador una fila sintética posterior a la siembra para comprobar su permanencia, junto con la identidad y v5. Crear respaldo consistente con `backup()` de Node SQLite hacia archivo temporal, comprobar `integrity_check`, `foreign_key_check`, identidad, versión y huella del esquema. Publicar respaldo, checksum y manifiesto en un destino separado. Restaurar fuera del volumen original con la instancia parada o aislada, verificar versión, integridad, datos y lecturas HTTP y registrar tiempo y pérdida observados. La preparación puede ensayarse con Linux local. Para una futura publicación autorizada, conservar imagen anterior y respaldo previo, revertir usando el volumen existente solo si conserva compatibilidad demostrada y, en caso contrario, restaurar una copia verificada antes de retomar tráfico.

## Open Questions

- Antes de ejecutar el build integrado, F03 acredita digest de imagen base y UID/GID efectivo. La ventana de terminación y los límites de la señal deben verificarse con los presupuestos propuestos. Si un contrato necesita cambiar, F04 lo somete a nueva revisión.
- La publicación en Fly.io sigue condicionada a capacidad, costos, región, disponibilidad del volumen y resultado del ensayo de recuperación. La candidata puede evaluarse con la matriz local sin reservar recursos cloud.
