# UrbanPulse Web · Sprint 02

Aplicación de demostración de UrbanPulse en Huamanga. La web consulta el catálogo y la ficha públicos y permite registrar y recuperar solicitudes iniciales de salón o recreo con datos exclusivamente sintéticos.

## Ejecutar

Requisitos del frontend: Node 22.12+ y npm. Para ejecutar todo en una sola máquina, usa la versión que corresponda al backend. El frontend se probó con Node 24.14.0 y npm 11.9.0.

1. Inicia la instancia pública de la demo backend `app-demo-establecimientos.js` en `127.0.0.1:3000`. Usa una SQLite sintética externa al checkout, sembrada con `SembradorDatosSinteticos` antes del arranque. Comprueba `/docs` y `/openapi.json`. [Instrucciones del backend](../backend/README.md)
2. Desde la raíz de este worktree, ejecuta:

   ```powershell
   npm --prefix frontend ci
   Copy-Item frontend/.env.example frontend/.env.local
   npm --prefix frontend run dev
   ```

3. Abre [UrbanPulse local](http://127.0.0.1:5173). El proxy de Vite usa `VITE_API_BASE_URL=/api` y `URBANPULSE_API_ORIGIN=http://127.0.0.1:3000`. Ambos valores tienen esos valores predeterminados. Mantén la demo en loopback y usa únicamente datos sintéticos.

Para sembrar una base nueva con el backend compilado, ejecuta desde la raíz del checkout que contiene su compilación:

```powershell
$env:URBANPULSE_SQLITE_PATH = Join-Path ([IO.Path]::GetTempPath()) ("urbanpulse-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_PUERTO = "3000"
node --input-type=module -e 'import { SembradorDatosSinteticos } from "./backend/dist/src/establecimientos/infraestructura/sembrador-datos-sinteticos.js"; new SembradorDatosSinteticos().sembrarRutaNueva(process.env.URBANPULSE_SQLITE_PATH);'
node backend/dist/src/app-demo-establecimientos.js
```

## Demostración

- Inicio → Canchas → ficha de una cancha. La ficha muestra recursos y horarios de atención. El panel ofrece la consulta por recurso y fecha cuando el OpenAPI del backend configurado publica la operación GET de disponibilidad.
- En Explorar, combina categoría, distrito, nombre o descripción, ubicación textual y servicio. Prueba `/establecimientos?limite=1` para recorrer la paginación con el conjunto sintético.
- En Solicitar evento, elige salón o recreo, añade fecha, número de asistentes y servicios sintéticos. El envío utiliza `cliente-demo` y `ambiente-demo`. Tras el 201 la web consulta el registro por ID y puedes recargar el enlace. El formulario tiene acceso autónomo. La unidad de demo carece de asociación con establecimientos publicados.
- Si no se recibe confirmación del POST, usa **Consultar estado**. Si la API aún devuelve 404, la web ofrece reintentar el mismo envío con el mismo identificador.
- La interfaz registra solicitudes iniciales y consulta información. Las tarifas son referenciales y el horario de atención es informativo. La foto de inicio es una ilustración editorial generada, independiente de los establecimientos devueltos por la API.

### Disponibilidad con Backend R2

Usa una instancia R2 con la base sembrada mediante `sembrar-disponibilidad-cancha-demo.js` y comprueba que su `/openapi.json` publique `GET /api/v1/demo/canchas/{recursoId}/disponibilidad`. Si R2 escucha en otro puerto, inicia Vite con el origen correspondiente. Por ejemplo, para R2 en el puerto 30202:

```powershell
$env:URBANPULSE_API_ORIGIN = "http://127.0.0.1:30202"
npm --prefix frontend run dev
```

Abre la ficha de Cancha Sintética Demo Alfa y selecciona el recurso `demo-rec-cancha-01-a`. En la base sintética, el **29/02/2028** muestra tres bloques. El de 09:00–10:00 figura impedido, y los otros dos quedan indeterminados por evidencia espacial insuficiente. El último muestra su fin a las 01:00 del **01/03/2028**. Al consultar el **01/03/2028**, la configuración está acreditada y no contiene bloques. El **02/03/2028** muestra configuración indeterminada.

## Comprobar

```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run build
openspec validate sprint02-frontend-mvp --strict --no-interactive
git diff --check
```

Para previsualizar el build local con el mismo proxy, ejecuta `npm --prefix frontend run preview` y abre [la vista previa](http://127.0.0.1:4173).
